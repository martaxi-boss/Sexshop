import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {mkdtemp,writeFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {setTimeout as delay} from "node:timers/promises";
import {createFixture} from "./vivelavita-fixture.mjs";

const data=createFixture(),products=data.products;
const dir=await mkdtemp(join(tmpdir(),"sevelora-pagination-"));
const fixture=join(dir,"catalog.json");
await writeFile(fixture,JSON.stringify(data));
const base="http://127.0.0.1:3012",origin=process.env.NEXT_PUBLIC_SITE_URL||"https://sevelora.eu";
const server=spawn(process.execPath,[resolve("apps/ecommerce-shop-demo/node_modules/next/dist/bin/next"),"start","--port","3012","--hostname","127.0.0.1"],{
  cwd:resolve("apps/ecommerce-shop-demo"),env:{...process.env,VIVELAVITA_CATALOG_PATH:fixture},stdio:["ignore","pipe","pipe"]
});
let logs="";
server.stdout.on("data",d=>{logs=(logs+d).slice(-5000);});
server.stderr.on("data",d=>{logs=(logs+d).slice(-5000);});
try{
  let ready=false;
  for(let i=0;i<60;i++){
    try{if((await fetch(base+"/robots.txt")).ok){ready=true;break;}}catch{}
    await delay(250);
  }
  assert.ok(ready,"Built server did not start: "+logs);
  async function crawl(start,expected){
    const seen=new Set(),pages=new Set();let path=start;
    while(path){
      assert.ok(!pages.has(path),"Pagination loop at "+path);pages.add(path);
      const response=await fetch(base+path);
      assert.equal(response.status,200,path);
      const html=await response.text();
      const canonical=html.match(/<link rel="canonical" href="([^"]+)"/)?.[1]?.replaceAll("&amp;","&");
      assert.equal(canonical,origin+path,"Pagination needs its own canonical: "+path);
      const ids=new Set([...html.matchAll(/href="\/pt\/produto\/(\d+(?:-\d+)?)"/g)].map(m=>m[1]));
      assert.ok(ids.size>0&&ids.size<=24,"Expected one nonempty page of at most 24 products: "+path);
      for(const id of ids){assert.ok(!seen.has(id),"Repeated product on separate pages: "+id);seen.add(id);}
      path=html.match(/<a\b[^>]*href="([^"]+)"[^>]*>Mostrar mais produtos/)?.[1]?.replaceAll("&amp;","&");
      assert.ok(pages.size<=20,"Unbounded pagination");
    }
    assert.deepEqual([...seen].sort(),expected.map(p=>p.id).sort(),"Products missing from plain HTML links: "+start);
    console.log("PAGINATION_CRAWL_PASS="+start+" pages="+pages.size+" products="+seen.size);
  }
  await crawl("/pt/catalogo",products);
  const xml=await (await fetch(base+"/sitemap.xml")).text();
  const xmlUrls=[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
  const txtResponse=await fetch(base+"/sitemap.txt");
  assert.equal(txtResponse.status,200);
  assert.match(txtResponse.headers.get("content-type"),/^text\/plain; charset=utf-8$/i);
  const txt=await txtResponse.text(),txtUrls=txt.trimEnd().split("\n");
  assert.ok(!txt.startsWith("\uFEFF"),"Text sitemap must not contain a BOM");
  assert.deepEqual(txtUrls,xmlUrls,"XML and TXT must expose the same live URLs in the same order");
  const alternateResponse=await fetch(base+"/sitemap-search.xml");
  assert.equal(alternateResponse.status,200);
  assert.match(alternateResponse.headers.get("content-type"),/^application\/xml; charset=utf-8$/i);
  const alternateXml=await alternateResponse.text();
  const alternateUrls=[...alternateXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
  assert.deepEqual(alternateUrls,txtUrls,"Alternative XML must expose the same live URLs in the same order");
  assert.equal((await fetch(base+"/sitemap-search.xml",{method:"POST"})).status,405);
  const forbiddenIds=['999999999999'];
  assert.ok(products.every(p=>!forbiddenIds.includes(p.id)),"Unknown product present in catalog fixture");
  for(const id of forbiddenIds)assert.equal((await fetch(base+'/produto/'+id)).status,404,"Unknown product detail must be 404: "+id);
  const categoryCount=new Set(products.map(p=>p.categories[0])).size;
  assert.equal(new Set(txtUrls).size,4+5*(4+categoryCount)+products.length,"Four guides, five translated editorial variants and PT product URLs without a foreign overlay appear once");
  assert.ok(!txtUrls.some(url=>url.endsWith('/categoria/bdsm')),"Retired category must not appear in sitemap");
  assert.ok(!txtUrls.some(url=>forbiddenIds.some(id=>url.endsWith('/produto/'+id))),"Unknown products must not appear in sitemap");
  assert.ok(txtUrls.every(url=>url===origin||url.startsWith(origin+"/")),"Only canonical public URLs");
  const txtHead=await fetch(base+"/sitemap.txt",{method:"HEAD"});
  assert.equal(txtHead.status,200);assert.equal(await txtHead.text(),"");
  assert.equal((await fetch(base+"/sitemap.txt",{method:"POST"})).status,405);
  const robots=await (await fetch(base+"/robots.txt")).text();
  for(const path of ["sitemap-search.xml","sitemap.txt"])assert.ok(robots.includes("Sitemap: "+origin+"/"+path));
  assert.ok(!robots.includes("Sitemap: "+origin+"/sitemap.xml"));
  console.log("SITEMAP_XML_TXT_PARITY=PASS urls="+txtUrls.length);
  for(const category of new Set(products.map(p=>p.categories[0])))
    await crawl("/pt/categoria/"+category,products.filter(p=>p.categories.includes(category)));
  for(const path of ["/catalogo?pagina=999999","/categoria/estimuladores?pagina=999999"])
    assert.equal((await fetch(base+path)).status,404,"Out-of-range page must return 404");
  const filtered=await fetch(base+"/catalogo?categoria=estimuladores&pagina=2");
  assert.equal(filtered.status,200,"Category-filter pagination fallback");
  console.log("PAGINATION_HTTP_REGRESSION=PASS");
  // Prices and links must follow the same live catalog as the detail page.
  const rendered=async path=>{
    const response=await fetch(base+path);
    assert.equal(response.status,200,path);
    return (await response.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"");
  };
  const guidePath="/guias/primeira-compra";
  const guide=await rendered(guidePath);
  const budgetPage=await rendered("/pt/catalogo?categoria=estimuladores&max=25");
  assert.ok(budgetPage.includes('href="/pt/catalogo?categoria=estimuladores&amp;max=25&amp;pagina=2"'),"Budget retained in pagination");
  const secondBudgetPage=await rendered("/pt/catalogo?categoria=estimuladores&max=25&pagina=2");
  assert.ok(secondBudgetPage.includes('href="/pt/catalogo?categoria=estimuladores&amp;max=25"'),"Budget retained on previous page");
  const groups=new Set(products.map(p=>p.categories[0]));
  const budgetRow=(html,slug)=>html.split('data-budget-category="'+slug+'">')[1]?.split("</tr>")[0]??"";
  const budgetValues=(html,slug)=>[...budgetRow(html,slug).matchAll(/data-budget-count="(\d+)"/g)].map(m=>Number(m[1]));
  assert.ok(guide.indexOf('id="precos"')<guide.indexOf("Começa por uma diferença que importe"),"Price answers before editorial details");
  assert.equal((guide.match(/data-price-category=/g)||[]).length,groups.size);
  assert.ok((await rendered("/pt/inicio")).includes('href="'+guidePath+'#precos"'));
  for(const category of groups){
    const group=products.filter(p=>p.categories[0]===category);
    const marker='data-price-category="'+category+'" data-count="'+group.length+'"';
    assert.ok(guide.includes(marker) && (await rendered("/pt/categoria/"+category)).includes(marker));
    assert.deepEqual(budgetValues(guide,category),[group.length,group.length,group.length],"All fixture products cost 20 EUR");
    const item=group[0],detail=await rendered("/pt/produto/"+item.id);
    assert.ok(detail.includes('data-price-item="'+item.id+'" data-price-cents="2000" data-median-cents="2000"'));
    assert.ok(detail.includes('href="/pt/categoria/'+category+'"'));
  }
  const removed=products.at(-1);
  await writeFile(fixture,JSON.stringify({...data,products:products.slice(0,-1)}));
  const updated=await Promise.all(["/sitemap.xml","/sitemap-search.xml","/sitemap.txt"].map(async path=>{
    const body=await (await fetch(base+path)).text();
    return path.endsWith(".txt")?body.trimEnd().split("\n"):[...body.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
  }));
  assert.deepEqual(updated[0],updated[1],"Original and alternate XML must track a feed update");
  assert.deepEqual(updated[0],updated[2],"XML and TXT must track a feed update");
  const remainingCategories=new Set(products.slice(0,-1).map(p=>p.categories[0])).size;
  assert.equal(updated[0].length,(products.length-1)+4+5*(4+remainingCategories));
  assert.ok(!updated[0].includes(origin+"/produto/"+removed.id));
  assert.ok(!updated[0].includes(origin+"/pt/produto/"+removed.id));
  assert.ok(updated[0].every(url=>!/^\/(es|en|fr|de)\/produto\//.test(new URL(url).pathname)),"Unapproved foreign products must not enter the sitemap");
  console.log("SITEMAP_LIVE_SYNC=PASS urls="+updated[0].length);
  const isolated=products.slice(0,6).map((p,i)=>({...p,price:[5,9.99,10,20,50,100][i],subcategories:["vibradores"]}));
  isolated[4].inStock=false;
  isolated[5].price=null;
  const swap=async rows=>writeFile(fixture,JSON.stringify({...data,products:rows}));
  await swap(isolated);
  const [first,second,third,fourth,out,noPrice]=isolated;
  const productPath="/pt/produto/"+first.id;
  const before=await rendered(productPath);
  assert.ok(before.includes('data-price-cents="500" data-median-cents="1000"'),"Round half cents on even sets");
  assert.ok(before.includes('href="/pt/produto/'+second.id+'"')&&!before.includes('href="/pt/produto/'+out.id+'"'));
  assert.ok(!(await rendered("/pt/produto/"+noPrice.id)).includes("data-price-item="));
  const next={...third,id:"999999991",name:"Exemplo de reposição",price:15};
  await swap([first,next,fourth]);
  const after=await rendered(productPath);
  assert.ok(after.includes('data-median-cents="1500"')&&after.includes('href="/pt/produto/'+next.id+'"'));
  assert.ok(!after.includes('href="/pt/produto/'+second.id+'"'));
  assert.ok((await rendered(guidePath)).includes('data-count="3" data-median-cents="1500"'));
  const category=first.categories[0];
  const budgetUrl=limit=>"/pt/catalogo?categoria="+category+"&max="+limit;
  const productIds=async path=>{
   const html=await rendered(path);
   const ids=new Set([...html.matchAll(/href="\/pt\/produto\/(\d+(?:-\d+)?)"/g)].map(m=>m[1]));
   assert.ok(html.includes('name="robots" content="noindex, follow"'),"Filtered URL must not be indexed");
   return [...ids].sort();
  };
  const budgetFixture=[{...first,price:25},{...next,price:50},{...fourth,price:100},{...out,price:1,inStock:false},{...noPrice,price:null}];
  await swap(budgetFixture);
  const budgetGuide=await rendered(guidePath);
  assert.deepEqual(budgetValues(budgetGuide,category),[1,2,3],"Inclusive thresholds exclude unavailable or unpriced products");
  for(const [limit,expected] of [[25,[first.id]],[50,[first.id,next.id]],[100,[first.id,next.id,fourth.id]]]){
   assert.ok(budgetGuide.includes('href="'+budgetUrl(limit).replace("&","&amp;")+'"'),"Budget link missing");
   assert.deepEqual(await productIds(budgetUrl(limit)),expected.sort(),"Budget page follows same selection");
  }
  assert.equal((await fetch(base+budgetUrl(25)+"&pagina=2")).status,404,"Out of range filtered page");
  assert.ok((await rendered("/pt/categoria/"+category)).includes('href="'+budgetUrl(25).replace("&","&amp;")+'"'));
  await swap(budgetFixture.map(p=>({...p,price:p.price===100?100.01:p.price})));
  assert.deepEqual(budgetValues(await rendered(guidePath),category),[1,2,2],"Above a budget is excluded");
  assert.deepEqual(await productIds(budgetUrl(100)),[first.id,next.id].sort());
  assert.equal((await fetch(base+"/pt/produto/"+second.id)).status,404);
  await swap([first]);
  assert.ok(!(await rendered(productPath)).includes("data-price-item="),"Do not compare a product to itself");
  await swap([]);
  const emptyGuide=await rendered(guidePath);
  assert.ok(!emptyGuide.includes("data-price-category=")&&!emptyGuide.includes("data-budget-category="),"No stale price or budget table");
  console.log("SELECTION_PRICE_AND_REPLENISHMENT=PASS categories="+groups.size);
}finally{
  server.kill("SIGTERM");
  await rm(dir,{recursive:true,force:true});
}
