import 'server-only';
import { readFile } from 'node:fs/promises';
import { connection } from 'next/server';
import { cache } from 'react';
import type { ProductCatalog } from './sevelora-products';
export const getCatalog=cache(async function():Promise<ProductCatalog>{
  await connection();
  const merchantId='vivelavita';
  const feedId='pt-top2000';
  const path=process.env.VIVELAVITA_CATALOG_PATH||'/srv/projects/Sexshop/data/vivelavita-catalog.json';
  const empty:ProductCatalog={version:1,merchantId,feedId,updatedAt:null,suppressedPrices:0,products:[],stale:true};
  try{
    const c=JSON.parse(await readFile(/* turbopackIgnore: true */ path,'utf8')) as ProductCatalog;
    if(c.version!==1||c.merchantId!==merchantId||c.feedId!==feedId||!Array.isArray(c.products)||!c.updatedAt)return empty;
    const age=Date.now()-Date.parse(c.updatedAt);const stale=!Number.isFinite(age)||age>72*3600*1000||age< -300000;
    return {...c,stale,products:stale?[]:c.products};
  }catch{return empty;}
});
