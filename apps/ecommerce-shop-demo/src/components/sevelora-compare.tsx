import { buying } from "@/lib/sevelora-buying";
import { euro,type Product } from "@/lib/sevelora-products";
import { type LocaleContext, localizedHref,translate } from "@/lib/sevelora-locale";
import { subcategoryLabels } from "@/lib/sevelora-data";

const copy={
 "pt-PT":["Compara na mesma categoria","menos","mais","Mesmo preço"],
 en:["Compare in this category","less","more","Same price"],
 es:["Compara en esta categoría","menos","más","Mismo precio"],
 fr:["Comparer dans cette catégorie","de moins","de plus","Même prix"],
 de:["In dieser Kategorie vergleichen","weniger","mehr","Gleicher Preis"]
} as const;
export default function Compare({item,products,ctx}:{item:Product;products:Product[];ctx:LocaleContext}){
 const slug=item.categories[0];
 if(!slug)return null;
 const language=ctx.language, prefix=ctx.prefix||(language==="pt-PT"?"pt":language);
 const advice=language==="pt-PT"?buying[slug]:undefined;
 const [title,less,more,same]=copy[language];
 const cents=(p:Product)=>p.currency==="EUR"&&p.price!==null?Math.round(p.price*100):null;
 const price=cents(item);
 const options=products.filter(p=>p.id!==item.id&&p.inStock&&p.categories.includes(slug)
  &&(p.contentLanguage??"pt-PT")===language).map(p=>{
   const value=cents(p);
   const delta=price===null||value===null?null:value-price;
   return {p,delta,match:p.subcategories.some(s=>item.subcategories.includes(s)),distance:delta===null?Infinity:Math.abs(delta)};
  }).sort((a,b)=>Number(b.match)-Number(a.match)||a.distance-b.distance||a.p.id.localeCompare(b.p.id)).slice(0,3);
 if(!options.length&&!advice)return null;
 return <section className="shell buying-notes">
  {!!options.length&&<><h2>{title}</h2><ul>{options.map(({p,delta})=>
   <li key={p.id}><a href={localizedHref(prefix,"/produto/"+encodeURIComponent(p.id))}>
    <strong>{p.name}</strong>
    <span>{p.subcategories.map(s=>translate(language,subcategoryLabels[s]||s)).join(" · ")}</span>
    {p.price!==null&&p.currency==="EUR"&&<span>{euro(p.price,language)} {delta!==null&&<> · {delta===0?same:euro(Math.abs(delta)/100,language)+" "+(delta<0?less:more)}</>}</span>}
   </a></li>)}</ul></>}
  {advice&&<><p>{advice.tip}</p><a className="text-link" href={"/guias/"+advice.guide.slug}>{advice.guide.title} ↗</a></>}
 </section>;
}
