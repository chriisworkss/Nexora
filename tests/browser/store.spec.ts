import {expect,test,type Page} from '@playwright/test';

const routes=[
  ['/','Upgrade Your'],['/shop','Shop electronics'],['/product/auralis-studio-anc','Auralis Studio ANC'],['/cart','Shopping bag'],
  ['/checkout','Checkout'],['/account','My account'],['/wishlist','Wishlist'],['/compare','Product comparison'],
  ['/tracking','Track a demo order'],['/about','About NEXORA'],['/contact','Contact us'],['/faq','Frequently asked questions'],
  ['/shipping','Shipping information'],['/returns','Returns and refunds'],['/warranty','Warranty information'],['/privacy','Privacy policy'],
  ['/terms','Terms and conditions'],['/admin','Overview'],['/unknown-demo-page','Page not found'],
];
test('all routes load directly without JavaScript or media errors',async({page})=>{
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  for(const [path,title] of routes){
    await page.goto(path);
    await expect(page.getByRole('heading',{level:1})).toContainText(title);
    const broken=await page.locator('img').evaluateAll(async images=>{
      const nodes=images.filter(image=>image instanceof HTMLImageElement);
      await Promise.all(nodes.map(image=>{image.loading='eager';return image.decode().catch(()=>{})}));
      return nodes.filter(image=>!image.naturalWidth).map(i=>i.src);
    });
    expect(broken).toEqual([]);
  }
  expect(errors).toEqual([]);
});
test('instant search, filters, list view, sorting and paging',async({page})=>{
  await page.goto('/shop');
  await expect(page.getByText('84 products')).toBeVisible();
  await page.getByRole('button',{name:'Page 2'}).click();
  await expect(page).toHaveURL(/page=2/);
  await page.getByLabel('Category',{exact:true}).selectOption('keyboards');
  await expect(page.getByText('6 products')).toBeVisible();
  await page.getByLabel('Availability').selectOption('in');
  await expect(page.getByText('5 products')).toBeVisible();
  await page.getByLabel('Sort by').selectOption('price-high');
  await page.getByRole('button',{name:'List view'}).click();
  await expect(page.getByRole('button',{name:'List view'})).toHaveAttribute('aria-pressed','true');
  await page.getByRole('searchbox',{name:'Search products'}).fill('Auralis Studio');
  await expect(page.getByRole('link',{name:'Auralis Studio ANC',exact:true})).toBeVisible();
  await page.getByRole('link',{name:'View search results'}).click();
  await expect(page.getByText('3 products')).toBeVisible();
  await page.getByRole('searchbox',{name:'Search catalog'}).fill('does-not-exist');
  await expect(page.getByRole('heading',{name:'No products found'})).toBeVisible();
});
test('bag, invalid and valid voucher, checkout, tracking and simulated stock',async({page})=>{
  await page.goto('/product/auralis-studio-anc');
  await expect(page.getByText('14 in stock')).toBeVisible();
  await page.getByRole('button',{name:'Zoom product image'}).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button',{name:'Add to bag',exact:true}).click();
  await page.getByRole('link',{name:'Shopping bag',exact:true}).click();
  await page.getByRole('button',{name:'Increase Auralis Studio ANC quantity'}).click();
  await expect(page.getByLabel('Auralis Studio ANC quantity',{exact:true})).toHaveText('2');
  await expect(page.getByText('Your bag qualifies for free standard delivery')).toBeVisible();
  await page.getByLabel('Discount code').fill('WRONG');
  await page.getByRole('button',{name:'Apply',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('unavailable');
  await page.getByLabel('Discount code').fill('upgrade10');
  await page.getByRole('button',{name:'Apply',exact:true}).click();
  await expect(page.getByText('UPGRADE10 applied')).toBeVisible();
  await expect(page.getByText('−₱1,273.40')).toBeVisible();
  await page.getByRole('link',{name:'Proceed to checkout'}).click();
  await page.getByRole('button',{name:'Use sample customer'}).click();
  await page.getByRole('button',{name:'Continue to address'}).click();
  await page.getByRole('button',{name:'Use sample address'}).click();
  await page.getByLabel('Postal code').fill('22');
  await page.getByRole('button',{name:'Continue to delivery'}).click();
  await expect(page.getByRole('alert')).toContainText('four-digit');
  await page.getByLabel('Postal code').fill('1101');
  await page.getByRole('button',{name:'Continue to delivery'}).click();
  await page.getByRole('radio',{name:/Express delivery/}).check();
  await page.getByRole('button',{name:'Continue to payment'}).click();
  await page.getByRole('radio',{name:'Simulated cash on delivery'}).check();
  await page.getByRole('button',{name:'Review order'}).click();
  await expect(page.getByText('Auralis Studio ANC · Graphite × 2')).toBeVisible();
  await page.getByRole('button',{name:'Place demo order'}).click();
  await expect(page.getByRole('heading',{name:'Demo order confirmed'})).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading',{name:'Demo order confirmed'})).toBeVisible();
  await page.getByRole('link',{name:'Track demo order'}).click();
  await expect(page.getByText('Confirmed',{exact:true})).toBeVisible();
  await page.goto('/product/auralis-studio-anc');
  await expect(page.getByText('12 in stock')).toBeVisible();
});
test('wishlists, comparison, recently viewed and dark mode persist',async({page})=>{
  await page.goto('/product/auralis-studio-anc');
  await page.getByRole('button',{name:'Save to wishlist'}).click();
  await page.getByRole('button',{name:'Compare',exact:true}).click();
  await page.getByRole('button',{name:'Use dark mode'}).click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await page.goto('/wishlist');
  await expect(page.getByRole('heading',{name:'Auralis Studio ANC'})).toBeVisible();
  await page.goto('/compare');
  await expect(page.getByRole('table')).toContainText('Hybrid ANC');
  await page.goto('/account?tab=recently%20viewed');
  await expect(page.getByRole('heading',{name:'Auralis Studio ANC'})).toBeVisible();
});
test('admin writes appear in the storefront and reset restores defaults',async({page})=>{
  await page.goto('/admin?view=products');
  await page.getByRole('button',{name:'Add product'}).click();
  await page.getByLabel('Product name').fill('QA Demo Headphones');
  await page.getByLabel('Brand').fill('QA Studio');
  await page.getByLabel('Description').fill('Local demonstration headphones for the catalog.');
  await page.getByLabel('Price (PHP)',{exact:true}).fill('1250');
  await page.getByLabel('Primary variant stock').fill('3');
  await page.getByRole('button',{name:'Save product'}).click();
  await expect(page.getByRole('status')).toHaveText('Product saved');
  await page.getByRole('link',{name:'QA Demo Headphones'}).click();
  await expect(page.getByText('3 in stock')).toBeVisible();
  await page.goto('/admin?view=inventory');
  const stock=page.getByLabel('QA Demo Headphones Graphite stock',{exact:true});
  await stock.fill('5');
  await page.getByRole('button',{name:'Save QA Demo Headphones Graphite stock'}).click();
  await page.reload();await expect(stock).toHaveValue('5');
  await page.goto('/admin?view=orders');
  await page.getByLabel('Status for NX-DEMO').selectOption('Delivered');
  await page.goto('/tracking/NX-DEMO');
  await expect(page.getByText('Delivered',{exact:true})).toBeVisible();
  await page.goto('/admin?view=settings');
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'Export JSON'}).click();
  expect((await download).suggestedFilename()).toBe('nexora-demo.json');
  await page.getByRole('button',{name:'Reset demo data'}).click();
  await page.getByRole('button',{name:'Reset local data'}).click();
  await page.goto('/shop?q=QA%20Demo%20Headphones');
  await expect(page.getByRole('heading',{name:'No products found'})).toBeVisible();
});
async function noOverflow(page:Page){expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true)}
test('six responsive widths in light and dark mode',async({page})=>{
  for(const width of [360,390,768,1024,1366,1920]){
    await page.setViewportSize({width,height:900});
    await page.goto('/');
    await expect(page.getByRole('heading',{level:1})).toBeVisible();await noOverflow(page);
    if(width<=768){await page.getByRole('button',{name:'Open menu'}).click();await expect(page.getByRole('navigation',{name:'Main navigation'})).toBeVisible();await page.getByRole('button',{name:'Close menu'}).click()}
    await page.getByRole('button',{name:'Use dark mode'}).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
    await page.goto('/shop');
    await expect(page.getByRole('heading',{level:1})).toBeVisible();await noOverflow(page);
    if(width<=768){await page.getByRole('button',{name:'Filters',exact:true}).click();await expect(page.getByLabel('Category',{exact:true})).toBeVisible();await noOverflow(page)}
    await page.getByRole('button',{name:'Use light mode'}).click();
  }
});
