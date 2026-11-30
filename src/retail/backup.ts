import {z} from 'zod';
import {demoCustomerId} from '../data/catalog';
import {statuses} from '../domain/models';
import {channels,lifecycles,movementTypes,purchaseStatuses,roles,tenders,transferStatuses,type RetailSnapshot} from './models';
import {check,projectStock} from './inventory';
import {walkInId} from './seed';

const id=z.uuid(),text=z.string().max(4000),name=text.min(1),amount=z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),qty=amount.max(1000000000);
const signed=z.number().int().min(-1000000000).max(1000000000);
const time=z.iso.datetime(),date=z.iso.date(),boolean=z.boolean();
const art=z.string().regex(/^\/media\/(?:hero|item-\d{1,2})\.webp$/);
const list=<T extends z.ZodType>(schema:T)=>z.array(schema).max(200000);
const line=z.object({productId:id,variantId:id,quantity:qty.min(1)});
const tender=z.object({method:z.enum(tenders),amount,tendered:amount});
const sales=z.object({channel:z.enum(channels),lifecycle:z.enum(lifecycles),branchId:id,cashierId:id.optional(),shiftId:id.optional(),taxes:amount,notes:text,payments:list(tender),fingerprint:z.string().max(100000).optional(),createdBy:id,paymentStatus:z.enum(['Pending','Paid','Partially refunded','Refunded','Voided']),fulfillment:z.enum(['Unfulfilled','Reserved','Fulfilled','Cancelled'])});
const draft=z.object({id,branchId:id,customerId:id,lines:list(line.extend({discount:amount})),discount:amount,points:qty,notes:text,heldAt:time.optional()});
const schema=z.object({
  products:list(z.object({id,sku:name,slug:z.string().regex(/^[a-z0-9-]+$/),name,brand:name,categoryId:id,description:text,price:amount.min(1),salePrice:amount.optional(),images:list(art).min(1),specs:z.record(name,text),variants:list(z.object({id,name,color:z.string().regex(/^#[a-f0-9]{6}$/i),sku:name,barcode:name,inventory:qty,priceDelta:amount})).min(1),rating:z.number().min(0).max(5),reviews:list(z.object({id,author:name,rating:z.number().min(0).max(5),body:text})),tags:list(text),warranty:text,featured:boolean,createdAt:time,popularity:qty})),
  categories:list(z.object({id,slug:z.string().regex(/^[a-z0-9-]+$/),name,image:art})),
  customers:list(z.object({id,name,email:z.email(),updates:boolean})),
  addresses:list(z.object({id,label:name,street:name,city:name,region:name,postal:z.string().regex(/^\d{4}$/)})),
  cart:list(line),wishlist:list(id),compare:list(id).max(4),recent:list(id).max(12),voucher:text,newsletter:boolean,theme:z.enum(['light','dark']),
  settings:z.object({freeShipping:amount,standardFee:amount,expressFee:amount,announcement:name}),
  orders:list(z.object({id,reference:name,customerId:id,items:list(line.extend({name,variant:name,unit:amount,cost:amount,discount:amount,tax:amount})).min(1),totals:z.object({subtotal:amount,discount:amount,shipping:amount,total:amount}),method:z.enum(['standard','express']),payment:z.enum(['demo-wallet','demo-cod']),status:z.enum(statuses),createdAt:time,sales})),
  promotions:list(z.object({id,code:name,percent:qty.min(1).max(100),minSubtotal:amount,enabled:boolean})),
  retail:z.object({
    branches:list(z.object({id,name,address:name,hours:name,kind:z.enum(['Store','Warehouse']),active:boolean})).min(1),
    employees:list(z.object({id,name,branchId:id,role:z.enum(roles),active:boolean})),
    registers:list(z.object({id,branchId:id,name,active:boolean})),
    balances:list(z.object({branchId:id,variantId:id,onHand:qty,reserved:qty,damaged:qty,reorder:qty,cost:amount})),
    movements:list(z.object({id,branchId:id,variantId:id,type:z.enum(movementTypes),quantity:signed,reference:name,previous:qty,balance:qty,reservedBefore:qty,reservedAfter:qty,damagedBefore:qty,damagedAfter:qty,reason:text,at:time,actor:id})),
    audit:list(z.object({id,action:name,entity:name,reference:name,at:time,actor:id,before:z.unknown().optional(),after:z.unknown().optional()})),
    held:list(draft),onlineBranchId:id,taxBps:qty.max(10000),
    shifts:list(z.object({id,registerId:id,branchId:id,cashierId:id,openedAt:time,opening:amount,movements:list(z.object({id,type:z.enum(['Deposit','Withdrawal']),amount:amount.min(1),reason:name,at:time})),closedAt:time.optional(),closing:amount.optional(),expected:amount.optional()})),
    suppliers:list(z.object({id,name,contact:name,email:z.email(),phone:text,notes:text,leadDays:qty.max(365),active:boolean,products:list(z.object({variantId:id,cost:amount}))})),
    purchases:list(z.object({id,supplierId:id,branchId:id,status:z.enum(purchaseStatuses),createdAt:time,expected:date,discount:amount,expenses:amount,lines:list(z.object({variantId:id,ordered:qty.min(1),received:qty,cost:amount})).min(1),receipts:list(z.object({id,at:time,actor:id,lines:list(z.object({variantId:id,quantity:qty.min(1),unitCost:amount}))}))})),
    transfers:list(z.object({id,from:id,to:id,status:z.enum(transferStatuses),lines:list(z.object({variantId:id,quantity:qty.min(1),cost:amount})).min(1),createdAt:time,note:text})),
    returns:list(z.object({id,orderId:id,branchId:id,shiftId:id.optional(),reason:name,at:time,actor:id,items:list(z.object({variantId:id,quantity:qty.min(1),condition:z.enum(['Sellable','Damaged']),restock:boolean,amount,tax:amount,costRecovered:amount})).min(1),refunds:list(tender),total:amount})),
    loyalty:list(z.object({customerId:id,points:qty,notes:text,segment:name,tier:z.enum(['Member','Plus','Elite'])})),
    loyaltyEvents:list(z.object({id,customerId:id,delta:signed,reference:id,reason:name,at:time})),
    counts:list(z.object({id,branchId:id,variantId:id,type:z.enum(['Cycle','Physical']),expected:qty,counted:qty,reference:name,at:time,actor:id})),
  }),
});
const envelope=z.object({kind:z.literal('nexora-retail-backup'),version:z.literal(2),exportedAt:time,data:schema});
const unique=(values:string[])=>new Set(values).size===values.length;

export function createBackup(data:RetailSnapshot){return JSON.stringify({kind:'nexora-retail-backup',version:2,exportedAt:new Date().toISOString(),data},null,2)}
export function validateBackup(raw:string):RetailSnapshot{
  check(raw.length<=24*1024*1024,'Backup exceeds the 24 MB demo import limit.');
  let payload:unknown;
  try{payload=JSON.parse(raw)}catch{throw new Error('The file is not valid JSON.')}
  const result=envelope.safeParse(payload);
  if(!result.success){const issue=result.error.issues[0];throw new Error('Invalid or unsupported backup at '+issue.path.join('.')+'.')}
  const data:RetailSnapshot=result.data.data;
  const r=data.retail;
  const branchIds=new Set(r.branches.map(b=>b.id));
  const categories=new Set(data.categories.map(c=>c.id));
  const customers=new Set([...data.customers.map(c=>c.id),walkInId]);
  const suppliers=new Set(r.suppliers.map(s=>s.id));
  const employees=new Set(r.employees.map(e=>e.id));
  const variantOwners=new Map(data.products.flatMap(p=>p.variants.map(v=>[v.id,p.id] as const)));
  const variants=data.products.flatMap(p=>p.variants);
  for(const collection of [data.products,data.categories,data.customers,data.orders,data.addresses,data.promotions,r.branches,r.employees,r.registers,r.movements,r.shifts,r.held,r.suppliers,r.purchases,r.transfers,r.returns,r.audit,r.counts,r.loyaltyEvents,variants])check(unique(collection.map(row=>row.id)),'Backup contains duplicate identifiers.');
  check(unique(data.products.map(p=>p.slug))&&unique(data.products.map(p=>p.sku))&&unique(variants.map(v=>v.sku!))&&unique(variants.map(v=>v.barcode!))&&unique(data.orders.map(o=>o.reference)),'Backup contains duplicate catalog or sale references.');
  check(data.customers.some(c=>c.id===demoCustomerId)&&r.branches.some(b=>b.id===r.onlineBranchId&&b.active),'Backup is missing the demo profile or online location.');
  const productIds=new Set(data.products.map(p=>p.id));
  check(data.products.every(p=>categories.has(p.categoryId)&&(p.salePrice===undefined||p.salePrice<p.price))&&[...data.wishlist,...data.compare,...data.recent].every(id=>productIds.has(id)),'Backup contains invalid catalog references.');
  const registerIds=new Set(r.registers.map(row=>row.id));
  const shifts=new Set(r.shifts.map(row=>row.id));
  check(r.employees.every(e=>branchIds.has(e.branchId))&&r.registers.every(row=>branchIds.has(row.branchId))&&r.shifts.every(s=>registerIds.has(s.registerId)&&employees.has(s.cashierId)&&branchIds.has(s.branchId)),'Backup contains invalid register or employee references.');
  check(r.suppliers.every(s=>unique(s.products.map(p=>p.variantId))&&s.products.every(p=>variantOwners.has(p.variantId)))&&r.purchases.every(p=>branchIds.has(p.branchId)&&suppliers.has(p.supplierId)&&unique(p.lines.map(l=>l.variantId))&&p.lines.every(l=>variantOwners.has(l.variantId)&&l.received<=l.ordered&&p.receipts.flatMap(row=>row.lines).filter(row=>row.variantId===l.variantId).reduce((sum,row)=>sum+row.quantity,0)===l.received)),'Backup contains inconsistent purchases.');
  check(r.transfers.every(t=>t.from!==t.to&&branchIds.has(t.from)&&branchIds.has(t.to)&&unique(t.lines.map(l=>l.variantId))&&t.lines.every(l=>variantOwners.has(l.variantId))),'Backup contains inconsistent transfers.');
  const resolves=(line:{variantId:string;productId:string})=>variantOwners.get(line.variantId)===line.productId;
  const holds=new Map<string,number>();
  check(data.cart.every(resolves)&&unique(data.cart.map(l=>l.variantId))&&r.held.every(h=>customers.has(h.customerId)&&branchIds.has(h.branchId)&&h.lines.every(resolves)),'Backup contains invalid shopping lines.');
  for(const order of data.orders){
    const sales=order.sales!;
    check(customers.has(order.customerId)&&branchIds.has(sales.branchId)&&(!sales.shiftId||shifts.has(sales.shiftId))&&order.items.every(resolves)&&unique(order.items.map(i=>i.variantId)),'Backup contains invalid transaction links.');
    const totals=order.totals;
    check(totals.subtotal===order.items.reduce((n,l)=>n+l.unit*l.quantity,0)&&totals.total===totals.subtotal-totals.discount+totals.shipping,'Backup contains invalid order totals.');
    for(const item of order.items)if(sales.fulfillment==='Reserved'){
      const key=sales.branchId+item.variantId;holds.set(key,(holds.get(key)??0)+item.quantity);
    }
    const returns=r.returns.filter(row=>row.orderId===order.id);
    check(order.items.every(line=>returns.flatMap(row=>row.items).filter(i=>i.variantId===line.variantId).reduce((n,i)=>n+i.quantity,0)<=line.quantity),'Backup contains excessive returned units.');
    check(returns.every(row=>row.branchId===sales.branchId&&row.items.every(item=>order.items.some(line=>line.variantId===item.variantId))&&row.total===row.items.reduce((n,i)=>n+i.amount,0)&&row.total===row.refunds.reduce((n,p)=>n+p.amount,0)),'Backup contains invalid return amounts.');
  }
  check(r.returns.every(row=>data.orders.some(o=>o.id===row.orderId)),'Backup contains orphaned returns.');
  const latest=new Map<string,{onHand:number;reserved:number;damaged:number}>();
  for(const m of r.movements){
    const key=m.branchId+m.variantId, before=latest.get(key)??{onHand:0,reserved:0,damaged:0};
    check(branchIds.has(m.branchId)&&variantOwners.has(m.variantId)&&before.onHand===m.previous&&before.reserved===m.reservedBefore&&before.damaged===m.damagedBefore&&m.reservedAfter<=m.balance,'Backup contains a broken inventory movement chain.');
    latest.set(key,{onHand:m.balance,reserved:m.reservedAfter,damaged:m.damagedAfter});
  }
  check(r.balances.length===branchIds.size*variantOwners.size&&unique(r.balances.map(b=>b.branchId+b.variantId)),'Backup omits or duplicates a branch variant balance.');
  for(const balance of r.balances){
    const key=balance.branchId+balance.variantId, replay=latest.get(key)??{onHand:0,reserved:0,damaged:0};
    check(branchIds.has(balance.branchId)&&variantOwners.has(balance.variantId)&&balance.reserved===replay.reserved&&balance.onHand===replay.onHand&&balance.damaged===replay.damaged&&balance.reserved===(holds.get(key)??0),'Backup stock does not reconcile with the ledger and order reservations.');
  }
  return projectStock(data);
}
