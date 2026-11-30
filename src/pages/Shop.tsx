import {useState} from 'react';
import {useSearchParams,Link} from 'react-router-dom';
import {Grid2X2,List,SlidersHorizontal,X} from 'lucide-react';
import {useStore} from '../state/store';
import {priceOf,searchProducts,stockOf} from '../domain/commerce';
import {Empty,Field,ProductGrid} from '../ui/Commerce';
import {useMetadata} from '../ui/Shell';

const sorts=['popular','price-low','price-high','rating','newest'] as const;
const pageSize=12;
export default function Shop(){
  useMetadata('Shop electronics');
  const {products,categories}=useStore(s=>s.data);
  const [params,setParams]=useSearchParams();
  const [list,setList]=useState(false);
  const [showFilters,setShowFilters]=useState(false);
  const get=(key:string)=>params.get(key)??'';
  const q=get('q'), category=get('category'),brand=get('brand'),min=get('min'),max=get('max'),rating=get('rating'),stock=get('stock'),offers=get('offers');
  const sort=sorts.find(s=>s===get('sort'))??'popular';
  function update(key:string,value:string){const next=new URLSearchParams(params);if(value)next.set(key,value);else next.delete(key);if(key!=='page')next.delete('page');setParams(next,{replace:key==='q'});}
  const selectedCategory=categories.find(c=>c.slug===category);
  const brands=[...new Set(products.map(p=>p.brand))].sort();
  const results=searchProducts(products,q).filter(p=>
    (!category||p.categoryId===selectedCategory?.id)&&(!brand||p.brand===brand)&&
    (!min||priceOf(p)>=Number(min)*100)&&(!max||priceOf(p)<=Number(max)*100)&&
    (!rating||p.rating>=Number(rating))&&(!stock||(stock==='in'?stockOf(p)>0:stockOf(p)===0))&&(!offers||p.salePrice!==undefined));
  results.sort((a,b)=>({
    popular:()=>b.popularity-a.popularity,'price-low':()=>priceOf(a)-priceOf(b),'price-high':()=>priceOf(b)-priceOf(a),
    rating:()=>b.rating-a.rating,newest:()=>b.createdAt.localeCompare(a.createdAt)
  })[sort]());
  const pages=Math.max(1,Math.ceil(results.length/pageSize));
  const page=Math.max(1,Math.min(pages,Math.floor(Number(get('page')))||1));
  const active=Object.entries({q,category,brand,min,max,rating,stock,offers}).filter(([,value])=>value);
  const displayValue=(key:string,value:string)=>({q:'“'+value+'”',category:selectedCategory?.name??value,brand:value,min:'From ₱'+value,max:'Up to ₱'+value,rating:value+'+ stars',stock:value==='in'?'In stock':'Sold out',offers:'On sale'})[key];
  return <div className="container page">
    <p className="crumb"><Link to="/">Home</Link> / Shop</p><h1>{selectedCategory?.name??(offers?'Special offers':'Shop electronics')}</h1>
    <p className="muted">Browse audio, gaming gear, workspace essentials and more.</p>
    <div className="shop-layout">
      <button className="btn secondary filters-toggle" onClick={()=>setShowFilters(!showFilters)} aria-expanded={showFilters}><SlidersHorizontal size={17}/> Filters</button>
      <aside className={'filters panel '+(showFilters?'filters-open':'')} aria-label="Product filters"><div className="spread"><h2>Filters</h2><button className="text-link" onClick={()=>setParams({})}>Clear all</button></div>
        <Field label="Search catalog"><input type="search" value={q} onChange={e=>update('q',e.target.value)} placeholder="Product or brand"/></Field>
        <Field label="Category"><select value={category} onChange={e=>update('category',e.target.value)}><option value="">All categories</option>{categories.map(c=><option key={c.id} value={c.slug}>{c.name}</option>)}</select></Field>
        <Field label="Brand"><select value={brand} onChange={e=>update('brand',e.target.value)}><option value="">All brands</option>{brands.map(b=><option key={b}>{b}</option>)}</select></Field>
        <div className="field-pair"><Field label="Min PHP"><input type="number" min="0" value={min} onChange={e=>update('min',e.target.value)}/></Field><Field label="Max PHP"><input type="number" min="0" value={max} onChange={e=>update('max',e.target.value)}/></Field></div>
        <Field label="Rating"><select value={rating} onChange={e=>update('rating',e.target.value)}><option value="">Any rating</option><option value="4.5">4.5 stars and up</option><option value="4.8">4.8 stars and up</option></select></Field>
        <Field label="Availability"><select value={stock} onChange={e=>update('stock',e.target.value)}><option value="">Any availability</option><option value="in">In stock</option><option value="out">Sold out</option></select></Field>
        <label className="checkline"><input type="checkbox" checked={!!offers} onChange={e=>update('offers',e.target.checked?'1':'')}/> On sale</label>
      </aside>
      <div className="shop-results"><div className="results-bar"><span aria-live="polite">{results.length} {results.length===1?'product':'products'}</span><div>
        <label className="sort-label">Sort by <select value={sort} onChange={e=>update('sort',e.target.value)}><option value="popular">Popularity</option><option value="price-low">Price, low to high</option><option value="price-high">Price, high to low</option><option value="rating">Highest rating</option><option value="newest">Newest</option></select></label>
        <button className="icon-btn border-icon" aria-label="Grid view" aria-pressed={!list} onClick={()=>setList(false)}><Grid2X2 size={17}/></button><button className="icon-btn border-icon" aria-label="List view" aria-pressed={list} onClick={()=>setList(true)}><List size={19}/></button>
      </div></div>
      {!!active.length&&<div className="chips">{active.map(([key,value])=><button key={key} onClick={()=>update(key,'')} aria-label={'Remove '+key+' filter'}>{displayValue(key,value)} <X size={14}/></button>)}</div>}
      {results.length?<><ProductGrid products={results.slice((page-1)*pageSize,page*pageSize)} list={list}/>
        {pages>1&&<nav aria-label="Pagination" className="pagination">{Array.from({length:pages},(_,i)=><button className="btn secondary" aria-label={'Page '+(i+1)} aria-current={i+1===page?'page':undefined} key={i} onClick={()=>{update('page',String(i+1));window.scrollTo({top:0,behavior:'instant'})}}>{i+1}</button>)}</nav>}</>:<Empty title="No products found" body="Try another search or clear your filters." action="Clear filters"/>}
      </div>
    </div>
  </div>
}
