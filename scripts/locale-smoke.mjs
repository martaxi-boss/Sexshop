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
  await page("/",country,lang,"/");
  const catalog=await page("/catalogo",country,lang,"/catalogo");
  const p=data.products[0],expected=textFor(p,lang);
  assert.ok(catalog.includes(expected.name),"localized catalogue "+lang);
  const detail=await page("/produto/"+p.id,country,lang,"/produto/"+p.id);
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
  const filtered=await page("/catalogo?q="+q,country,lang,"/catalogo");
  assert.ok(filtered.includes(expected.name),"localized server search "+lang);
 }
 for(const [prefix,lang] of [["pt","pt-PT"],["es","es"],["fr","fr"],["de","de"],["en","en"]]){
  const indexable=prefix==="pt"||prefix==="es";
  const path="/"+prefix+"/inicio";
  const home=await page(path,"DE",lang,indexable?path:"/",!indexable);
  assert.ok(home.includes('href="/'+prefix+'/catalogo"'));
  if(indexable){
   const links=[...home.matchAll(/<link\b[^>]*>/gi)].map(m=>m[0]);
   for(const [code,destination] of [["pt-PT","/pt/inicio"],["es-ES","/es/inicio"],["x-default","/"]]){
    assert.ok(links.some(link=>{
     const href=link.match(/\bhref="([^"]+)"/i)?.[1];
     return link.toLowerCase().includes('hreflang="'+code.toLowerCase()+'"')&&href&&new URL(href).href===new URL(origin+destination).href;
    }),code+" alternate URL");
   }
  }
  const cat="/"+prefix+"/catalogo",h=await page(cat,"PT",lang,indexable?cat:"/catalogo",!indexable);
  assert.ok(h.includes('href="/'+prefix+'/produto/'));
  const id=data.products[0].id,detail="/produto/"+id;
  const product=await page("/"+prefix+detail,"PT",lang,detail,true);
  assert.ok(product.includes('<h1 lang="'+lang+'">'+textFor(data.products[0],lang).name+'</h1>'),"explicit product language");
  const category=data.products[0].categories[0];
  const categoryPath="/"+prefix+"/categoria/"+category;
  const categoryHtml=await page(categoryPath,"PT",lang,indexable?categoryPath:"/categoria/"+category,!indexable);
  assert.ok(categoryHtml.includes(textFor(data.products[0],lang).name),"localized category");
 }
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
 overlay.entries[first.id]=originalRow;
 overlay.entries[first.id].sourceHash="invalidated-source-text";
 await writeFile(overlayPath,JSON.stringify(overlay));
 let fallback=await (await fetch(base+"/api/catalogo?lang=es")).json();
 assert.equal(fallback.products.find(x=>x.id===first.id).name,first.name,"stale translation rejected");
 await writeFile(overlayPath,JSON.stringify({...overlay,mode:"google-languageapp-candidates-v1",production_authorized:false}));
 const staged=await (await fetch(base+"/api/catalogo?lang=fr")).json();
 assert.equal(staged.products.find(x=>x.id===first.id).name,first.name,"private candidate cache must never render");
 await writeFile(overlayPath,"not-json");
 fallback=await (await fetch(base+"/api/catalogo?lang=es")).json();
 assert.equal(fallback.products.find(x=>x.id===first.id).name,first.name,"malformed overlay fails closed");
 console.log("LOCALIZED_PRODUCT_CONTENT=PASS synthetic fixtures; source identity and offers preserved");
 console.log("LOCALE_COUNTRY_AND_EXPLICIT_ROUTES=PASS");
}finally{server.kill("SIGTERM");await rm(dir,{recursive:true,force:true})}
