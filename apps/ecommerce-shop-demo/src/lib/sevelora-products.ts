import type {Language} from './sevelora-locale';
export type Product={
 contentLanguage?:Language;
 id:string;name:string;description:string;image:string;affiliateUrl:string;
 categories:string[];audiences:string[];subcategories:string[];
 price:number|null;currency:'EUR'|null;inStock:boolean;brand:string
};
export type ProductCatalog={
 version:1;merchantId:string;feedId:string;updatedAt:string|null;suppressedPrices:number;
 sourceProducts?:number;unreviewedProducts?:number;excludedNonRetail?:number;excludedByOwner?:number;
 products:Product[];stale:boolean
};
export const matchesCategory=(p:Product,slug:string)=>slug==='todos'||p.categories.includes(slug);
export const euro=(n:number,language:Language='pt-PT')=>new Intl.NumberFormat(language,{style:'currency',currency:'EUR'}).format(n);
