import {useState} from 'react';
import {Link} from 'react-router-dom';
import {z} from 'zod';
import {Empty,Field} from '../ui/Commerce';
import {useMetadata} from '../ui/Shell';
import {useStore} from '../state/store';

const info:Record<string,{title:string;sections:[string,string][]}>={
  about:{title:'About NEXORA',sections:[['Upgrade Your Everyday.','NEXORA is a fictional Philippine electronics retailer built around the things you use every day, from your first morning call to your last round of the evening.'],['Made for your setup','Explore a curated demonstration catalog spanning audio, desk setups, gaming, smart home and more. All brands, listings and operating policies in this store are sample content.']]},
  shipping:{title:'Shipping information',sections:[['Standard and express delivery','Sample standard delivery takes three to five business days, and sample express delivery takes one to two business days. Checkout shows fees for both methods before order confirmation.'],['Free standard delivery','The demonstration waives standard shipping when the merchandise subtotal meets the store threshold. Express shipping uses a separate flat fee.'],['Tracking','Each sample order receives a reference for local tracking.']]},
  returns:{title:'Returns and refunds',sections:[['Sample 14-day return window','The fictional policy allows returns within 14 days of delivery for eligible items in their original condition with accessories and packaging.'],['Refund review','In this scenario support confirms eligibility and inspects returned items. Refunds and return labels are simulated.']]},
  warranty:{title:'Warranty information',sections:[['Sample limited warranty','Individual product pages show the sample warranty period, commonly 12 or 24 months. The fictional policy covers manufacturing faults during normal use.'],['Sample exclusions','Accidental damage and unauthorized modifications are excluded in this example. Use the demo contact form to explore a support request.']]},
  privacy:{title:'Privacy policy',sections:[['Browser-local demonstration','NEXORA stores cart, wishlists, preferences, sample account records and demo orders on this device. Use fictional information. Checkout contact and address entries are held in memory for review and discarded after leaving checkout.'],['Control your data','Use reset in demo administration or clear the site’s browser storage to remove locally saved changes. This example does not send form submissions to a server.']]},
  terms:{title:'Terms and conditions',sections:[['Fictional storefront','Product descriptions, prices, stock, testimonials and policies on this website are for demonstration. Placing an order creates a sample record on this device.'],['Simulated transactions','The storefront does not accept payments or ship physical products. Account and admin actions are public demo tools.']]},
  faq:{title:'Frequently asked questions',sections:[['Can I place a real order?','You can complete the demo checkout using fictional details and a simulated payment option. No money or goods change hands.'],['Which voucher can I try?','Use UPGRADE10 for 10% off eligible orders of ₱1,000 or more. Demo administrators can change the promotion locally.'],['How do I check a delivery?','Open order tracking and enter the reference from your confirmation, or try NX-DEMO.'],['Can I compare items?','Select up to four products using the compare control on a product page or card, then open Product comparison.'],['Where is my bag saved?','Cart, wishlist and other changes are stored in this browser. Opening another browser starts a separate demo.']]},
};
export default function Information({page}:{page:string}){
  const content=info[page];
  useMetadata(content?.title??(page==='contact'?'Contact us':'Page not found'));
  const [sent,setSent]=useState(false);
  const [error,setError]=useState('');
  const notify=useStore(s=>s.notify);
  if(page==='404')return <div className="container page"><h1>Page not found</h1><Empty title="This page moved or never existed" body="Return to the shop or start again from the homepage."/><Link className="text-link" to="/">Back to home</Link></div>;
  if(page==='contact')return <div className="container page"><h1>Contact us</h1><p className="notice">Sample contact information and form. Messages are discarded.</p><div className="split-layout"><section className="panel form-panel"><h2>Send a demo inquiry</h2>
    {sent?<p role="status">Sample inquiry completed.</p>:<form onSubmit={e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget));const result=z.object({email:z.email(),message:z.string().trim().min(10).max(500)}).safeParse(data);if(!result.success){setError('Enter a sample email and a message of 10 to 500 characters.');return}setSent(true);notify('Sample inquiry completed')}}>
      <Field label="Sample email"><input type="email" name="email" placeholder="you@example.com" required/></Field><Field label="Sample message"><textarea name="message" rows={5} required maxLength={500}/></Field>{error&&<p className="error" role="alert">{error}</p>}<button className="btn">Submit demo inquiry</button>
    </form>}</section><aside className="panel form-panel"><h2>Sample support</h2><p>support@nexora.example</p><p>Monday–Friday, 9 am–6 pm Philippine time</p><Link className="text-link" to="/faq">Read frequently asked questions</Link></aside></div></div>;
  if(!content)return null;
  return <div className="container page information"><p className="eyebrow">NEXORA DEMONSTRATION</p><h1>{content.title}</h1>
    {page==='faq'?content.sections.map(([label,body])=><details className="panel faq" key={label}><summary>{label}</summary><p>{body}</p></details>):content.sections.map(([label,body])=><section key={label}><h2>{label}</h2><p>{body}</p></section>)}
    <div className="detail-actions"><Link className="btn" to={page==='shipping'?'/tracking':'/shop'}>{page==='shipping'?'Track an order':'Explore the shop'}</Link>{page!=='about'&&<Link className="btn secondary" to="/contact">Contact demo support</Link>}</div>
  </div>
}
