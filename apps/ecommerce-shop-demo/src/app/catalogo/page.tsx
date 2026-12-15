import {localeContext} from "@/lib/sevelora-locale-server";
import {translate,localizedHref} from "@/lib/sevelora-locale";
import type {Metadata} from "next";
import {notFound} from "next/navigation";
import {catalogueHref,pageNumber,pageSize} from "@/lib/sevelora-pagination";
import {matchesCategory} from "@/lib/sevelora-products";
import Catalogue from "@/components/sevelora-catalogue";
import {getLocalizedCatalog} from "@/lib/sevelora-catalog-server";
import {categories} from "@/lib/sevelora-data";
import {independentCategory} from "@/lib/sevelora-independent-category";
import {catalogView} from "@/lib/sevelora-catalog-view";
import {localizedMetadata,breadcrumbs,safeJsonLd} from "@/lib/sevelora-seo";
const catalogDescription="Escolhe brinquedos sexuais por categoria e função: vibradores, sugadores, masturbadores, brinquedos a dois e cuidados íntimos.";
type Search = {categoria?:string;q?:string;tipo?:string;pagina?:string};
export async function generateMetadata({searchParams}:{searchParams:Promise<Search>}):Promise<Metadata>{
 const ctx=await localeContext(),tr=(s:string)=>translate(ctx.language,s);
 const p=await searchParams,page=pageNumber(p.pagina);
 const path=p.categoria||p.q||p.tipo?"/catalogo":catalogueHref(page);
 const baseTitle=ctx.language==="pt-PT"?"Catálogo de artigos íntimos · Sex Shop":ctx.language==="es"?"Catálogo de juguetes sexuales · Sex Shop":tr("Sex Shop · Catálogo");
 const title=baseTitle+(page>1?" · "+tr("Página")+" "+page:"");
 const description=tr(catalogDescription)+(page>1?" "+tr("Página")+" "+page+".":"");
 return localizedMetadata(ctx,title,description,path,false);
}
export default async function CatalogoPage({searchParams}:{searchParams:Promise<Search>}){
 const ctx=await localeContext(),tr=(s:string)=>translate(ctx.language,s),href=(s:string)=>localizedHref(ctx.prefix,s);
 const p=await searchParams;
 const category=categories.some(c=>c.slug===p.categoria)?(p.categoria??"todos"):"todos";
 const query=typeof p.q==="string"?p.q.slice(0,100):"";
 const type=typeof p.tipo==="string"&&/^[a-z0-9-]{1,40}$/.test(p.tipo)?p.tipo:"";
 const page=pageNumber(p.pagina),catalog=await getLocalizedCatalog(ctx.language);
 const fold=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-PT");
 const count=catalog.products.filter(product=>matchesCategory(product,category)&&(!type||product.subcategories.includes(type))&&(!query||fold([product.name,product.description,product.brand].join(" ")).includes(fold(query.trim())))).length;
 if(page>1&&(page-1)*pageSize>=count)notFound();
 return <><script type="application/ld+json" dangerouslySetInnerHTML={{__html:safeJsonLd(breadcrumbs([{name:tr("Início"),path:href("/")},{name:tr("Catálogo"),path:href("/catalogo")}]))}}/><div className="breadcrumb shell"><a href={href("/")}>{tr("Início")}</a><span>/</span><strong>{tr("Sex Shop · Catálogo")}</strong></div><nav className="shell retail-subnav" aria-label={tr("Categoria independente em preparação")}><a href={independentCategory.path}><span lang="pt-PT">{independentCategory.name}</span> · {tr("Em breve")} ↗</a></nav><Catalogue {...catalogView(catalog,category,query,type,page)} locale={ctx} initialCategory={category} initialQuery={query} initialType={type} initialPage={page} key={[category,query,type,page].join(":")}/></>;
}
