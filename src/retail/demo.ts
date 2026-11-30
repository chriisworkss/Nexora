import {demoCustomerId,seed,seedId} from '../data/catalog';
import {advancePurchase,advanceTransfer,closeShift,createPurchase,createTransfer,moveCash,openShift,receivePurchase,shiftTotals} from './operations';
import {completeSale,confirmOnline,posQuote,processReturn,transitionOrder} from './sales';
import {actorContext,mainBranch,ownerId,upgrade,walkInId} from './seed';
import {projectStock} from './inventory';
import type {PosDraft} from './models';

export function demoSnapshot(){
  const data=upgrade(seed());
  const branch=data.retail.branches[2].id;
  const cashier=data.retail.employees[3].id;
  const register=data.retail.registers.find(r=>r.branchId===branch)!;
  const ctx=(day:number)=>actorContext(cashier,'2026-08-'+String(day).padStart(2,'0')+'T06:00:00.000Z');
  for(let day=8;day<=26;day+=3){
    const shift=openShift(data,ctx(day),register.id,cashier,100000);
    shift.id=seedId(15,day);
    for(let j=0;j<2;j++){
      const product=data.products[6+(day+j*3)%60];
      const variant=product.variants[0];
      if(variant.inventory===0)continue;
      const draft:PosDraft={id:seedId(16,day*10+j),branchId:branch,customerId:j?demoCustomerId:walkInId,lines:[{productId:product.id,variantId:variant.id,quantity:2,discount:0}],discount:0,points:0,notes:'Sample historical sale'};
      const {totals}=posQuote(data,draft);
      const order=completeSale(data,ctx(day),draft,[{method:j?'GCash':'Cash',amount:totals.total,tendered:totals.total}],shift.id);
      if(day===8&&j===0)processReturn(data,ctx(day),{id:seedId(17,1),orderId:order.id,reason:'Sample open-box return',shiftId:shift.id,items:[{variantId:variant.id,quantity:1,condition:'Sellable',restock:true}]});
    }
    moveCash(data,ctx(day),shift.id,'Deposit',10000,'Sample top-up');shift.movements[0].id=seedId(18,day);
    closeShift(data,ctx(day),shift.id,shiftTotals(data,shift).expected);
  }
  const operations=actorContext(ownerId,'2026-08-27T03:00:00.000Z');
  const web=data.products[6];
  const webOrder=seedId(25,1);
  data.cart=[{productId:web.id,variantId:web.variants[0].id,quantity:1}];
  confirmOnline(data,actorContext(ownerId,'2026-08-20T03:00:00.000Z'),webOrder,'standard','demo-wallet');
  for(const status of ['Processing','Shipped','Delivered','Completed'] as const)transitionOrder(data,actorContext(ownerId,'2026-08-22T03:00:00.000Z'),webOrder,status);
  const supplier=data.retail.suppliers[0];
  const item=supplier.products[5];
  const purchase={id:seedId(19,1),supplierId:supplier.id,branchId:mainBranch,status:'Draft' as const,createdAt:operations.at,expected:'2026-09-03',discount:25000,expenses:10000,lines:[{variantId:item.variantId,ordered:8,received:0,cost:item.cost}],receipts:[]};
  createPurchase(data,operations,purchase);
  for(const status of ['Submitted','Approved','Ordered'] as const)advancePurchase(data,operations,purchase.id,status);
  receivePurchase(data,operations,purchase.id,seedId(20,1),[{variantId:item.variantId,quantity:3}]);
  const transfer={id:seedId(21,1),from:data.retail.branches[3].id,to:branch,status:'Draft' as const,lines:[{variantId:data.products[21].variants[0].id,quantity:2,cost:0}],createdAt:operations.at,note:'Sample display replenishment'};
  createTransfer(data,operations,transfer);
  for(const status of ['Requested','Approved','In transit','Received'] as const)advanceTransfer(data,operations,transfer.id,status);
  for(const [index,move] of data.retail.movements.entries())move.id=seedId(22,index);
  for(const [index,event] of data.retail.audit.entries())event.id=seedId(23,index);
  for(const [index,event] of data.retail.loyaltyEvents.entries())event.id=seedId(24,index);
  return projectStock(data);
}
