import type {ProductCatalog} from "./sevelora-products";
import {matchesCategory} from "./sevelora-products";
import {categories,subcategoryLabels} from "./sevelora-data";
import {pageSize} from "./sevelora-pagination";
import {fitsBudget, type Budget} from "./sevelora-prices";

const fold=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-PT");

export function catalogView(catalog:ProductCatalog,category:string,query:string,type:string,page:number,budget:Budget=""){
 const counts=Object.fromEntries(categories.map(c=>[c.slug,catalog.products.filter(p=>matchesCategory(p,c.slug)).length]));
 const typeOptions=Object.fromEntries(categories.map(c=>{
  const counts=new Map<string,number>();
  for(const p of catalog.products){
   if(!matchesCategory(p,c.slug))continue;
   for(const id of p.subcategories||[])counts.set(id,(counts.get(id)||0)+1);
  }
  return [c.slug,[...counts.entries()].sort((a,b)=>b[1]-a[1]).map(([id,count])=>({id,count,label:subcategoryLabels[id]||id}))];
 }));
 const term=fold(query.trim());
 const matching=catalog.products.filter(p=>matchesCategory(p,category)&&fitsBudget(p,budget)&&(!type||p.subcategories.includes(type))&&(!term||fold([p.name,p.description,p.brand].join(" ")).includes(term)));
 return {catalog:{...catalog,products:matching.slice((page-1)*pageSize,page*pageSize)},totalProducts:catalog.products.length,counts,typeOptions,initialCount:matching.length};
}
