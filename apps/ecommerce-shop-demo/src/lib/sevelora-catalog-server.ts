import 'server-only';
import { lstat, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import type {Language} from './sevelora-locale';
import { connection } from 'next/server';
import { cache } from 'react';
import type { ProductCatalog } from './sevelora-products';
const catalogPath=()=>process.env.VIVELAVITA_CATALOG_PATH||'/srv/projects/Sexshop/data/vivelavita-catalog.json';
export const getCatalog=cache(async function():Promise<ProductCatalog>{
  await connection();
  const merchantId='vivelavita';
  const feedId='pt-top2000';
  const path=catalogPath();
  const empty:ProductCatalog={version:1,merchantId,feedId,updatedAt:null,suppressedPrices:0,products:[],stale:true};
  try{
    const c=JSON.parse(await readFile(/* turbopackIgnore: true */ path,'utf8')) as ProductCatalog;
    if(c.version!==1||c.merchantId!==merchantId||c.feedId!==feedId||!Array.isArray(c.products)||!c.updatedAt)return empty;
    const age=Date.now()-Date.parse(c.updatedAt);const stale=!Number.isFinite(age)||age>72*3600*1000||age< -300000;
    return {...c,stale,products:stale?[]:c.products};
  }catch{return empty;}
});

const maxOverlayBytes=32*1024*1024;
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const cleanText=(v:unknown,max:number):v is string=>typeof v==="string"&&v.trim().length>0&&v.length<=max&&!/[\x00-\x1f\x7f<>]/.test(v);
export const getLocalizedCatalog=cache(async function(language:Language):Promise<ProductCatalog>{
 const catalog=await getCatalog();
 if(language==="pt-PT"||catalog.stale||!catalog.products.length)return catalog;
 // The only supplier catalog remains authoritative. Optional translated text
 // is local, independent, and valid solely for the exact source text.
 try{
  const path=catalogPath()+".translations.json";
  const stat=await lstat(/* turbopackIgnore: true */ path);
  if(!stat.isFile()||stat.isSymbolicLink()||stat.size>maxOverlayBytes)return catalog;
  const bytes=await readFile(/* turbopackIgnore: true */ path);
  if(bytes.length>maxOverlayBytes)return catalog;
  const overlay:unknown=JSON.parse(bytes.toString("utf8"));
  if(!record(overlay)||overlay.schema!==1||overlay.sourceLanguage!=="pt-PT"||overlay.mode!=="madlad-approved-v1"||overlay.production_authorized!==true||!record(overlay.entries))return catalog;
  const entries=overlay.entries;
  return {...catalog,products:catalog.products.map(p=>{
   const row=Object.hasOwn(entries,p.id)?entries[p.id]:null;
   if(!record(row)||!record(row.translations))return p;
   const sourceHash=createHash("sha256").update(JSON.stringify([p.name,p.description,p.brand]),"utf8").digest("hex");
   if(row.sourceHash!==sourceHash)return p;
   const translated=Object.hasOwn(row.translations,language)?row.translations[language]:null;
   if(!record(translated)||!cleanText(translated.name,500)||!cleanText(translated.description,12000))return p;
   return {...p,name:translated.name,description:translated.description,contentLanguage:language};
  })};
 }catch{return catalog;}
});
