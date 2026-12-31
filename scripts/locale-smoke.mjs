import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {profileHash,sourceHash as coreSourceHash} from "../apps/ecommerce-shop-demo/src/lib/core-content-localization.mjs";
import {contentPolicy,contentSite,contentEngine,approvedMode,projectContent,rawSourceHash,projectText,editorialProduct} from "../apps/ecommerce-shop-demo/src/lib/sevelora-content-policy.mjs";
import {mkdtemp,writeFile,rm,mkdir} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {setTimeout as delay} from "node:timers/promises";
import {createFixture} from "./vivelavita-fixture.mjs";

const data=createFixture(),dir=await mkdtemp(join(tmpdir(),"sevelora-locale-")),fixture=join(dir,"catalog.json");
await writeFile(fixture,JSON.stringify(data));
const textFor=(p,language)=>({
 es:{name:"Artículo de prueba "+p.id,description:"Descripción de prueba "+p.id},
 en:{name:"Test item "+p.id,description:"Test description "+p.id},
 fr:{name:"Article de test "+p.id,description:"Description de test "+p.id},
 de:{name:"Testartikel "+p.id,description:"Testbeschreibung "+p.id}
})[language]||{name:p.name,description:p.description};
const raw=data.products[0],corrected={id:raw.id,brand:raw.brand,name:raw.name+" revista",description:raw.description};
const editorial={rawSourceHash:rawSourceHash(raw),correctedSourceHash:rawSourceHash(corrected),editorialSource:corrected};
assert.equal(editorialProduct(raw,editorial).name,corrected.name);
assert.equal(editorialProduct({...raw,price:999},editorial).name,corrected.name);
assert.equal(editorialProduct({...raw,name:raw.name+" alterado"},editorial).name,raw.name+" alterado");
assert.equal(editorialProduct(raw,{...editorial,correctedSourceHash:"stale"}),raw);
const sourceHash=p=>coreSourceHash(contentPolicy,projectContent(p));
const overlay={schema:1,site:contentSite,engine:contentEngine,profileHash:profileHash(contentPolicy),mode:approvedMode,production_authorized:true,initial_full_approval:true,reviewRequired:[],entries:Object.fromEntries(data.products.map(p=>[p.id,{sourceHash:sourceHash(p),rawSourceHash:rawSourceHash(p),translations:Object.fromEntries(["es","en","fr","de"].map(lang=>[lang,textFor(p,lang)]))}]))};
assert.equal(projectText("Ruído < 60 dB"),"Ruído inferior a 60 dB");
assert.equal(projectText("<script>"),"<script>");
await mkdir(join(dir,"localization"),{mode:0o700});
const overlayPath=join(dir,"localization","catalog.json.translations.json");
await writeFile(overlayPath,JSON.stringify(overlay));
const origin=process.env.NEXT_PUBLIC_SITE_URL||"https://sevelora.eu",base="http://127.0.0.1:3013";
const server=spawn(process.execPath,[resolve("apps/ecommerce-shop-demo/node_modules/next/dist/bin/next"),"start","--port","3013","--hostname","127.0.0.1"],{
 cwd:resolve("apps/ecommerce-shop-demo"),env:{...process.env,VIVELAVITA_CATALOG_PATH:fixture,SEVELORA_GEO_LANGUAGE_ENABLED:"true"},stdio:["ignore","pipe","pipe"]
});
let logs="";server.stdout.on("data",d=>{logs=(logs+d).slice(-6000)});server.stderr.on("data",d=>{logs=(logs+d).slice(-6000)});
async function page(path,country,lang,canon,noindex=false){
 const r=await fetch(base+path,{redirect:"manual",headers:{"x-sevelora-country":country,"accept-language":"zh","x-sevelora-locale":"de","x-sevelora-locale-prefix":"de","x-sevelora-geo":"0"}});
 assert.equal(r.status,200,path);
 assert.equal(r.headers.get("content-language"),lang,path);
 assert.match(r.headers.get("cache-control")||"",/no-store/i);
 const h=await r.text();
 assert.ok(h.includes('<html lang="'+lang+'"'),path+" lang");
 assert.ok(h.includes('rel="canonical" href="'+origin+canon+'"')||(canon==="/"&&h.includes('rel="canonical" href="'+origin+'"')),path+" canonical");
 assert.equal(/name="robots" content="[^"]*noindex/.test(h),noindex,path+" indexability");
 return h;
}
try{
 let ready=false;for(let i=0;i<60;i++){try{if((await fetch(base+"/robots.txt")).ok){ready=true;break}}catch{}await delay(250)}
 assert.ok(ready,logs);
 for(const [country,lang] of [["PT","pt-PT"],["ES","es"],["FR","fr"],["DE","de"],["GB","en"],["BR","en"],["ZZ","en"]]){
  const route="/"+(lang==="pt-PT"?"pt":lang);
  const home=await page("/",country,lang,route+"/inicio");
  assert.ok(home.includes('href="'+route+'/catalogo"'),"Adaptive homepage links to its explicit language");
  const catalog=await page(route+"/catalogo",country,lang,route+"/catalogo");
  const p=data.products[0],expected=textFor(p,lang);
  assert.ok(catalog.includes(expected.name),"localized catalogue "+lang);
  const detail=await page(route+"/produto/"+p.id,country,lang,route+"/produto/"+p.id);
  assert.ok(detail.includes('<h1 lang="'+lang+'">'+expected.name+'</h1>'),"localized product title "+lang);
  assert.ok(detail.includes('<p lang="'+lang+'">'+expected.description+'</p>'),"localized description "+lang);
  assert.ok(detail.includes(p.affiliateUrl.replaceAll("&","&amp;")),"unchanged merchant URL "+lang);
  const response=await fetch(base+"/api/catalogo?lang="+encodeURIComponent(lang));
  assert.equal(response.status,200);
  const api=await response.json(),item=api.products.find(x=>x.id===p.id);
  assert.equal(item.name,expected.name);
  assert.equal(item.description,expected.description);
  for(const key of ["affiliateUrl","image","price","currency","inStock","brand","categories","subcategories"])assert.deepEqual(item[key],p[key],key+" untouched");
  const q=encodeURIComponent(expected.name);
  const filtered=await page(route+"/catalogo?q="+q,country,lang,route+"/catalogo");
  assert.ok(filtered.includes(expected.name),"localized server search "+lang);
  for(const path of ["/catalogo?q=abc&max=50","/produto/"+p.id,"/categoria/"+p.categories[0],"/sobre","/afiliacao"]){
   const retired=await fetch(base+path,{redirect:"manual",headers:{"x-sevelora-country":country}});
   assert.equal(retired.status,308,"Permanent historical route: "+path);
   assert.equal(new URL(retired.headers.get("location"),base).href,base+"/pt"+path);
  }
  const head=await fetch(base+"/catalogo",{method:"HEAD",redirect:"manual",headers:{"x-sevelora-country":country}});
  assert.equal(head.status,308);assert.equal(new URL(head.headers.get("location"),base).pathname,"/pt/catalogo");
  assert.equal(await head.text(),"");
 }
 const localeRows=[["pt","pt-PT","pt-PT"],["es","es","es-ES"],["fr","fr","fr"],["de","de","de"],["en","en","en"]];
 function alternates(html,path,allowed=localeRows){
  const found={};
  for(const [link] of html.matchAll(/<link\b[^>]*>/gi)){
   const code=link.match(/\bhreflang="([^"]+)"/i)?.[1];
   const href=link.match(/\bhref="([^"]+)"/i)?.[1];
   if(code&&href){assert.ok(!Object.hasOwn(found,code),"Duplicate alternate "+code);found[code]=new URL(href.replaceAll("&amp;","&")).href;}
  }
  const expected=Object.fromEntries(allowed.map(([prefix,,code])=>[code,new URL(origin+"/"+prefix+(path==="/" ? "/inicio":path)).href]));
  expected["x-default"]=expected["pt-PT"];
  assert.deepEqual(found,expected,"Reciprocal language cluster "+path);
 }
 async function sitemapUrls(){
  const [xml,alias,txt]=await Promise.all(["/sitemap.xml","/sitemap-search.xml","/sitemap.txt"].map(async path=>{
   const r=await fetch(base+path);assert.equal(r.status,200,path);
   const body=await r.text();return path.endsWith(".txt")?body.trimEnd().split("\n"):[...body.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
  }));
  assert.deepEqual(xml,alias);assert.deepEqual(xml,txt);assert.equal(new Set(xml).size,xml.length);
  return new Set(xml);
 }
 const firstId=data.products[0].id,firstPath="/produto/"+firstId;
 const allUrls=await sitemapUrls();
 assert.ok(!allUrls.has(origin+firstPath)&&!allUrls.has(origin+"/catalogo"));
 const hub=await page("/guias","DE","pt-PT","/guias");
 for(const slug of ["primeira-compra","materiais","privacidade"]){
  const path="/guias/"+slug;
  assert.ok(hub.includes('href="'+path+'"')&&allUrls.has(origin+path));
  const html=await page(path,"DE","pt-PT",path);
  assert.ok(html.includes('"@type":"Article"')&&html.includes('href="/pt/categoria/'));
 }
 const categoryCount=new Set(data.products.flatMap(p=>p.categories)).size;
 assert.equal(allUrls.size,4+5*(4+categoryCount)+5*data.products.length,"Full approved language sitemap");
 for(const [prefix,lang] of localeRows){
  const path="/"+prefix+"/inicio";
  const home=await page(path,"DE",lang,path);
  assert.ok(home.includes('href="/'+prefix+'/catalogo"'));
  const portugueseHeadline=/<h1>Sex shop online<br\s*\/?><strong>em Portugal<span>\.<\/span><\/strong><\/h1>/;
  assert.equal(portugueseHeadline.test(home),prefix==="pt","Portuguese search heading stays in Portuguese");
  if(prefix==="pt"){
   assert.ok(home.includes("<title>Sex shop online em Portugal – compara preços | Sevelora</title>"));
   assert.ok(home.includes('href="/guias/primeira-compra#precos">compara preços em euros por categoria</a>'));
   assert.ok(home.includes('href="/pt/catalogo?max=50">artigos até 50 €</a>'));
  }
  alternates(home,"/");
  const cat="/"+prefix+"/catalogo",h=await page(cat,"PT",lang,cat);
  alternates(h,"/catalogo");
  assert.ok(h.includes('href="/'+prefix+'/produto/'));
  const detail=firstPath;
  const product=await page("/"+prefix+detail,"PT",lang,"/"+prefix+detail);
  alternates(product,detail);
  assert.ok(product.includes('data-price-item="'+firstId+'"'),"Approved comparison for "+prefix);
  assert.equal(product.includes('data-comparison="'),prefix==="pt","Portuguese advice stays on its own page");
  const related=product.split('class="shell buying-notes"')[1]?.split("</section>")[0]??"";
  const links=[...related.matchAll(/href="([^"]+)"/g)].map(m=>m[1]).filter(h=>h.includes("/produto/"));
  assert.ok(links.length>0&&links.length<=3&&links.every(h=>h.startsWith("/"+prefix+"/produto/")&&h!=="/"+prefix+detail&&allUrls.has(origin+h)));
  assert.ok(product.includes('<h1 lang="'+lang+'">'+textFor(data.products[0],lang).name+'</h1>'),"explicit product language");
  assert.ok(product.includes('"url":"'+origin+"/"+prefix+detail+'"'),"Product structured data must identify its canonical language URL");
  const category=data.products[0].categories[0];
  const categoryPath="/"+prefix+"/categoria/"+category;
  const categoryHtml=await page(categoryPath,"PT",lang,categoryPath);
  alternates(categoryHtml,"/categoria/"+category);
  assert.ok(categoryHtml.includes(textFor(data.products[0],lang).name),"localized category");
  assert.equal(categoryHtml.includes('aria-label="Artigos por orçamento"'),prefix==="pt","Portuguese budget shortcuts remain localized");
  for(const info of ["/sobre","/afiliacao"]){
   const infoHtml=await page("/"+prefix+info,"PT",lang,"/"+prefix+info);alternates(infoHtml,info);
   assert.ok(allUrls.has(origin+"/"+prefix+info));
  }
  const guide=await page("/"+prefix+"/guias","PT",lang,"/guias",true);
  assert.ok(!/hreflang="/i.test(guide),"Untranslated guide must not publish alternate annotations");
  assert.ok(!allUrls.has(origin+"/"+prefix+"/guias"));
  for(const p of data.products)assert.ok(allUrls.has(origin+"/"+prefix+"/produto/"+p.id),"Missing approved product URL");
 }
 const firstAlias=await fetch(base+firstPath,{redirect:"manual",headers:{"x-sevelora-country":"DE"}});
 assert.equal(firstAlias.status,308);assert.equal(new URL(firstAlias.headers.get("location"),base).pathname,"/pt"+firstPath);
 alternates(await page("/pt"+firstPath,"DE","pt-PT","/pt"+firstPath),firstPath);
 console.log("INTERNATIONAL_APPROVED_SITEMAP=PASS urls="+allUrls.size);
 // Indexed Portuguese and Spanish landing pages must not share an identical title.
 const expectedTitles=[
  ["/pt/catalogo","pt-PT","Catálogo de artigos íntimos · Sex Shop | Sevelora"],
  ["/es/catalogo","es","Catálogo de juguetes sexuales · Sex Shop | Sevelora"],
  ["/pt/categoria/masturbadores","pt-PT","Masturbadores para homem · Sex Shop | Sevelora"],
  ["/es/categoria/masturbadores","es","Masturbadores masculinos · Sex Shop | Sevelora"]
 ];
 const titles=new Set();
 for(const [path,lang,expected] of expectedTitles){
  const html=await page(path,"DE",lang,path);
  const title=html.match(/<title>([^<]*)<\/title>/)?.[1];
  assert.equal(title,expected,path+" title");
  assert.ok(html.includes('property="og:title" content="'+expected+'"'),path+" social title");
  assert.ok(!titles.has(title),path+" duplicate title");
  titles.add(title);
 }
 console.log("LOCALIZED_SEO_TITLES=PASS unique="+titles.size);
 const independent=await page("/categoria/vitalidade-sexual","FR","pt-PT","/categoria/vitalidade-sexual",true);
 assert.ok(!independent.includes('"@type":"Offer"'));
 for(const path of ["/pt/inicio","/es/inicio","/pt/catalogo","/es/catalogo"]){
  const txt=await(await fetch(base+"/sitemap.txt")).text();assert.ok(txt.split("\n").includes(origin+path));
 }
 const first=data.products[0];
 const correctedFirst={id:first.id,brand:first.brand,name:first.name+" revista",description:first.description};
 const originalRow=structuredClone(overlay.entries[first.id]);
 overlay.entries[first.id]={...originalRow,sourceHash:sourceHash({...first,...correctedFirst}),
   correctedSourceHash:rawSourceHash(correctedFirst),editorialSource:correctedFirst};
 await writeFile(overlayPath,JSON.stringify(overlay));
 let edited=await (await fetch(base+"/api/catalogo?lang=pt-PT")).json();
 assert.equal(edited.products.find(x=>x.id===first.id).name,correctedFirst.name,"approved Portuguese correction");
 edited=await (await fetch(base+"/api/catalogo?lang=en")).json();
 assert.equal(edited.products.find(x=>x.id===first.id).name,textFor(first,"en").name,"translation resolves corrected source");
 overlay.entries[first.id]={...structuredClone(originalRow),sourceHash:"invalidated-source-text"};
 await writeFile(overlayPath,JSON.stringify(overlay));
 let fallback=await (await fetch(base+"/api/catalogo?lang=es")).json();
 assert.equal(fallback.products.find(x=>x.id===first.id).name,first.name,"stale translation rejected");
 const invalidUrls=await sitemapUrls();
 assert.equal(invalidUrls.size,allUrls.size-4,"Invalidate precisely four stale foreign product URLs");
 for(const prefix of ["es","en","fr","de"]){
  const lang=prefix;
  const invalidPath="/"+prefix+firstPath;
  assert.ok(!invalidUrls.has(origin+invalidPath));
  const invalid=await page(invalidPath,"PT",lang,"/pt"+firstPath,true);
  assert.ok(!invalid.includes('data-price-item="'),"No translated price notes for an unapproved item");
  assert.ok(!/hreflang="/i.test(invalid),"No alternate annotations on a fallback page");
  assert.ok(invalid.includes('<h1 lang="pt-PT">'+first.name+'</h1>'));
 }
 alternates(await page("/pt"+firstPath,"DE","pt-PT","/pt"+firstPath),firstPath,localeRows.filter(x=>x[0]==="pt"));
 const retiredFallback=await fetch(base+firstPath,{redirect:"manual",headers:{"x-sevelora-country":"DE"}});
 assert.equal(retiredFallback.status,308);assert.equal(new URL(retiredFallback.headers.get("location"),base).pathname,"/pt"+firstPath);
 console.log("INTERNATIONAL_STALE_TRANSLATION_EXCLUSION=PASS");
 await writeFile(overlayPath,JSON.stringify({...overlay,mode:"google-languageapp-candidates-v1",production_authorized:false}));
 const staged=await (await fetch(base+"/api/catalogo?lang=fr")).json();
 assert.equal(staged.products.find(x=>x.id===first.id).name,first.name,"private candidate cache must never render");
 const candidateUrls=await sitemapUrls();
 assert.ok([...candidateUrls].every(url=>!/^\/(es|en|fr|de)\/produto\//.test(new URL(url).pathname)),"Candidate cache must never enter foreign product sitemap");
 await page("/fr"+firstPath,"PT","fr","/pt"+firstPath,true);
 await writeFile(overlayPath,"not-json");
 fallback=await (await fetch(base+"/api/catalogo?lang=es")).json();
 assert.equal(fallback.products.find(x=>x.id===first.id).name,first.name,"malformed overlay fails closed");
 assert.deepEqual(await sitemapUrls(),candidateUrls,"Malformed overlay must fail closed in all sitemap formats");
 await writeFile(overlayPath,JSON.stringify({...overlay,entries:{...overlay.entries,[first.id]:originalRow}}));
 assert.deepEqual(await sitemapUrls(),allUrls,"Reapproved source restores exact language URLs");
 console.log("LOCALIZED_PRODUCT_CONTENT=PASS synthetic fixtures; source identity and offers preserved");
 console.log("LOCALE_COUNTRY_AND_EXPLICIT_ROUTES=PASS");
}finally{server.kill("SIGTERM");await rm(dir,{recursive:true,force:true})}
