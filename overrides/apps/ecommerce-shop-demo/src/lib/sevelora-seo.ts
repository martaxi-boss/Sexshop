import type {Metadata} from "next";
import type {Product} from "./sevelora-products";
import {translate,localeAlternates,explicitNoindex,type Language,type LocaleContext} from "./sevelora-locale";
export const siteUrl=(process.env.NEXT_PUBLIC_SITE_URL??"https://sevelora.eu").replace(/\/$/,"");
const image={url:siteUrl+"/share-image",width:1200,height:630,alt:"Sevelora"};
const clean=(value:string)=>value.replace(/\s+/g," ").trim();
export const homeDescription="Sex shop para adultos em Portugal. Explora vibradores, sugadores, masturbadores, brinquedos a dois e cuidados íntimos.";
export function social(title:string,description:string,path:string,language="pt-PT"):Pick<Metadata,"openGraph"|"twitter">{
  const fullTitle=title.endsWith(" | Sevelora")?title:title+" | Sevelora";
  return {openGraph:{type:"website",locale:language==="pt-PT"?"pt_PT":language==="es"?"es_ES":language==="fr"?"fr_FR":language==="de"?"de_DE":"en_GB",siteName:"Sevelora",url:siteUrl+path,title:fullTitle,description,images:[image]},twitter:{card:"summary_large_image",title:fullTitle,description,images:[image.url]}};
}
export function productDescription(p:Product,language:Language=p.contentLanguage??"pt-PT"){
  const name=clean(p.name),description=clean(p.description||"");
  const prefix=name+". ",available=Math.max(0,156-prefix.length);
  const excerpt=description && !description.toLocaleLowerCase(language).startsWith(name.toLocaleLowerCase(language)) && available>=24?description.slice(0,available).replace(/\s+\S*$/,"").trim():"";
  return prefix+(excerpt||translate(language,"Ficha informativa: características, preço e disponibilidade no catálogo do parceiro."));
}
export function breadcrumbs(items:ReadonlyArray<{name:string;path:string}>){
  return {"@context":"https://schema.org","@type":"BreadcrumbList",itemListElement:items.map((item,i)=>({"@type":"ListItem",position:i+1,name:item.name,item:siteUrl+item.path}))};
}
export function safeJsonLd(value:unknown){
  return JSON.stringify(value).replace(/</g,"\\u003c");
}
export function productData(p:Product,partner:string,path="/produto/"+encodeURIComponent(p.id)){
  if(p.price===null||p.currency!=="EUR"||!Number.isFinite(p.price)||p.price<0||!/^https:\/\//i.test(p.affiliateUrl))return null;
  return {"@context":"https://schema.org","@type":"Product",name:p.name,description:p.description||productDescription(p),sku:p.id,url:siteUrl+path,...(p.image&&/^https:\/\//i.test(p.image)?{image:p.image}:{}),...(p.brand?{brand:{"@type":"Brand",name:p.brand}}:{}),hasAdultConsideration:"https://schema.org/SexualContentConsideration",offers:{"@type":"Offer",url:p.affiliateUrl,price:p.price,priceCurrency:p.currency,availability:p.inStock?"https://schema.org/InStock":"https://schema.org/OutOfStock",seller:{"@type":"Organization",name:partner}}};
}

export function localizedMetadata(ctx:LocaleContext,title:string,description:string,path:string,translateText=true,approvedProductLanguages:readonly Language[]=[]):Metadata{
 const localizedTitle=translateText?translate(ctx.language,title):title;
 const localizedDescription=translateText?translate(ctx.language,description):description;
 const alternates=localeAlternates(ctx,path,approvedProductLanguages);
 return {title:localizedTitle,description:localizedDescription,alternates,...social(localizedTitle,localizedDescription,alternates.canonical,ctx.language),...((explicitNoindex(ctx,path,approvedProductLanguages)||process.env.NEXT_PUBLIC_LAUNCH!=="true")?{robots:{index:false,follow:process.env.NEXT_PUBLIC_LAUNCH==="true"}}:{})};
}
