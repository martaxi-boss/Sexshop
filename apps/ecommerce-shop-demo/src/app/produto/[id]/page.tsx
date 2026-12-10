import Link from "next/link";
import type {Metadata} from "next";
import {notFound} from "next/navigation";
import {getCatalog} from "@/lib/sevelora-catalog-server";
import {categoryBySlug,subcategoryLabels} from "@/lib/sevelora-data";
import {euro} from "@/lib/sevelora-products";
import {social,productDescription,breadcrumbs,productData,safeJsonLd} from "@/lib/sevelora-seo";
export async function generateMetadata({params}:{params:Promise<{id:string}>}):Promise<Metadata>{
 const {id}=await params;const c=await getCatalog(),p=c.products.find(p=>p.id===id);
 const path="/produto/"+encodeURIComponent(id);
 if(!p)return {alternates:{canonical:path},title:"Produto Sevelora",robots:{index:false,follow:true}};
 const title=p.name,description=productDescription(p);
 return {alternates:{canonical:path},title,description,...social(title,description,path)};
}
export default async function ProductPage({params}:{params:Promise<{id:string}>}){
 const {id}=await params;const catalog=await getCatalog();const p=catalog.products.find(p=>p.id===id);if(!p)notFound();
 const partner=catalog.merchantId==='vivelavita'?'ViveLaVita':'Diversual';
 const cats=p.categories.map(categoryBySlug).filter(x=>x!==undefined);
 const trail=[{name:"Início",path:"/"},{name:"Catálogo",path:"/catalogo"},{name:p.name,path:"/produto/"+encodeURIComponent(p.id)}];
 const product=productData(p,partner);
 return <><script type="application/ld+json" dangerouslySetInnerHTML={{__html:safeJsonLd(breadcrumbs(trail))}}/>{product&&<script type="application/ld+json" dangerouslySetInnerHTML={{__html:safeJsonLd(product)}}/>}<div className="breadcrumb shell"><Link href="/">Início</Link><span>/</span><Link href="/catalogo">Catálogo</Link><span>/</span><strong>{p.name}</strong></div>
 <section className="shell product-detail"><div className="detail-image"><img src={p.image} alt={p.name} width="600" height="600" loading="eager" fetchPriority="high" decoding="async"/></div><div>
 <span className="eyebrow">{partner.toLocaleUpperCase('pt-PT')} · LINK DE AFILIADO</span><h1>{p.name}</h1>
 <p className="product-price">{p.price!==null?euro(p.price):"Consultar preço na loja"}</p>
 <p>{p.inStock?"Disponível no catálogo do parceiro.":"Indisponível no catálogo do parceiro."}</p>
 <h2>Sobre este produto</h2><p lang="pt-PT">{p.description}</p>
 <p className="detail-translation-note">Descrição fornecida pelo parceiro. Confirma os detalhes na loja antes de comprar.</p>
 {p.subcategories?.length>0&&<p className="detail-type-label"><strong>Tipo:</strong> {p.subcategories.map(s=>subcategoryLabels[s]||s).join(", ")}</p>}
 {cats.length>0&&<nav className="detail-category-links" aria-label="Categoria principal deste produto"><strong>Categoria:</strong>{cats.map(c=><Link key={c.slug} href={"/categoria/"+c.slug}>{c.name} ↗</Link>)}</nav>}
 {p.inStock&&<p><a className="button button-dark" href={p.affiliateUrl} rel="sponsored nofollow noopener">VER NA {partner.toLocaleUpperCase('pt-PT')} ↗</a></p>}
 <p>Compra e pagamento realizados na loja parceira. Confirma o preço final, envio para Portugal, portes, especificações e condições de devolução antes de comprar.</p><Link href="/afiliacao" className="text-link">Informação de afiliação ↗</Link>
 </div></section></>;
}
