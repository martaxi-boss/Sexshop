import type { Metadata } from "next";
import { guides } from "@/lib/sevelora-data";
import { social, breadcrumbs, safeJsonLd } from "@/lib/sevelora-seo";

const title = "Guias de compra";
const description = "Critérios práticos para escolher artigos íntimos, comparar materiais e confirmar as condições da loja parceira.";
export const metadata: Metadata = {
  alternates: { canonical: "/guias" }, title, description,
  ...social(title, description, "/guias"),
};

export default function GuiasPage() {
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbs([{ name: "Início", path: "/" }, { name: title, path: "/guias" }])) }} />
    <div className="breadcrumb shell"><a href="/">Início</a><span>/</span><strong>Guias</strong></div>
    <section className="shell guide-page">
      <span className="eyebrow">CONHECER É ESCOLHER MELHOR</span>
      <h1>Descobrir é natural.</h1>
      <p className="page-lede">Encontra critérios para comparar artigos e confirmar as condições da compra antes de seguir para a loja parceira.</p>
      <div className="guides-long">
        <article id={guides[0].slug}>
          <span>GUIA 01</span><h2>{guides[0].title}</h2>
          <p>Começa pelo tipo de artigo que procuras. Para explorar formatos e funções, consulta os <a href="/categoria/estimuladores">vibradores e estimuladores</a>; para artigos concebidos para partilhar, vê os <a href="/categoria/casais">brinquedos a dois</a>. Cada categoria permite comparar os tipos disponíveis no catálogo.</p>
          <p>Na ficha de cada artigo, verifica dimensões, material, alimentação ou recarga e acessórios incluídos, quando esses dados estiverem disponíveis. Confirma no parceiro as especificações, as instruções de utilização e a disponibilidade atual. Se um dado essencial não estiver indicado, não o pressuponhas.</p>
          <p>Compara o preço apresentado na Sevelora com o total na loja parceira, incluindo portes, antes de decidir. A compra é concluída nessa loja.</p>
        </article>
        <article id={guides[1].slug}>
          <span>GUIA 02</span><h2>{guides[1].title}</h2>
          <p>O nome de um material numa descrição curta pode não explicar toda a composição do artigo. Consulta a ficha do fabricante para identificar as partes que entram em contacto com a pele, o revestimento, as instruções de limpeza e eventuais limitações de utilização.</p>
          <p>Se procuras um produto complementar, explora <a href="/categoria/bem-estar">lubrificantes e cuidados</a> e lê as instruções de ambos os artigos para confirmar a compatibilidade. Verifica ingredientes e avisos se tens sensibilidades conhecidas; em caso de dúvida sobre saúde, procura aconselhamento profissional.</p>
          <p>Para <a href="/categoria/massagem">velas e óleos de massagem</a>, distingue o uso indicado pelo fabricante de outros usos. Não assumas que um cosmético pode ser usado como lubrificante íntimo.</p>
        </article>
        <article id={guides[2].slug}>
          <span>GUIA 03</span><h2>{guides[2].title}</h2>
          <p>A Sevelora é uma montra de afiliação: apresenta artigos e encaminha para a ViveLaVita, onde são feitos a encomenda e o pagamento. Antes de finalizar, confirma no parceiro o preço final, os portes, os prazos, o destino de entrega e a política de devoluções aplicável ao artigo.</p>
          <p>Se a discrição da embalagem for importante para ti, procura uma indicação expressa na loja parceira ou esclarece-a diretamente com essa loja. A Sevelora não controla a embalagem nem a expedição.</p>
          <p>Lê também <a href="/afiliacao">como funciona a afiliação</a> e guarda a confirmação da encomenda emitida pelo parceiro para qualquer questão após a compra.</p>
        </article>
      </div>
      <a className="button button-dark" href="/catalogo">Explorar o catálogo ↗</a>
    </section>
  </>;
}
