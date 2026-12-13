import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {mkdtemp,writeFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {setTimeout as delay} from "node:timers/promises";
import {createFixture} from "./vivelavita-fixture.mjs";

const data=createFixture(),dir=await mkdtemp(join(tmpdir(),"sevelora-locale-")),fixture=join(dir,"catalog.json");
await writeFile(fixture,JSON.stringify(data));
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
  await page("/catalogo",country,lang,"/catalogo");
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
  await page("/"+prefix+detail,"PT",lang,detail,true);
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
 console.log("LOCALE_COUNTRY_AND_EXPLICIT_ROUTES=PASS");
}finally{server.kill("SIGTERM");await rm(dir,{recursive:true,force:true})}
