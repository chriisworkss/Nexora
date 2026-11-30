import type {Order} from '../domain/models';
import type {RetailSnapshot} from './models';
import {available} from './inventory';

export interface SalesFilters {from:string;to:string;branch:string;channel:string;category:string;payment:string;cashier:string;period:'Day'|'Week'|'Month'|'Year'}
export function localDay(date:string){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila'}).format(new Date(date))}
function bucket(date:string,period:SalesFilters['period']){
  const day=localDay(date);
  if(period==='Month')return day.slice(0,7);
  if(period==='Year')return day.slice(0,4);
  if(period==='Week'){
    const monday=new Date(day+'T00:00:00Z');
    monday.setUTCDate(monday.getUTCDate()-(monday.getUTCDay()+6)%7);
    return monday.toISOString().slice(0,10);
  }
  return day;
}
function validSale(order:Order){
  return order.sales?.fulfillment==='Fulfilled'&&['Paid','Partially refunded','Refunded'].includes(order.sales.paymentStatus)&&['Delivered','Completed','Returned','Partially returned'].includes(order.sales.lifecycle);
}
export function analytics(data:RetailSnapshot,filters:SalesFilters){
  const inRange=(at:string)=>{const day=localDay(at);return (!filters.from||day>=filters.from)&&(!filters.to||day<=filters.to)};
  const mapCategory=new Map(data.products.map(p=>[p.id,p.categoryId]));
  const matchesLine=(productId:string)=>!filters.category||mapCategory.get(productId)===filters.category;
  const all=data.orders.filter(o=>validSale(o)&&(!filters.branch||o.sales?.branchId===filters.branch)&&(!filters.channel||o.sales?.channel===filters.channel)&&(!filters.cashier||o.sales?.cashierId===filters.cashier)&&(!filters.payment||o.sales?.payments.some(p=>p.method===filters.payment))&&o.items.some(i=>matchesLine(i.productId)));
  const orders=all.filter(o=>inRange(o.createdAt));
  const byId=new Map(all.map(o=>[o.id,o]));
  const refunds=data.retail.returns.filter(r=>byId.has(r.orderId)&&inRange(r.at));
  const groups={period:new Map<string,number>(),channels:new Map<string,number>(),branches:new Map<string,number>(),categories:new Map<string,number>(),methods:new Map<string,number>(),products:new Map<string,number>()};
  const bump=(map:Map<string,number>,key:string,amount:number)=>map.set(key,(map.get(key)??0)+amount);
  let gross=0,discounts=0,net=0,cost=0,units=0,refund=0,tax=0,shipping=0;
  for(const order of orders){
    if(!filters.category)shipping+=order.totals.shipping;
    const selected=order.items.filter(i=>matchesLine(i.productId));
    let orderNet=0;
    for(const line of selected){
      const subtotal=line.unit*line.quantity,after=subtotal-(line.discount??0),included=line.tax??0;
      gross+=subtotal;discounts+=line.discount??0;net+=after-included;orderNet+=after-included;tax+=included;
      cost+=(line.cost??0)*line.quantity;units+=line.quantity;
      bump(groups.categories,mapCategory.get(line.productId)??'',after-included);
      bump(groups.products,line.name,line.quantity);
    }
    const sales=order.sales!;
    bump(groups.period,bucket(order.createdAt,filters.period),orderNet);
    bump(groups.channels,sales.channel,orderNet);bump(groups.branches,sales.branchId,orderNet);
    for(const p of sales.payments){const merch=Math.max(0,order.totals.total-order.totals.shipping-sales.taxes);bump(groups.methods,p.method,merch?Math.round(p.amount*orderNet/Math.max(1,order.totals.total)):0)}
  }
  for(const r of refunds){
    const order=byId.get(r.orderId)!;
    let netRefund=0;
    for(const item of r.items){
      const line=order.items.find(i=>i.variantId===item.variantId);
      if(!line||!matchesLine(line.productId))continue;
      refund+=item.amount;netRefund+=item.amount-item.tax;tax-=item.tax;cost-=item.costRecovered;units-=item.quantity;
      bump(groups.categories,mapCategory.get(line.productId)??'',-(item.amount-item.tax));
      bump(groups.products,line.name,-item.quantity);
    }
    net-=netRefund;
    bump(groups.period,bucket(r.at,filters.period),-netRefund);
    bump(groups.channels,order.sales!.channel,-netRefund);bump(groups.branches,r.branchId,-netRefund);
    for(const p of r.refunds)bump(groups.methods,p.method,r.total?-Math.round(p.amount*netRefund/r.total):0);
  }
  const productIds=new Set(data.products.filter(p=>matchesLine(p.id)).flatMap(p=>p.variants.map(v=>v.id)));
  const balances=data.retail.balances.filter(b=>(!filters.branch||b.branchId===filters.branch)&&productIds.has(b.variantId));
  const inventory=balances.reduce((n,b)=>n+b.onHand*b.cost,0);
  const unitMap=new Map<string,number>();
  for(const p of data.products.filter(p=>matchesLine(p.id)))unitMap.set(p.name,groups.products.get(p.name)??0);
  const toRows=(map:Map<string,number>)=>[...map].map(([name,value])=>({name,value}));
  const best=toRows(unitMap).sort((a,b)=>b.value-a.value||a.name.localeCompare(b.name));
  return {gross,discounts,net,revenue:net+shipping,cost,profit:net-cost,margin:net?(net-cost)*100/net:0,
    count:orders.length,average:orders.length?Math.round((net+shipping)/orders.length):0,units,refund,tax,inventory,
    low:balances.filter(b=>available(b)>0&&available(b)<=b.reorder).length,
    out:balances.filter(b=>available(b)===0).length,
    trend:toRows(groups.period).sort((a,b)=>a.name.localeCompare(b.name)),
    channels:toRows(groups.channels),branches:toRows(groups.branches),categories:toRows(groups.categories),methods:toRows(groups.methods),
    best:best.slice(0,6),slow:[...best].sort((a,b)=>a.value-b.value||a.name.localeCompare(b.name)).slice(0,6),
  };
}
