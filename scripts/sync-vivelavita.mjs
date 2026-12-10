import {readFile, writeFile, mkdir, rename} from 'node:fs/promises';
import {dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseCsv} from './sync-diversual.mjs';
import selection from './vivelavita-selection.json' with {type:'json'};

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

export function normalizeVivelavita(rows,now=new Date()){
  if(rows.length<300||rows.length>2000)throw Error('feed_size');
  if(required.some(key=>!(key in rows[0])))throw Error('feed_columns');
  const picked=new Map(selection.map(x=>[x.id,x]));
  if(picked.size!==300||selection.some(x=>!/^\d+(?:-\d+)?$/.test(x.id)))throw Error('invalid_selection');
  const ids=new Set(),products=[];
  for(const row of rows){
    const id=row.id;
    if(!/^\d+(?:-\d+)?$/.test(id)||ids.has(id))throw Error('invalid_product_id');
    ids.add(id);
    const link=safeUrl(row.link),image=safeUrl(row.image_link);
    if(link.searchParams.get('af')!=='WBOCBOLI'||link.searchParams.get('utm_campaign')!=='feed'||!image.pathname.startsWith('/data/productos/'))throw Error('invalid_affiliate_product');
    if(row.currency!=='EUR'||!['in stock','out of stock'].includes(row.availability))throw Error('invalid_offer');
    const base=money(row.price),price=row.sale_price?money(row.sale_price):base;
    if(price>base)throw Error('invalid_sale');
    const selected=picked.get(id);
    if(!selected||row.availability!=='in stock')continue;
    if(selected.source_category!==row.product_type)throw Error('review_category_changed');
    const name=clean(row.title),description=clean(row.description),brand=clean(row.brand);
    if(!name||!description||!brand)throw Error('missing_selected_content');
    products.push({id,name,description,image:image.href,affiliateUrl:link.href,
      categories:[selected.category],audiences:[],subcategories:[subtype(selected.category,row.product_type)],
      price,currency:'EUR',inStock:true,brand});
  }
  if(products.length<200||products.length>300)throw Error('selection_unavailable');
  return {version:1,merchantId:'vivelavita',feedId:'pt-top2000',updatedAt:now.toISOString(),suppressedPrices:0,
    sourceProducts:rows.length,unreviewedProducts:rows.length-products.length,products};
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
  const catalog=normalizeVivelavita(parseCsv(Buffer.concat(chunks).toString('utf8')));
  await mkdir(dirname(out),{recursive:true});
  const temp=out+'.tmp';await writeFile(temp,JSON.stringify(catalog),{mode:0o640});await rename(temp,out);
  console.log(JSON.stringify({status:'updated',products:catalog.products.length,sourceProducts:catalog.sourceProducts,updatedAt:catalog.updatedAt}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)syncVivelavita().catch(()=>{console.error('VIVELAVITA_SYNC_FAILED: previous catalog preserved; inspect private feed configuration.');process.exitCode=1;});
