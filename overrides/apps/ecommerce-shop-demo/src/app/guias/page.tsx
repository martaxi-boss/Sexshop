import {localeContext} from "@/lib/sevelora-locale-server";
import {translate,localizedHref} from "@/lib/sevelora-locale";
import type { Metadata } from "next";
import { guides } from "@/lib/sevelora-data";
import { localizedMetadata, breadcrumbs, safeJsonLd } from "@/lib/sevelora-seo";

const title = "Guias de compra";
const description = "Critérios práticos para escolher artigos íntimos, comparar materiais e confirmar as condições da loja parceira.";
export async function generateMetadata():Promise<Metadata>{return localizedMetadata(await localeContext(),title,description,"/guias");}

export default async function GuiasPage() {
  const ctx=await localeContext(),tr=(s:string)=>translate(ctx.language,s),href=(s:string)=>localizedHref(ctx.prefix,s);
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbs([{ name:tr("Início"),path:href("/") }, { name:tr(title),path:href("/guias") }])) }} />
    <div className="breadcrumb shell"><a href={href("/")}>{tr("Início")}</a><span>/</span><strong>{tr("Guias")}</strong></div>
    <section className="shell guide-page">
      <span className="eyebrow">{tr("CONHECER É ESCOLHER MELHOR")}</span>
      <h1>{tr("Descobrir é natural.")}</h1>
      <p className="page-lede">{tr("Encontra critérios para comparar artigos e confirmar as condições da compra antes de seguir para a loja parceira.")}</p>
      {ctx.language!=="pt-PT"&&<p>{tr("Os guias detalhados estão em português. As descrições sem tradução aprovada são apresentadas em português.")}</p>}
      <div className="guides-long" lang="pt-PT">
        <article id={guides[0].slug}>
          <span>GUIA 01</span><h2>{guides[0].title}</h2>
          <p>Começa pelo tipo de artigo que procuras. Para explorar formatos e funções, consulta os <a href={href("/categoria/estimuladores")}>vibradores e estimuladores</a>; para artigos concebidos para partilhar, vê os <a href={href("/categoria/casais")}>brinquedos a dois</a>. Cada categoria permite comparar os tipos disponíveis no catálogo.</p>
          <p>Na ficha de cada artigo, verifica dimensões, material, alimentação ou recarga e acessórios incluídos, quando esses dados estiverem disponíveis. Confirma no parceiro as especificações, as instruções de utilização e a disponibilidade atual. Se um dado essencial não estiver indicado, não o pressuponhas.</p>
          <p>Compara o preço apresentado na Sevelora com o total na loja parceira, incluindo portes, antes de decidir. A compra é concluída nessa loja.</p>
        </article>
        <article id={guides[1].slug}>
          <span>GUIA 02</span><h2>{guides[1].title}</h2>
          <p>O nome de um material numa descrição curta pode não explicar toda a composição do artigo. Consulta a ficha do fabricante para identificar as partes que entram em contacto com a pele, o revestimento, as instruções de limpeza e eventuais limitações de utilização.</p>
          <p>Se procuras um produto complementar, explora <a href={href("/categoria/bem-estar")}>lubrificantes e cuidados</a> e lê as instruções de ambos os artigos para confirmar a compatibilidade. Verifica ingredientes e avisos se tens sensibilidades conhecidas; em caso de dúvida sobre saúde, procura aconselhamento profissional.</p>
          <p>Para <a href={href("/categoria/massagem")}>velas e óleos de massagem</a>, distingue o uso indicado pelo fabricante de outros usos. Não assumas que um cosmético pode ser usado como lubrificante íntimo.</p>
        </article>
        <article id={guides[2].slug}>
          <span>GUIA 03</span><h2>{guides[2].title}</h2>
          <p>A Sevelora é uma montra de afiliação: apresenta artigos e encaminha para a ViveLaVita, onde são feitos a encomenda e o pagamento. Antes de finalizar, confirma no parceiro o preço final, os portes, os prazos, o destino de entrega e a política de devoluções aplicável ao artigo.</p>
          <p>Se a discrição da embalagem for importante para ti, procura uma indicação expressa na loja parceira ou esclarece-a diretamente com essa loja. A Sevelora não controla a embalagem nem a expedição.</p>
          <p>Lê também <a href={href("/afiliacao")}>como funciona a afiliação</a> e guarda a confirmação da encomenda emitida pelo parceiro para qualquer questão após a compra.</p>
        </article>
      </div>
      <a className="button button-dark" href={href("/catalogo")}>{tr("Explorar o catálogo ↗")}</a>
    </section>
  </>;
}
