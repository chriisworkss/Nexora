import type {Line, Method, OrderLine, Product, Promotion, StoreSettings} from './models';

const pesos = new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'});
export const money = (minor:number) => pesos.format(minor/100);
export const priceOf = (p:Product) => p.salePrice ?? p.price;
export const stockOf = (p:Product) => p.variants.reduce((sum,v)=>sum+v.inventory,0);
export function searchProducts(products: Product[], query: string) {
  const tokens=query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return products.filter(p=>{
    const document=[p.name,p.brand,p.sku,...p.tags].join(' ').toLowerCase();
    return tokens.every(token=>document.includes(token));
  });
}
export function resolveCart(cart:Line[],products:Product[]): OrderLine[] {
  return cart.flatMap(line=>{
    const product=products.find(p=>p.id===line.productId);
    const variant=product?.variants.find(v=>v.id===line.variantId);
    return product&&variant?[{...line,name:product.name,variant:variant.name,unit:priceOf(product)+variant.priceDelta}]:[];
  });
}
export function quote(items:OrderLine[],promotions:Promotion[],settings:StoreSettings,code:string,method:Method='standard'){
  const subtotal=items.reduce((sum,item)=>sum+item.unit*item.quantity,0);
  const promotion=promotions.find(p=>p.enabled&&p.code===code.trim().toUpperCase()&&p.minSubtotal<=subtotal);
  const discount=promotion?Math.round(subtotal*promotion.percent/100):0;
  const shipping=subtotal===0?0:method==='express'?settings.expressFee:subtotal>=settings.freeShipping?0:settings.standardFee;
  return {promotion,totals:{subtotal,discount,shipping,total:subtotal-discount+shipping}};
}
