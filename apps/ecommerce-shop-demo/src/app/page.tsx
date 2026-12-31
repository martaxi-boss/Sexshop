import {localeContext} from "@/lib/sevelora-locale-server";
import {translate,localizedHref} from "@/lib/sevelora-locale";
import {getImageProps} from "next/image";
import {localizedMetadata,homeDescription,safeJsonLd} from "@/lib/sevelora-seo";
import {getLocalizedCatalog} from "@/lib/sevelora-catalog-server";
import {productCategories} from "@/lib/sevelora-data";
import {matchesCategory} from "@/lib/sevelora-products";
import {fitsBudget} from "@/lib/sevelora-prices";
import {ProductCard} from "@/components/sevelora-product-card";
import {IndependentCategoryCard} from "@/components/sevelora-independent-category";

export async function generateMetadata(){
 const ctx=await localeContext();
 const m=ctx.language==="pt-PT"?localizedMetadata(ctx,"Sex shop online em Portugal – compara preços | Sevelora","Sex shop online em Portugal. Compara preços em euros por categoria, consulta guias de compra e confirma portes e disponibilidade na loja parceira.","/",false):localizedMetadata(ctx,"Sex Shop Online em Portugal | Sevelora",homeDescription,"/");
 return {...m,title:{absolute:m.title as string}};
}

export default async function Home(){
 const ctx=await localeContext(),t=(s:string)=>translate(ctx.language,s),href=(s:string)=>localizedHref(ctx.prefix,s);
 const catalog=await getLocalizedCatalog(ctx.language);
 const portuguese=ctx.language==="pt-PT";
 const available=catalog.products.filter(p=>p.inStock);
 const featured=available.slice(0,4);
 const shown=productCategories.filter(c=>!catalog.products.length||catalog.products.some(p=>matchesCategory(p,c.slug)));
 return <>
  <script type="application/ld+json" dangerouslySetInnerHTML={{__html:safeJsonLd({"@context":"https://schema.org","@type":"Organization",name:"Sevelora",url:"https://sevelora.eu/",logo:"https://sevelora.eu/brand/sevelora-mark.svg"})}}/>
  <section className="retail-hero"><div className="shell retail-hero-inner"><div className="retail-copy">
    <span className="retail-eyebrow">{portuguese?"O TEU PRAZER. AS TUAS REGRAS. · +18":t("SEX SHOP ONLINE · PORTUGAL · +18")}</span>
    <h1>{portuguese?<>Sex shop online<br/><strong>em Portugal<span>.</span></strong></>:<>{t("O TEU PRAZER.")}<br/><strong>{t("AS TUAS REGRAS")}<span>.</span></strong></>}</h1>
    <p>{portuguese?<>Encontra produtos íntimos e <a className="price-link" href="/guias/primeira-compra#precos">compara preços em euros por categoria</a>. A compra é feita na loja parceira, onde confirmas os portes e o preço final.</>:t("Descobre produtos íntimos com preços visíveis, categorias bem organizadas e compra segura na loja parceira.")}</p>
    <div className="retail-actions"><a href={href("/catalogo")} className="retail-cta">{t("Explorar produtos ↗")}</a><a href="#categorias" className="retail-cta-ghost">{t("Ver categorias ↓")}</a></div>
  </div></div></section>

  <section className="shell retail-section retail-section-categories" id="categorias" aria-labelledby="home-categories">
    <div className="retail-section-head">
      <div><h2 id="home-categories">{t("Escolhe uma categoria")}</h2><p>{t("Encontra rapidamente o tipo de produto que procuras.")}</p></div>
      <a href={href("/catalogo")}>{t("Ver catálogo completo ↗")}</a>
    </div>
    <div className="retail-categories retail-category-gallery">
    {shown.map((c,i)=>{
      const found=catalog.products.filter(p=>matchesCategory(p,c.slug));
      const ids="coverIds" in c?c.coverIds:[];
      const preferred=ids.find(id=>found.some(p=>p.id===id&&p.inStock));
      const fallback=ids.find(id=>found.some(p=>p.id===id));
      const preview=found.find(p=>p.id===preferred)||found.find(p=>p.id===fallback)||found.find(p=>p.inStock)||found[0];
      return <a key={c.slug} href={href("/categoria/"+c.slug)} className="retail-photo-card">
        <div className={"retail-photo-panel retail-photo-panel-"+c.tone} aria-hidden="true">
          {preview?(/^https:\/\/www\.vivelavita\.com\/data\/productos\//i.test(preview.image)?<img {...getImageProps({src:preview.image,alt:preview.name,loading:i<2?"eager":"lazy",fetchPriority:i===0?"high":"auto",decoding:"async",width:320,height:280,sizes:"(max-width: 700px) 45vw, (max-width: 950px) 30vw, 240px"}).props}/>:<img src={preview.image} alt={preview.name} loading={i<2?"eager":"lazy"} decoding="async" width="320" height="280"/>):<span className="retail-photo-empty" aria-hidden="true">✦</span>}
        </div>
        <div className="retail-photo-details">
          <h3>{t(c.name)}</h3>
          <div className="retail-photo-meta"><span>{found.length} {found.length===1?t("artigo"):t("artigos")}</span><span aria-hidden="true">↗</span></div>
        </div>
      </a>;
    })}
    <IndependentCategoryCard/>
    </div>
  </section>

  <section className="retail-featured"><div className="shell retail-section">
    <div className="retail-section-head"><div><h2>{t("Em destaque")}</h2><p>{t("Uma pequena seleção do catálogo disponível.")}</p></div><a href={href("/catalogo")}>{t("Ver todos os produtos ↗")}</a></div>
    {featured.length?<div className="real-product-grid retail-featured-grid">{featured.map(p=><ProductCard key={p.id} product={p} locale={ctx} staticImage/>)}</div>:<div className="retail-no-products">{t("O catálogo está em atualização. Mostramos apenas artigos de parceiros autorizados.")}</div>}
    <p className="catalog-disclaimer">{t("Os preços, portes e disponibilidade finais são confirmados na ViveLaVita. Os links são de afiliado.")}</p>
  </div></section>

  <section className="shell retail-help" aria-labelledby="help-title">
    <div><span>{t("COMEÇAR É SIMPLES")}</span><h2 id="help-title">{t("Precisas de uma orientação?")}</h2><p>{ctx.language==="pt-PT"&&available.length>0?<>Consulta a <a className="price-link" href="/guias/primeira-compra#precos">tabela de preços por categoria</a>{!catalog.stale&&available.some(p=>fitsBudget(p,"50"))?<> ou começa pelos <a className="price-link" href="/pt/catalogo?max=50">artigos até 50 €</a></>:null}, compara <a className="price-link" href="/guias/materiais">materiais e formatos</a> e vê o que confirmar para uma <a className="price-link" href="/guias/privacidade">entrega discreta em Portugal</a>.</>:t("Consulta os guias de materiais, utilização e compras discretas.")}</p></div>
    <a className="retail-cta" href={href("/guias")}>{t("Ver guias de compra ↗")}</a>
  </section>
 </>;
}
