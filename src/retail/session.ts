import {create} from 'zustand';
import {createJSONStorage,persist} from 'zustand/middleware';
import {browserStorage} from '../services/storage';
import {mainBranch,ownerId} from './seed';
import type {Role} from './models';
export const useRetailSession=create<{branchId:string;actorId:string;role:Role;collapsed:boolean;select:(selection:Partial<{branchId:string;actorId:string;role:Role;collapsed:boolean}>)=>void}>()(persist(set=>({
  branchId:mainBranch,actorId:ownerId,role:'Owner',collapsed:false,select:set,
}),{name:'nexora-retail-preferences',storage:createJSONStorage(()=>browserStorage)}));
const scopes:Record<Role,string[]>={
  Owner:['*'],Administrator:['*'],
  'Store manager':['overview','products','categories','inventory','orders','customers','sales','reports','employees','branches','registers','promotions','pos','returns','audit-logs','transfers','adjustments','movements'],
  Cashier:['overview','customers','pos','returns','registers','orders'],
  'Inventory officer':['overview','products','categories','inventory','transfers','adjustments','movements','branches','reports'],
  'Purchasing officer':['overview','products','purchases','suppliers','inventory','reports'],
};
export const canAccess=(role:Role,area:string)=>scopes[role].includes('*')||scopes[role].includes(area);
