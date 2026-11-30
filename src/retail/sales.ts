import {demoCustomerId} from '../data/catalog';
import {priceOf,quote,resolveCart} from '../domain/commerce';
import type {Id,Method,Order,OrderLine,Payment,Status} from '../domain/models';
import {audit,available,check,findVariant,integer,inventoryAt,movement} from './inventory';
import {tenders,type CommandContext,type Lifecycle,type PosDraft,type RetailSnapshot,type ReturnItem,type SalesMeta,type SaleReturn,type TenderLine} from './models';
import {walkInId} from './seed';
import {shiftTotals} from './cash';

export const referenceOf=(prefix:string,id:Id)=>prefix+'-'+id.slice(-8).toUpperCase();
export const taxIncluded=(amount:number,bps:number)=>Math.round(amount*bps/(10000+bps));
const distribution=(amount:number,weights:number[])=>{
  const base=weights.reduce((a,b)=>a+b,0);
  let cumulative=0,previous=0;
  return weights.map(w=>{cumulative+=w;const next=base?Math.round(amount*cumulative/base):0;const slice=next-previous;previous=next;return slice});
};
function pricedItems(items:OrderLine[],orderDiscount:number,taxBps:number){
  const shares=distribution(orderDiscount,items.map(i=>i.unit*i.quantity-(i.discount??0)));
  const net=items.map((i,index)=>i.unit*i.quantity-(i.discount??0)-shares[index]);
  const taxes=taxIncluded(net.reduce((sum,value)=>sum+value,0),taxBps);
  const lineTaxes=distribution(taxes,net);
  return {taxes,items:items.map((i,index)=>({...i,discount:(i.discount??0)+shares[index],tax:lineTaxes[index]}))};
}
function moneyInput(value:number,label:string){check(integer(value,0,999999999),'Invalid '+label+'.')}
function amountAvailable(data:RetailSnapshot,branch:Id,variant:Id,quantity:number){
  check(integer(quantity,1,9999),'Use a positive whole quantity.');
  const b=inventoryAt(data,branch,variant);
  check(b&&quantity<=available(b),'Requested quantity exceeds available stock.');
  return b;
}
export function posQuote(data:RetailSnapshot,draft:PosDraft){
  const items=draft.lines.map(line=>{
    const {product,variant}=findVariant(data,line.variantId);
    const unit=priceOf(product)+variant.priceDelta;
    moneyInput(line.discount,'item discount');
    check(product.id===line.productId&&integer(line.quantity,1,9999)&&line.discount<=unit*line.quantity,'Invalid item or item discount.');
    return {...line,name:product.name,variant:variant.name,unit,cost:inventoryAt(data,draft.branchId,line.variantId)?.cost??0};
  });
  const subtotal=items.reduce((sum,i)=>sum+i.quantity*i.unit,0);
  const itemDiscount=items.reduce((sum,i)=>sum+i.discount,0);
  const loyalty=data.retail.loyalty.find(l=>l.customerId===draft.customerId);
  check(integer(draft.points,0,loyalty?.points??0),'Insufficient loyalty points.');
  moneyInput(draft.discount,'order discount');
  const orderDiscount=draft.discount+draft.points*100;
  check(orderDiscount<=subtotal-itemDiscount,'Discounts exceed the merchandise subtotal.');
  const discount=itemDiscount+orderDiscount;
  return {...pricedItems(items,orderDiscount,data.retail.taxBps),totals:{subtotal,discount,shipping:0,total:subtotal-discount}};
}
export function paymentSummary(payments:TenderLine[],due:number){
  const paid=payments.reduce((sum,p)=>sum+p.amount,0);
  return {paid,remaining:Math.max(0,due-paid),change:payments.reduce((sum,p)=>sum+(p.method==='Cash'?p.tendered-p.amount:0),0)};
}
function validatePayments(payments:TenderLine[],total:number){
  check(payments.length>0&&payments.length<=7&&new Set(payments.map(p=>p.method)).size===payments.length,'Select unique payment methods.');
  for(const p of payments){
    check(tenders.includes(p.method)&&!p.method.startsWith('Demo '),'Invalid POS payment method.');
    moneyInput(p.amount,'payment amount');moneyInput(p.tendered,'amount tendered');
    check((p.amount>0||total===0)&&p.tendered>=p.amount&&(p.method==='Cash'||p.amount===p.tendered),'Invalid amount tendered.');
  }
  check(paymentSummary(payments,total).paid===total,'Payment allocations must equal the amount due.');
}
function loyaltyChange(data:RetailSnapshot,ctx:CommandContext,customerId:Id,delta:number,reference:Id,reason:string){
  if(customerId===walkInId||!delta)return;
  let account=data.retail.loyalty.find(l=>l.customerId===customerId);
  if(!account){account={customerId,points:0,notes:'',segment:'Retail',tier:'Member'};data.retail.loyalty.push(account)}
  const next=Math.max(0,account.points+delta);
  data.retail.loyaltyEvents.push({id:crypto.randomUUID(),customerId,delta:next-account.points,reference,reason,at:ctx.at});
  account.points=next;
}
export function completeSale(data:RetailSnapshot,ctx:CommandContext,draft:PosDraft,payments:TenderLine[],shiftId:Id,channel:'Physical POS'|'Manual order'='Physical POS'){
  const fingerprint=JSON.stringify([draft.branchId,draft.customerId,draft.lines,draft.discount,draft.points,draft.notes,payments,shiftId,channel]);
  const existing=data.orders.find(o=>o.id===draft.id);
  if(existing){check(existing.sales?.fingerprint===fingerprint,'This transaction reference was already used.');return existing}
  const shift=data.retail.shifts.find(s=>s.id===shiftId&&s.branchId===draft.branchId&&!s.closedAt);
  check(shift,'Open a cash register before completing a sale.');
  check(draft.customerId===walkInId||data.customers.some(c=>c.id===draft.customerId),'Select an existing sample customer.');
  check(draft.lines.length>0&&new Set(draft.lines.map(l=>l.variantId)).size===draft.lines.length,'Add unique variant lines before completing the sale.');
  for(const line of draft.lines)amountAvailable(data,draft.branchId,line.variantId,line.quantity);
  const {items,totals,taxes}=posQuote(data,draft);
  validatePayments(payments,totals.total);
  const reference=referenceOf(channel==='Manual order'?'MAN':'POS',draft.id);
  check(!data.orders.some(o=>o.reference===reference),'Transaction reference collision. Start a new sale.');
  for(const line of items)movement(data,ctx,{branchId:draft.branchId,variantId:line.variantId,type:'POS sale',quantity:-line.quantity,stock:-line.quantity,reference,reason:channel});
  const sales:SalesMeta={channel,lifecycle:'Completed',branchId:draft.branchId,cashierId:shift.cashierId,shiftId:shift.id,paymentStatus:'Paid',fulfillment:'Fulfilled',taxes,notes:draft.notes.trim().slice(0,500),payments:structuredClone(payments),fingerprint,createdBy:ctx.actor};
  const order:Order={id:draft.id,reference,customerId:draft.customerId,items,totals,method:'standard',payment:'demo-wallet',status:'Delivered',createdAt:ctx.at,sales};
  data.orders.unshift(order);
  data.retail.held=data.retail.held.filter(h=>h.id!==draft.id);
  loyaltyChange(data,ctx,draft.customerId,-draft.points,order.id,'Redeemed with sale');
  loyaltyChange(data,ctx,draft.customerId,Math.floor(totals.total/10000),order.id,'Earned from sale');
  audit(data,ctx,'Sale completed','Order',reference,undefined,order);
  return order;
}
export function confirmOnline(data:RetailSnapshot,ctx:CommandContext,id:Id,method:Method,payment:Payment){
  const existing=data.orders.find(o=>o.id===id);
  if(existing){check(existing.sales?.channel==='Online store'&&existing.method===method&&existing.payment===payment,'This order reference was already used.');return existing.reference}
  const branchId=data.retail.onlineBranchId;
  const lines=resolveCart(data.cart,data.products);
  check(lines.length&&lines.length===data.cart.length&&new Set(lines.map(l=>l.variantId)).size===lines.length,'Add available products to your bag first.');
  for(const line of lines)line.cost=amountAvailable(data,branchId,line.variantId,line.quantity).cost;
  const {totals}=quote(lines,data.promotions,data.settings,data.voucher,method);
  const {items,taxes}=pricedItems(lines,totals.discount,data.retail.taxBps);
  const reference=referenceOf('NX',id);
  check(!data.orders.some(o=>o.reference===reference),'Order reference collision. Restart checkout.');
  for(const line of items)movement(data,ctx,{branchId,variantId:line.variantId,type:'Online order reservation',quantity:line.quantity,reserve:line.quantity,reference,reason:'Online checkout confirmed'});
  const digital=payment==='demo-wallet';
  const order:Order={id,reference,customerId:demoCustomerId,items,totals,method,payment,status:'Confirmed',createdAt:ctx.at,sales:{channel:'Online store',lifecycle:'Confirmed',branchId,paymentStatus:digital?'Paid':'Pending',fulfillment:'Reserved',taxes,notes:'',payments:digital?[{method:'Demo online wallet',amount:totals.total,tendered:totals.total}]:[],createdBy:ctx.actor}};
  data.orders.unshift(order);data.cart=[];data.voucher='';
  audit(data,ctx,'Online order confirmed','Order',reference,undefined,order);
  return reference;
}
const nextStates:Partial<Record<Lifecycle,Lifecycle[]>>={
  Draft:['Pending','Cancelled'],Pending:['Confirmed','Cancelled'],Confirmed:['Processing','Cancelled'],
  Processing:['Ready for pickup','Shipped','Cancelled'],'Ready for pickup':['Shipped','Completed','Cancelled'],
  Shipped:['Delivered'],Delivered:['Completed'],Completed:[],
};
export function nextOrderStates(order:Order){return nextStates[order.sales?.lifecycle??'Confirmed']??[]}
const tracking:Partial<Record<Lifecycle,Status>>={Confirmed:'Confirmed',Processing:'Packed','Ready for pickup':'Packed',Shipped:'In transit',Delivered:'Delivered',Completed:'Delivered'};
export function transitionOrder(data:RetailSnapshot,ctx:CommandContext,id:Id,next:Lifecycle){
  const order=data.orders.find(o=>o.id===id);
  check(order?.sales,'Order was not found.');
  const sale=order.sales;
  if(sale.lifecycle===next)return order;
  check(nextOrderStates(order).includes(next),'This order status transition is unavailable.');
  const before=structuredClone(order);
  if(next==='Cancelled'){
    check(sale.fulfillment!=='Fulfilled','Fulfilled orders require the returns workflow.');
    if(sale.fulfillment==='Reserved')for(const item of order.items)movement(data,ctx,{branchId:sale.branchId,variantId:item.variantId,type:'Reservation release',quantity:-item.quantity,reserve:-item.quantity,reference:order.reference,reason:'Order cancelled'});
    sale.fulfillment='Cancelled';sale.paymentStatus='Voided';
  }
  if((next==='Shipped'||next==='Completed')&&sale.fulfillment==='Reserved'){
    for(const item of order.items)movement(data,ctx,{branchId:sale.branchId,variantId:item.variantId,type:'Online order fulfillment',quantity:-item.quantity,stock:-item.quantity,reserve:-item.quantity,reference:order.reference,reason:'Reserved stock fulfilled'});
    sale.fulfillment='Fulfilled';
  }
  if((next==='Delivered'||next==='Completed')&&sale.paymentStatus==='Pending'){
    sale.paymentStatus='Paid';sale.payments=[{method:'Demo cash on delivery',amount:order.totals.total,tendered:order.totals.total}];
  }
  if((next==='Delivered'||next==='Completed')&&!data.retail.loyaltyEvents.some(e=>e.reference===order.id&&e.reason==='Earned from online order')){
    loyaltyChange(data,ctx,order.customerId,Math.floor(order.totals.total/10000),order.id,'Earned from online order');
  }
  sale.lifecycle=next;order.status=tracking[next]??order.status;
  audit(data,ctx,'Order status changed','Order',order.reference,before,order);
  return order;
}
export function returnedQuantity(data:RetailSnapshot,orderId:Id,variantId:Id){
  return data.retail.returns.filter(r=>r.orderId===orderId).flatMap(r=>r.items).filter(i=>i.variantId===variantId).reduce((sum,i)=>sum+i.quantity,0);
}
export function returnQuote(data:RetailSnapshot,order:Order,input:Pick<ReturnItem,'variantId'|'quantity'|'condition'|'restock'>[]){
  return input.map(row=>{
    const line=order.items.find(l=>l.variantId===row.variantId);
    const prior=returnedQuantity(data,order.id,row.variantId);
    check(line&&integer(row.quantity,1,line.quantity-prior),'Return quantity exceeds the remaining returnable quantity.');
    const slice=(amount:number)=>Math.round(amount*(prior+row.quantity)/line.quantity)-Math.round(amount*prior/line.quantity);
    const restock=row.condition==='Sellable'&&row.restock;
    return {...row,restock,amount:slice(line.unit*line.quantity-(line.discount??0)),tax:slice(line.tax??0),costRecovered:restock?(line.cost??0)*row.quantity:0};
  });
}
export function processReturn(data:RetailSnapshot,ctx:CommandContext,input:{id:Id;orderId:Id;reason:string;items:Pick<ReturnItem,'variantId'|'quantity'|'condition'|'restock'>[];shiftId?:Id}){
  const existing=data.retail.returns.find(r=>r.id===input.id);
  if(existing){
    const submitted=input.items.map(({variantId,quantity,condition,restock})=>({variantId,quantity,condition,restock:condition==='Sellable'&&restock}));
    check(existing.orderId===input.orderId&&existing.reason===input.reason.trim()&&JSON.stringify(existing.items.map(({variantId,quantity,condition,restock})=>({variantId,quantity,condition,restock})))===JSON.stringify(submitted),'Return reference was already used.');return existing;
  }
  const order=data.orders.find(o=>o.id===input.orderId);
  const sale=order?.sales;
  check(order&&sale&&sale.fulfillment==='Fulfilled'&&['Delivered','Completed','Partially returned'].includes(sale.lifecycle)&&['Paid','Partially refunded'].includes(sale.paymentStatus),'This sale is not eligible for a return.');
  check(input.reason.trim().length>=3&&input.items.length>0&&new Set(input.items.map(i=>i.variantId)).size===input.items.length,'Select return items and provide a reason.');
  const items=returnQuote(data,order,input.items);
  const total=items.reduce((sum,i)=>sum+i.amount,0);
  let remaining=total;
  const prior=data.retail.returns.filter(r=>r.orderId===order.id).flatMap(r=>r.refunds);
  const refunds=sale.payments.flatMap(p=>{
    const amount=Math.min(remaining,p.amount-prior.filter(x=>x.method===p.method).reduce((sum,x)=>sum+x.amount,0));
    remaining-=amount;return amount?[{method:p.method,amount,tendered:amount}]:[];
  });
  check(!remaining,'Refund exceeds the original payments.');
  const cash=refunds.find(p=>p.method==='Cash');
  if(cash){
    const shift=data.retail.shifts.find(s=>s.id===input.shiftId&&!s.closedAt&&s.branchId===sale.branchId);
    check(shift,'Open a register at the original branch for this cash refund.');
    check(shiftTotals(data,shift).expected>=cash.amount,'Insufficient register cash. Add a demo cash deposit before processing this refund.');
  }
  const reference=referenceOf('RET',input.id);
  for(const item of items)if(item.restock||item.condition==='Damaged')movement(data,ctx,{branchId:sale.branchId,variantId:item.variantId,type:'Customer return',quantity:item.quantity,stock:item.condition==='Sellable'&&item.restock?item.quantity:0,damage:item.condition==='Damaged'?item.quantity:0,receivedCost:Math.round(item.costRecovered/item.quantity),reference,reason:input.reason});
  const record:SaleReturn={id:input.id,orderId:order.id,branchId:sale.branchId,shiftId:input.shiftId,reason:input.reason.trim(),...{at:ctx.at,actor:ctx.actor},items,refunds,total};
  data.retail.returns.unshift(record);
  const full=order.items.every(i=>returnedQuantity(data,order.id,i.variantId)===i.quantity);
  const before={...sale};
  const cumulative=total+prior.reduce((sum,p)=>sum+p.amount,0);
  sale.lifecycle=full?'Returned':'Partially returned';
  sale.paymentStatus=full&&cumulative>=sale.payments.reduce((sum,p)=>sum+p.amount,0)?'Refunded':'Partially refunded';
  loyaltyChange(data,ctx,order.customerId,-(Math.floor(cumulative/10000)-Math.floor((cumulative-total)/10000)),record.id,'Refund adjustment');
  audit(data,ctx,'Return processed','Order',reference,before,record);
  return record;
}
