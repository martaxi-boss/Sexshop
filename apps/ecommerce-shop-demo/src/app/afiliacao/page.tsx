import Link from "next/link";
import {social,breadcrumbs,safeJsonLd} from "@/lib/sevelora-seo";
const title="Transparência e afiliação";
const description="Informação sobre os links de afiliado da Sevelora, comissões, preços, pagamentos e responsabilidades da loja parceira.";
export const metadata={alternates:{canonical:"/afiliacao"},title,description,...social(title,description,"/afiliacao")};

export default function Afiliacao(){const vive=process.env.CATALOG_SOURCE==='vivelavita';const partner=vive?'ViveLaVita':'Diversual';return <div className="shell info-page"><script type="application/ld+json" dangerouslySetInnerHTML={{__html:safeJsonLd(breadcrumbs([{name:"Início",path:"/"},{name:title,path:"/afiliacao"}]))}}/>
  <span className="eyebrow">TRANSPARÊNCIA</span><h1>Como funciona<br/><em>a Sevelora.</em></h1>
  <p>Este é um catálogo editorial e de afiliação destinado a maiores de 18 anos. Os botões «Ver na loja» encaminham para a {partner} através de links de afiliado.</p>
  <p>Se uma compra elegível for realizada depois do encaminhamento, a Sevelora poderá receber uma comissão. O preço final é o apresentado pela {partner}.</p>
  <p>Preços, disponibilidade, transporte, pagamento, devoluções e apoio após a venda pertencem à loja parceira. Confirma sempre as condições finais antes de comprar.</p>
  <p>O catálogo contém uma seleção dos produtos disponibilizados pela {partner}. Os preços e a disponibilidade são atualizados periodicamente; se não for possível confirmar uma atualização recente, os produtos deixam de ser apresentados.</p>
  <p>Em caso de ativação de métricas ou cookies, publicaremos a informação necessária antes de iniciar recolhas não essenciais.</p>
  <Link className="button button-outline" href="/">Voltar à página inicial ↗</Link>
</div>}
