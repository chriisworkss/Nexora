import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const execute=spawnSync(process.execPath,['--disable-warning=ExperimentalWarning','--experimental-strip-types','--input-type=module','-e','import {products} from "./src/data/catalog.ts"; console.log(JSON.stringify(products.map(({slug,name,description,images})=>({slug,name,description,image:images[0]}))))'],{cwd:root,encoding:'utf8'});
if(execute.status!==0)throw new Error(execute.stderr||'Could not load product metadata');
const catalog=JSON.parse(execute.stdout);
const template=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
const origin='https://nexora-commerce.pages.dev';
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const publicPages=[
  ['shop','Shop electronics','Browse premium tech, audio and workstation essentials.'],
  ['about','About NEXORA','About the fictional Philippine electronics retailer.'],
  ['contact','Contact us'],['faq','Frequently asked questions'],['shipping','Shipping information'],
  ['returns','Returns and refunds'],['warranty','Warranty information'],['privacy','Privacy policy'],['terms','Terms and conditions'],
  ...catalog.map(p=>['product/'+p.slug,p.name,p.description,p.image])
];
function metadata(path,title,description='Explore NEXORA, a Philippine electronics store demonstration.',image='/media/hero.webp',index=true){
  const url=origin+'/'+path;
  return template.replace(/<title>.*?<\/title>/,()=>'<title>'+escape(title)+'</title>')
    .replace(/(name="description" content=")[^"]*/,(_,start)=>start+escape(description))
    .replace(/(property="og:title" content=")[^"]*/,(_,start)=>start+escape(title))
    .replace(/(property="og:description" content=")[^"]*/,(_,start)=>start+escape(description))
    .replace(/(property="og:image" content=")[^"]*/,(_,start)=>start+escape(origin+image))
    .replace('</head>','<link rel="canonical" href="'+url+'" /><meta property="og:url" content="'+url+'" />'+(index?'':'<meta name="robots" content="noindex" />')+'</head>');
}
const localPages=['admin','admin/products','admin/categories','admin/inventory','admin/inventory/movements','admin/inventory/transfers','admin/inventory/adjustments','admin/orders','admin/purchases','admin/suppliers','admin/customers','admin/sales','admin/reports','admin/employees','admin/branches','admin/registers','admin/promotions','admin/audit-logs','admin/settings','pos','pos/register','pos/transactions','pos/returns','pos/receipts','account','cart','checkout','tracking','wishlist','compare'];
for(const [path,title,description,image] of [...publicPages,...localPages.map(path=>[path,path.split('/').map(s=>s[0].toUpperCase()+s.slice(1)).join(' · ')])]){
  const dir=new URL('../dist/'+path+'/',import.meta.url);
  await mkdir(dir,{recursive:true});
  await writeFile(new URL('index.html',dir),metadata(path,title+' | NEXORA',description,image,publicPages.some(([p])=>p===path)));
}
await writeFile(new URL('../dist/index.html',import.meta.url),metadata('','NEXORA | Upgrade Your Everyday','Discover premium electronics, audio, gaming and workspace essentials at NEXORA, a Philippine storefront demonstration.'));
await writeFile(new URL('../dist/sitemap.xml',import.meta.url),'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+['',...publicPages.map(([p])=>p)].map(p=>'<url><loc>'+origin+'/'+p+'</loc></url>').join('\n')+'\n</urlset>\n');
