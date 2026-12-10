import type {Metadata} from "next";
import Link from "next/link";
import {independentCategory as c} from "@/lib/sevelora-independent-category";
import {social,breadcrumbs,safeJsonLd} from "@/lib/sevelora-seo";

export const metadata:Metadata={title:c.name,description:c.description,alternates:{canonical:c.path},...social(c.name,c.description,c.path),robots:{index:false,follow:true}};
export default function IndependentCategoryPage(){
 return <>
  <script type="application/ld+json" dangerouslySetInnerHTML={{__html:safeJsonLd(breadcrumbs([{name:"Início",path:"/"},{name:"Catálogo",path:"/catalogo"},{name:c.name,path:c.path}]))}}/>
  <div className="breadcrumb shell"><Link href="/">Início</Link><span>/</span><Link href="/catalogo">Catálogo</Link><span>/</span><strong>{c.name}</strong></div>
  <section className="retail-category-hero"><div className="shell"><div><span>CATEGORIA INDEPENDENTE</span><h1>{c.name}<em>.</em></h1><p>{c.description}</p></div></div></section>
  <section className="shell section-block"><div className="no-results"><img src={c.image} alt="Imagem ilustrativa da categoria" width="160" height="160" decoding="async"/><h2>{c.status}</h2><p>Esta secção ainda não tem artigos disponíveis.</p><Link className="button button-dark" href="/catalogo">Voltar ao catálogo</Link></div></section>
 </>;
}
