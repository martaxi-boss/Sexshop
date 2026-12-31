import assert from "node:assert/strict";
import {spawn,execFile} from "node:child_process";
import {createServer,request} from "node:http";
import {mkdtemp,writeFile,readFile,mkdir,rm} from "node:fs/promises";
import {join,resolve} from "node:path";
import {tmpdir} from "node:os";
import {promisify} from "node:util";
import {setTimeout as delay} from "node:timers/promises";
import {createFixture} from "./vivelavita-fixture.mjs";

const exec=promisify(execFile);
const [baseline,candidate,output,lighthouse]=process.argv.slice(2);
assert.ok(baseline&&candidate&&output&&lighthouse,"Usage: baseline candidate output lighthouse");
const out=resolve(output);
await mkdir(out,{recursive:true});
const tmp=await mkdtemp(join(tmpdir(),"home-perf-"));
const fixture=join(tmp,"catalog.json");
const data=createFixture(),remote="https://www.vivelavita.com/data/productos/fixture.jpg";
await writeFile(fixture,JSON.stringify({...data,products:data.products.map(p=>({...p,image:remote}))}),{mode:0o600});
// Same synthetic raster response for both builds, so no merchant image traffic.
// Measure the image component's client overhead, not the remote CDN.
const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0yQAAAAASUVORK5CYII=","base64");
const processes=[],proxies=[];
async function start(dir,port,proxyPort){
  const app=resolve(dir,"apps/ecommerce-shop-demo");
  const child=spawn(process.execPath,[join(app,"node_modules/next/dist/bin/next"),"start","--port",String(port),"--hostname","127.0.0.1"],{
    cwd:app,env:{...process.env,VIVELAVITA_CATALOG_PATH:fixture},stdio:["ignore","pipe","pipe"]
  });
  processes.push(child);
  let logs="";
  for(const stream of [child.stdout,child.stderr])stream.on("data",d=>{logs=(logs+d).slice(-6000)});
  let ready=false;
  for(let i=0;i<80;i++){
    try{if((await fetch("http://127.0.0.1:"+port+"/",{signal:AbortSignal.timeout(2000)})).ok){ready=true;break}}catch{}
    if(child.exitCode!==null)break;
    await delay(250);
  }
  assert.ok(ready,"Server not ready: "+logs);
  const proxy=createServer((req,res)=>{
    const u=new URL(req.url,"http://127.0.0.1");
    if(u.pathname==="/_next/image"){
      if(u.searchParams.get("url")!==remote){res.writeHead(400);res.end();return}
      res.writeHead(200,{"Content-Type":"image/png","Content-Length":png.length,"Cache-Control":"no-store"});res.end(png);return;
    }
    const upstream=request({hostname:"127.0.0.1",port,path:req.url,method:req.method,headers:req.headers},r=>{
      res.writeHead(r.statusCode,r.headers);r.pipe(res);
    });
    upstream.on("error",()=>{if(!res.headersSent)res.writeHead(502);res.end()});
    req.pipe(upstream);
  });
  proxies.push(proxy);
  await new Promise((ok,fail)=>{proxy.once("error",fail);proxy.listen(proxyPort,"127.0.0.1",ok)});
  return "http://127.0.0.1:"+proxyPort;
}
function imageContract(html){
  return [...html.matchAll(/<img\b[^>]*>/g)].map(m=>m[0])
    .filter(tag=>tag.includes("/_next/image?"))
    .map(tag=>{
      const attrs=Object.fromEntries([...tag.matchAll(/([\w:-]+)="([^"]*)"/g)].map(m=>[m[1].toLowerCase(),m[2]]));
      assert.ok(attrs.alt&&attrs.src&&attrs.srcset&&attrs.sizes&&attrs.width&&attrs.height&&attrs.loading);
      return Object.fromEntries(["alt","src","srcset","sizes","width","height","loading","fetchpriority","decoding"].map(k=>[k,attrs[k]||""]));
    });
}
const results={baseline:[],candidate:[]};
try{
  const urls={baseline:await start(baseline,3014,3024),candidate:await start(candidate,3015,3025)};
  const pages={};
  for(const [name,url] of Object.entries(urls)){
    const response=await fetch(url);assert.equal(response.status,200);
    const html=await response.text();
    pages[name]=imageContract(html);
    assert.ok(pages[name].length>=5,"Optimized images absent");
    assert.ok(pages[name].some(p=>p.fetchpriority==="high"&&p.loading==="eager"));
    assert.ok(pages[name].some(p=>p.loading==="lazy"));
    assert.ok((html.includes('href="/pt/catalogo"')||html.includes('href="/catalogo"'))&&html.includes('rel="sponsored nofollow noopener"'));
    const img=await fetch(url+pages[name][0].src.replaceAll("&amp;","&"));
    assert.equal(img.status,200);assert.equal(img.headers.get("content-type"),"image/png");
  }
  assert.deepEqual(pages.candidate,pages.baseline,"Responsive image contract changed");
  console.log("HOME_IMAGE_CONTRACT=PASS optimized="+pages.candidate.length);
  for(let round=0;round<3;round++){
    for(const name of (round%2?["candidate","baseline"]:["baseline","candidate"])){
      const path=join(out,name+"-"+(round+1)+".json");
      await exec(lighthouse,[urls[name],"--quiet","--only-categories=performance,seo,accessibility,best-practices",
        "--chrome-flags=--headless --no-sandbox --disable-dev-shm-usage","--output=json","--output-path="+path],
        {timeout:180000,maxBuffer:2_000_000});
      const report=JSON.parse(await readFile(path,"utf8"));
      assert.ok(!report.runtimeError,JSON.stringify(report.runtimeError));
      const a=report.audits,metric=k=>a[k]?.numericValue??null;
      const scriptBytes=a["resource-summary"]?.details?.items?.find(i=>i.resourceType==="script")?.transferSize??null;
      const result={performance:Math.round(report.categories.performance.score*100),
        seo:Math.round(report.categories.seo.score*100),accessibility:Math.round(report.categories.accessibility.score*100),
        tbt_ms:metric("total-blocking-time"),lcp_ms:metric("largest-contentful-paint"),cls:metric("cumulative-layout-shift"),
        main_thread_ms:metric("mainthread-work-breakdown"),js_bootup_ms:metric("bootup-time"),script_bytes:scriptBytes};
      for(const key of ["tbt_ms","lcp_ms","cls"])assert.ok(Number.isFinite(result[key]),"Missing metric "+key);
      results[name].push(result);console.log("HOME_BENCHMARK="+JSON.stringify({name,round:round+1,...result}));
    }
  }
  // Test actual link text, mobile labels and footer affordances on the
  // same isolated build. The fixture never contacts the partner.
  const catalogReport=join(out,"candidate-catalog.json");
  await exec(lighthouse,[urls.candidate+"/pt/catalogo","--quiet","--only-categories=accessibility",
    "--chrome-flags=--headless --no-sandbox --disable-dev-shm-usage","--output=json","--output-path="+catalogReport],
    {timeout:180000,maxBuffer:2_000_000});
  for(const name of ["candidate-1.json","candidate-2.json","candidate-3.json","candidate-catalog.json"]){
    const r=JSON.parse(await readFile(join(out,name),"utf8"));
    assert.ok(!r.runtimeError&&r.categories.accessibility.score!=null,"Missing accessibility report");
    const problems=r.categories.accessibility.auditRefs.map(({id})=>r.audits[id]).filter(a=>a.score===0);
    console.log("ACCESSIBILITY_RESULT="+JSON.stringify({name,score:r.categories.accessibility.score,
      problems:problems.map(a=>({id:a.id,count:a.details?.items?.length,selector:a.details?.items?.[0]?.node?.selector}))}));
    for(const id of ["label-content-name-mismatch","link-in-text-block","heading-order"]){
      assert.ok(r.audits[id]?.score===1||r.audits[id]?.scoreDisplayMode==="notApplicable",name+" "+id);
    }
  }
  function median(rows,key){const v=rows.map(r=>r[key]).filter(Number.isFinite).sort((a,b)=>a-b);return v.length===3?v[1]:null}
  const keys=Object.keys(results.baseline[0]),summary={};
  for(const name of Object.keys(results))summary[name]=Object.fromEntries(keys.map(k=>[k,median(results[name],k)]));
  const b=summary.baseline,c=summary.candidate;
  const noRegression=c.seo>=b.seo&&c.accessibility>=b.accessibility&&c.cls<=b.cls+0.02&&c.cls<=0.1&&c.lcp_ms<=Math.max(b.lcp_ms+150,b.lcp_ms*1.15)&&c.performance>=b.performance-3;
  const reduction=(b.tbt_ms-c.tbt_ms>=10)||(Number.isFinite(b.script_bytes)&&Number.isFinite(c.script_bytes)&&b.script_bytes>c.script_bytes);
  const decision={...summary,image_contract:"pass",no_regression:noRegression,measurable_reduction:reduction,eligible_for_review:noRegression&&reduction,scope:"isolated synthetic fixture; production measurement still required"};
  await writeFile(join(out,"summary.json"),JSON.stringify(decision,null,2)+"\n");
  console.log("HOME_BENCHMARK_SUMMARY="+JSON.stringify(decision));
  assert.ok(noRegression,"Isolated benchmark detected a regression");
}finally{
  for(const p of proxies)p.close();
  for(const child of processes)child.kill("SIGTERM");
  await rm(tmp,{recursive:true,force:true});
}
