import { PriceGuide } from "@/components/sevelora-price-notes";
import { getLocalizedCatalog } from "@/lib/sevelora-catalog-server";
import { notFound } from "next/navigation";
import { guides } from "@/lib/sevelora-data";
import { breadcrumbs, safeJsonLd, siteUrl, social } from "@/lib/sevelora-seo";

type Props={params:Promise<{slug:string}>};
async function guideFor({params}:Props){
 const {slug}=await params;
 return guides.find(g=>g.slug===slug)??notFound();
}
const articles={
 "primeira-compra":<>
  <h2>Começa por uma diferença que importe</h2>
  <p>Imagina que tens dois modelos abertos e só um indica a autonomia da bateria. Se pretendes levá-lo em viagem, talvez te interesse mais saber se o cabo é universal do que contar os modos de vibração. Anota o que é indispensável antes de ordenar por preço.</p>
  <h2>Compara as mesmas medidas</h2>
  <p>Ao explorar <a href="/pt/categoria/estimuladores">vibradores e dildos</a>, distingue o comprimento total do comprimento útil. Confirma o diâmetro no ponto mais largo. Uma medida isolada na fotografia pode referir-se à embalagem. Nos <a href="/pt/categoria/casais">brinquedos para casais</a>, confirma se o comando e os acessórios que aparecem na imagem fazem parte do conjunto.</p>
  <h2>Quando dois preços parecem iguais</h2>
  <p>Num <a href="/pt/categoria/masturbadores">masturbador manual ou automático</a>, procura o custo de uma manga de substituição. Ao comparar <a href="/pt/categoria/aneis">anéis ajustáveis e vibratórios</a>, confirma se o módulo e o cabo vêm na embalagem. Acrescenta ao preço apenas os extras de que vais precisar.</p>
  <h2>Faz uma lista curta</h2>
  <p>Escolhe dois artigos e anota, para cada um, o material, as medidas, a alimentação e as peças incluídas. Nas fichas da Sevelora podes comparar alternativas da mesma categoria. A diferença entre os preços apresentados exclui os portes e eventuais acessórios vendidos à parte.</p>
  <p>Se faltar uma medida importante, pede à loja a ficha do modelo exato antes de decidir. Consulta também o <a href="/guias/materiais">guia de materiais</a>.</p>
 </>,
 materiais:<>
  <h2>Identifica cada componente</h2>
  <p>Um artigo pode ter uma pega rígida, um revestimento flexível e um módulo elétrico amovível. A indicação de silicone no título pode referir-se apenas ao revestimento. Procura a composição de cada parte na ficha do fabricante e verifica quais podem ser lavadas separadamente.</p>
  <h2>Verifica a compatibilidade nos dois rótulos</h2>
  <p>Ao escolher <a href="/pt/categoria/bem-estar">lubrificantes e produtos de limpeza</a>, cruza o material indicado pelo fabricante do artigo com as instruções do produto complementar. Se uma das fichas omitir essa combinação, confirma a compatibilidade antes da compra.</p>
  <p>Nos <a href="/pt/categoria/massagem">óleos e velas de massagem</a>, verifica a finalidade indicada. Um óleo de massagem pode ter instruções diferentes das de um lubrificante íntimo.</p>
  <h2>O que medem os centímetros?</h2>
  <p>Nas fichas de <a href="/pt/categoria/anal">plugs e outros artigos anais</a>, procura o diâmetro da parte mais larga e as dimensões da base. Uma circunferência de 9,4 cm corresponde a um diâmetro de cerca de 3 cm numa secção circular. Confirma a unidade e a parte medida antes de comparar os valores.</p>
  <h2>Compara quantidades equivalentes</h2>
  <p>Por exemplo, um frasco de 50 ml a 6 € custa 12 € por 100 ml. Um de 150 ml a 15 € custa 10 € por 100 ml. O segundo é mais barato por medida, mas exige gastar mais 9 € na compra. São valores ilustrativos. Confirma a quantidade que vais usar e o prazo após abertura indicado na embalagem.</p>
 </>,
 privacidade:<>
  <h2>O que aparece na embalagem?</h2>
  <p>A Sevelora apresenta os produtos e encaminha a compra para a ViveLaVita. A loja parceira trata do pagamento e da expedição. Se a descrição mencionar envio discreto, verifica se explica também qual é o nome do remetente na etiqueta e o que aparece nas notificações da transportadora.</p>
  <h2>Antes de pagar em Portugal</h2>
  <p>Introduz o código postal no parceiro e confirma os portes, a data prevista e as opções de entrega para a tua morada. Se preferires recolha num ponto, verifica se está disponível para a encomenda. Confirma com a loja o texto que pode surgir no extrato do pagamento.</p>
  <h2>Quando a compra é uma oferta</h2>
  <p>Antes de encomendar <a href="/pt/categoria/feromonas">perfumes ou fragrâncias</a> para outra pessoa, verifica se a fatura segue no interior da caixa e quem recebe as mensagens de entrega. Se escolheres um <a href="/pt/categoria/casais">modelo com aplicação para casais</a>, consulta também os requisitos de conta e as permissões pedidas pela aplicação.</p>
  <h2>Se o tamanho não servir</h2>
  <p>Ao comparar <a href="/pt/categoria/lingerie">conjuntos de lingerie</a>, consulta a tabela da marca e a política de trocas do parceiro para o artigo exato. Verifica as condições relativas à embalagem e aos selos antes de abrir o produto. Guarda a confirmação da encomenda e o contacto de apoio da loja.</p>
  <p>Consulta <a href="/pt/afiliacao">como funciona a afiliação</a> para perceberes o papel da Sevelora na compra.</p>
 </>
};
const titles={
 "primeira-compra":"Primeira compra numa sex shop online em Portugal",
 materiais:"Como comparar materiais e cuidados de artigos íntimos",
 privacidade:"Compras discretas em Portugal, da embalagem à entrega"
};
export async function generateMetadata(props:Props){
 const g=await guideFor(props),title=titles[g.slug],path="/guias/"+g.slug;
 return {title,description:g.summary,alternates:{canonical:path},...social(title,g.summary,path)};
}
export default async function Guide(props:Props){
 const g=await guideFor(props),path="/guias/"+g.slug;
 const catalog=g.slug==="primeira-compra"?await getLocalizedCatalog("pt-PT"):null;
 const trail=breadcrumbs([{name:"Início",path:"/pt/inicio"},{name:"Guias",path:"/guias"},{name:g.title,path}]);
 const article={"@context":"https://schema.org","@type":"Article",headline:titles[g.slug],description:g.summary,
  mainEntityOfPage:siteUrl+path,inLanguage:"pt-PT",author:{"@type":"Organization",name:"Sevelora",url:siteUrl+"/pt/inicio"}};
 return <>
  <script type="application/ld+json" dangerouslySetInnerHTML={{__html:safeJsonLd(trail)}}/>
  <script type="application/ld+json" dangerouslySetInnerHTML={{__html:safeJsonLd(article)}}/>
  <nav className="breadcrumb shell" aria-label="Navegação"><a href="/pt/inicio">Início</a><span>/</span><a href="/guias">Guias</a></nav>
  <section className="shell guide-page"><h1>{titles[g.slug]}</h1>
   <div className="guides-long"><article>{catalog&&<PriceGuide catalog={catalog}/>}
    {articles[g.slug]}
    <nav aria-label="Outros guias de compra">{guides.filter(v=>v.slug!==g.slug).map(v=><p key={v.slug}><a href={"/guias/"+v.slug}>{titles[v.slug]}</a></p>)}</nav>
   </article></div>
   <a className="button button-dark" href="/pt/catalogo">Explorar o catálogo ↗</a>
  </section>
 </>;
}
