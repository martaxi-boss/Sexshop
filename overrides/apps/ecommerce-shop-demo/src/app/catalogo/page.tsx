import type {Metadata} from "next";
import {notFound} from "next/navigation";
import {catalogueHref,pageNumber,pageSize} from "@/lib/sevelora-pagination";
import {matchesCategory} from "@/lib/sevelora-products";
import Catalogue from "@/components/sevelora-catalogue";
import {getCatalog} from "@/lib/sevelora-catalog-server";
import {categories} from "@/lib/sevelora-data";
import {independentCategory} from "@/lib/sevelora-independent-category";
import {catalogView} from "@/lib/sevelora-catalog-view";
import {social,breadcrumbs,safeJsonLd} from "@/lib/sevelora-seo";
const catalogDescription="Escolhe brinquedos sexuais por categoria e função: vibradores, sugadores, masturbadores, brinquedos a dois e cuidados íntimos.";
type Search = {categoria?:string;q?:string;tipo?:string;pagina?:string};
export async function generateMetadata({searchParams}:{searchParams:Promise<Search>}):Promise<Metadata>{
 const p=await searchParams,page=pageNumber(p.pagina);
 const path=p.categoria||p.q||p.tipo?"/catalogo":catalogueHref(page);
 const title=page>1?"Sex Shop · Catálogo · Página "+page:"Sex Shop · Catálogo";
 const description=catalogDescription+(page>1?" Página "+page+".":"");
 return {alternates:{canonical:path},title,description,...social(title,description,path)};
}
export default async function CatalogoPage({searchParams}:{searchParams:Promise<Search>}){
 const p=await searchParams;
 const category=categories.some(c=>c.slug===p.categoria)?(p.categoria??"todos"):"todos";
 const query=typeof p.q==="string"?p.q.slice(0,100):"";
 const type=typeof p.tipo==="string"&&/^[a-z0-9-]{1,40}$/.test(p.tipo)?p.tipo:"";
 const page=pageNumber(p.pagina),catalog=await getCatalog();
 const fold=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-PT");
 const count=catalog.products.filter(product=>matchesCategory(product,category)&&(!type||product.subcategories.includes(type))&&(!query||fold([product.name,product.description,product.brand].join(" ")).includes(fold(query.trim())))).length;
 if(page>1&&(page-1)*pageSize>=count)notFound();
 return <><script type="application/ld+json" dangerouslySetInnerHTML={{__html:safeJsonLd(breadcrumbs([{name:"Início",path:"/"},{name:"Catálogo",path:"/catalogo"}]))}}/><div className="breadcrumb shell"><a href="/">Início</a><span>/</span><strong>Sex Shop · Catálogo</strong></div><nav className="shell retail-subnav" aria-label="Categoria independente em preparação"><a href={independentCategory.path}>{independentCategory.name} · Em breve ↗</a></nav><Catalogue {...catalogView(catalog,category,query,type,page)} initialCategory={category} initialQuery={query} initialType={type} initialPage={page} key={[category,query,type,page].join(":")}/></>;
}
