import {useState} from 'react';
import {Area,AreaChart,Bar,BarChart,CartesianGrid,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import {Printer} from 'lucide-react';
import {money} from '../domain/commerce';
import {useStore} from '../state/store';
import {Field} from '../ui/Commerce';
import {analytics,localDay,type SalesFilters} from './analysis';
import {channels,tenders,type RetailSnapshot} from './models';
import {available} from './inventory';
import {purchaseTotal,shiftTotals} from './operations';
import {referenceOf} from './sales';
import {displayVariant,RetailTable,saveFile} from './ui';
import {csv} from './export';

const initial:SalesFilters={branch:'',category:'',channel:'',cashier:'',payment:'',from:'',to:'',period:'Day'};
const labelOf=(entries:{id:string;name:string}[],key:string)=>entries.find(e=>e.id===key)?.name??key;
function graphTip(value:unknown){return typeof value==='number'?money(value):String(value)}
export function SalesAnalytics({compact=false}:{compact?:boolean}){
  const data=useStore(s=>s.data);
  const [filters,setFilters]=useState(initial);
  const stats=analytics(data,filters);
  const update=(key:keyof SalesFilters,value:string)=>setFilters({...filters,[key]:value});
  const opts=(items:{id:string;name:string}[])=>items.map(item=><option key={item.id} value={item.id}>{item.name}</option>);
  const metrics=[
    ['Total net revenue',money(stats.revenue)],['Gross merchandise sales',money(stats.gross)],['Net sales',money(stats.net)],
    ['Cost of goods sold',money(stats.cost)],['Gross profit',money(stats.profit)],['Gross profit margin',stats.margin.toFixed(1)+'%'],
    ['Completed transactions',stats.count],['Average transaction value',money(stats.average)],['Net units sold',stats.units],
    ['Refund totals',money(stats.refund)],['Inventory valuation',money(stats.inventory)],['Low-stock variants',stats.low],
    ['Out-of-stock variants',stats.out],['Discounts',money(stats.discounts)],['Included demo tax',money(stats.tax)],
  ];
  return <section className="retail-stack">
    {!compact&&<div className="panel form-panel"><h2>Sales filters</h2><div className="retail-filter-grid full">
      <Field label="From date"><input type="date" value={filters.from} onChange={e=>update('from',e.target.value)}/></Field><Field label="To date"><input type="date" value={filters.to} onChange={e=>update('to',e.target.value)}/></Field>
      <Field label="Sales branch"><select value={filters.branch} onChange={e=>update('branch',e.target.value)}><option value="">All branches</option>{opts(data.retail.branches)}</select></Field>
      <Field label="Channel"><select value={filters.channel} onChange={e=>update('channel',e.target.value)}><option value="">All channels</option>{channels.map(c=><option key={c}>{c}</option>)}</select></Field>
      <Field label="Product category"><select value={filters.category} onChange={e=>update('category',e.target.value)}><option value="">All categories</option>{opts(data.categories)}</select></Field>
      <Field label="Payment method"><select value={filters.payment} onChange={e=>update('payment',e.target.value)}><option value="">All methods</option>{tenders.map(t=> <option key={t}>{t}</option>)}</select></Field>
      <Field label="Cashier"><select value={filters.cashier} onChange={e=>update('cashier',e.target.value)}><option value="">All cashiers</option>{opts(data.retail.employees)}</select></Field>
      <Field label="Trend interval"><select value={filters.period} onChange={e=>update('period',e.target.value)}>{['Day','Week','Month','Year'].map(p=><option key={p}>{p}</option>)}</select></Field>
    </div><button className="btn secondary" onClick={()=>setFilters(initial)}>Clear sales filters</button></div>}
    <div className="metric-grid">{metrics.slice(0,compact?4:metrics.length).map(([label,value])=><article className="panel" key={label}><p>{label}</p><strong>{value}</strong></article>)}</div>
    <section className="panel form-panel chart-panel"><h2>Net sales trend</h2>{stats.trend.length?<div className="chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={stats.trend} accessibilityLayer><CartesianGrid stroke="var(--line)" vertical={false}/><XAxis dataKey="name" tick={{fill:'var(--muted)',fontSize:12}} minTickGap={25}/><YAxis tickFormatter={n=>Math.round(n/100).toLocaleString()} tick={{fill:'var(--muted)',fontSize:12}}/><Tooltip formatter={graphTip} contentStyle={{background:'var(--surface)',color:'var(--ink)'}}/><Area dataKey="value" name="Net merchandise sales" type="monotone" stroke="var(--blue)" fill="var(--blue)" fillOpacity={.13} isAnimationActive={false}/></AreaChart></ResponsiveContainer></div>:<p>No completed sales for these filters.</p>}</section>
    {!compact&&<><div className="retail-split"><ChannelChart rows={stats.channels}/><section className="panel form-panel"><h2>Branch performance</h2><MetricsList list={stats.branches} names={data.retail.branches}/></section>
      <section className="panel form-panel"><h2>Sales by category</h2><MetricsList list={stats.categories} names={data.categories}/></section><section className="panel form-panel"><h2>Sales by payment method</h2><MetricsList list={stats.methods}/></section>
      <section className="panel form-panel"><h2>Best-selling products</h2><MetricsList list={stats.best} units/></section><section className="panel form-panel"><h2>Slow-moving products</h2><MetricsList list={stats.slow} units/></section>
    </div><p className="muted">Net sales exclude delivery and included demo tax. Total net revenue includes delivery unless a category is selected. Gross profit subtracts merchandise cost. Payment filters select sales containing the chosen tender.</p></>}
  </section>;
}
function ChannelChart({rows}:{rows:{name:string;value:number}[]}){
  return <section className="panel form-panel chart-panel"><h2>Online and POS revenue</h2>{rows.length?<><div className="chart compact-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={rows} accessibilityLayer><XAxis dataKey="name" tick={{fill:'var(--muted)',fontSize:12}}/><Tooltip formatter={graphTip} contentStyle={{background:'var(--surface)',color:'var(--ink)'}}/><Bar name="Net sales" dataKey="value" fill="var(--blue)" radius={[4,4,0,0]} isAnimationActive={false}/></BarChart></ResponsiveContainer></div><MetricsList list={rows}/></>:<p>No matching sales channels.</p>}</section>;
}
function MetricsList({list,names=[],units=false}:{list:{name:string;value:number}[];names?:{id:string;name:string}[];units?:boolean}){
  return list.length?<dl className="pos-totals">{list.map(row=><div key={row.name}><dt>{labelOf(names,row.name)||'Other'}</dt><dd>{units?row.value+' units':money(row.value)}</dd></div>)}</dl>:<p>No records match these sales filters.</p>;
}
const reports=['Daily sales','Monthly sales','Inventory','Inventory movements','Stock valuation','Purchases','Suppliers','Customers','Cashier performance','Branch performance','Returns and refunds','Payment methods','Cash register reconciliation'] as const;
type Report=typeof reports[number];
type Cell=string|number;
interface Listing {headers:string[];rows:{values:Cell[];date?:string}[];monetary?:number[]}
function reportData(data:RetailSnapshot,report:Report,from:string,to:string,branch:string):Listing{
  const branchName=(id:string)=>labelOf(data.retail.branches,id);
  const worker=(id:string)=>labelOf(data.retail.employees,id);
  const filter=(id:string)=>!branch||id===branch;
  const stats=(part:Partial<SalesFilters>)=>analytics(data,{...initial,from,to,branch,...part});
  if(report==='Daily sales'||report==='Monthly sales'){
    const r=stats({period:report==='Daily sales'?'Day':'Month'});
    return {headers:['Period','Net sales'],monetary:[1],rows:r.trend.map(value=>({values:[value.name,value.value]}))};
  }
  if(report==='Inventory'||report==='Stock valuation')return {headers:['Branch','Variant','On hand','Available','Reserved','Damaged','Unit cost','Stock value'],monetary:[6,7],
    rows:data.retail.balances.filter(b=>filter(b.branchId)).map(b=>({values:[branchName(b.branchId),displayVariant(data,b.variantId),b.onHand,available(b),b.reserved,b.damaged,b.cost,b.cost*b.onHand]}))};
  if(report==='Inventory movements')return {headers:['Date','Branch','Variant','Movement','Quantity','Before','After','Reference','Actor'],rows:data.retail.movements.filter(m=>filter(m.branchId)).slice().reverse().map(m=>({date:m.at,values:[localDay(m.at),branchName(m.branchId),displayVariant(data,m.variantId),m.type,m.quantity,m.previous,m.balance,m.reference,worker(m.actor)]}))};
  if(report==='Purchases')return {headers:['Purchase','Placed','Supplier','Branch','Status','Units ordered','Units received','Total'],monetary:[7],rows:data.retail.purchases.filter(p=>filter(p.branchId)).map(p=>({date:p.createdAt,values:[referenceOf('PO',p.id),localDay(p.createdAt),labelOf(data.retail.suppliers,p.supplierId),branchName(p.branchId),p.status,p.lines.reduce((n,l)=>n+l.ordered,0),p.lines.reduce((n,l)=>n+l.received,0),purchaseTotal(p)]}))};
  if(report==='Suppliers')return {headers:['Supplier','Status','Lead days','Variants','Open purchases','Received purchases'],rows:data.retail.suppliers.map(s=>{const p=data.retail.purchases.filter(p=>p.supplierId===s.id&&filter(p.branchId)&&inRange(p.createdAt,from,to));return {values:[s.name,s.active?'Active':'Inactive',s.leadDays,s.products.length,p.filter(p=>!['Received','Cancelled'].includes(p.status)).length,p.filter(p=>p.status==='Received').length]}})};
  if(report==='Customers'){
    const rows=data.customers.map(c=>{
      const orders=data.orders.filter(o=>o.customerId===c.id&&o.sales?.fulfillment==='Fulfilled'&&['Paid','Partially refunded','Refunded'].includes(o.sales.paymentStatus)&&filter(o.sales.branchId)&&inRange(o.createdAt,from,to));
      const spend=orders.reduce((n,o)=>n+o.totals.total-data.retail.returns.filter(r=>r.orderId===o.id&&inRange(r.at,from,to)).reduce((n,r)=>n+r.total,0),0);
      return {values:[c.name,orders.length,spend,data.retail.loyalty.find(l=>l.customerId===c.id)?.tier??'Member',data.retail.loyalty.find(l=>l.customerId===c.id)?.points??0]};
    });return {headers:['Customer','Completed orders','Spending','Tier','Points'],rows,monetary:[2]};
  }
  if(report==='Cashier performance')return {headers:['Employee','Assigned branch','Sales','Net revenue','Shifts'],monetary:[3],rows:data.retail.employees.map(e=>{const s=stats({cashier:e.id});return {values:[e.name,branchName(e.branchId),s.count,s.net,data.retail.shifts.filter(s=>s.cashierId===e.id&&filter(s.branchId)&&inRange(s.openedAt,from,to)).length]}})};
  if(report==='Branch performance')return {headers:['Branch','Sales','Net revenue','Gross profit','Inventory value'],monetary:[2,3,4],rows:data.retail.branches.filter(b=>filter(b.id)).map(b=>{const s=stats({branch:b.id});return {values:[b.name,s.count,s.net,s.profit,s.inventory]}})};
  if(report==='Returns and refunds')return {headers:['Return','Date','Order','Branch','Reason','Refund'],monetary:[5],rows:data.retail.returns.filter(r=>filter(r.branchId)).map(r=>({date:r.at,values:[referenceOf('RET',r.id),localDay(r.at),data.orders.find(o=>o.id===r.orderId)?.reference??r.orderId,branchName(r.branchId),r.reason,r.total]}))};
  if(report==='Payment methods')return {headers:['Payment method','Net merchandise attributed'],monetary:[1],rows:stats({}).methods.map(m=>({values:[m.name,m.value]}))};
  return {headers:['Opened','Branch','Register','Cashier','Opening','Cash sales','Non-cash sales','Deposits','Withdrawals','Refunds','Expected','Actual','Discrepancy'],monetary:[4,5,6,7,8,9,10,11,12],rows:data.retail.shifts.filter(s=>filter(s.branchId)).map(s=>{const t=shiftTotals(data,s);return {date:s.openedAt,values:[localDay(s.openedAt),branchName(s.branchId),labelOf(data.retail.registers,s.registerId),worker(s.cashierId),s.opening,t.cashSales,t.nonCashSales,t.deposits,t.withdrawals,t.refunds,s.expected??t.expected,s.closing??'Open',s.closing===undefined?'—':s.closing-(s.expected??t.expected)]}})};
}
function inRange(date:string,from:string,to:string){const day=localDay(date);return (!from||day>=from)&&(!to||day<=to)}
export function Reports(){
  const data=useStore(s=>s.data);
  const [report,setReport]=useState<Report>('Daily sales');
  const [from,setFrom]=useState('');
  const [to,setTo]=useState('');
  const [branch,setBranch]=useState('');
  const [query,setQuery]=useState('');
  const [sort,setSort]=useState({column:0,descending:false});
  const [page,setPage]=useState(0);
  const {headers,rows,monetary=[]}=reportData(data,report,from,to,branch);
  const filtered=rows.filter(r=>(!r.date||inRange(r.date,from,to))&&r.values.join(' ').toLowerCase().includes(query.toLowerCase())).sort((a,b)=>{
    const l=a.values[sort.column],r=b.values[sort.column];
    const value=typeof l==='number'&&typeof r==='number'?l-r:String(l).localeCompare(String(r));
    return sort.descending?-value:value;
  });
  const size=18;
  const max=Math.max(0,Math.ceil(filtered.length/size)-1);
  const current=Math.min(page,max);
  const file='nexora-'+report.toLowerCase().replaceAll(' ','-');
  const display=(value:Cell,index:number)=>monetary.includes(index)&&typeof value==='number'?money(value):value;
  const exportRows=filtered.map(row=>row.values);
  return <div className="retail-stack"><div className="panel form-panel no-print"><h2>Report options</h2><div className="retail-filter-grid full">
    <Field label="Report type"><select value={report} onChange={e=>{setReport(e.target.value as Report);setSort({column:0,descending:false});setPage(0)}}>{reports.map(r=><option key={r}>{r}</option>)}</select></Field>
    <Field label="Report from"><input type="date" value={from} onChange={e=>{setFrom(e.target.value);setPage(0)}}/></Field><Field label="Report to"><input type="date" value={to} onChange={e=>{setTo(e.target.value);setPage(0)}}/></Field>
    <Field label="Report branch"><select value={branch} onChange={e=>{setBranch(e.target.value);setPage(0)}}><option value="">All branches</option>{data.retail.branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
    <Field label="Search report"><input type="search" value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}}/></Field><Field label="Sort column"><select value={sort.column} onChange={e=>setSort({...sort,column:Number(e.target.value)})}>{headers.map((h,i)=><option value={i} key={h}>{h}</option>)}</select></Field>
    <label className="checkline"><input type="checkbox" checked={sort.descending} onChange={e=>setSort({...sort,descending:e.target.checked})}/> Descending</label>
  </div><div className="detail-actions"><button className="btn secondary" onClick={()=>saveFile(file+'.csv',csv([headers,...exportRows.map(row=>row.map((value,index)=>monetary.includes(index)&&typeof value==='number'?value/100:value))]),'text/csv;charset=utf-8')}>Export CSV</button><button className="btn secondary" onClick={()=>saveFile(file+'.json',JSON.stringify({report,currency:'PHP',monetaryUnits:'centavos',headers,rows:exportRows},null,2),'application/json')}>Export report JSON</button><button className="btn secondary" onClick={()=>window.print()}><Printer size={17}/> Print report</button></div>
  </div><article className="print-target"><h2>{report}</h2><p className="muted">{filtered.length} records · Demonstration report</p>
  <div className="no-print"><RetailTable headers={headers} label={report} empty={!filtered.length}>{filtered.slice(current*size,current*size+size).map((r,i)=><tr key={i}>{r.values.map((v,j)=><td key={j}>{display(v,j)}</td>)}</tr>)}</RetailTable></div>
  <div className="only-print"><RetailTable headers={headers} label={report+' printable'} empty={!filtered.length}>{filtered.map((r,i)=><tr key={i}>{r.values.map((v,j)=><td key={j}>{display(v,j)}</td>)}</tr>)}</RetailTable></div></article>
  <div className="retail-pager no-print"><button className="btn secondary" disabled={!current} onClick={()=>setPage(current-1)}>Previous</button><span>Page {current+1} of {max+1}</span><button className="btn secondary" disabled={current>=max} onClick={()=>setPage(current+1)}>Next</button></div></div>;
}
