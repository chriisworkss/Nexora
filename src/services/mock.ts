import {demoCustomerId} from '../data/catalog';
import {commit,placeOrder,useStore} from '../state/store';
import type {Id,Snapshot} from '../domain/models';
import {adjust,audit,available,check,inventoryAt,syncCatalog} from '../retail/inventory';
import {transitionOrder} from '../retail/sales';
import {actorContext} from '../retail/seed';
import {useRetailSession} from '../retail/session';
import type {AuthenticationRepository,CartRepository,CategoriesRepository,CustomersRepository,InventoryRepository,OrdersRepository,PaymentsRepository,ProductsRepository,PromotionsRepository,ReviewsRepository,ShippingRepository} from './contracts';

const read=()=>useStore.getState().data;
const change=(update:(data:Snapshot)=>Snapshot)=>useStore.getState().change(data=>({...data,...update(data)}));
const context=()=>actorContext(useRetailSession.getState().actorId);
function upsert<T extends {id:Id}>(items:T[],value:T):T[]{
  return items.some(item=>item.id===value.id)?items.map(item=>item.id===value.id?value:item):[...items,value];
}
export const productRepo:ProductsRepository={list:()=>read().products,save:product=>commit(d=>{
  const updated=structuredClone(product),old=d.products.find(p=>p.id===updated.id);
  check(d.categories.some(c=>c.id===updated.categoryId),'Catalog category no longer exists.');
  syncCatalog(d,old,updated,context(),d.retail.onlineBranchId);
  d.products=upsert(d.products,updated);
})};
export const categoryRepo:CategoriesRepository={list:()=>read().categories,save:category=>commit(d=>{
  check(!d.categories.some(c=>c.id!==category.id&&(c.slug===category.slug||c.name.toLowerCase()===category.name.toLowerCase())),'A category already uses that name.');
  d.categories=upsert(d.categories,category);
})};
export const customerRepo:CustomersRepository={
  list:()=>read().customers,save:customer=>change(d=>({...d,customers:upsert(d.customers,customer)})),
  addresses:()=>read().addresses,saveAddress:address=>change(d=>({...d,addresses:upsert(d.addresses,address)})),
  deleteAddress:id=>change(d=>({...d,addresses:d.addresses.filter(address=>address.id!==id)})),
};
export const authRepo:AuthenticationRepository={demoProfile:()=>read().customers.find(c=>c.id===demoCustomerId)};
export const orderRepo:OrdersRepository={list:()=>read().orders,place:placeOrder,updateStatus:(id,status)=>commit(d=>{
  const next={Confirmed:'Confirmed',Packed:'Processing','In transit':'Shipped',Delivered:'Delivered'} as const;
  transitionOrder(d,context(),id,next[status]);
})};
export const inventoryRepo:InventoryRepository={
  available:(product,variant)=>{
    const data=read();
    return data.products.some(p=>p.id===product&&p.variants.some(v=>v.id===variant))?available(inventoryAt(data,data.retail.onlineBranchId,variant)):0;
  },
  set:(product,variant,quantity)=>commit(d=>{
    const branchId=useRetailSession.getState().branchId;
    const balance=inventoryAt(d,branchId,variant);
    check(balance&&d.products.some(p=>p.id===product&&p.variants.some(v=>v.id===variant))&&Number.isSafeInteger(quantity)&&quantity>=0&&quantity<=100000,'Use a whole stock count from 0 to 100,000.');
    adjust(d,context(),{branchId,variantId:variant,delta:quantity-available(balance),type:'Stock adjustment',reason:'Admin inventory count'});
  }),
};
export const reviewRepo:ReviewsRepository={list:id=>read().products.find(p=>p.id===id)?.reviews??[]};
export const promoRepo:PromotionsRepository={list:()=>read().promotions,save:promotion=>change(d=>({...d,promotions:upsert(d.promotions,promotion)}))};
export const paymentRepo:PaymentsRepository={methods:[{id:'demo-wallet',name:'Simulated digital wallet'},{id:'demo-cod',name:'Simulated cash on delivery'}]};
export const shippingRepo:ShippingRepository={
  methods:[{id:'standard',name:'Standard delivery',estimate:'3–5 business days'},{id:'express',name:'Express delivery',estimate:'1–2 business days'}],
  settings:()=>read().settings,
};
export const cartRepo:CartRepository={list:()=>read().cart,set:line=>commit(d=>{
  const stock=available(inventoryAt(d,d.retail.onlineBranchId,line.variantId));
  if(!Number.isInteger(line.quantity)||line.quantity<0||line.quantity>stock)throw new Error('This quantity is unavailable.');
  const remainder=d.cart.filter(item=>item.variantId!==line.variantId);
  d.cart=line.quantity?[...remainder,line]:remainder;
})};
export const saveStoreSettings=(settings:Snapshot['settings'])=>commit(d=>{
  audit(d,context(),'Store settings changed','Settings','STORE',d.settings,settings);
  d.settings=settings;
});
