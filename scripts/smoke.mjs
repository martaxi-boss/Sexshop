import assert from "node:assert/strict";
const launch = process.env.NEXT_PUBLIC_LAUNCH === "true";
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://sevelora.eu";
const base = process.env.BASE_URL ?? "http://127.0.0.1:3001";
const routes = [
  ["/","Sex shop online"],
  ["/catalogo","Todos os produtos"],
  ["/categoria/estimuladores","Vibradores"],
  ["/categoria/masturbadores","Masturbadores"],
  ["/categoria/aneis","Anéis Penianos"],
  ["/categoria/casais","Brinquedos a Dois"],
  ["/categoria/anal","Prazer Anal"],
  ["/categoria/bem-estar","Lubrificantes"],
  ["/guias","Descobrir é natural"],
  ["/sobre","sem complicações"],
  ["/afiliacao","Como funciona"]
];
for (const [path,needle] of routes) {
  const target=path==="/"?"/pt/inicio":path==="/guias"?path:"/pt"+path;
  if(path!=="/"&&path!=="/guias"){
    const alias=await fetch(base+path,{redirect:"manual"});
    assert.equal(alias.status,308,"Retired alias: "+path);
    assert.equal(new URL(alias.headers.get("location"),base).pathname,target);
  }
  const response = await fetch(base+(path==="/"||path==="/guias"?path:target),{redirect:"manual"});
  assert.equal(response.status,200,"GET "+path+": "+response.status);
  const html=await response.text();
  assert.match(html,/property="og:image" content="[^"]+\/share-image"/,"Missing share image: "+path);
  assert.match(html,/property="og:url" content="https?:\/\/[^"]+"/,"Missing OG URL: "+path);
  assert.ok(html.includes('type="application/ld+json"'),"Missing structured data: "+path);
  if(launch)assert.match(response.headers.get("strict-transport-security")??"",/max-age=31536000/,"Missing HSTS: "+path);
  assert.ok(html.includes(needle),"Missing content in "+path+": "+needle);
  assert.ok(!html.includes("DemoShop Nuvi"),"Old brand leaked in "+path);
  assert.ok(!html.includes("Secure checkout"),"Checkout leaked in "+path);
  assert.ok(!html.includes("venturefield-jacket"),"Old product leaked in "+path);
  const robotsMeta=html.match(/name="robots" content="([^"]+)"/)?.[1]??"";
  assert.ok(robotsMeta,"Missing robots metadata: "+path);
  assert.equal(/noindex/i.test(robotsMeta),!launch,"Unexpected indexing policy: "+path);
  assert.ok(html.includes('rel="canonical" href="'+siteUrl+target+'"'),"Missing production canonical: "+path);
  if(path==="/"){
    for(const snippet of ["NA NOSSA MONTRA","retail-showcase","retail-trust"]){
      assert.ok(!html.includes(snippet),"Crossed-out homepage module remains: "+snippet);
    }
    assert.ok(html.includes("Ver categorias"),"Hero category button should remain");
    assert.ok(html.includes("Escolhe uma categoria"),"Category section should remain");
    assert.ok(html.includes("Em destaque"),"Other product section should remain");
    assert.ok(!html.includes("category-strip"),"Redundant category strip must be absent");
    assert.ok(!html.includes("product-chip"),"Repetitive affiliate chips must be removed");
  }
  if(path==="/"||path==="/catalogo"){
    assert.ok(!html.includes('/categoria/bdsm'),"Retired BDSM category remains in navigation");
    for(const label of ["Explora à tua maneira","Para Ela","Para Ele","Para Casais"]){
      assert.ok(!html.includes(label),"Removed selection is still rendered: "+label);
    }
    assert.ok(!html.includes("/categoria/para-"),"Legacy audience links remain in site navigation");
  }
  console.log("PASS "+path+" [200, Sevelora, canonical, launch="+launch+"]");
}
for(const slug of ["para-ela","para-ele","para-casais"]){
  const gone=await fetch(base+"/categoria/"+slug,{redirect:"manual"});
  assert.equal(gone.status,404,"Removed selection route must return 404: "+slug);
}
console.log("PASS three removed selection routes return 404");
const retiredBdsm=await fetch(base+"/categoria/bdsm",{redirect:"manual"});
assert.equal(retiredBdsm.status,308,"Retired BDSM category redirects permanently to catalog");
assert.equal(new URL(retiredBdsm.headers.get("location"),base).pathname,"/pt/catalogo");
const retiredKits=await fetch(base+"/categoria/jogos-acessorios",{redirect:"manual"});
assert.equal(retiredKits.status,308);
assert.equal(new URL(retiredKits.headers.get("location"),base).pathname,"/pt/categoria/casais");
console.log("PASS retired categories redirect");
const r404=await fetch(base+"/categorias/nao-existe");
assert.equal(r404.status,404);
console.log("PASS 404 invalid route");
for(const path of ["/products","/products/removed-example","/collections/all","/policies/privacy","/zz/inicio","/zz/catalogo","/zz/categoria/estimuladores","/zz/produto/165763"]){
  const response=await fetch(base+path,{redirect:"manual"});
  assert.equal(response.status,404,"Retired demo or invalid language route must return 404: "+path);
}
console.log("PASS retired demo routes and unknown locale prefixes return 404");
const robots=await (await fetch(base+"/robots.txt")).text();
if(launch){
 assert.ok(robots.includes("Allow: /")&&!robots.split("\n").some(line=>line.trim()==="Disallow: /"),"Production robots must allow indexing");
 assert.ok(robots.includes(siteUrl+"/sitemap-search.xml"),"Missing accepted production sitemap declaration");
 assert.ok(!robots.includes("Sitemap: "+siteUrl+"/sitemap.xml"),"Retired sitemap declaration remains");
 const xml=await (await fetch(base+"/sitemap.xml")).text();
 assert.ok(xml.includes(siteUrl+"/pt/catalogo"),"Sitemap lacks canonical routes");
 assert.ok(!xml.includes("duckdns.org"),"Staging domain in production sitemap");
 assert.ok(!xml.includes("/categoria/bdsm"),"Retired BDSM category remains in sitemap");
 const textMap=await fetch(base+"/sitemap.txt");
 assert.equal(textMap.status,200);
 assert.match(textMap.headers.get("content-type"),/^text\/plain; charset=utf-8$/i);
 const textUrls=(await textMap.text()).trim().split("\n");
 assert.deepEqual(textUrls,[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]),"XML/TXT URL mismatch");
 assert.ok(robots.includes(siteUrl+"/sitemap.txt"),"Missing alternative text sitemap declaration");
}else assert.ok(robots.includes("Disallow: /"),"Staging robots must disallow indexing");
console.log("PASS robots and sitemap launch="+launch);

const share=await fetch(base+"/share-image");
assert.equal(share.status,200);
assert.match(share.headers.get("content-type")??"",/^image\/png/);
const png=Buffer.from(await share.arrayBuffer());
assert.equal(png.readUInt32BE(16),1200);
assert.equal(png.readUInt32BE(20),630);
console.log("PASS share image PNG, 1200x630 and metadata");

const independentPath="/categoria/vitalidade-sexual";
const independent=await fetch(base+independentPath,{redirect:"manual"});
assert.equal(independent.status,200);
const independentHtml=await independent.text();
assert.ok(independentHtml.includes("Vitalidade Sexual")&&independentHtml.includes("Em breve"));
assert.match(independentHtml,/name="robots" content="[^"]*noindex/);
assert.ok(!independentHtml.includes('rel="sponsored nofollow noopener"'));
assert.ok(!independentHtml.includes('"@type":"Product"'));
assert.ok(!independentHtml.includes('"@type":"Offer"'));
assert.ok(independentHtml.includes('/categorias/vitalidade-sexual.webp'));
for(const path of ["/","/catalogo"]){
 const html=await (await fetch(base+path)).text();
 assert.ok(html.includes('href="'+independentPath+'"'),"Independent category link missing: "+path);
}
const categoryImage=await fetch(base+"/categorias/vitalidade-sexual.webp");
assert.equal(categoryImage.status,200);
assert.match(categoryImage.headers.get("content-type")??"",/^image\/webp/);
const categoryBytes=Buffer.from(await categoryImage.arrayBuffer());
assert.equal(categoryBytes.subarray(0,4).toString(),"RIFF");
assert.equal(categoryBytes.subarray(8,12).toString(),"WEBP");
assert.equal(categoryBytes.length,3808);
for(const path of ["/sitemap.xml","/sitemap.txt"]){
 assert.ok(!(await (await fetch(base+path)).text()).includes(independentPath),"Unfinished category must stay out of sitemap");
}
console.log("INDEPENDENT_CATEGORY=PASS placeholder, local image, no product offers, noindex, sitemap excluded");
