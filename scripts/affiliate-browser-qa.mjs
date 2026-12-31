import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import selection from './vivelavita-selection.json' with {type:'json'};

const require=createRequire(import.meta.url);
const playwright=require(process.env.PLAYWRIGHT_MODULE);
const origin=process.env.SEVELORA_COMPAT_ORIGIN;
assert.ok(/^http:\/\/127\.0\.0\.1:\d+$/.test(origin||''),'Use local isolated test server');
const productId='165763';
const profiles=[
 {name:'desktop',viewport:{width:1366,height:900}},
 {name:'mobile',viewport:{width:390,height:844},hasTouch:true}
];
await mkdir('qa',{recursive:true});
let passes=0;
const engines=process.env.QA_ENGINE?[process.env.QA_ENGINE]:['chromium','firefox','webkit'];
for(const engine of engines){
 assert.ok(['chromium','firefox','webkit'].includes(engine));
 const browser=await playwright[engine].launch({headless:true,...(engine==='chromium'&&process.env.QA_CHROME_CHANNEL?{channel:process.env.QA_CHROME_CHANNEL}:{})});
 try{
  for(const profile of profiles){
   const context=await browser.newContext({locale:'pt-PT',viewport:profile.viewport,hasTouch:!!profile.hasTouch});
   const page=await context.newPage();
   const errors=[];
   const unexpectedMerchantRequests=[];
   page.on('pageerror',error=>errors.push(error.message));
   page.on('response',r=>{if(r.url().startsWith(origin)&&r.status()>=500)errors.push('HTTP '+r.status()+' '+new URL(r.url()).pathname);});
   page.on('request',req=>{if(req.url().includes('www.vivelavita.com')&&!req.url().includes('/pt/fixture-'))unexpectedMerchantRequests.push(req.url());});
   await page.route('https://www.vivelavita.com/pt/**',route=>route.fulfill({status:200,contentType:'text/html; charset=utf-8',body:'<!doctype html><title>Simulacao de parceiro</title><h1>LINK_DE_COMPRA_INTERCEPTADO</h1>'}));
   // Verify that the editorial path works before testing the merchant hand-off.
   for(const [path,selector] of [
    ['/pt/inicio','a[href="/guias/primeira-compra#precos"]'],
    ['/guias/primeira-compra','#precos table'],
    ['/pt/categoria/casais','#escolher h2'],
    ['/pt/produto/'+productId,'[data-price-item="'+productId+'"]']
   ]){
    const res=await page.goto(origin+path,{waitUntil:'domcontentloaded'});
    assert.equal(res.status(),200,path);
    await page.locator(selector).first().waitFor({state:'visible',timeout:15000});
    assert.equal(await page.locator('h1').count(),1,path);
    if(path==='/guias/primeira-compra'){
     assert.equal(await page.locator('#precos tbody tr').count(),9);
     assert.equal(await page.locator('#precos a[href^="/pt/categoria/"]').count(),9);
     assert.equal(await page.locator('#orcamento [data-budget-category]').count(),9);
     assert.equal(await page.locator('#orcamento a[href^="/pt/categoria/"]').count(),9);
     assert.ok(await page.locator('#orcamento table').isVisible(),"Budget comparison visible");
    }
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    assert.ok(overflow<=2,engine+' '+profile.name+' '+path+' overflows by '+overflow);
   }
   await page.goto(origin+'/guias/primeira-compra#orcamento',{waitUntil:'domcontentloaded'});
   const budgetLink=page.locator('#orcamento a[href*="max=25"]').first();
   await budgetLink.waitFor({state:'visible'});
   await Promise.all([page.waitForURL(u=>u.pathname==='/pt/catalogo'&&u.searchParams.get('max')==='25'),budgetLink.click()]);
   const budgetSelect=page.getByRole('combobox',{name:'Preço máximo'});
   assert.equal(await budgetSelect.inputValue(),'25');
   await page.locator('.real-product-card').first().waitFor({state:'visible'});
   assert.equal(await page.locator('h1').count(),1);
   await budgetSelect.selectOption('50');
   assert.equal(await budgetSelect.inputValue(),'50');
   await page.getByRole('button',{name:'Limpar filtros ×'}).click();
   assert.equal(await budgetSelect.inputValue(),'');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)<=2);
   console.log('ORGANIC_PAGES_BROWSER=PASS '+engine+' '+profile.name);
   // Exercise actual navigation and both keyboard and explicit search reset.
   await page.goto(origin+'/pt/catalogo',{waitUntil:'domcontentloaded'});
   const input=page.getByRole('textbox',{name:'Pesquisar produtos'});
   // The final product is absent from the initial 24 cards. Search must load the
   // complete catalog on demand and still find it without a page navigation.
   const lastId=selection.at(-1).id;
   await input.fill(lastId);
   await page.locator('.real-product-card a[href="/pt/produto/'+lastId+'"]').first().waitFor({state:'visible',timeout:15000});
   assert.equal(await page.locator('.real-product-card').count(),1);
   await input.fill('qa-sem-resultados-999999');
   await page.locator('.no-results').waitFor({state:'visible',timeout:15000});
   await input.press('End');
   await input.press('ControlOrMeta+a');
   await input.press('Backspace');
   await page.locator('.real-product-card').first().waitFor({state:'visible',timeout:15000});
   assert.equal(await input.inputValue(),'');
   await input.fill('qa-sem-resultados-999999');
   await page.locator('.no-results').waitFor({state:'visible',timeout:15000});
   await page.getByRole('button',{name:'Limpar pesquisa'}).click();
   await page.locator('.real-product-card').first().waitFor({state:'visible',timeout:15000});
   assert.equal(await input.inputValue(),'');
   await page.goto(origin+'/pt/categoria/estimuladores',{waitUntil:'domcontentloaded'});
   const filter=page.locator('.retail-subnav a[href*="tipo="]').first();
   await filter.waitFor({state:'visible'});
   const href=await filter.getAttribute('href');
   assert.ok(href.startsWith('/pt/catalogo?'));
   await Promise.all([page.waitForURL(u=>u.pathname==='/pt/catalogo'&&u.searchParams.has('tipo'),{timeout:15000}),filter.click()]);
   await page.locator('.real-product-card').first().waitFor({state:'visible',timeout:15000});
   assert.equal(new URL(page.url()).origin,origin);
   console.log('SEARCH_AND_CATEGORY_NAVIGATION=PASS '+engine+' '+profile.name);
   for(const [path,selector] of [
    ['/pt/catalogo','.real-product-card .product-card-actions a[href*="vivelavita.com/pt/fixture-"]'],
    ['/pt/produto/'+productId,'.product-detail a[href*="vivelavita.com/pt/fixture-"]']
   ]){
    const response=await page.goto(origin+path,{waitUntil:'domcontentloaded',timeout:30000});
    assert.equal(response.status(),200,engine+' '+profile.name+' GET '+path);
    const link=page.locator(selector).first();
    await link.waitFor({state:'visible',timeout:20000});
    if(path.startsWith('/pt/produto/'))assert.ok(await link.evaluate(a=>Boolean(a.compareDocumentPosition(document.querySelector('.product-detail h2')) & Node.DOCUMENT_POSITION_FOLLOWING)), 'merchant CTA precedes description');
    const href=await link.getAttribute('href');
    const target=await link.getAttribute('target');
    const rel=await link.getAttribute('rel');
    const url=new URL(href);
    assert.equal(url.protocol,'https:');
    assert.equal(url.hostname,'www.vivelavita.com');
    assert.equal(url.pathname,'/pt/fixture-'+productId);
    assert.equal(url.searchParams.get('af'),'WBOCBOLI');
    assert.equal(url.searchParams.get('utm_campaign'),'feed');
    assert.ok(!target||target==='_self','must open in same tab, not popup');
    assert.ok(rel.includes('sponsored')&&rel.includes('nofollow'),'affiliate disclosure kept');
    if(profile.name==='mobile'&&path==='/pt/catalogo'){
     const width=await page.evaluate(()=>({scrollWidth:document.documentElement.scrollWidth,viewport:innerWidth}));
     assert.ok(width.scrollWidth<=width.viewport+2,engine+' mobile horizontal overflow: '+JSON.stringify(width));
    }
    if(path==='/pt/catalogo')await page.screenshot({path:'qa/'+engine+'-'+profile.name+'-catalog.png'});
    await Promise.all([
     page.waitForURL(url=>url.hostname==='www.vivelavita.com',{timeout:15000}),
     link.click({timeout:15000})
    ]);
    assert.equal(context.pages().length,1,'affiliate navigation must keep one page');
    assert.ok((await page.locator('body').innerText()).includes('LINK_DE_COMPRA_INTERCEPTADO'),'intercepted destination should be shown');
    assert.deepEqual(errors,[],engine+' '+profile.name+' runtime errors');
    assert.deepEqual(unexpectedMerchantRequests,[],'No live merchant traffic');
    passes++;
    console.log('PASS '+engine+' '+profile.name+' '+path+' same-tab ViveLaVita link [redirect mocked; no external click]');
   }
   await context.close();
  }
 }finally{await browser.close()}
}
assert.equal(passes,engines.length*4);
console.log('CROSS_BROWSER_AFFILIATE_QA_PASS='+passes+'/'+(engines.length*4));
