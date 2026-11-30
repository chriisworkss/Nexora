import {Link} from 'react-router-dom';
import {ArrowRight,Headphones,PackageCheck,ShieldCheck,Truck,Zap} from 'lucide-react';
import {motion,useReducedMotion} from 'motion/react';
import {useStore} from '../state/store';
import {ProductSection} from '../ui/Commerce';
import {useMetadata} from '../ui/Shell';
import {z} from 'zod';

export default function Home(){
  useMetadata('NEXORA');
  const {products,categories,newsletter,settings}=useStore(s=>s.data);
  const change=useStore(s=>s.change);
  const notify=useStore(s=>s.notify);
  const reduced=useReducedMotion();
  const featured=products.filter(p=>p.featured);
  const hero=products.find(p=>p.slug==='auralis-studio-anc');
  return <div className="container home">
    <section className="hero" aria-labelledby="hero-title">
      <img src="/media/hero.webp" alt="Graphite wireless headphones in a blue-lit studio" width="1200" height="800" fetchPriority="high"/>
      <motion.div className="hero-content" initial={reduced?false:{opacity:0,y:9}} animate={{opacity:1,y:0}} transition={{duration:.34}}>
        <div className="hero-kicker"><span/> THE TECH EDIT</div>
        <h1 id="hero-title">Upgrade Your<br/>Everyday<span>.</span></h1>
        <p>Thoughtfully chosen tech for the way you work, play and listen.</p>
        <div className="hero-actions"><Link className="btn" to="/shop">Explore the shop <ArrowRight size={17}/></Link><Link className="btn hero-secondary" to="/shop?offers=1">Shop deals</Link></div>
      </motion.div>
      {hero&&<Link className="hero-caption" to={'/product/'+hero.slug}><Headphones size={20}/><span><small>FEATURED TECH</small>{hero.name}</span><ArrowRight size={15}/></Link>}
    </section>
    <section className="benefits" aria-label="Store benefits">
      {[[Truck,'Free standard delivery','From '+new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP',maximumFractionDigits:0}).format(settings.freeShipping/100),'/shipping'],[ShieldCheck,'Warranty coverage','On eligible products','/warranty'],[PackageCheck,'Easy returns','Within 14 days','/returns'],[Headphones,'Customer support','Send us a demo inquiry','/contact']].map(([Icon,title,detail,url])=>{
        const BenefitIcon=Icon as typeof Truck;
        return <Link to={url as string} key={title as string}><BenefitIcon size={23}/><span><strong>{title as string}</strong><small>{detail as string}</small></span></Link>
      })}
    </section>
    <section className="section categories"><div className="section-heading"><div><p className="eyebrow">FIND YOUR SETUP</p><h2>Shop by category</h2></div><Link className="text-link" to="/shop">View all categories <ArrowRight size={16}/></Link></div>
      <div className="category-grid">{categories.slice(0,6).map(c=><Link key={c.id} to={'/shop?category='+c.slug}><img src={c.image} alt="" width="384" height="384" loading="lazy"/><strong>{c.name}</strong></Link>)}</div>
    </section>
    <ProductSection title="Best sellers" products={[...featured].sort((a,b)=>b.popularity-a.popularity).slice(0,4)} link="/shop?sort=popular"/>
    <section className="collection-grid section">
      <Link className="collection" to="/shop?category=keyboards"><img src="/media/item-15.webp" alt="" loading="lazy"/><div><p className="eyebrow">WORKSPACE COLLECTION</p><h2>Make space for better work.</h2><span>Shop desk essentials <ArrowRight size={16}/></span></div></Link>
      <Link className="collection offer" to="/shop?offers=1"><Zap/><div><p className="eyebrow">SPECIAL OFFERS</p><h2>Your next upgrade for less.</h2><span>Explore offers <ArrowRight size={16}/></span></div></Link>
    </section>
    <ProductSection title="New arrivals" products={[...products].filter(p=>p.variants.some(v=>v.inventory>0)).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,4)} link="/shop?sort=newest"/>
    <ProductSection title="Featured technology" products={featured.slice(4,8)}/>
    <section className="section"><div className="section-heading"><div><p className="eyebrow">SAMPLE TESTIMONIALS</p><h2>From the community</h2></div></div><div className="testimonial-grid">
      {[['Mika R.','The category filters made it easy to find something in my budget.'],['Jules P.','I could compare the keyboards side by side before picking one.'],['Sam D.','I liked seeing delivery costs before moving to checkout.']].map(([name,body])=><figure className="panel" key={name}><blockquote>“{body}”</blockquote><figcaption>{name} · Fictional shopper</figcaption></figure>)}
    </div></section>
    <section className="newsletter section"><div><h2>Get the NEXORA edit</h2><p>New drops, setup ideas and offers. Sample subscription only.</p></div>
      {newsletter?<strong role="status">Sample subscription saved.</strong>:<form onSubmit={e=>{e.preventDefault();const email=new FormData(e.currentTarget).get('email');if(z.email().safeParse(email).success){change(d=>({...d,newsletter:true}));notify('Sample subscription saved.')}}}><input aria-label="Sample email address" type="email" name="email" placeholder="you@example.com" required/><button className="btn">Subscribe</button></form>}
    </section>
  </div>
}
