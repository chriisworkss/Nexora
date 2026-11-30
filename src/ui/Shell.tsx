import {Component,useEffect,useState,type ReactNode,type FormEvent} from 'react';
import {Link,NavLink,Outlet,useLocation,useNavigate} from 'react-router-dom';
import {ArrowRight,ChevronDown,GitCompareArrows,Heart,Menu,Moon,Search,ShoppingBag,Sun,UserRound,X} from 'lucide-react';
import {useStore} from '../state/store';
import {searchProducts} from '../domain/commerce';
import {storageUnavailable} from '../services/storage';
import {retailStorageUnavailable} from '../retail/repository';

export function Brand(){return <Link to="/" className="brand" aria-label="NEXORA home"><img src="/mark.svg" width="32" height="32" alt=""/><span>NEXORA<span className="brand-dot">.</span></span></Link>}

export function useMetadata(title:string,description='Explore NEXORA, a Philippine electronics store demonstration.',image='/media/hero.webp'){
  useEffect(()=>{
    document.title=title==='NEXORA'?'NEXORA | Upgrade Your Everyday':title+' | NEXORA';
    for(const [selector,value] of [['meta[name=description]',description],['meta[property="og:title"]',document.title],['meta[property="og:description"]',description],['meta[property="og:image"]',new URL(image,window.location.origin).href]]){
      document.querySelector(selector)?.setAttribute('content',value);
    }
  },[title,description,image]);
}

function SearchBox(){
  const products=useStore(s=>s.data.products);
  const [query,setQuery]=useState('');
  const [open,setOpen]=useState(false);
  const go=useNavigate();
  const suggestions=query.trim()?searchProducts(products,query).slice(0,5):[];
  function submit(e:FormEvent){e.preventDefault();setOpen(false);go('/shop?q='+encodeURIComponent(query.trim()))}
  return <form role="search" className="searchbox" onSubmit={submit} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setOpen(false)}} onKeyDown={e=>{if(e.key==='Escape')setOpen(false)}}>
    <button aria-label="Submit search"><Search size={18}/></button>
    <input type="search" aria-label="Search products" placeholder="Search products, brands and more…" value={query} onFocus={()=>setOpen(true)} onChange={e=>{setQuery(e.target.value);setOpen(true)}}/>
    {open&&query.trim()&&<div className="suggestions">
      {suggestions.map(p=><Link key={p.id} to={'/product/'+p.slug} onClick={()=>setOpen(false)}><img alt="" width="36" height="36" src={p.images[0]}/><span>{p.name}</span></Link>)}
      {!suggestions.length&&<div className="muted p-3">No matching products</div>}
      <Link to={'/shop?q='+encodeURIComponent(query.trim())} onClick={()=>setOpen(false)}>View search results <ArrowRight size={15}/></Link>
    </div>}
  </form>
}

const footerGroups=[
  ['Shop',['Shop all','/shop'],['New arrivals','/shop?sort=newest'],['Special offers','/shop?offers=1'],['Compare products','/compare']],
  ['Support',['Contact','/contact'],['Order tracking','/tracking'],['Shipping','/shipping'],['Returns','/returns'],['Warranty','/warranty'],['FAQs','/faq']],
  ['NEXORA',['About us','/about'],['My account','/account'],['Privacy','/privacy'],['Terms','/terms'],['Retail suite','/admin'],['Point of sale','/pos']],
] as const;

export function Skeleton(){return <main className="container skeleton-page" aria-busy="true" aria-label="Loading page"><div/><div/><div/></main>}
export class ErrorBoundary extends Component<{children:ReactNode},{failed:boolean}>{
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true}}
  render(){return this.state.failed?<main className="container page"><h1>Something went wrong</h1><p>Reload the page to try again.</p><button className="btn" onClick={()=>window.location.reload()}>Reload page</button></main>:this.props.children}
}

export function Shell(){
  const {settings,theme,cart,wishlist,compare,categories}=useStore(s=>s.data);
  const change=useStore(s=>s.change);
  const toast=useStore(s=>s.toast);
  const [dismissed,setDismissed]=useState(0);
  const [menu,setMenu]=useState(false);
  const {pathname}=useLocation();
  useEffect(()=>{document.documentElement.dataset.theme=theme},[theme]);
  useEffect(()=>{window.scrollTo(0,0);setMenu(false)},[pathname]);
  useEffect(()=>{if(!toast.sequence)return;const timer=setTimeout(()=>setDismissed(toast.sequence),3300);return()=>clearTimeout(timer)},[toast.sequence]);
  return <>
    <a className="skip" href="#content">Skip to content</a>
    <div className="announcement"><span>{settings.announcement}</span><Link to="/shipping">Delivery details <ArrowRight size={13}/></Link></div>
    <header className="site-header">
      <div className="container topbar">
        <button className="icon-btn mobile-menu" aria-label={menu?'Close menu':'Open menu'} aria-expanded={menu} onClick={()=>setMenu(!menu)}>{menu?<X/>:<Menu/>}</button>
        <Brand/><SearchBox/>
        <div className="header-actions">
          <button className="icon-btn" aria-label={theme==='dark'?'Use light mode':'Use dark mode'} onClick={()=>change(d=>({...d,theme:d.theme==='dark'?'light':'dark'}))}>{theme==='dark'?<Sun/>:<Moon/>}</button>
          <Link className="icon-btn optional-action" aria-label="Compare products" to="/compare"><GitCompareArrows/>{!!compare.length&&<small>{compare.length}</small>}</Link>
          <Link className="icon-btn optional-action" aria-label="My account" to="/account"><UserRound/></Link>
          <Link className="icon-btn optional-action" aria-label="Wishlist" to="/wishlist"><Heart/>{!!wishlist.length&&<small>{wishlist.length}</small>}</Link>
          <Link className="icon-btn" aria-label="Shopping bag" to="/cart"><ShoppingBag/>{!!cart.length&&<small>{cart.reduce((n,l)=>n+l.quantity,0)}</small>}</Link>
        </div>
      </div>
      <nav className={'nav-row '+(menu?'is-open':'')} aria-label="Main navigation"><div className="container nav-inner">
        <details className="category-menu"><summary><Menu size={17}/> Categories <ChevronDown size={14}/></summary><div className="suggestions">{categories.map(c=><Link key={c.id} to={'/shop?category='+c.slug} onClick={e=>e.currentTarget.closest('details')?.removeAttribute('open')}>{c.name}</Link>)}</div></details>
        <NavLink to="/shop">Shop all</NavLink><Link to="/shop?category=headphones">Audio</Link><Link to="/shop?category=keyboards">Desk setup</Link><Link to="/shop?category=gaming">Gaming</Link><Link className="deals-link" to="/shop?offers=1">Deals</Link>
        <Link className="mobile-only" to="/wishlist">Wishlist</Link><Link className="mobile-only" to="/compare">Compare</Link><Link className="mobile-only" to="/account">My account</Link><Link className="tracking-link" to="/tracking">Track order</Link>
      </div></nav>
    </header>
    {(storageUnavailable()||retailStorageUnavailable())&&<div className="notice" role="status">Browser storage is unavailable. Some changes may be lost when you reload.</div>}
    <main id="content"><Outlet/></main>
    <footer className="footer"><div className="container footer-main"><div><Brand/><p>Upgrade Your Everyday.</p><p className="muted">Premium technology for work, play and everything in between.</p></div>
      {footerGroups.map(([title,...links])=><div key={title}><h2>{title}</h2>{links.map(([label,url])=><Link key={url} to={url}>{label}</Link>)}</div>)}
    </div><div className="container footer-bottom"><span>© {new Date().getFullYear()} NEXORA. Fictional storefront demonstration.</span><span>Philippines · PHP</span></div></footer>
    <div aria-live="polite" className="toast-region">{toast.sequence!==dismissed&&toast.message&&<div className="toast">{toast.message}<button className="icon-btn" aria-label="Dismiss notification" onClick={()=>setDismissed(toast.sequence)}><X size={17}/></button></div>}</div>
  </>
}
