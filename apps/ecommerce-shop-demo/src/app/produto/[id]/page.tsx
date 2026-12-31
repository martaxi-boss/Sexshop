import {priceDescription} from "@/lib/sevelora-prices";
import Compare from "@/components/sevelora-compare";
import {localeContext} from "@/lib/sevelora-locale-server";
import {translate,localizedHref,localeAlternates} from "@/lib/sevelora-locale";
import type {Metadata} from "next";
import {notFound} from "next/navigation";
import {getLocalizedCatalog,getProductSeoLanguages} from "@/lib/sevelora-catalog-server";
import {categoryBySlug,subcategoryLabels} from "@/lib/sevelora-data";
import {euro} from "@/lib/sevelora-products";
import {localizedMetadata,productDescription,breadcrumbs,productData,safeJsonLd} from "@/lib/sevelora-seo";
export async function generateMetadata({params}:{params:Promise<{id:string}>}):Promise<Metadata>{
 const ctx=await localeContext();const {id}=await params;const c=await getLocalizedCatalog(ctx.language),p=c.products.find(p=>p.id===id);
 const path="/produto/"+encodeURIComponent(id);
 if(!p)return {alternates:{canonical:path},title:"Produto Sevelora",robots:{index:false,follow:true}};
 const title=p.name;
 const description=(ctx.language==="pt-PT"?priceDescription(p,c.products):null)??productDescription(p);
 return localizedMetadata(ctx,title,description,path,false,await getProductSeoLanguages(id));
}
export default async function ProductPage({params}:{params:Promise<{id:string}>}){
 const ctx=await localeContext(),tr=(s:string)=>translate(ctx.language,s),href=(s:string)=>localizedHref(ctx.prefix,s);
 const {id}=await params;const catalog=await getLocalizedCatalog(ctx.language);const p=catalog.products.find(p=>p.id===id);if(!p)notFound();
 const partner='ViveLaVita';
 const cats=p.categories.map(categoryBySlug).filter(x=>x!==undefined);
 const productPath="/produto/"+encodeURIComponent(p.id);
 const canonical=localeAlternates(ctx,productPath,await getProductSeoLanguages(id)).canonical;
 const category=cats[0],prefix=ctx.prefix||(ctx.language==="pt-PT"?"pt":ctx.language);
 const categoryPath=category?localizedHref(prefix,"/categoria/"+category.slug):null;
 const trail=[{name:tr("Início"),path:localizedHref(prefix,"/")},{name:tr("Catálogo"),path:localizedHref(prefix,"/catalogo")},
  ...(category&&categoryPath?[{name:tr(category.name),path:categoryPath}]:[]),{name:p.name,path:canonical}];
 const product=productData(p,partner,canonical);
 return <><script type="application/ld+json" dangerouslySetInnerHTML={{__html:safeJsonLd(breadcrumbs(trail))}}/>{product&&<script type="application/ld+json" dangerouslySetInnerHTML={{__html:safeJsonLd(product)}}/>}<div className="breadcrumb shell"><a href={href("/")}>{tr("Início")}</a><span>/</span><a href={href("/catalogo")}>{tr("Catálogo")}</a>{category&&categoryPath&&<><span>/</span><a href={categoryPath}>{tr(category.name)}</a></>}<span>/</span><strong lang={p.contentLanguage||"pt-PT"}>{p.name}</strong></div>
 <section className="shell product-detail"><div className="detail-image"><img src={p.image} alt={p.name} width="600" height="600" loading="eager" fetchPriority="high" decoding="async"/></div><div>
 <span className="eyebrow">{partner.toLocaleUpperCase('pt-PT')} · {tr("LINK DE AFILIADO")}</span><h1 lang={p.contentLanguage||"pt-PT"}>{p.name}</h1>
 <p className="product-price">{p.price!==null?euro(p.price,ctx.language):tr("Consultar preço na loja")}</p>
 <p>{p.inStock?tr("Disponível no catálogo do parceiro."):tr("Indisponível no catálogo do parceiro.")}</p>
 {p.inStock&&<p><a className="button button-dark" href={p.affiliateUrl} rel="sponsored nofollow noopener">{tr("VER NA ")}{partner.toLocaleUpperCase('pt-PT')} ↗</a></p>}
 <h2>{tr("Sobre este produto")}</h2><p lang={p.contentLanguage||"pt-PT"}>{p.description}</p>
 <p className="detail-translation-note">{tr(p.contentLanguage&&p.contentLanguage!=="pt-PT"?"Tradução da descrição do parceiro. Confirma os detalhes na loja antes de comprar.":"Descrição fornecida pelo parceiro. Confirma os detalhes na loja antes de comprar.")}</p>
 {p.subcategories?.length>0&&<p className="detail-type-label"><strong>{tr("Tipo:")}</strong> {p.subcategories.map(s=>tr(subcategoryLabels[s]||s)).join(", ")}</p>}
 {cats.length>0&&<nav className="detail-category-links" aria-label={tr("Categoria principal deste produto")}><strong>{tr("Categoria:")}</strong>{cats.map(c=><a key={c.slug} href={href("/categoria/"+c.slug)}>{tr(c.name)} ↗</a>)}</nav>}

 <p>{tr("Compra e pagamento realizados na loja parceira. Confirma o preço final, envio para Portugal, portes, especificações e condições de devolução antes de comprar.")}</p><a href={href("/afiliacao")} className="text-link">{tr("Informação de afiliação ↗")}</a>
 </div></section><Compare item={p} products={catalog.products} ctx={ctx}/></>;
}
