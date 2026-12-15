import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {slotForProduct,slots,productOnHold} from './vivelavita-selection-policy.mjs';
export function catalogHealth(c,now=Date.now(),maxAgeHours=36){
  if(c.version!==1||c.merchantId!=='vivelavita'||c.feedId!=='pt-top2000'||!Array.isArray(c.products))throw Error('catalog_identity');
  const age=(now-Date.parse(c.updatedAt))/3600000;
  if(!Number.isFinite(age)||age< -1/12||age>maxAgeHours)throw Error('catalog_freshness');
  if(c.products.length<200||c.products.length>300)throw Error('catalog_count');
  const ids=new Set(),usedSlots=new Set();
  for(const p of c.products){
    if(productOnHold(p.id,p.description))throw Error('catalog_product_on_hold');
    const slot=slotForProduct(p);
    if(!slot||ids.has(p.id)||usedSlots.has(slot.id)||p.currency!=='EUR'||!Number.isFinite(p.price)||p.price<=0||!p.inStock)throw Error('catalog_product');
    ids.add(p.id);usedSlots.add(slot.id);
    const u=new URL(p.affiliateUrl),i=new URL(p.image);
    if(u.protocol!=='https:'||u.hostname!=='www.vivelavita.com'||u.username||u.password||u.port||u.searchParams.get('af')!=='WBOCBOLI'||u.searchParams.get('utm_campaign')!=='feed'||i.protocol!=='https:'||i.hostname!=='www.vivelavita.com'||i.username||i.password||i.port||!i.pathname.startsWith('/data/productos/'))throw Error('catalog_link');
  }
  const missingByCategory={};
  for(const slot of slots.values())if(!usedSlots.has(slot.id))missingByCategory[slot.category]=(missingByCategory[slot.category]??0)+1;
  const missingSlots=slots.size-usedSlots.size;
  if(c.missingSlots!==undefined&&c.missingSlots!==missingSlots)throw Error('catalog_missing_count');
  return {products:c.products.length,categories:new Set(c.products.map(p=>p.categories[0])).size,ageHours:Math.round(age*100)/100,missingSlots,missingByCategory};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const c=JSON.parse(await readFile(process.env.VIVELAVITA_CATALOG_PATH||'/srv/projects/Sexshop/data/vivelavita-catalog.json','utf8'));
    console.log('VIVELAVITA_HEALTH=PASS '+JSON.stringify(catalogHealth(c)));
  }catch{console.error('VIVELAVITA_HEALTH=FAIL check current feed, stock and freshness (no secret output)');process.exitCode=1;}
}
