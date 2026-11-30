import {Link} from 'react-router-dom';
import {useStore} from '../state/store';
import {Empty,Price,ProductGrid} from '../ui/Commerce';
import {useMetadata} from '../ui/Shell';
import {stockOf} from '../domain/commerce';

export default function Collections({mode}:{mode:'compare'|'wishlist'}){
  const {products,[mode]:ids}=useStore(s=>s.data);
  const toggle=useStore(s=>s.toggle);
  const selected=ids.flatMap(id=>products.filter(p=>p.id===id));
  const title=mode==='compare'?'Product comparison':'Wishlist';
  useMetadata(title);
  return <div className="container page"><p className="crumb"><Link to="/">Home</Link> / {title}</p><h1>{title}</h1>
    {!selected.length?<Empty title={mode==='compare'?'No products selected':'Your wishlist is empty'} body={mode==='compare'?'Use the compare button on up to four products.':'Save items you would like to revisit.'}/>
    :mode==='wishlist'?<ProductGrid products={selected}/>:<div className="panel table-wrap"><table><caption className="sr-only">Selected product specifications</caption><thead><tr><th scope="col">Product</th>{selected.map(p=><th scope="col" key={p.id}><img src={p.images[0]} width="132" height="132" alt=""/><Link to={'/product/'+p.slug}>{p.name}</Link><button className="text-link" onClick={()=>toggle('compare',p.id)}>Remove {p.name}</button></th>)}</tr></thead><tbody>
      <tr><th scope="row">Price</th>{selected.map(p=><td key={p.id}><Price product={p}/></td>)}</tr>
      <tr><th scope="row">Rating</th>{selected.map(p=><td key={p.id}>{p.rating}/5</td>)}</tr>
      <tr><th scope="row">Availability</th>{selected.map(p=><td key={p.id}>{stockOf(p)>0?'In stock':'Sold out'}</td>)}</tr>
      {[...new Set(selected.flatMap(p=>Object.keys(p.specs)))].map(k=><tr key={k}><th scope="row">{k}</th>{selected.map(p=><td key={p.id}>{p.specs[k]??'—'}</td>)}</tr>)}
      <tr><th scope="row">Warranty</th>{selected.map(p=><td key={p.id}>{p.warranty}</td>)}</tr>
    </tbody></table></div>}
  </div>
}
