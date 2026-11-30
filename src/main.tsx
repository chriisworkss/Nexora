import React,{lazy,Suspense,useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter,Route,Routes} from 'react-router-dom';
import {Shell,ErrorBoundary,Skeleton} from './ui/Shell';
import {initializeStore,useStore} from './state/store';
import './style.css';
import './retail/style.css';

const Home=lazy(()=>import('./pages/Home'));
const Shop=lazy(()=>import('./pages/Shop'));
const Product=lazy(()=>import('./pages/Product'));
const Cart=lazy(()=>import('./pages/Cart'));
const Checkout=lazy(()=>import('./pages/Checkout'));
const Account=lazy(()=>import('./pages/Account'));
const Collections=lazy(()=>import('./pages/Collections'));
const Information=lazy(()=>import('./pages/Information'));
const Admin=lazy(()=>import('./pages/Admin'));
const POS=lazy(()=>import('./pages/POS'));

function Application(){
  const ready=useStore(s=>s.ready);
  useEffect(()=>{void initializeStore()},[]);
  if(!ready)return <Skeleton/>;
  return <BrowserRouter><Suspense fallback={<Skeleton/>}><Routes>
  <Route element={<Shell/>}>
    <Route index element={<Home/>}/><Route path="shop" element={<Shop/>}/><Route path="product/:slug" element={<Product/>}/>
    <Route path="cart" element={<Cart/>}/><Route path="checkout" element={<Checkout/>}/><Route path="account" element={<Account/>}/>
    <Route path="wishlist" element={<Collections mode="wishlist"/>}/><Route path="compare" element={<Collections mode="compare"/>}/>
    <Route path="tracking/:reference?" element={<Account tracking/>}/>
    {['about','contact','faq','shipping','returns','warranty','privacy','terms'].map(page=><Route key={page} path={page} element={<Information page={page}/>}/>)}
    <Route path="*" element={<Information page="404"/>}/>
  </Route>
  <Route path="admin/*" element={<Admin/>}/>
  <Route path="pos/*" element={<POS/>}/>
</Routes></Suspense></BrowserRouter>;
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><ErrorBoundary><Application/></ErrorBoundary></React.StrictMode>);
