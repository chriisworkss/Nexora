import {useState} from 'react';
import {money} from '../domain/commerce';
import {Field} from '../ui/Commerce';
import {commit,useStore} from '../state/store';
import {closeShift,moveCash,openShift,shiftTotals} from './operations';
import {actorContext} from './seed';
import {useRetailSession} from './session';
import {asMinor,fmtDate,formValues,RetailTable,useCommand} from './ui';

export function Registers(){
  const data=useStore(s=>s.data);
  const {branchId,actorId}=useRetailSession();
  const [selected,setSelected]=useState('');
  const command=useCommand();
  const registers=data.retail.registers.filter(r=>r.branchId===branchId&&r.active);
  const shifts=data.retail.shifts.filter(s=>s.branchId===branchId);
  const active=shifts.find(s=>s.id===selected&&!s.closedAt)??shifts.find(s=>!s.closedAt);
  const employees=data.retail.employees.filter(e=>e.active&&e.branchId===branchId);
  return <section className="retail-stack"><h1>Cash registers</h1>
    <div className="retail-split"><form className="panel form-panel" onSubmit={e=>{const f=formValues(e);void command.run(()=>commit(d=>openShift(d,actorContext(actorId),String(f.register),String(f.cashier),asMinor(f.opening))),'Register opened',s=>setSelected(s.id))}}>
      <h2>Open register</h2><Field label="Register"><select name="register" required><option value="">Choose a register</option>{registers.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>
      <Field label="Cashier"><select name="cashier" required><option value="">Choose a cashier</option>{employees.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select></Field>
      <Field label="Opening cash (PHP)"><input type="number" name="opening" min="0" step=".01" defaultValue="0" required/></Field>
      <button className="btn" disabled={!registers.length||!employees.length||command.pending}>Open register</button>
    </form>
    {active?<div className="panel form-panel"><h2>Active shift</h2><Field label="Review open register"><select value={active.id} onChange={e=>setSelected(e.target.value)}>{shifts.filter(s=>!s.closedAt).map(s=><option key={s.id} value={s.id}>{data.retail.registers.find(r=>r.id===s.registerId)?.name}</option>)}</select></Field>
      <dl className="pos-totals">{Object.entries(shiftTotals(data,active)).map(([label,total])=><div key={label}><dt>{{cashSales:'Cash sales',nonCashSales:'Non-cash sales',deposits:'Deposits',withdrawals:'Withdrawals',refunds:'Cash refunds',expected:'Expected cash'}[label]}</dt><dd>{money(total)}</dd></div>)}</dl>
      <form className="register-form" onSubmit={e=>{const f=formValues(e);void command.run(()=>commit(d=>moveCash(d,actorContext(actorId),active.id,f.type==='Withdrawal'?'Withdrawal':'Deposit',asMinor(f.amount),String(f.reason))),'Cash movement recorded',()=>{const form=document.getElementById('cash-move') as HTMLFormElement;form?.reset()})}} id="cash-move">
        <div className="field-pair"><Field label="Cash movement"><select name="type"><option>Deposit</option><option>Withdrawal</option></select></Field><Field label="Amount (PHP)"><input type="number" min=".01" step=".01" name="amount" required/></Field></div>
        <Field label="Cash movement reason"><input name="reason" required/></Field><button className="btn secondary" disabled={command.pending}>Record movement</button>
      </form>
      <form className="register-form" onSubmit={e=>{const f=formValues(e);void command.run(()=>commit(d=>closeShift(d,actorContext(actorId),active.id,asMinor(f.actual))),'Register closed and reconciled')}}>
        <Field label="Actual closing cash (PHP)"><input type="number" min="0" step=".01" name="actual" required/></Field><button className="btn" disabled={command.pending}>Close register</button>
      </form>
    </div>:<div className="panel form-panel"><h2>Active shift</h2><p>No registers are open at this branch.</p></div>}</div>{command.feedback}
    <h2>Shift history</h2><RetailTable headers={['Register','Cashier','Opened','Closed','Expected','Actual','Discrepancy']} label="Cash register shift history" empty={!shifts.length}>{shifts.map(s=><tr key={s.id}><td>{data.retail.registers.find(r=>r.id===s.registerId)?.name}</td><td>{data.retail.employees.find(e=>e.id===s.cashierId)?.name}</td><td>{fmtDate(s.openedAt)}</td><td>{s.closedAt?fmtDate(s.closedAt):'Open'}</td><td>{money(s.expected??shiftTotals(data,s).expected)}</td><td>{s.closing===undefined?'—':money(s.closing)}</td><td>{s.closing===undefined?'—':money(s.closing-(s.expected??0))}</td></tr>)}</RetailTable>
  </section>;
}
