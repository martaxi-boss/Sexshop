import { productCategories } from "@/lib/sevelora-data";
import { budgetOptions, fitsBudget, priceRange, priceContext } from "@/lib/sevelora-prices";
import { catalogueHref } from "@/lib/sevelora-pagination";
import { euro, type Product, type ProductCatalog } from "@/lib/sevelora-products";
import { translate, type Language } from "@/lib/sevelora-locale";

const copy={
 "pt-PT":["artigos na Sevelora","Preço mediano","abaixo da mediana","acima da mediana","Ao preço mediano","Preço deste artigo"],
 en:["items on Sevelora","Median price","below the median","above the median","At the median price","This item"],
 es:["artículos en Sevelora","Precio mediano","por debajo de la mediana","por encima de la mediana","Al precio mediano","Precio de este artículo"],
 fr:["articles sur Sevelora","Prix médian","sous la médiane","au-dessus de la médiane","Au prix médian","Prix de cet article"],
 de:["Artikel bei Sevelora","Medianpreis","unter dem Median","über dem Median","Zum Medianpreis","Preis dieses Artikels"]
} as const;

export function PriceNotes({item,products,language}:{item:Product;products:Product[];language:Language}){
 if((item.contentLanguage??"pt-PT")!==language)return null;
 const info=priceContext(item,products);
 if(!info)return null;
 const money=(n:number)=>euro(n/100,language);
 const [items,mid,lower,higher,same,current]=copy[language];
 const difference=info.delta===0?same:money(Math.abs(info.delta))+" "+(info.delta<0?lower:higher);
 return <div className="selection-price" data-price-item={item.id} data-price-cents={info.price} data-median-cents={info.median}>
  <p><strong>{translate(language,info.label)}</strong> · {info.size} {items}</p>
  <dl>
   <div><dt>{current}</dt><dd>{money(info.price)}</dd></div>
   <div><dt>{mid}</dt><dd>{money(info.median)}</dd></div>
  </dl>
  <p>{difference}</p>
  {language==="pt-PT"&&<a href="/guias/primeira-compra#precos">Como calculamos os preços da seleção</a>}
 </div>;
}

export function PriceGuide({catalog}:{catalog:ProductCatalog}){
 if(catalog.stale||!catalog.updatedAt||!catalog.products.length)return <section className="selection-table" id="precos">
  <h2>Preços por categoria</h2><p>Aguardamos um catálogo atualizado para calcular os preços da seleção.</p>
 </section>;
 const date=new Intl.DateTimeFormat("pt-PT",{dateStyle:"long",timeZone:"Europe/Lisbon"}).format(new Date(catalog.updatedAt));
 return <><section id="precos" className="selection-table">
  <h2>Quanto custa uma primeira compra?</h2>
  <p>Para definires um orçamento, começa pela mediana. A mediana é o preço central quando ordenamos os artigos do mais barato ao mais caro. Se houver dois no centro, usamos a média dos dois, arredondada ao cêntimo.</p>
  <div className="price-scroll" role="region" aria-label="Preços por categoria em euros" tabIndex={0}><table>
   <caption>Preços da seleção Sevelora em <time dateTime={catalog.updatedAt}>{date}</time></caption>
   <thead><tr><th scope="col">Categoria</th><th scope="col">Mínimo</th><th scope="col">Mediana</th><th scope="col">Máximo</th></tr></thead>
   <tbody>{productCategories.map(c=>{
    const stats=priceRange(catalog.products.filter(p=>p.categories.includes(c.slug)));
    if(!stats)return null;
    return <tr key={c.slug} data-price-category={c.slug} data-count={stats.size} data-median-cents={stats.median}>
     <th scope="row"><a href={"/pt/categoria/"+c.slug}>{c.name}</a> ({stats.size})</th>
     {[stats.min,stats.median,stats.max].map((n,i)=><td key={i}>{euro(n/100)}</td>)}
    </tr>;
   })}</tbody>
  </table></div>
  <p>Incluímos os artigos em stock com preço em euros no catálogo da ViveLaVita selecionado pela Sevelora. Os valores excluem portes. O intervalo pode incluir acessórios e conjuntos com conteúdos diferentes.</p>
  <p>Cada ficha compara o artigo com a seleção do mesmo tipo, incluindo o próprio artigo, quando há pelo menos três opções. Nos restantes casos, usamos a categoria indicada. A mediana ajuda a situar o preço e não avalia a qualidade.</p>
  <p>Para citar estes dados, indica a data e usa a <a href="/guias/primeira-compra#precos">ligação direta à tabela da Sevelora</a>. Os valores acompanham a atualização diária do catálogo.</p>
  <p> <a href="/pt/afiliacao">Como é financiada a Sevelora</a></p>
 </section>
 <section id="orcamento" className="selection-table">
  <h2>O que podes encontrar com 25 €, 50 € ou 100 €?</h2>
  <p>Vê quantos artigos da seleção cabem em cada orçamento antes de escolher uma categoria. Os totais são cumulativos: um artigo até 25 € também conta nas colunas de 50 € e 100 €. Seleciona um número para veres os artigos desse orçamento. Reserva parte do orçamento para os portes.</p>
  <div className="price-scroll" role="region" aria-label="Artigos disponíveis por orçamento" tabIndex={0}><table>
   <caption>Artigos em stock por orçamento, sem portes</caption>
   <thead><tr><th scope="col">Categoria</th>{budgetOptions.map(limit=><th key={limit} scope="col">Até {limit} €</th>)}</tr></thead>
   <tbody>{productCategories.map(c=>{
    const group=catalog.products.filter(p=>p.categories.includes(c.slug));
    return <tr key={c.slug} data-budget-category={c.slug}>
     <th scope="row"><a href={"/pt/categoria/"+c.slug}>{c.name}</a></th>
     {budgetOptions.map(limit=>{
      const count=group.filter(p=>fitsBudget(p,limit)).length;
      return <td key={limit} data-budget-count={count}>{count>0?<a href={"/pt"+catalogueHref(1,c.slug,"","",limit)} aria-label={"Ver "+count+" artigos de "+c.name+" até "+limit+" €"}>{count}</a>:0}</td>;
     })}
    </tr>;
   })}</tbody>
  </table></div>
 </section></>;
}
