import 'server-only';
import { lstat, readFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { localizeContent, sourceHash as projectedSourceHash } from './core-content-localization.mjs';
import { contentPolicy, contentSite, contentEngine, approvedMode, projectContent, rawSourceHash, editorialProduct } from './sevelora-content-policy.mjs';
import {languages,type Language} from './sevelora-locale';
import { connection } from 'next/server';
import { cache } from 'react';
import type { Product, ProductCatalog } from './sevelora-products';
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
// Optional, explicitly approved local text overlay. No remote translation in HTTP requests.
// Rendering, SEO eligibility and sitemaps consume the exact same guarded snapshot.
async function readApprovedOverlay():Promise<Record<string,unknown>|null>{
 try{
  const sourcePath=catalogPath();
  const directory=join(dirname(sourcePath),"localization");
  const parent=await lstat(/* turbopackIgnore: true */ directory);
  if(!parent.isDirectory()||parent.isSymbolicLink())return null;
  const path=join(directory,basename(sourcePath)+".translations.json");
  const stat=await lstat(/* turbopackIgnore: true */ path);
  if(!stat.isFile()||stat.isSymbolicLink()||stat.size>maxOverlayBytes)return null;
  const bytes=await readFile(/* turbopackIgnore: true */ path);
  if(bytes.length>maxOverlayBytes)return null;
  const overlay:unknown=JSON.parse(bytes.toString("utf8"));
  if(!record(overlay)||overlay.mode!==approvedMode||overlay.production_authorized!==true||overlay.initial_full_approval!==true||!record(overlay.entries))return null;
  return overlay;
 }catch{return null;}
}
const getLocalizationSnapshot=cache(async function(){
 const catalog=await getCatalog();
 const overlay=catalog.stale||!catalog.products.length?null:await readApprovedOverlay();
 return {catalog,overlay};
});
function localizedProduct(p:Product,language:Language,overlay:Record<string,unknown>|null):Product{
 if(!overlay||!record(overlay.entries))return p;
 try{
  const entries=overlay.entries;
  const row=Object.hasOwn(entries,p.id)?entries[p.id]:null;
  if(!record(row)||row.rawSourceHash!==rawSourceHash(p))return p;
  const source=editorialProduct(p,row);
  if(Object.hasOwn(row,"editorialSource")&&source===p)return p;
  const projected=projectContent(source);
  if(row.sourceHash!==projectedSourceHash(contentPolicy,projected))return p;
  if(language==="pt-PT")return source;
  const view=localizeContent(contentPolicy,contentSite,contentEngine,projected,language,overlay);
  if(view.language!==language)return p;
  return {...p,name:view.text.name,description:view.text.description,contentLanguage:language};
 }catch{return p;}
}
function approvedLanguages(p:Product,overlay:Record<string,unknown>|null):Language[]{
 return languages.filter(language=>{
  if(language==="pt-PT")return true;
  const view=localizedProduct(p,language,overlay);
  // A raw source cannot declare its own foreign-language approval.
  return view!==p&&view.contentLanguage===language;
 });
}
export const getLocalizedCatalog=cache(async function(language:Language):Promise<ProductCatalog>{
 const {catalog,overlay}=await getLocalizationSnapshot();
 return overlay?{...catalog,products:catalog.products.map(p=>localizedProduct(p,language,overlay))}:catalog;
});
export const getProductSeoLanguages=cache(async function(id:string):Promise<Language[]>{
 const {catalog,overlay}=await getLocalizationSnapshot();
 const p=catalog.products.find(item=>item.id===id);
 return p?approvedLanguages(p,overlay):[];
});
export const getSeoCatalog=cache(async function(){
 const {catalog,overlay}=await getLocalizationSnapshot();
 return {catalog,languagesByProduct:new Map(catalog.products.map(p=>[p.id,approvedLanguages(p,overlay)] as const))};
});
