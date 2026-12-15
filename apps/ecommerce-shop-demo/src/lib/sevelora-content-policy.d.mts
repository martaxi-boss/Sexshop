import type {Product} from "./sevelora-products";
export const contentPolicy:{mode:string,source_language:string,target_languages:string[],fields:Record<string,number>,max_items:number};
export const contentSite:string;
export const contentEngine:string;
export const approvedMode:string;
export function projectContent(p:Product):{id:string,text:{name:string,description:string},protected:string[]};

export function rawSourceHash(p:Product):string;
export function projectText(text:string):string;

export function editorialProduct(original:Product,row:Record<string,unknown>):Product;
