import type {SalesMeta} from '../retail/models';
export type Id = string;
export type Centavos = number;
export interface Category { id: Id; slug: string; name: string; image: string }
export interface Variant { id: Id; name: string; color: string; inventory: number; priceDelta: Centavos; sku?:string; barcode?:string }
export interface Review { id: Id; author: string; rating: number; body: string }
export interface Product {
  id: Id; sku: string; slug: string; name: string; brand: string; categoryId: Id;
  description: string; price: Centavos; salePrice?: Centavos; images: string[];
  specs: Record<string,string>; variants: Variant[]; rating: number; reviews: Review[];
  tags: string[]; warranty: string; featured: boolean; createdAt: string; popularity: number;
}
export interface Line { productId: Id; variantId: Id; quantity: number }
export interface OrderLine extends Line { name: string; variant: string; unit: Centavos; cost?:Centavos; discount?:Centavos; tax?:Centavos }
export interface Customer { id: Id; name: string; email: string; updates: boolean }
export interface Address { id: Id; label: string; street: string; city: string; region: string; postal: string }
export interface Promotion { id: Id; code: string; percent: number; minSubtotal: Centavos; enabled: boolean }
export interface StoreSettings { freeShipping: Centavos; standardFee: Centavos; expressFee: Centavos; announcement: string }
export type Method = 'standard' | 'express';
export type Payment = 'demo-wallet' | 'demo-cod';
export const statuses = ['Confirmed','Packed','In transit','Delivered'] as const;
export type Status = typeof statuses[number];
export interface Totals { subtotal: Centavos; discount: Centavos; shipping: Centavos; total: Centavos }
export interface Order { id: Id; reference: string; customerId: Id; items: OrderLine[]; totals: Totals; method: Method; payment: Payment; status: Status; createdAt: string; sales?:SalesMeta }
export interface Snapshot {
  products: Product[]; categories: Category[]; customers: Customer[]; addresses: Address[];
  orders: Order[]; promotions: Promotion[]; settings: StoreSettings; cart: Line[];
  wishlist: Id[]; compare: Id[]; recent: Id[]; voucher: string; newsletter: boolean; theme: 'light'|'dark';
}
