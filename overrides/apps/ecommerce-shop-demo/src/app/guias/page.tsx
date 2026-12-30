import {localeContext} from "@/lib/sevelora-locale-server";
import {translate,localizedHref} from "@/lib/sevelora-locale";
import type { Metadata } from "next";
import { guides } from "@/lib/sevelora-data";
import { localizedMetadata, breadcrumbs, safeJsonLd } from "@/lib/sevelora-seo";

const title = "Guias de compra";
const description = "Critérios práticos para escolher artigos íntimos, comparar materiais e confirmar as condições da loja parceira.";
export async function generateMetadata():Promise<Metadata>{return localizedMetadata(await localeContext(),title,description,"/guias");}

export default async function GuiasPage() {
  const ctx=await localeContext(),tr=(s:string)=>translate(ctx.language,s),href=(s:string)=>localizedHref(ctx.prefix||"pt",s);
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbs([{ name:tr("Início"),path:href("/") }, { name:tr(title),path:href("/guias") }])) }} />
    <div className="breadcrumb shell"><a href={href("/")}>{tr("Início")}</a><span>/</span><strong>{tr("Guias")}</strong></div>
    <section className="shell guide-page">
      <span className="eyebrow">{tr("CONHECER É ESCOLHER MELHOR")}</span>
      <h1>{tr("Descobrir é natural.")}</h1>
      <p className="page-lede">{tr("Encontra critérios para comparar artigos e confirmar as condições da compra antes de seguir para a loja parceira.")}</p>
      {ctx.language!=="pt-PT"&&<p>{tr("Os guias detalhados estão em português. As descrições sem tradução aprovada são apresentadas em português.")}</p>}
      {ctx.language==="pt-PT"&&<p className="page-lede"><a className="price-link" href="/guias/primeira-compra#precos">Consultar os preços por categoria e a metodologia</a></p>}
      <div className="guides-long" lang="pt-PT">
        {guides.map((guide,i)=><article key={guide.slug} id={guide.slug}>
          <span>GUIA 0{i+1}</span><h2><a href={"/guias/"+guide.slug}>{guide.title}</a></h2>
          <p>{guide.summary}</p><a className="text-link" href={"/guias/"+guide.slug}>Ler o guia ↗</a>
        </article>)}
      </div>
      <a className="button button-dark" href={href("/catalogo")}>{tr("Explorar o catálogo ↗")}</a>
    </section>
  </>;
}
