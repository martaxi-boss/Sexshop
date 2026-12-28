import {readFile, mkdir, rename, open, unlink} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {catalogHealth} from './check-vivelavita-health.mjs';
import {dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseCsv} from './parse-csv.mjs';
import {slots,approvedCategory,slotForProduct,idPattern,productOnHold} from './vivelavita-selection-policy.mjs';

const required=['id','item_group_id','gtin','title','description','brand','product_type','price','sale_price','currency','availability','link','image_link'];
const clean=s=>String(s||'').replace(/<[^>]*>/g,' ').replace(/&nbsp;/gi,' ').replace(/&amp;/gi,'&').replace(/&quot;/gi,'"').replace(/&#39;/g,"'").replace(/\s+/g,' ').trim();
function safeUrl(raw){
  const u=new URL(raw);
  if(u.protocol!=='https:'||u.hostname!=='www.vivelavita.com'||u.username||u.password||u.port)throw Error('invalid_supplier_url');
  return u;
}
function money(raw){
  if(!/^\d{1,5}\.\d{2}$/.test(raw))throw Error('invalid_price');
  const value=Number(raw);
  if(value<=0||value>20000)throw Error('invalid_price');
  return value;
}
function subtype(category,path){
  const s=path.toLocaleLowerCase('pt-PT');
  if(category==='estimuladores')return s.includes('coelho')?'rabbits':s.includes('sugador')||s.includes('sucção')?'sugadores':s.includes('ovo')?'ovos':s.includes('dildo')?'dildos':'vibradores';
  if(category==='anal')return s.includes('próstata')?'prostata':s.includes('plug')?'plugs':s.includes('vibradores anais')?'vibradores-anais':'brinquedos-anais';
  if(category==='masturbadores')return 'masturbadores';
  if(category==='aneis')return 'aneis';
  if(category==='casais')return s.includes('jogos eróticos')?'jogos-casais':s.includes('kit')?'conjuntos-casais':'vibradores-casais';
  if(category==='feromonas')return 'perfumes';
  if(category==='massagem')return s.includes('vela')?'velas':'oleos';
  if(category==='bem-estar')return s.includes('preservativo')?'higiene':s.includes('lubrificante')?'lubrificantes':'cosmetica';
  return 'lingerie';
}

// Preserve valid previous slot assignments. A returned original need not displace
// a still-available replacement, avoiding unnecessary daily changes/translations.
export function normalizeVivelavita(rows,now=new Date(),previous=null,observeAllocation=null){
  if(rows.length<300||rows.length>2000)throw Error('feed_size');
  if(required.some(key=>!(key in rows[0])))throw Error('feed_columns');
  const ids=new Set(),available=new Map();
  for(const [rank,row] of rows.entries()){
    const id=row.id;
    if(!idPattern.test(id)||ids.has(id))throw Error('invalid_product_id');
    ids.add(id);
    const link=safeUrl(row.link),image=safeUrl(row.image_link);
    if(link.searchParams.get('af')!=='WBOCBOLI'||link.searchParams.get('utm_campaign')!=='feed'||!image.pathname.startsWith('/data/productos/'))throw Error('invalid_affiliate_product');
    if(row.currency!=='EUR'||!['in stock','out of stock'].includes(row.availability))throw Error('invalid_offer');
    const base=money(row.price),price=row.sale_price?money(row.sale_price):base;
    if(price>base)throw Error('invalid_sale');
    if(row.availability!=='in stock')continue;
    const description=clean(row.description);
    if(productOnHold(id,description))continue;
    const original=slots.get(id);
    if(original&&original.source_category!==row.product_type)throw Error('review_category_changed');
    const category=original?.category??approvedCategory(row.product_type);
    if(!category)continue;
    const name=clean(row.title),brand=clean(row.brand);
    if(!name||!description||!brand){
      if(original)throw Error('missing_selected_content');
      continue;
    }
    available.set(id,{rank,product:{id,name,description,image:image.href,affiliateUrl:link.href,
      categories:[category],audiences:[],subcategories:[subtype(category,row.product_type)],
      sourceCategory:row.product_type,price,currency:'EUR',inStock:true,brand}});
  }
  const assigned=new Map(),used=new Set();
  function take(slot,candidate){
    assigned.set(slot.id,{rank:candidate.rank,product:{...candidate.product,selectionSlot:slot.id}});
    used.add(candidate.product.id);
  }
  if(previous!==null){
    if(previous.version!==1||previous.merchantId!=='vivelavita'||previous.feedId!=='pt-top2000'||!Array.isArray(previous.products)||previous.products.length<200||previous.products.length>300)throw Error('invalid_previous_catalog');
    const seenIds=new Set(),seenSlots=new Set();
    for(const p of previous.products){
      const slot=slotForProduct(p);
      if(!slot||seenIds.has(p.id)||seenSlots.has(slot.id))throw Error('invalid_previous_selection');
      seenIds.add(p.id);seenSlots.add(slot.id);
      const next=available.get(p.id);
      if(next&&next.product.categories[0]===slot.category&&
         next.product.sourceCategory===(p.sourceCategory??slot.source_category))take(slot,next);
    }
  }
  for(const slot of slots.values()){
    const candidate=available.get(slot.id);
    if(!assigned.has(slot.id)&&candidate&&!used.has(slot.id))take(slot,candidate);
  }
  // Prefer exact niche, then same subtype, then same approved storefront category.
  // Three passes reserve exact matches before broader substitutions.
  const pool=[...available.values()].filter(x=>!slots.has(x.product.id));
  const matchers=[
    (slot,p)=>p.sourceCategory===slot.source_category,
    (slot,p)=>p.subcategories[0]===subtype(slot.category,slot.source_category),
    ()=>true
  ];
  for(const match of matchers){
    for(const slot of slots.values()){
      if(assigned.has(slot.id))continue;
      const candidate=pool.find(x=>!used.has(x.product.id)&&x.product.categories[0]===slot.category&&match(slot,x.product));
      if(candidate)take(slot,candidate);
    }
  }
  const filledBeforeReassignment=assigned.size;
  // All directly usable candidates have been tried. A returned original can
  // fill its own place and release its current replacement for an empty place
  // of the same approved category. Never displace a product to create a gap.
  // Leave a full catalogue alone to preserve its product IDs and approvals.
  for(const match of matchers){
    for(const vacant of slots.values()){
      if(assigned.has(vacant.id))continue;
      for(const donor of slots.values()){
        if(donor.category!==vacant.category)continue;
        const returning=available.get(donor.id);
        const occupant=assigned.get(donor.id)?.product;
        if(!returning||used.has(donor.id)||!occupant||slots.has(occupant.id))continue;
        if(!match(vacant,occupant))continue;
        take(donor,returning);
        take(vacant,available.get(occupant.id));
        break;
      }
    }
  }
  const products=[...assigned.values()].sort((a,b)=>a.rank-b.rank).map(x=>x.product);
  if(products.length<200||products.length>300)throw Error('selection_unavailable');
  const missingByCategory={};
  for(const slot of slots.values())if(!assigned.has(slot.id))missingByCategory[slot.category]=(missingByCategory[slot.category]??0)+1;
  // Operational receipt only; never attach supplier inventory to the public
  // catalogue. Compare unused slots with the maximum number of distinct IDs
  // eligible after the normal stock, hold, content and category checks.
  if(observeAllocation){
    const required=new Map(),eligible=new Map();
    for(const slot of slots.values())required.set(slot.category,(required.get(slot.category)??0)+1);
    for(const {product} of available.values()){
      const category=product.categories[0];
      eligible.set(category,(eligible.get(category)??0)+1);
    }
    const eligibleShortfallByCategory={},unfilledDespiteSupplyByCategory={};
    for(const [category,quota] of required){
      const shortfall=Math.max(0,quota-(eligible.get(category)??0));
      if(shortfall)eligibleShortfallByCategory[category]=shortfall;
      const allocGap=(missingByCategory[category]??0)-shortfall;
      if(allocGap>0)unfilledDespiteSupplyByCategory[category]=allocGap;
    }
    // Explain the original assigned to each remaining vacancy, not why a
    // supplier stopped selling it. Absence from the top feed is not a delisting.
    // Use this same response, never an out-of-cycle feed or product lookup.
    const vacantOriginalsByCategory={};
    if(products.length<slots.size){
      const byId=new Map(rows.map(row=>[row.id,row]));
      for(const slot of slots.values()){
        if(assigned.has(slot.id))continue;
        const row=byId.get(slot.id);
        const reason=!row?'notInThisFeed':row.availability!=='in stock'?'outOfStock':
          productOnHold(row.id,clean(row.description))?'onHold':'eligibleNotAllocated';
        const tally=vacantOriginalsByCategory[slot.category]??={};
        tally[reason]=(tally[reason]??0)+1;
      }
    }
    observeAllocation({filledByReturningOriginal:assigned.size-filledBeforeReassignment,
      eligibleShortfallByCategory,unfilledDespiteSupplyByCategory,vacantOriginalsByCategory});
  }
  return {version:1,merchantId:'vivelavita',feedId:'pt-top2000',updatedAt:now.toISOString(),suppressedPrices:0,
    sourceProducts:rows.length,unreviewedProducts:rows.length-products.length,
    replacementCount:products.filter(p=>p.selectionSlot!==p.id).length,
    missingSlots:300-products.length,missingByCategory,products};
}

export async function syncVivelavita(){
  const urlFile=process.env.VIVELAVITA_URL_FILE||'/srv/projects/Sexshop/.private/vivelavita-feed-url';
  const out=process.env.VIVELAVITA_CATALOG_PATH||'/srv/projects/Sexshop/data/vivelavita-catalog.json';
  const u=safeUrl((await readFile(urlFile,'utf8')).trim());
  if(u.pathname!=='/modulos/afiliados/feed.php'||!u.searchParams.get('k')||u.searchParams.get('idioma')!=='pt'||u.searchParams.get('top')!=='2000')throw Error('invalid_feed_endpoint');
  const response=await fetch(u,{redirect:'error',signal:AbortSignal.timeout(90000)});
  if(!response.ok)throw Error('feed_http_'+response.status);
  const chunks=[];let bytes=0;
  for await(const chunk of response.body){bytes+=chunk.length;if(bytes>12_000_000)throw Error('feed_too_large');chunks.push(chunk);}
  let previous=null;
  try{previous=JSON.parse(await readFile(out,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
  let allocation;
  const catalog=normalizeVivelavita(parseCsv(Buffer.concat(chunks).toString('utf8')),new Date(),previous,r=>{allocation=r;});
  catalogHealth(catalog);
  await mkdir(dirname(out),{recursive:true});
  const temp=out+'.tmp-'+randomUUID();
  let handle;
  try{
    handle=await open(temp,'wx',0o640);
    await handle.writeFile(JSON.stringify(catalog));
    await handle.sync();await handle.close();handle=undefined;
    await rename(temp,out);
  }finally{
    if(handle)await handle.close();
    await unlink(temp).catch(e=>{if(e.code!=='ENOENT')throw e;});
  }
  console.log(JSON.stringify({status:'updated',products:catalog.products.length,sourceProducts:catalog.sourceProducts,replacementCount:catalog.replacementCount,missingSlots:catalog.missingSlots,missingByCategory:catalog.missingByCategory,allocation,added:catalog.products.filter(p=>!previous?.products.some(x=>x.id===p.id)).length,removed:previous?.products.filter(p=>!catalog.products.some(x=>x.id===p.id)).length??0,updatedAt:catalog.updatedAt}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)syncVivelavita().catch(()=>{console.error('VIVELAVITA_SYNC_FAILED: previous catalog preserved; inspect private feed configuration.');process.exitCode=1;});
