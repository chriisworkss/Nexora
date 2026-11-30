import {chromium} from 'playwright';
import {existsSync,mkdirSync} from 'node:fs';
import {preview} from 'vite';
const edge='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const server=await preview({preview:{host:'127.0.0.1',port:4197,strictPort:true}});
let browser;
try {
  browser=await chromium.launch(existsSync(edge)?{executablePath:edge}:{});
  const folder='test-results/nexora-screenshots';
  mkdirSync(folder,{recursive:true});
  const base=server.resolvedUrls.local[0];
  const page=await browser.newPage({viewport:{width:1440,height:1080},reducedMotion:'reduce'});
  for(const [name,path] of [['storefront','/'],['catalog','/shop?category=keyboards'],['operations','/admin/sales'],['pos','/pos']]){
    await page.goto(new URL(path,base).href);
    await page.locator('h1').waitFor();
    if(name==='operations')await page.getByRole('heading',{name:'Net sales trend'}).waitFor();
    if(name==='pos'){
      await page.getByRole('link',{name:'Registers',exact:true}).click();
      await page.getByLabel('Register',{exact:true}).selectOption({label:'Register 1'});
      await page.getByLabel('Cashier',{exact:true}).selectOption({label:'Mika Santos (demo)'});
      await page.getByRole('button',{name:'Open register',exact:true}).click();
      await page.getByText('Register opened',{exact:true}).waitFor();
      await page.getByRole('link',{name:'Sell',exact:true}).click();
      await page.getByRole('button',{name:/Auralis Studio ANC/}).first().click();
      await page.getByRole('button',{name:/^Graphite/}).click();
    }
    await page.locator('img').evaluateAll(images=>Promise.all(images.filter(i=>i.getBoundingClientRect().top<innerHeight).map(i=>{i.loading='eager';return i.decode().catch(()=>{})})));
    await page.screenshot({path:folder+'/'+name+'.png',animations:'disabled'});
  }
} finally {
  await browser?.close();
  await server.close();
}
