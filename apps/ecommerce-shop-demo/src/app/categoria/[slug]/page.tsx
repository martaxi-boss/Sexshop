import {decisions} from "@/lib/sevelora-decisions";
import {priceRange,budgetOptions,fitsBudget} from "@/lib/sevelora-prices";
import {buying} from "@/lib/sevelora-buying";
import {localeContext} from "@/lib/sevelora-locale-server";
import {translate,localizedHref} from "@/lib/sevelora-locale";
import type {Metadata} from "next";
import {catalogueHref,pageNumber,pageSize} from "@/lib/sevelora-pagination";
import {notFound} from "next/navigation";
import Catalogue from "@/components/sevelora-catalogue";
import {getLocalizedCatalog} from "@/lib/sevelora-catalog-server";
import {euro,matchesCategory} from "@/lib/sevelora-products";
import {categoryBySlug} from "@/lib/sevelora-data";
import {catalogView} from "@/lib/sevelora-catalog-view";
import {localizedMetadata,breadcrumbs,safeJsonLd} from "@/lib/sevelora-seo";
export async function generateMetadata({params,searchParams}:{params:Promise<{slug:string}>;searchParams:Promise<{pagina?:string}>}):Promise<Metadata>{
 const ctx=await localeContext(),tr=(s:string)=>translate(ctx.language,s);
 const {slug}=await params,c=categoryBySlug(slug);
 const page=pageNumber((await searchParams).pagina);
 const path=catalogueHref(page,slug);
 if(!c)return {alternates:{canonical:path},title:"Categoria",robots:{index:false,follow:true}};
 const advice=ctx.language==="pt-PT"?buying[slug]:undefined;
 const categoryTitle=advice?.title??(slug==="masturbadores"?(ctx.language==="pt-PT"?"Masturbadores para homem":ctx.language==="es"?"Masturbadores masculinos":tr(c.name)):tr(c.name));
 const title=categoryTitle+" · Sex Shop"+(page>1?" · "+tr("Página")+" "+page:"");
 const description=(advice?.summary??tr(c.line))+(page>1?" "+tr("Página")+" "+page+".":"");
 return localizedMetadata(ctx,title,description,path,false);
}
export default async function CategoryPage({params,searchParams}:{params:Promise<{slug:string}>;searchParams:Promise<{pagina?:string}>}){
 const ctx=await localeContext(),tr=(s:string)=>translate(ctx.language,s),href=(s:string)=>localizedHref(ctx.prefix,s);
 const {slug}=await params,c=categoryBySlug(slug);if(!c)notFound();
 const catalog=await getLocalizedCatalog(ctx.language),matching=catalog.products.filter(p=>matchesCategory(p,slug));
 const page=pageNumber((await searchParams).pagina);
 if(page>1&&(page-1)*pageSize>=matching.length)notFound();
 const advice=ctx.language==="pt-PT"&&page===1?buying[slug]:undefined;
 const decision=decisions[c.slug];
 const related=categoryBySlug(decision.related);
 const stats=advice?priceRange(matching):null;
 const suggestions=c.filters.filter(f=>matching.some(p=>(p.subcategories||[]).includes(f.type)));
 return <><script type="application/ld+json" dangerouslySetInnerHTML={{__html:safeJsonLd(breadcrumbs([{name:tr("Início"),path:href("/")},{name:tr("Catálogo"),path:href("/catalogo")},{name:tr(c.name),path:href("/categoria/"+slug)}]))}}/><div className="breadcrumb shell"><a href={href("/")}>{tr("Início")}</a><span>/</span><a href={href("/catalogo")}>{tr("Catálogo")}</a><span>/</span><strong>{tr(c.name)}</strong></div>
 <section className="retail-category-hero"><div className="shell"><div><span>{tr("SEX SHOP / CATEGORIAS")}</span><h1>{advice?.title??tr(c.name)}<em>.</em></h1><p>{advice?advice.summary:tr(c.line)}</p>
  {stats&&<p data-price-category={slug} data-count={stats.size} data-median-cents={stats.median}>
   {stats.min===stats.max?euro(stats.min/100):"De "+euro(stats.min/100)+" a "+euro(stats.max/100)} · <a className="price-link" href="#escolher">Como escolher</a></p>}</div><div className="retail-count"><strong>{matching.length}</strong><span>{matching.length===1?tr("ARTIGO NO CATÁLOGO"):tr("ARTIGOS NO CATÁLOGO")}</span></div></div></section>
 {stats&&!catalog.stale&&<nav className="shell retail-subnav" aria-label="Artigos por orçamento"><strong>POR PREÇO:</strong>{budgetOptions.map(limit=>{
  const count=matching.filter(p=>fitsBudget(p,limit)).length;
  return count>0?<a key={limit} href={"/pt"+catalogueHref(1,slug,"","",limit)}>Até {limit} € ({count}) ↗</a>:null;
 })}</nav>}
 {suggestions.length>0&&<nav className="shell retail-subnav" aria-label={tr("Explorar ")+tr(c.name)}><strong>{tr("POR TIPO:")}</strong>{suggestions.map(f=><a key={f.type} href={href("/catalogo?categoria="+encodeURIComponent(slug)+"&tipo="+encodeURIComponent(f.type))}>{tr(f.label)} ({matching.filter(p=>(p.subcategories||[]).includes(f.type)).length}) ↗</a>)}</nav>}
 <Catalogue {...catalogView(catalog,slug,"","",page)} locale={ctx} initialCategory={slug} initialPage={page} key={slug+":"+page}/>
 {advice&&matching.length>0&&<section id="escolher" className="shell buying-notes">
  <h2>{decision.question}</h2><p>{decision.answer}</p>
  {stats&&<p>O preço mediano da seleção de {stats.size} {stats.size===1?"artigo":"artigos"} é {euro(stats.median/100)}, sem portes. <a className="price-link" href="/guias/primeira-compra#precos">Ver a tabela de preços e o método de cálculo</a></p>}
  <p>{advice.tip}</p><p><a className="price-link" href={"/guias/"+advice.guide.slug}>{advice.guide.title} ↗</a></p>
  {related&&catalog.products.some(p=>matchesCategory(p,related.slug))&&<p>Explora também <a className="price-link" href={"/pt/categoria/"+related.slug}>{related.name}</a>.</p>}
 </section>}</>;
}
