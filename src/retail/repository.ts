import Dexie,{liveQuery,type Table} from 'dexie';
import type {Snapshot} from '../domain/models';
import {browserStorage} from '../services/storage';
import {projectStock} from './inventory';
import type {RetailSnapshot} from './models';
import {upgrade} from './seed';
import {demoSnapshot} from './demo';

export type Write<T>=(draft:RetailSnapshot)=>T;
export interface RetailRepository {
  read():Promise<RetailSnapshot>;
  transact<T>(update:Write<T>):Promise<{data:RetailSnapshot;result:T}>;
  subscribe(next:(value:RetailSnapshot)=>void):()=>void;
}
interface Record {id:'store';format:2;data:RetailSnapshot}
const db=typeof indexedDB==='undefined'?undefined:new Dexie('nexora-retail-suite');
db?.version(1).stores({snapshots:'id'});
const table=db?.table<Record,'store'>('snapshots') as Table<Record,'store'>|undefined;
let memory:RetailSnapshot|undefined;
let unavailable=false;
export const retailStorageUnavailable=()=>unavailable;
function startingData(){
  const raw=browserStorage.getItem('nexora-commerce-v1');
  if(typeof raw==='string'){
    try{
      const value=JSON.parse(raw) as {version?:number;state?:{data?:Snapshot}};
      const old=value.state?.data;
      if(value.version===1&&old&&Array.isArray(old.products)&&Array.isArray(old.orders)&&Array.isArray(old.customers))return upgrade(old);
    }catch{ /* Keep the original storage untouched for manual recovery. */ }
  }
  return demoSnapshot();
}
function run<T>(data:RetailSnapshot,update:Write<T>){
  const draft=structuredClone(data);
  const result=update(draft);
  return {data:projectStock(draft),result};
}
export const retailRepository:RetailRepository={
  async read(){
    if(db&&table){
      try{
        return await db.transaction('rw',table,async()=>{
          const row=await table.get('store');
          if(row)return row.data;
          const data=startingData();
          await table.put({id:'store',format:2,data});return data;
        });
      }catch{unavailable=true}
    }
    memory??=startingData();return memory;
  },
  async transact(update){
    if(db&&table&&!unavailable)return db.transaction('rw',table,async()=>{
      const latest=await table.get('store');
      const transaction=run(latest?.data??startingData(),update);
      await table.put({id:'store',format:2,data:transaction.data});
      return transaction;
    });
    memory??=startingData();
    const transaction=run(memory,update);
    memory=transaction.data;return transaction;
  },
  subscribe(next){
    if(!db||!table||unavailable)return ()=>{};
    const subscription=liveQuery(()=>table.get('store')).subscribe({
      next:row=>{if(row)next(row.data)},
      error:()=>{ /* The initiating transaction still reports write errors. */ },
    });
    return ()=>subscription.unsubscribe();
  }
};
