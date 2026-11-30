import type {RetailSnapshot,Shift} from './models';
export function shiftTotals(data:RetailSnapshot,shift:Shift){
  const payments=data.orders.filter(o=>o.sales?.shiftId===shift.id).flatMap(o=>o.sales!.payments);
  const cashSales=payments.filter(p=>p.method==='Cash').reduce((n,p)=>n+p.amount,0);
  const nonCashSales=payments.filter(p=>p.method!=='Cash').reduce((n,p)=>n+p.amount,0);
  const deposits=shift.movements.filter(m=>m.type==='Deposit').reduce((n,m)=>n+m.amount,0);
  const withdrawals=shift.movements.filter(m=>m.type==='Withdrawal').reduce((n,m)=>n+m.amount,0);
  const refunds=data.retail.returns.filter(r=>r.shiftId===shift.id).flatMap(r=>r.refunds).filter(p=>p.method==='Cash').reduce((n,p)=>n+p.amount,0);
  return {cashSales,nonCashSales,deposits,withdrawals,refunds,expected:shift.opening+cashSales+deposits-withdrawals-refunds};
}
