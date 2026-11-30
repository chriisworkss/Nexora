import type {Id,Product,Variant} from '../domain/models';
import type {Audit,Balance,CommandContext,MovementType,RetailSnapshot} from './models';

export function check(condition:unknown,message:string):asserts condition {
  if(!condition)throw new Error(message);
}
export const integer=(value:number,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
export const inventoryAt=(data:RetailSnapshot,branchId:Id,variantId:Id)=>data.retail.balances.find(b=>b.branchId===branchId&&b.variantId===variantId);
export const available=(balance?:Balance)=>balance?balance.onHand-balance.reserved:0;
export function findVariant(data:RetailSnapshot,variantId:Id){
  for(const product of data.products){const variant=product.variants.find(v=>v.id===variantId);if(variant)return {product,variant}}
  throw new Error('Catalog variant was not found.');
}
export function audit(data:RetailSnapshot,context:CommandContext,action:string,entity:string,reference:string,before?:unknown,after?:unknown){
  const row:Audit={id:crypto.randomUUID(),...context,action,entity,reference,before:before===undefined?undefined:structuredClone(before),after:after===undefined?undefined:structuredClone(after)};
  data.retail.audit.push(row);
}
export function movement(data:RetailSnapshot,context:CommandContext,input:{branchId:Id;variantId:Id;type:MovementType;quantity:number;reference:string;reason:string;stock?:number;reserve?:number;damage?:number;receivedCost?:number}){
  const b=inventoryAt(data,input.branchId,input.variantId);
  check(b,'This variant is unavailable at the selected location.');
  const previous=b.onHand,reservedBefore=b.reserved,damagedBefore=b.damaged;
  const balance=previous+(input.stock??0),reservedAfter=reservedBefore+(input.reserve??0),damagedAfter=damagedBefore+(input.damage??0);
  check(integer(balance,0,1000000000)&&integer(reservedAfter,0,balance)&&integer(damagedAfter,0,1000000000),'Movement exceeds available stock or violates a reservation.');
  if(input.receivedCost!==undefined&&balance>previous){
    check(integer(input.receivedCost,0,99999900),'Invalid inventory unit cost.');
    b.cost=Math.round((previous*b.cost+(balance-previous)*input.receivedCost)/balance);
  }
  Object.assign(b,{onHand:balance,reserved:reservedAfter,damaged:damagedAfter});
  data.retail.movements.push({id:crypto.randomUUID(),...context,branchId:b.branchId,variantId:b.variantId,type:input.type,quantity:input.quantity,reference:input.reference,reason:input.reason,previous,balance,reservedBefore,reservedAfter,damagedBefore,damagedAfter});
}
export function variantSku(product:Product,variant:Variant,index:number){
  return variant.sku??product.sku+'-'+String(index+1).padStart(2,'0');
}
export function variantBarcode(variant:Variant){return variant.barcode??'NX'+variant.id.replace(/-/g,'').toUpperCase()}

export function projectStock(data:RetailSnapshot){
  const balances=new Map(data.retail.balances.filter(b=>b.branchId===data.retail.onlineBranchId).map(b=>[b.variantId,b]));
  data.products=data.products.map(p=>({...p,variants:p.variants.map((v,i)=>({...v,sku:variantSku(p,v,i),barcode:variantBarcode(v),inventory:available(balances.get(v.id))}))}));
  return data;
}
export function addBranchBalances(data:RetailSnapshot,branchId:Id){
  for(const product of data.products){
    for(const variant of product.variants)data.retail.balances.push({branchId,variantId:variant.id,onHand:0,reserved:0,damaged:0,reorder:4,cost:Math.round(product.price*.62)});
  }
}
export function syncCatalog(data:RetailSnapshot,before:Product|undefined,product:Product,ctx:CommandContext,branchId:Id){
  for(const [index,v] of product.variants.entries()){
    const old=before?.variants.find(item=>item.id===v.id);
    v.sku=variantSku(product,v,index);v.barcode=variantBarcode(v);
    if(!old){
      for(const branch of data.retail.branches)data.retail.balances.push({branchId:branch.id,variantId:v.id,onHand:0,reserved:0,damaged:0,reorder:4,cost:Math.round(product.price*.62)});
      if(v.inventory)movement(data,ctx,{branchId,variantId:v.id,type:'Opening stock',quantity:v.inventory,reference:product.sku,reason:'Catalog setup',stock:v.inventory});
    }else if(old.inventory!==v.inventory){
      const b=inventoryAt(data,branchId,v.id);
      check(b,'Variant inventory unavailable.');
      adjust(data,ctx,{branchId,variantId:v.id,delta:v.inventory-available(b),type:'Stock adjustment',reason:'Catalog inventory edit'});
    }
  }
  audit(data,ctx,before?'Product modified':'Product created','Product',product.sku,before,product);
}
export function adjust(data:RetailSnapshot,ctx:CommandContext,input:{branchId:Id;variantId:Id;delta:number;type:'Stock adjustment'|'Damaged inventory'|'Supplier return';reason:string;countType?:'Cycle'|'Physical';reorder?:number}){
  check(integer(input.delta,-100000,100000)&&input.reason.trim().length>=3,'Use a valid quantity and a reason.');
  const b=inventoryAt(data,input.branchId,input.variantId);
  check(b,'Inventory balance was not found.');
  const before={...b};
  const reference='ADJ-'+crypto.randomUUID().slice(0,8).toUpperCase();
  let delta=input.delta;
  if(input.countType){
    check(integer(input.delta,0,100000),'Enter a valid physical count.');
    data.retail.counts.push({id:crypto.randomUUID(),...ctx,branchId:b.branchId,variantId:b.variantId,type:input.countType,expected:b.onHand,counted:input.delta,reference});
    delta=input.delta-b.onHand;
  }
  if(input.reorder!==undefined){check(integer(input.reorder,0,100000),'Use a valid reorder level.');b.reorder=input.reorder}
  if(input.type!=='Stock adjustment')check(delta<0,'Damage and supplier returns require a negative adjustment.');
  if(delta)movement(data,ctx,{branchId:b.branchId,variantId:b.variantId,type:input.type,quantity:delta,reference,reason:input.reason,stock:delta,damage:input.type==='Damaged inventory'?-delta:0});
  audit(data,ctx,input.countType?'Inventory counted':input.type,'Inventory',reference,before,b);
}
