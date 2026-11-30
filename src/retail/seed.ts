import {demoCustomerId,seedId} from '../data/catalog';
import type {Snapshot} from '../domain/models';
import type {RetailSnapshot, SalesMeta, Supplier} from './models';
import {projectStock,variantBarcode,variantSku} from './inventory';

export const mainBranch=seedId(10,0);
export const walkInId=seedId(5,0);
export const ownerId=seedId(11,0);
export const seedAt='2026-08-01T00:00:00.000Z';
export const actorContext=(actor=ownerId,at=new Date().toISOString())=>({actor,at});

export function upgrade(snapshot:Snapshot):RetailSnapshot {
  const branches=[
    {id:mainBranch,name:'NEXORA Main Store',address:'12 Sample Avenue, City of San Fernando, Pampanga',hours:'Daily 10 am–8 pm',kind:'Store',active:true},
    {id:seedId(10,1),name:'NEXORA San Fernando',address:'45 Demo Retail Park, City of San Fernando, Pampanga',hours:'Daily 10 am–7 pm',kind:'Store',active:true},
    {id:seedId(10,2),name:'NEXORA Angeles',address:'18 Fictional Drive, Angeles City, Pampanga',hours:'Daily 11 am–8 pm',kind:'Store',active:true},
    {id:seedId(10,3),name:'NEXORA Central Warehouse',address:'7 Sample Logistics Road, Pampanga',hours:'Monday–Saturday 8 am–5 pm',kind:'Warehouse',active:true},
  ] as const;
  const data:RetailSnapshot={...structuredClone(snapshot),retail:{
    branches:branches.map(branch=>({...branch})),employees:[
      {id:ownerId,name:'Alex Reyes (demo)',branchId:mainBranch,role:'Owner',active:true},
      {id:seedId(11,1),name:'Mika Santos (demo)',branchId:mainBranch,role:'Cashier',active:true},
      {id:seedId(11,2),name:'Jules Cruz (demo)',branchId:branches[1].id,role:'Store manager',active:true},
      {id:seedId(11,3),name:'Riley Tan (demo)',branchId:branches[2].id,role:'Cashier',active:true},
      {id:seedId(11,4),name:'Sam Lim (demo)',branchId:branches[3].id,role:'Inventory officer',active:true},
      {id:seedId(11,5),name:'Dani Flores (demo)',branchId:branches[3].id,role:'Purchasing officer',active:true},
    ],registers:branches.filter(b=>b.kind==='Store').map((b,i)=>({id:seedId(12,i),branchId:b.id,name:'Register '+String(i+1),active:true})),
    balances:[],movements:[],shifts:[],held:[],suppliers:[],purchases:[],transfers:[],returns:[],loyalty:[],loyaltyEvents:[],counts:[],audit:[],onlineBranchId:mainBranch,taxBps:1200,
  }};
  const suppliers:Supplier[]=['Northline Tech Supply','Pampanga Digital Wholesale','Circuitline Distribution'].map((name,i)=>({
    id:seedId(13,i),name,contact:['Robin Demo','Casey Sample','Lee Example'][i],email:'orders'+(i+1)+'@example.com',phone:'Sample desk '+(i+1),leadDays:3+i*2,notes:'Fictional supplier for demonstration purchases.',active:true,products:[]
  }));
  let counter=0;
  for(const [pIndex,p] of data.products.entries()){
    const supplier=suppliers[pIndex%suppliers.length];
    for(const [vIndex,v] of p.variants.entries()){
      v.sku=variantSku(p,v,vIndex);v.barcode=variantBarcode(v);
      const cost=Math.round(p.price*.62);
      supplier.products.push({variantId:v.id,cost});
      for(const [bIndex,b] of branches.entries()){
        const onHand=bIndex===0?v.inventory:v.inventory?Math.floor(v.inventory*(bIndex===3?1.66:.35+bIndex*.1)):0;
        data.retail.balances.push({branchId:b.id,variantId:v.id,onHand,reserved:0,damaged:0,reorder:4,cost});
        if(onHand)data.retail.movements.push({id:seedId(14,counter++),branchId:b.id,variantId:v.id,type:'Opening stock',quantity:onHand,reference:'OPENING',previous:0,balance:onHand,reservedBefore:0,reservedAfter:0,damagedBefore:0,damagedAfter:0,reason:'Opening balance carried into the retail demonstration',at:seedAt,actor:ownerId});
      }
    }
  }
  data.retail.suppliers=suppliers;
  data.retail.loyalty=data.customers.map(c=>({customerId:c.id,points:c.id===demoCustomerId?250:0,notes:'',segment:'Retail',tier:'Member'}));
  data.orders=data.orders.map(o=>{
    const method=o.payment==='demo-wallet'?'Demo online wallet':'Demo cash on delivery';
    const sales:SalesMeta={channel:'Online store',lifecycle:o.status==='Delivered'?'Delivered':o.status==='In transit'?'Shipped':o.status==='Packed'?'Processing':'Confirmed',
      branchId:mainBranch,fulfillment:'Fulfilled',paymentStatus:'Paid',taxes:0,notes:'Migrated order. Stock was settled in the original storefront.',createdBy:ownerId,payments:[{method,amount:o.totals.total,tendered:o.totals.total}]};
    return {...o,sales:o.sales??sales,items:o.items.map(line=>({...line,cost:line.cost??data.retail.balances.find(b=>b.variantId===line.variantId)?.cost??0,discount:line.discount??0,tax:line.tax??0}))};
  });
  return projectStock(data);
}
