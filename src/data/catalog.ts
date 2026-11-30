import type {Category, Product, Snapshot} from '../domain/models';

const assortments = [
  ['headphones','Headphones','Auralis','Studio ANC|Wave 45|Drift Wireless|Atlas Max|Quietline|Studio Air','Hybrid ANC · 42-hour battery · Bluetooth 5.4',7490],
  ['keyboards','Mechanical Keyboards','Keystone','K75 Pro|K65 Compact|K96 Studio|K87 Tactile|K68 Air|K104 Creator','Hot-swappable · 1,000 Hz polling · USB-C',4890],
  ['mice','Gaming Mice','Vectra','Pulse X1|Glide S|Pulse Mini|Strafe Pro|Glide Air|Strafe Elite','Optical sensor · Up to 26,000 DPI · Onboard memory',2690],
  ['monitors','Monitors','Lumitrace','Vision 27 QHD|Frame 24 FHD|Vision 32 UHD|Curve 34 WQHD|Frame 27 QHD|Vision 25 FHD','Adaptive sync · DisplayPort + HDMI · Low blue light',12990],
  ['earbuds','Earbuds','Auralis','Pods Neo|Pods Air|Pods Active|Pods Studio|Pods Plus|Pods Go','Dual microphones · IPX4 · USB-C case',3290],
  ['webcams','Webcams','Framewell','Meet 1080|Meet 4K|Stream 60|Focus 2K|Meet Mini|Studio 4K','Privacy shutter · Auto exposure · USB plug-and-play',2190],
  ['microphones','Microphones','Voxwell','Cast One|Cast Studio|Relay Mini|Broadcast X|Cast Duo|Relay Pro','Cardioid pickup · Hardware mute · USB-C audio',3590],
  ['laptop','Laptop Accessories','Deskform','Lift One|Lift Air|Dock Slate|Dock Travel|Lift Flex|Dock Studio','Aluminum body · Travel-ready · Compact footprint',1890],
  ['components','Computer Components','Coreforge','RTXa 760|RTXa 770|Vector G8|Vector G12|Flux 16|Flux 24','PCIe interface · Active cooling · UEFI compatible',14990],
  ['networking','Networking','Linkcraft','Mesh AX1800|Mesh AX3000|Relay AX|Orbit 6E|Orbit Pro|Mesh Go','Wi-Fi 6 · Gigabit Ethernet · Guest network',3990],
  ['charging','Chargers & Cables','Voltmark','GaN 65|GaN 100|GaN Nano|Charge Duo|GaN 140|Travel 67','USB Power Delivery · Thermal protection · USB-C',1690],
  ['storage','Storage','Bytehaven','Vault S 512GB|Vault S 1TB|Vault S 2TB|Vault Pro 1TB|Vault Pro 2TB|Vault Go 512GB','USB 3.2 · Solid-state · Hardware activity indicator',2890],
  ['smart-home','Smart Home','Habitat Labs','Plug Mini|Plug Meter|Plug Duo|Plug Indoor|Plug Timer|Plug Max','Scheduled control · Wi-Fi · Manual override',790],
  ['gaming','Gaming Accessories','Playfield','Arc Controller|Arc Elite|Arc Mini|Arc Wireless|Arc Arcade|Arc Core','Hall-effect sticks · Remappable controls · PC support',2490],
] as const;

export function seedId(group: number, value: number) {
  return '4e45584f-5241-4000-8000-' + (group * 100000 + value).toString(16).padStart(12,'0');
}
export const categories: Category[] = assortments.map(([slug,name],i)=>({id:seedId(1,i),slug,name,image:'/media/item-'+i+'.webp'}));
export const products: Product[] = assortments.flatMap(([slug,category,brand,names,details,base],i)=>
  names.split('|').map((model,j)=>{
    const number = i*6+j;
    const name = brand+' '+model;
    const alternate = i===0 ? 14 : i===1 ? 15 : i;
    const price = (base+j*(base>10000?1200:350))*100;
    const rating = Number((4.2+(number%8)/10).toFixed(1));
    const spec = details.split(' · ');
    return {
      id:seedId(2,number),sku:'NX-'+slug.slice(0,3).toUpperCase()+'-'+String(number+1).padStart(3,'0'),
      slug:name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,''), name, brand, categoryId:categories[i].id,
      description: `${name} brings ${spec[0].toLowerCase()} to your everyday setup. Designed for the ${category.toLowerCase()} collection with ${spec[1].toLowerCase()} and ${spec[2].toLowerCase()}.`,
      price,salePrice:j%3===0?Math.round(price*0.85/100)*100:undefined,
      images:['/media/item-'+(j%2?alternate:i)+'.webp',...(alternate!==i?['/media/item-'+(j%2?i:alternate)+'.webp']:[])],
      specs:{Series:model,Technology:spec[0],Performance:spec[1],Connectivity:spec[2],Brand:brand},
      variants:[
        {id:seedId(3,number*2),name:'Graphite',color:'#252a36',inventory:j===5?0:14+(number%22),priceDelta:0},
        {id:seedId(3,number*2+1),name:'Cloud',color:'#dde1ec',inventory:j===5?0:5+(number%14),priceDelta:0}
      ],
      rating,reviews:[{id:seedId(4,number),author:['Mika R.','Jules P.','Sam D.'][number%3],rating:Math.round(rating),body:`The ${model} was easy to set up. ${spec[0]} was what convinced me to choose it.`}],
      tags:[category, brand, ...spec, j===0?'Bestseller':j>=4?'New arrival':'Everyday tech'],
      warranty:i===3||i===8?'24-month sample limited warranty':'12-month sample limited warranty',
      featured:j===0 || (i<4&&j===4),createdAt:new Date(Date.UTC(2025,10,number+1)).toISOString(),popularity:1000-j*100-i,
    };
  })
);
export const demoCustomerId = seedId(5,1);
export const sampleAddress = {id:seedId(6,1),label:'Sample residence',street:'12 Demo Avenue',city:'Quezon City',region:'Metro Manila',postal:'1101'};
export function seed(): Snapshot {
  return {
    products:structuredClone(products),categories:structuredClone(categories),customers:[
      {id:demoCustomerId,name:'Alex Demo',email:'alex@example.com',updates:false},
      {id:seedId(5,2),name:'Sam Sample',email:'sam@example.com',updates:true},
    ],addresses:[{...sampleAddress}],
    orders:[{id:seedId(7,1),reference:'NX-DEMO',customerId:demoCustomerId,items:[{productId:products[0].id,variantId:products[0].variants[0].id,quantity:1,name:products[0].name,variant:'Graphite',unit:636700}],totals:{subtotal:636700,discount:0,shipping:0,total:636700},method:'standard',payment:'demo-wallet',status:'In transit',createdAt:'2026-08-05T00:00:00Z'}],
    promotions:[{id:seedId(8,1),code:'UPGRADE10',percent:10,minSubtotal:100000,enabled:true},{id:seedId(8,2),code:'NEXORA5',percent:5,minSubtotal:0,enabled:true}],
    settings:{freeShipping:300000,standardFee:12900,expressFee:24900,announcement:'Free standard delivery on orders of ₱3,000 and up'},
    cart:[],wishlist:[],compare:[],recent:[],voucher:'',newsletter:false,theme:'light'
  };
}
