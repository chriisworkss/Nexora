import type {Address, Category, Customer, Id, Line, Method, Order, Payment, Product, Promotion, Review, Status, StoreSettings} from '../domain/models';

export interface ProductsRepository { list():Product[]; save(product:Product):Promise<void> }
export interface CategoriesRepository { list():Category[]; save(category:Category):void }
export interface CustomersRepository { list():Customer[]; save(customer:Customer):void; addresses():Address[]; saveAddress(address:Address):void; deleteAddress(id:Id):void }
export interface AuthenticationRepository { demoProfile():Customer|undefined }
export interface OrdersRepository { list():Order[]; place(method:Method,payment:Payment,id?:Id):Promise<string>; updateStatus(id:Id,status:Status):Promise<void> }
export interface InventoryRepository { available(product:Id,variant:Id):number; set(product:Id,variant:Id,quantity:number):Promise<void> }
export interface ReviewsRepository { list(product:Id):Review[] }
export interface PromotionsRepository { list():Promotion[]; save(promotion:Promotion):void }
export interface PaymentsRepository { methods:{id:Payment;name:string}[] }
export interface ShippingRepository { methods:{id:Method;name:string;estimate:string}[]; settings():StoreSettings }
export interface CartRepository { list():Line[]; set(line:Line):Promise<void> }
