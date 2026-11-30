import type {Centavos,Id,Line,Snapshot} from '../domain/models';

export const roles=['Owner','Administrator','Store manager','Cashier','Inventory officer','Purchasing officer'] as const;
export type Role=typeof roles[number];
export const channels=['Online store','Physical POS','Manual order'] as const;
export type Channel=typeof channels[number];
export const lifecycles=['Draft','Pending','Confirmed','Processing','Ready for pickup','Shipped','Delivered','Completed','Cancelled','Returned','Partially returned'] as const;
export type Lifecycle=typeof lifecycles[number];
export const tenders=['Cash','GCash','Maya','Debit card','Credit card','Bank transfer','Demo online wallet','Demo cash on delivery'] as const;
export type Tender=typeof tenders[number];
export const movementTypes=['Opening stock','Purchase receipt','POS sale','Online order reservation','Reservation release','Online order fulfillment','Customer return','Supplier return','Damaged inventory','Stock adjustment','Branch transfer out','Branch transfer in'] as const;
export type MovementType=typeof movementTypes[number];
export interface Branch {id:Id; name:string; address:string; hours:string; kind:'Store'|'Warehouse'; active:boolean}
export interface Employee {id:Id; name:string; branchId:Id; role:Role; active:boolean}
export interface Register {id:Id; branchId:Id; name:string; active:boolean}
export interface Balance {branchId:Id; variantId:Id; onHand:number; reserved:number; damaged:number; reorder:number; cost:Centavos}
export interface Movement {
  id:Id; branchId:Id; variantId:Id; type:MovementType; quantity:number; reference:string;
  previous:number; balance:number; reservedBefore:number; reservedAfter:number; damagedBefore:number; damagedAfter:number;
  reason:string; at:string; actor:Id;
}
export interface Audit {id:Id; action:string; entity:string; reference:string; at:string; actor:Id; before?:unknown; after?:unknown}
export interface TenderLine {method:Tender; amount:Centavos; tendered:Centavos}
export interface SalesMeta {
  channel:Channel; lifecycle:Lifecycle; branchId:Id; cashierId?:Id; shiftId?:Id;
  paymentStatus:'Pending'|'Paid'|'Partially refunded'|'Refunded'|'Voided';
  fulfillment:'Unfulfilled'|'Reserved'|'Fulfilled'|'Cancelled';
  taxes:Centavos; notes:string; payments:TenderLine[]; fingerprint?:string; createdBy:Id;
}
export interface PosLine extends Line {discount:Centavos}
export interface PosDraft {
  id:Id; branchId:Id; customerId:Id; lines:PosLine[]; discount:Centavos; points:number; notes:string; heldAt?:string;
}
export interface CashMovement {id:Id; type:'Deposit'|'Withdrawal'; amount:Centavos; reason:string; at:string}
export interface Shift {id:Id; registerId:Id; branchId:Id; cashierId:Id; openedAt:string; opening:Centavos; movements:CashMovement[]; closedAt?:string; closing?:Centavos; expected?:Centavos}
export interface Supplier {
  id:Id; name:string; contact:string; email:string; phone:string; notes:string; leadDays:number; active:boolean;
  products:{variantId:Id;cost:Centavos}[];
}
export const purchaseStatuses=['Draft','Submitted','Approved','Ordered','Partially received','Received','Cancelled'] as const;
export type PurchaseStatus=typeof purchaseStatuses[number];
export interface PurchaseLine {variantId:Id; ordered:number; received:number; cost:Centavos}
export interface GoodsReceipt {id:Id; at:string; actor:Id; lines:{variantId:Id; quantity:number; unitCost:Centavos}[]}
export interface Purchase {
  id:Id; supplierId:Id; branchId:Id; status:PurchaseStatus; createdAt:string; expected:string;
  discount:Centavos; expenses:Centavos; lines:PurchaseLine[]; receipts:GoodsReceipt[];
}
export const transferStatuses=['Draft','Requested','Approved','In transit','Received','Cancelled'] as const;
export type TransferStatus=typeof transferStatuses[number];
export interface Transfer {
  id:Id; from:Id; to:Id; status:TransferStatus; lines:{variantId:Id;quantity:number;cost:Centavos}[]; createdAt:string; note:string;
}
export interface ReturnItem {variantId:Id; quantity:number; condition:'Sellable'|'Damaged'; restock:boolean; amount:Centavos; tax:Centavos; costRecovered:Centavos}
export interface SaleReturn {id:Id; orderId:Id; branchId:Id; shiftId?:Id; reason:string; at:string; actor:Id; items:ReturnItem[]; refunds:TenderLine[]; total:Centavos}
export interface Loyalty {customerId:Id; points:number; notes:string; segment:string; tier:'Member'|'Plus'|'Elite'}
export interface LoyaltyEvent {id:Id; customerId:Id; delta:number; reference:Id; reason:string; at:string}
export interface Count {id:Id; branchId:Id; variantId:Id; type:'Cycle'|'Physical'; expected:number; counted:number; reference:string; at:string; actor:Id}
export interface Retail {
  branches:Branch[]; employees:Employee[]; registers:Register[]; balances:Balance[]; movements:Movement[];
  shifts:Shift[]; held:PosDraft[]; suppliers:Supplier[]; purchases:Purchase[]; transfers:Transfer[];
  returns:SaleReturn[]; loyalty:Loyalty[]; loyaltyEvents:LoyaltyEvent[]; counts:Count[]; audit:Audit[];
  onlineBranchId:Id; taxBps:number;
}
export type RetailSnapshot=Snapshot & {retail:Retail};
export interface CommandContext {actor:Id; at:string}
