import {describe,expect,it} from 'vitest';
import {categories,products,seed} from '../../src/data/catalog';
import {money,priceOf,quote,resolveCart,searchProducts,stockOf} from '../../src/domain/commerce';
import {addressSchema,productSchema} from '../../src/domain/validation';
import {placeOrder,useStore} from '../../src/state/store';
describe('catalog',()=>{
 it('provides 84 unique valid products across 14 categories',()=>{
   expect(products).toHaveLength(84);expect(categories).toHaveLength(14);
   for(const key of ['id','slug','sku'] as const)expect(new Set(products.map(p=>p[key])).size).toBe(84);
   expect(products.every(p=>p.images.length&&p.variants.length&&p.reviews.length&&p.variants.every(v=>v.inventory>=0))).toBe(true);
 });
 it('matches every search token and formats PHP minor units',()=>{
   expect(searchProducts(products,'auralis studio').map(p=>p.slug)).toEqual(['auralis-studio-anc','auralis-studio-air','auralis-pods-studio']);
   expect(searchProducts(products,'no such device')).toHaveLength(0);
   expect(money(119900)).toContain('1,199.00');
 });
});
describe('cart and orders',()=>{
 const d=seed(), p=products[0], v=p.variants[0];
 const line={productId:p.id,variantId:v.id,quantity:2};
 it('quotes discounts, thresholds and express fees in integer centavos',()=>{
   const items=resolveCart([line],products);
   const standard=quote(items,d.promotions,d.settings,' upgrade10 ');
   expect(standard.totals).toEqual({subtotal:priceOf(p)*2,discount:Math.round(priceOf(p)*.2),shipping:0,total:priceOf(p)*2-Math.round(priceOf(p)*.2)});
   expect(quote(items,d.promotions,d.settings,'BAD','express').totals.shipping).toBe(24900);
   expect(quote([{...items[0],unit:30000}],d.promotions,d.settings,'UPGRADE10').totals).toEqual({subtotal:60000,discount:0,shipping:12900,total:72900});
   expect(quote([],d.promotions,d.settings,'UPGRADE10').totals.total).toBe(0);
 });
 it('rejects overselling and reserves online stock in a single update',async()=>{
   await useStore.getState().reset();
   expect(await useStore.getState().add({...line,quantity:v.inventory+1})).toBe(false);
   expect(await useStore.getState().add(line)).toBe(true);
   const ref=await placeOrder('express','demo-wallet');
   const after=useStore.getState().data;
   expect(after.orders[0].reference).toBe(ref);
   expect(after.cart).toEqual([]);
   expect(stockOf(after.products[0])).toBe(stockOf(p)-2);
   expect(after.orders[0].sales?.fulfillment).toBe('Reserved');
   await expect(placeOrder('express','demo-wallet')).rejects.toThrow();
 });
 it('validates checkout postal codes and rejects inverted sale prices',()=>{
   expect(addressSchema.safeParse({street:'Sample Street',city:'Quezon City',region:'NCR',postal:'22'}).success).toBe(false);
   expect(productSchema.safeParse({name:p.name,brand:p.brand,categoryId:p.categoryId,description:p.description,price:100,sale:200,stock:1,warranty:'Sample',featured:false}).success).toBe(false);
 });
});
