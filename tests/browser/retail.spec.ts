import {readFile} from 'node:fs/promises';
import {expect,test,type Page} from '@playwright/test';
import type {RetailSnapshot} from '../../src/retail/models';

async function state(page:Page):Promise<RetailSnapshot>{
  return page.evaluate(()=>new Promise((resolve,reject)=>{
    const open=indexedDB.open('nexora-retail-suite');
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result;
      const transaction=db.transaction('snapshots','readonly');
      const get=transaction.objectStore('snapshots').get('store');
      get.onsuccess=()=>resolve(get.result.data);
      get.onerror=()=>reject(get.error);
      transaction.oncomplete=()=>db.close();
    };
  }));
}
async function mainStock(page:Page,slug='auralis-studio-anc'){
  const data=await state(page);
  const v=data.products.find(p=>p.slug===slug)!.variants[0];
  return data.retail.balances.find(b=>b.branchId===data.retail.onlineBranchId&&b.variantId===v.id)!;
}
async function register(page:Page){
  await page.goto('/pos/register');
  await page.getByLabel('Register',{exact:true}).selectOption({label:'Register 1'});
  await page.getByLabel('Cashier',{exact:true}).selectOption({label:'Mika Santos (demo)'});
  await page.getByLabel('Opening cash (PHP)').fill('1000');
  await page.getByRole('button',{name:'Open register',exact:true}).click();
  await expect(page.getByText('Register opened',{exact:true})).toBeVisible();
}
async function online(page:Page){
  await page.goto('/product/auralis-studio-anc');
  await page.getByRole('button',{name:'Buy now',exact:true}).click();
  await page.getByRole('button',{name:'Use sample customer'}).click();
  await page.getByRole('button',{name:'Continue to address'}).click();
  await page.getByRole('button',{name:'Use sample address'}).click();
  await page.getByRole('button',{name:'Continue to delivery'}).click();
  await page.getByRole('button',{name:'Continue to payment'}).click();
  await page.getByRole('button',{name:'Review order'}).click();
  await page.getByRole('button',{name:'Place demo order'}).click();
  await expect(page.getByRole('heading',{name:'Demo order confirmed'})).toBeVisible();
  const data=await state(page);
  return data.orders[0];
}

test('shared catalog, POS payment, duplicate prevention, return, stock and cash reconciliation',async({page})=>{
  await page.goto('/admin/products');
  await page.getByRole('button',{name:'Add product'}).click();
  await page.getByLabel('Product name').fill('Suite QA Headphones');
  await page.getByLabel('Brand').fill('Suite QA');
  await page.getByLabel('Description').fill('Integration headphones for the sample catalog.');
  await page.getByLabel('Price (PHP)',{exact:true}).fill('1250');
  await page.getByLabel('Primary variant stock').fill('3');
  await page.getByRole('button',{name:'Save product'}).click();
  await expect(page.getByRole('status')).toHaveText('Product saved');
  await page.getByRole('link',{name:'Suite QA Headphones'}).click();
  await expect(page.getByText('3 in stock')).toBeVisible();
  const slug=(new URL(page.url())).pathname.split('/').at(-1)!;
  await register(page);
  const data=await state(page);
  const variant=data.products.find(p=>p.slug===slug)!.variants[0];
  await page.goto('/pos');
  const scan=page.getByRole('searchbox',{name:'Product, SKU or barcode'});
  await scan.fill(variant.barcode!);
  await scan.press('Enter');
  await expect(page.getByText('Suite QA Headphones · Graphite',{exact:true})).toBeVisible();
  const qty=page.getByRole('spinbutton',{name:/Quantity for Suite QA Headphones/});
  await qty.fill('4');
  await expect(page.getByRole('button',{name:/Complete sale/})).toBeDisabled();
  await expect(page.getByText('Available stock is 3.')).toBeVisible();
  await qty.fill('2');
  await page.getByRole('button',{name:'Hold',exact:true}).click();
  await expect(page.getByText('Transaction held',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Held sales (1)'}).click();
  await page.getByRole('button',{name:'Resume',exact:true}).click();
  await expect(qty).toHaveValue('2');
  await page.getByRole('button',{name:/Complete sale/}).click();
  await page.getByLabel('Cash received (PHP)').fill('2600');
  await expect(page.getByText('₱100.00',{exact:true})).toBeVisible();
  const finalize=page.getByRole('button',{name:'Finalize demo sale'});
  await finalize.evaluate(button=>{(button as HTMLButtonElement).click();(button as HTMLButtonElement).click()});
  await expect(page.getByRole('heading',{name:'Receipt history'})).toBeVisible();
  await expect(page.getByText(/Demonstration receipt/)).toBeVisible();
  const result=await state(page);
  const order=result.orders.find(o=>o.items.some(l=>l.variantId===variant.id))!;
  expect(result.orders.filter(o=>o.items.some(l=>l.variantId===variant.id))).toHaveLength(1);
  expect((await mainStock(page,slug)).onHand).toBe(1);
  await page.goto('/product/'+slug);
  await expect(page.getByText('1 in stock')).toBeVisible();
  await page.goto('/pos/returns?order='+order.id);
  await page.getByLabel('Return quantity for Suite QA Headphones').fill('1');
  await page.getByLabel('Return reason').fill('Sample customer return');
  await page.getByRole('button',{name:'Record demo return'}).click();
  await expect(page.getByRole('heading',{name:'Demo return receipt'})).toBeVisible();
  expect((await mainStock(page,slug)).onHand).toBe(2);
  expect((await state(page)).retail.returns.find(r=>r.orderId===order.id)?.total).toBe(125000);
  await page.goto('/pos/register');
  await page.getByLabel('Actual closing cash (PHP)').fill('2250');
  await page.getByRole('button',{name:'Close register'}).click();
  await expect(page.getByText('Register closed and reconciled')).toBeVisible();
  await page.reload();
  await expect(page.getByText('No registers are open at this branch.')).toBeVisible();
  const closed=(await state(page)).retail.shifts.find(s=>s.id===order.sales?.shiftId)!;
  expect([closed.expected,closed.closing]).toEqual([225000,225000]);
  await page.goto('/admin/sales');
  await expect(page.getByRole('heading',{name:'Online and POS revenue'})).toBeVisible();
  const channels=page.getByRole('heading',{name:'Online and POS revenue'}).locator('..');
  await expect(channels.getByText('Online store',{exact:true}).last()).toBeVisible();
  await expect(channels.getByText('Physical POS',{exact:true}).last()).toBeVisible();
});
test('online reservations settle once on shipment and release on cancellation',async({page})=>{
  await page.goto('/shop');
  const before=await mainStock(page);
  const order=await online(page);
  expect((await mainStock(page)).onHand).toBe(before.onHand);
  expect((await mainStock(page)).reserved).toBe(before.reserved+1);
  await page.goto('/admin/orders');
  const status=page.getByLabel('Lifecycle for '+order.reference,{exact:true});
  await status.selectOption('Processing');
  await expect(page.getByText('Order lifecycle updated')).toBeVisible();
  await status.selectOption('Shipped');
  await expect(status).toHaveValue('Shipped');
  const shipped=await mainStock(page);
  expect([shipped.onHand,shipped.reserved]).toEqual([before.onHand-1,before.reserved]);
  await page.reload();
  await status.selectOption('Delivered');
  await expect(status).toHaveValue('Delivered');
  expect((await mainStock(page)).onHand).toBe(before.onHand-1);
  expect((await state(page)).retail.movements.filter(m=>m.reference===order.reference&&m.type==='Online order fulfillment')).toHaveLength(1);
  const copy=await online(page);
  await page.goto('/admin/orders');
  await page.getByLabel('Lifecycle for '+copy.reference,{exact:true}).selectOption('Cancelled');
  await expect(page.getByText('Order lifecycle updated')).toBeVisible();
  const cancelled=await mainStock(page);
  expect([cancelled.onHand,cancelled.reserved]).toEqual([shipped.onHand,shipped.reserved]);
  await page.goto('/tracking/'+copy.reference);
  await expect(page.getByText('This demonstration order was cancelled.')).toBeVisible();
});
test('purchase receipt, branch transfer and validated backup restore reconcile inventory',async({page})=>{
  await page.goto('/admin/purchases');
  await expect(page.getByRole('heading',{name:'Draft purchase order'})).toBeVisible();
  const initial=await state(page);
  const supplier=initial.retail.suppliers[0];
  const item=supplier.products[0].variantId;
  const main=initial.retail.onlineBranchId;
  const destination=initial.retail.branches[1].id;
  const start=await mainStock(page);
  const destBefore=initial.retail.balances.find(b=>b.branchId===destination&&b.variantId===item)!.onHand;
  await page.getByLabel('Supplier',{exact:true}).selectOption(supplier.id);
  await page.getByLabel('Supplier product variant').selectOption(item);
  await page.getByLabel('Purchase quantity').fill('4');
  await page.getByRole('button',{name:'Add purchase item'}).click();
  await page.getByRole('button',{name:'Create purchase draft'}).click();
  const dialog=page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  expect((await mainStock(page)).onHand).toBe(start.onHand);
  for(const step of ['Submitted','Approved','Ordered']){
    await dialog.getByLabel('Purchase status').selectOption(step);
    await expect(dialog.getByLabel('Purchase status')).toHaveValue(step);
  }
  await dialog.getByLabel(/Receive Auralis Studio ANC/).fill('2');
  await dialog.getByRole('button',{name:'Post goods receipt'}).click();
  await expect(dialog.getByText('Goods receipt posted')).toBeVisible();
  expect((await mainStock(page)).onHand).toBe(start.onHand+2);
  await dialog.getByLabel(/Receive Auralis Studio ANC/).fill('2');
  await dialog.getByRole('button',{name:'Post goods receipt'}).click();
  await expect(dialog.getByText(/Demo purchase order · Received/)).toBeVisible();
  expect((await mainStock(page)).onHand).toBe(start.onHand+4);
  await page.goto('/admin/inventory/transfers');
  await page.getByLabel('Product variant').selectOption(item);
  await page.getByLabel('Transfer quantity').fill('3');
  await page.getByRole('button',{name:'Add transfer item'}).click();
  await page.getByLabel('Destination').selectOption(destination);
  await page.getByRole('button',{name:'Create transfer draft'}).click();
  await expect(page.getByText('Transfer draft created')).toBeVisible();
  const row=page.getByRole('row').filter({hasText:'NEXORA Main Store → NEXORA San Fernando'});
  const transfer=row.getByRole('combobox');
  for(const step of ['Requested','Approved','In transit']){
    await transfer.selectOption(step);
    await expect(transfer).toHaveValue(step);
  }
  let current=await state(page);
  expect((await mainStock(page)).onHand).toBe(start.onHand+1);
  expect(current.retail.balances.find(b=>b.branchId===destination&&b.variantId===item)?.onHand).toBe(destBefore);
  await transfer.selectOption('Received');
  await expect(row.getByText('Received',{exact:true})).toBeVisible();
  current=await state(page);
  expect(current.retail.balances.find(b=>b.branchId===destination&&b.variantId===item)?.onHand).toBe(destBefore+3);
  expect(current.retail.balances.find(b=>b.branchId===main&&b.variantId===item)?.onHand).toBe(start.onHand+1);
  await page.goto('/admin/settings');
  const downloading=page.waitForEvent('download');
  await page.getByRole('button',{name:'Download versioned backup'}).click();
  const backup=await readFile((await (await downloading).path())!);
  await page.getByRole('button',{name:'Reset demo data'}).click();
  await page.getByRole('button',{name:'Reset local data'}).click();
  await expect(page.getByText('Demonstration data reset',{exact:true})).toBeVisible();
  expect((await mainStock(page)).onHand).toBe(start.onHand);
  await page.getByLabel('Import backup JSON').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{}')});
  await expect(page.getByRole('alert')).toContainText('Invalid or unsupported backup');
  await page.getByLabel('Import backup JSON').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:backup});
  await page.getByRole('button',{name:'Restore local backup'}).click();
  await expect(page.getByText('Backup restored')).toBeVisible();
  await page.reload();await expect(page.getByRole('heading',{name:'Versioned backup and restore'})).toBeVisible();
  expect((await mainStock(page)).onHand).toBe(start.onHand+1);
});
test('retail deep links and mobile, tablet and desktop work in both modes',async({page})=>{
  test.setTimeout(90000);
  const routeMap=[
    ['/admin/products','Products'],['/admin/categories','Categories'],['/admin/inventory','Inventory'],['/admin/inventory/movements','Stock movements'],
    ['/admin/inventory/transfers','Stock transfers'],['/admin/inventory/transfers/','Stock transfers'],['/admin/inventory/adjustments','Adjustments and counts'],['/admin/orders','Orders'],
    ['/admin/purchases','Purchases'],['/admin/suppliers','Suppliers'],['/admin/customers','Customers'],['/admin/sales','Sales analytics'],['/admin/reports','Reports'],
    ['/admin/employees','Employees'],['/admin/branches','Branches'],['/admin/registers','Registers'],['/admin/promotions','Discounts'],['/admin/audit-logs','Audit logs'],['/admin/settings','Store settings'],
    ['/pos','Point of sale'],['/pos/transactions','POS transactions'],['/pos/register','Cash registers'],['/pos/returns','Returns and refunds'],['/pos/receipts','Receipt history'],
  ];
  const errors:string[]=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text())});
  for(const [url,heading] of routeMap){await page.goto(url);await expect(page.getByRole('heading',{level:1,name:heading,exact:true})).toBeVisible()}
  for(const width of [360,768,1366]){
    await page.setViewportSize({width,height:850});
    await page.goto('/pos');await expect(page.getByRole('heading',{name:'Point of sale',exact:true})).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    const theme=page.getByRole('button',{name:'Use dark mode'});
    await theme.click();await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
    await page.goto('/admin/reports');await expect(page.getByLabel('Report type')).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.getByRole('button',{name:'Use light mode'}).click();
  }
  expect(errors).toEqual([]);
});
