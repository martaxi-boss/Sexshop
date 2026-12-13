import {localeContext} from "@/lib/sevelora-locale-server";
import {translate,localizedHref} from "@/lib/sevelora-locale";
import {localizedMetadata,breadcrumbs,safeJsonLd} from "@/lib/sevelora-seo";
const title="Transparência e afiliação";
const description="Informação sobre os links de afiliado da Sevelora, comissões, preços, pagamentos e responsabilidades da loja parceira.";
export async function generateMetadata(){return localizedMetadata(await localeContext(),title,description,"/afiliacao");}

export default async function Afiliacao(){const ctx=await localeContext(),tr=(s:string)=>translate(ctx.language,s),href=(s:string)=>localizedHref(ctx.prefix,s);return <div className="shell info-page"><script type="application/ld+json" dangerouslySetInnerHTML={{__html:safeJsonLd(breadcrumbs([{name:tr("Início"),path:href("/")},{name:tr(title),path:href("/afiliacao")}]))}}/>
  <span className="eyebrow">{tr("TRANSPARÊNCIA")}</span><h1>{tr("Como funciona")}<br/><em>{tr("a Sevelora.")}</em></h1>
  <p>{tr("Este é um catálogo editorial e de afiliação destinado a maiores de 18 anos. Os botões «Ver na loja» encaminham para a ViveLaVita através de links de afiliado.")}</p>
  <p>{tr("Se uma compra elegível for realizada depois do encaminhamento, a Sevelora poderá receber uma comissão. O preço final é o apresentado pela ViveLaVita.")}</p>
  <p>{tr("Preços, disponibilidade, transporte, pagamento, devoluções e apoio após a venda pertencem à loja parceira. Confirma sempre as condições finais antes de comprar.")}</p>
  <p>{tr("O catálogo contém uma seleção dos produtos disponibilizados pela ViveLaVita. Os preços e a disponibilidade são atualizados periodicamente; se não for possível confirmar uma atualização recente, os produtos deixam de ser apresentados.")}</p>
  <p>{tr("Em caso de ativação de métricas ou cookies, publicaremos a informação necessária antes de iniciar recolhas não essenciais.")}</p>
  {ctx.geo&&<p>{tr("O idioma é escolhido pelo país aproximado do IP público, consultado localmente, sem enviar o IP a um serviço externo. O país não determina as condições de entrega.")}</p>}
  <a className="button button-outline" href={href("/")}>{tr("Voltar à página inicial ↗")}</a>
</div>}
