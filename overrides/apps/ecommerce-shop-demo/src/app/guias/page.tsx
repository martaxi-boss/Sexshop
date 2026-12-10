import type { Metadata } from "next";
import Link from "next/link";
import { guides } from "@/lib/sevelora-data";
import {social,breadcrumbs,safeJsonLd} from "@/lib/sevelora-seo";
const title="Guias de compra";
const description="Guias introdutórios para explorar o bem-estar íntimo com informação e discrição.";
export const metadata: Metadata={alternates:{canonical:"/guias"},title,description,...social(title,description,"/guias")};
export default function GuiasPage(){return <><script type="application/ld+json" dangerouslySetInnerHTML={{__html:safeJsonLd(breadcrumbs([{name:"Início",path:"/"},{name:title,path:"/guias"}]))}}/><div className="breadcrumb shell"><Link href="/">Início</Link><span>/</span><strong>Guias</strong></div><section className="shell guide-page"><span className="eyebrow">CONHECER É ESCOLHER MELHOR</span><h1>Descobrir é natural.</h1><p className="page-lede">Encontra respostas simples e pontos a verificar antes de escolher os artigos certos para ti.</p><div className="guides-long">
  <article id={guides[0].slug}><span>GUIA 01 · {guides[0].read}</span><h2>{guides[0].title}</h2><p>Começa pela finalidade e pelo teu conforto. Lê as características indicadas pelo fabricante, verifica as dimensões e os materiais e confirma as instruções de utilização e limpeza na loja parceira.</p><p>Não precisas de comprar por impulso. Compara opções e escolhe ao teu ritmo.</p></article>
  <article id={guides[1].slug}><span>GUIA 02 · {guides[1].read}</span><h2>{guides[1].title}</h2><p>Antes de escolher, consulta a composição, as instruções de manutenção, possíveis sensibilidades e a informação de segurança fornecida pelo fabricante. Em caso de dúvidas relacionadas com saúde, procura aconselhamento profissional.</p></article>
  <article id={guides[2].slug}><span>GUIA 03 · {guides[2].read}</span><h2>{guides[2].title}</h2><p>As condições de envio, embalagem, pagamento e devoluções são definidas pela loja que vende o artigo. Confirma sempre a política do parceiro antes de concluir a encomenda.</p><p>A Sevelora organiza a descoberta; não processa pagamentos nem entrega encomendas.</p></article>
  </div><Link className="button button-dark" href="/catalogo">Explorar categorias ↗</Link></section></>}
