import {create} from 'zustand';
import {seed} from '../data/catalog';
import type {Id,Line,Method,Payment} from '../domain/models';
import {check,available,inventoryAt} from '../retail/inventory';
import type {RetailSnapshot} from '../retail/models';
import {retailRepository,type Write} from '../retail/repository';
import {confirmOnline} from '../retail/sales';
import {actorContext,upgrade} from '../retail/seed';
import {demoSnapshot} from '../retail/demo';
import {browserStorage} from '../services/storage';

export interface State {
  data:RetailSnapshot;
  ready:boolean;
  change:(update:(data:RetailSnapshot)=>RetailSnapshot)=>Promise<void>;
  reset:()=>Promise<void>;
  notify:(message:string)=>void;
  toast:{message:string;sequence:number};
  add:(line:Line)=>Promise<boolean>;
  toggle:(group:'wishlist'|'compare',id:Id)=>void;
  view:(id:Id)=>void;
}
let initialized:Promise<void>|undefined;
let pending=0;
export function initializeStore(){
  return initialized??=retailRepository.read().then(data=>{
    const theme=browserStorage.getItem('nexora-theme');
    if(theme==='dark'||theme==='light')data={...data,theme};
    useStore.setState({data,ready:true});
    retailRepository.subscribe(next=>{
      if(!pending)useStore.setState({data:{...next,theme:useStore.getState().data.theme}});
    });
  });
}
export async function commit<T>(update:Write<T>):Promise<T>{
  await initializeStore();
  pending++;
  try{
    const previousTheme=useStore.getState().data.theme;
    const {data,result}=await retailRepository.transact(draft=>{
      draft.theme=previousTheme;
      return update(draft);
    });
    useStore.setState({data});
    if(data.theme!==previousTheme)browserStorage.setItem('nexora-theme',data.theme);
    return result;
  }finally{pending--}
}
export const useStore=create<State>()((set,get)=>({
  data:upgrade(seed()),ready:false,toast:{message:'',sequence:0},
  change:async update=>{
    try{await commit(data=>Object.assign(data,update(data)))}catch(e){get().notify('Change could not be saved. '+(e as Error).message)}
  },
  reset:async ()=>{await commit(data=>Object.assign(data,demoSnapshot()));get().notify('Demonstration data reset')},
  notify:message=>set(state=>({toast:{message,sequence:state.toast.sequence+1}})),
  add:async line=>{
    try{
      await commit(data=>{
        const old=data.cart.find(item=>item.variantId===line.variantId);
        const qty=(old?.quantity??0)+line.quantity;
        const product=data.products.find(p=>p.id===line.productId&&p.variants.some(v=>v.id===line.variantId));
        check(Number.isInteger(line.quantity)&&line.quantity>=1&&product&&qty<=available(inventoryAt(data,data.retail.onlineBranchId,line.variantId)),'The selected quantity is unavailable.');
        data.cart=[...data.cart.filter(item=>item.variantId!==line.variantId),{...line,quantity:qty}];
      });
      get().notify('Added to your bag');return true;
    }catch(e){get().notify((e as Error).message);return false}
  },
  toggle:(group,id)=>{void commit(data=>{
    const includes=data[group].includes(id);
    check(group!=='compare'||includes||data.compare.length<4,'Compare up to four products at a time.');
    data[group]=includes?data[group].filter(item=>item!==id):[...data[group],id];
    return includes;
  }).then(includes=>get().notify(includes?'Removed from '+group:'Added to '+group),e=>get().notify(e.message))},
  view:id=>{void get().change(d=>({...d,recent:[id,...d.recent.filter(item=>item!==id)].slice(0,12)}))},
}));
export const placeOrder=(method:Method,payment:Payment,id:Id=crypto.randomUUID())=>commit(data=>confirmOnline(data,actorContext(),id,method,payment));
