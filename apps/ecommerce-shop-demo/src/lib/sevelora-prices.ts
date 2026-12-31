import type { Product } from "./sevelora-products";
import { euro } from "./sevelora-products";
import { categoryBySlug, subcategoryLabels } from "./sevelora-data";

export function cents(p:Product){
 if(!p.inStock || p.currency!=="EUR" || !Number.isFinite(p.price) || p.price===null || p.price<=0)return null;
 const n=Math.round(p.price*100);
 return n>0 && Number.isSafeInteger(n) ? n : null;
}

export const budgetOptions=["25","50","100"] as const;
export type Budget=(typeof budgetOptions)[number]|"";
export function parseBudget(value:unknown):Budget{
 return typeof value==="string"&&budgetOptions.some(limit=>limit===value)?value as Budget:"";
}
export function fitsBudget(p:Product,budget:Budget){
 if(!budget)return true;
 const value=cents(p);
 return value!==null&&value<=Number(budget)*100;
}

// Scope is always the current shop selection, never an estimate for the wider market.
export function priceRange(products:Product[]){
 const prices=products.flatMap(p=>{const value=cents(p);return value===null?[]:[value]}).sort((a,b)=>a-b);
 const size=prices.length;
 if(!size)return null;
 const left=prices[Math.floor((size-1)/2)]!,right=prices[Math.floor(size/2)]!;
 return {size,min:prices[0]!,max:prices[size-1]!,median:Math.round((left+right)/2)};
}

export function priceContext(item:Product,products:Product[]){
 const price=cents(item),slug=item.categories[0];
 const category=slug&&categoryBySlug(slug);
 if(!category || price===null)return null;
 const family=products.filter(p=>p.categories.includes(category.slug)&&cents(p)!==null);
 if(!family.some(p=>p.id===item.id))return null;
 const type=item.subcategories.find(t=>Object.hasOwn(subcategoryLabels,t) &&
   family.filter(p=>p.subcategories.includes(t)).length>=3);
 const group=type?family.filter(p=>p.subcategories.includes(type)):family;
 const stats=priceRange(group);
 if(!stats||stats.size<2)return null;
 const label=type?subcategoryLabels[type]!:category.name;
 return {...stats,label,price,delta:price-stats.median};
}

export function priceDescription(item:Product,products:Product[]){
 const info=priceContext(item,products);
 if(!info)return null;
 const text=item.name.trim()+" por "+euro(info.price/100)+". "+info.label+
   " na Sevelora — "+info.size+" artigos, de "+euro(info.min/100)+" a "+euro(info.max/100)+". Compara os modelos e confirma os portes.";
 return text.length<=160&&info.min!==info.max?text:null;
}
