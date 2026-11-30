import type {Id} from '../domain/models';
import {audit,available,check,findVariant,integer,inventoryAt,movement} from './inventory';
import type {CommandContext,Purchase,PurchaseStatus,RetailSnapshot,Shift,Transfer,TransferStatus} from './models';
import {referenceOf} from './sales';
import {shiftTotals} from './cash';
export {shiftTotals} from './cash';
export function openShift(data:RetailSnapshot,ctx:CommandContext,registerId:Id,cashierId:Id,opening:number){
  const register=data.retail.registers.find(r=>r.id===registerId&&r.active);
  const employee=data.retail.employees.find(e=>e.id===cashierId&&e.active&&e.branchId===register?.branchId);
  check(register&&employee&&data.retail.branches.some(b=>b.id===register.branchId&&b.active)&&integer(opening,0,99999999),'Select an active register and cashier with a valid opening amount.');
  check(!data.retail.shifts.some(s=>!s.closedAt&&(s.registerId===registerId||s.cashierId===cashierId)),'Register or cashier already has an open shift.');
  const shift:Shift={id:crypto.randomUUID(),registerId,branchId:register.branchId,cashierId,opening,openedAt:ctx.at,movements:[]};
  data.retail.shifts.unshift(shift);audit(data,ctx,'Register opened','Shift',shift.id,undefined,shift);return shift;
}
export function moveCash(data:RetailSnapshot,ctx:CommandContext,id:Id,type:'Deposit'|'Withdrawal',amount:number,reason:string){
  const shift=data.retail.shifts.find(s=>s.id===id&&!s.closedAt);
  check(shift&&integer(amount,1,99999999)&&reason.trim().length>=3,'Enter a valid movement amount and reason.');
  if(type==='Withdrawal')check(amount<=shiftTotals(data,shift).expected,'Withdrawal exceeds the expected cash balance.');
  const transaction={id:crypto.randomUUID(),type,amount,reason:reason.trim(),at:ctx.at};
  shift.movements.push(transaction);audit(data,ctx,'Cash '+type.toLowerCase(),'Shift',id,undefined,transaction);
}
export function closeShift(data:RetailSnapshot,ctx:CommandContext,id:Id,actual:number){
  const shift=data.retail.shifts.find(s=>s.id===id&&!s.closedAt);
  check(shift&&integer(actual,0,999999999),'Enter a valid actual closing cash amount.');
  const before={...shift};Object.assign(shift,{closing:actual,expected:shiftTotals(data,shift).expected,closedAt:ctx.at});
  audit(data,ctx,'Register closed','Shift',id,before,shift);return shift;
}
export const purchaseTotal=(p:Purchase)=>p.lines.reduce((n,l)=>n+l.ordered*l.cost,0)-p.discount+p.expenses;
export function createPurchase(data:RetailSnapshot,ctx:CommandContext,p:Purchase){
  const supplier=data.retail.suppliers.find(s=>s.id===p.supplierId&&s.active);
  check(supplier&&data.retail.branches.some(b=>b.id===p.branchId&&b.active),'Select an active supplier and destination.');
  check(p.lines.length>0&&new Set(p.lines.map(l=>l.variantId)).size===p.lines.length&&p.lines.every(l=>integer(l.ordered,1,10000)&&integer(l.cost,1,99999900)&&supplier.products.some(s=>s.variantId===l.variantId)),'Enter unique supplier items, quantities and costs.');
  check(integer(p.discount,0,p.lines.reduce((n,l)=>n+l.ordered*l.cost,0))&&integer(p.expenses,0,99999900)&&/^\d{4}-\d{2}-\d{2}$/.test(p.expected),'Enter a valid expected date and purchase totals.');
  data.retail.purchases.unshift(p);audit(data,ctx,'Purchase order created','Purchase',referenceOf('PO',p.id),undefined,p);
}
const purchaseFlow:Partial<Record<PurchaseStatus,PurchaseStatus[]>>={Draft:['Submitted','Cancelled'],Submitted:['Approved','Cancelled'],Approved:['Ordered','Cancelled'],Ordered:['Cancelled'],'Partially received':['Cancelled']};
export const purchaseNext=(p:Purchase)=>purchaseFlow[p.status]??[];
export function advancePurchase(data:RetailSnapshot,ctx:CommandContext,id:Id,next:PurchaseStatus){
  const p=data.retail.purchases.find(p=>p.id===id);
  check(p&&purchaseNext(p).includes(next),'This purchase status transition is unavailable.');
  const before=p.status;p.status=next;audit(data,ctx,'Purchase status changed','Purchase',referenceOf('PO',id),before,next);
}
export function receivePurchase(data:RetailSnapshot,ctx:CommandContext,id:Id,receiptId:Id,received:{variantId:Id;quantity:number}[]){
  const p=data.retail.purchases.find(p=>p.id===id);
  check(p,'Purchase order was not found.');
  const existing=p.receipts.find(r=>r.id===receiptId);
  if(existing){check(JSON.stringify(existing.lines.map(({variantId,quantity})=>({variantId,quantity})))===JSON.stringify(received),'Receipt identifier already used.');return existing}
  check(p.status==='Ordered'||p.status==='Partially received','The purchase order is not ready to receive.');
  check(received.length&&new Set(received.map(l=>l.variantId)).size===received.length,'Select unique purchase lines to receive.');
  const gross=p.lines.reduce((n,l)=>n+l.ordered*l.cost,0);
  const lines=received.map(item=>{
    const line=p.lines.find(l=>l.variantId===item.variantId);
    check(line&&integer(item.quantity,1,line.ordered-line.received),'Receipt quantity exceeds outstanding purchase stock.');
    const cost=Math.round(line.cost*(gross-p.discount+p.expenses)/gross);
    line.received+=item.quantity;
    movement(data,ctx,{branchId:p.branchId,variantId:item.variantId,type:'Purchase receipt',quantity:item.quantity,stock:item.quantity,receivedCost:cost,reference:referenceOf('GR',receiptId),reason:referenceOf('PO',p.id)});
    return {...item,unitCost:cost};
  });
  const receipt={id:receiptId,at:ctx.at,actor:ctx.actor,lines};
  p.receipts.push(receipt);p.status=p.lines.every(l=>l.received===l.ordered)?'Received':'Partially received';
  audit(data,ctx,'Purchase received','Purchase',referenceOf('GR',receiptId),undefined,receipt);return receipt;
}
const transferFlow:Partial<Record<TransferStatus,TransferStatus[]>>={Draft:['Requested','Cancelled'],Requested:['Approved','Cancelled'],Approved:['In transit','Cancelled'],'In transit':['Received','Cancelled']};
export const transferNext=(t:Transfer)=>transferFlow[t.status]??[];
export function createTransfer(data:RetailSnapshot,ctx:CommandContext,t:Transfer){
  check(t.from!==t.to&&[t.from,t.to].every(id=>data.retail.branches.some(b=>b.id===id&&b.active))&&t.lines.length>0&&new Set(t.lines.map(l=>l.variantId)).size===t.lines.length&&t.lines.every(l=>integer(l.quantity,1,100000)),'Enter distinct active locations and valid transfer quantities.');
  for(const line of t.lines)findVariant(data,line.variantId);
  data.retail.transfers.unshift(t);audit(data,ctx,'Branch transfer created','Transfer',referenceOf('TR',t.id),undefined,t);
}
export function advanceTransfer(data:RetailSnapshot,ctx:CommandContext,id:Id,next:TransferStatus){
  const t=data.retail.transfers.find(t=>t.id===id);
  check(t&&transferNext(t).includes(next),'This transfer status transition is unavailable.');
  const previous=t.status;
  const reference=referenceOf('TR',id);
  if(next==='In transit')for(const line of t.lines){
    const b=inventoryAt(data,t.from,line.variantId);
    check(b&&available(b)>=line.quantity,'Insufficient available stock to dispatch this transfer.');
    line.cost=b.cost;
    movement(data,ctx,{branchId:t.from,variantId:line.variantId,type:'Branch transfer out',quantity:-line.quantity,stock:-line.quantity,reason:'Transfer dispatched',reference});
  }
  if(next==='Received'||(next==='Cancelled'&&previous==='In transit'))for(const line of t.lines){
    movement(data,ctx,{branchId:next==='Received'?t.to:t.from,variantId:line.variantId,type:'Branch transfer in',quantity:line.quantity,stock:line.quantity,receivedCost:line.cost,reference,reason:next==='Received'?'Transfer received':'In-transit stock returned to origin'});
  }
  t.status=next;audit(data,ctx,'Branch transfer '+next.toLowerCase(),'Transfer',reference,previous,next);
}
export function incoming(data:RetailSnapshot,branchId:Id,variantId:Id){
  const purchase=data.retail.purchases.filter(p=>p.branchId===branchId&&['Ordered','Partially received'].includes(p.status)).flatMap(p=>p.lines).filter(l=>l.variantId===variantId).reduce((n,l)=>n+l.ordered-l.received,0);
  const transfers=data.retail.transfers.filter(t=>t.to===branchId&&t.status==='In transit').flatMap(t=>t.lines).filter(l=>l.variantId===variantId).reduce((n,l)=>n+l.quantity,0);
  return purchase+transfers;
}
