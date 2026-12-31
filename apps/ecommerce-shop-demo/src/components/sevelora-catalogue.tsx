"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import {defaultLocale,translate,localizedHref,type LocaleContext} from "@/lib/sevelora-locale";
import {categories,subcategoryLabels} from "@/lib/sevelora-data";
import {matchesCategory} from "@/lib/sevelora-products";
import type {ProductCatalog} from "@/lib/sevelora-products";
import {ProductCard} from "./sevelora-product-card";
import {catalogueHref,pageSize} from "@/lib/sevelora-pagination";
import {budgetOptions,fitsBudget,parseBudget,type Budget} from "@/lib/sevelora-prices";
const budgetCopy={ "pt-PT":["Preço máximo","Sem limite","Até"], es:["Precio máximo","Sin límite","Hasta"], en:["Maximum price","No limit","Up to"], fr:["Prix maximum","Sans limite","Jusqu’à"], de:["Höchstpreis","Ohne Limit","Bis"] } as const;

const fold=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-PT");
type TypeChoice={id:string;count:number;label:string};
export default function Catalogue({catalog,totalProducts,counts,typeOptions,initialCount,initialCategory="todos",initialQuery="",initialType="",initialPage=1,initialBudget="",showHeading=initialCategory==="todos",locale=defaultLocale}:{locale?:LocaleContext;catalog:ProductCatalog;totalProducts:number;counts:Record<string,number>;typeOptions:Record<string,TypeChoice[]>;initialCount:number;initialCategory?:string;initialQuery?:string;initialType?:string;initialPage?:number;initialBudget?:Budget;showHeading?:boolean}){
  const tr=(s:string)=>translate(locale.language,s),href=(s:string)=>localizedHref(locale.prefix,s);
  const [fullCatalog,setFullCatalog]=useState<ProductCatalog|null>(null);
  const fullRequest=useRef<Promise<ProductCatalog>|null>(null);
  const [loading,setLoading]=useState(false);
  const [loadError,setLoadError]=useState(false);
  const loadAll=()=>{
    if(fullCatalog)return Promise.resolve(fullCatalog);
    if(!fullRequest.current){
      setLoading(true);
      fullRequest.current=fetch("/api/catalogo?lang="+encodeURIComponent(locale.language),{cache:"no-store"}).then(r=>{
        if(!r.ok)throw Error("catalog_fetch");
        return r.json() as Promise<ProductCatalog>;
      }).then(c=>{setFullCatalog(c);setLoading(false);setLoadError(false);return c;}).catch(e=>{fullRequest.current=null;setLoading(false);setLoadError(true);throw e;});
    }
    return fullRequest.current;
  };
  const [query,setQuery]=useState(initialQuery);
  const searchRef=useRef<HTMLInputElement>(null);
  const [category,setCategory]=useState(initialCategory);
  const [type,setType]=useState(initialType);
  const [sort,setSort]=useState("original");
  const [budget,setBudget]=useState<Budget>(initialBudget);
  const [budgetLabel,budgetAll,budgetTo]=budgetCopy[locale.language];
  const [limit,setLimit]=useState(pageSize);
  const [offset,setOffset]=useState((initialPage-1)*pageSize);
  const choices=categories.filter(c=>(counts[c.slug]||0)>0||c.slug===category);
  const typeChoices=useMemo(()=>{
    if(!fullCatalog)return typeOptions[category]||[];
    const options=new Map<string,number>();
    for(const p of fullCatalog.products){
      if(!matchesCategory(p,category))continue;
      for(const typeId of p.subcategories||[])options.set(typeId,(options.get(typeId)||0)+1);
    }
    return [...options.entries()].sort((a,b)=>b[1]-a[1]).map(([id,count])=>({id,count,label:subcategoryLabels[id]||id}));
  },[fullCatalog,category,typeOptions]);
  const filtered=useMemo(()=>{
    const term=fold(query.trim());
    let items=(fullCatalog||catalog).products.filter(p=>
      matchesCategory(p,category)&&fitsBudget(p,budget)&&
      (!type||(p.subcategories||[]).includes(type))&&
      (!term||fold([p.name,p.description,p.brand].join(" ")).includes(term))
    );
    if(sort==="az")items=[...items].sort((a,b)=>a.name.localeCompare(b.name,locale.language));
    if(sort==="price")items=[...items].sort((a,b)=>(a.price??Infinity)-(b.price??Infinity));
    return items;
  },[fullCatalog,catalog,category,type,query,sort,budget,locale.language]);
  const chooseCategory=(slug:string)=>{void loadAll().catch(()=>{});setCategory(slug);setType("");setLimit(pageSize);setOffset(0);};
  const chooseType=(slug:string)=>{void loadAll().catch(()=>{});setType(slug);setLimit(pageSize);setOffset(0);};
  const updateQuery=(value:string)=>{
    if(searchRef.current&&searchRef.current.value!==value)searchRef.current.value=value;
    void loadAll().catch(()=>{});setQuery(value);setLimit(pageSize);setOffset(0);
  };
  // Preserve native input typed before React attaches the interactive handlers.
  // Read the latest DOM value instead of overwriting it during hydration.
  useEffect(()=>{
    const typed=searchRef.current?.value;
    if(typed!==undefined&&typed!==query)updateQuery(typed);
  });
  const chooseBudget=(value:string)=>{void loadAll().catch(()=>{});setBudget(parseBudget(value));setLimit(pageSize);setOffset(0);};
  const reset=()=>{updateQuery("");setCategory("todos");setType("");setBudget("");};
  return <div className="shell catalog-layout">
    <aside className="filter-sidebar" aria-label={tr("Categorias e filtros")}>
      <h2>{tr("Categorias")}</h2>
      <button type="button" className={category==="todos"?"active":""} aria-pressed={category==="todos"} onClick={()=>chooseCategory("todos")}>{tr("Todos os produtos")} <span>{totalProducts}</span></button>
      {choices.filter(c=>c.kind==="product").map(c=><button type="button" key={c.slug} className={category===c.slug?"active":""} aria-pressed={category===c.slug} onClick={()=>chooseCategory(c.slug)}>{tr(c.name)}<span>{counts[c.slug]||0}</span></button>)}
    
      {category!=="todos"&&typeChoices.length>1&&<div className="subfilter-panel"><h3>{tr("Filtrar por tipo")}</h3><button type="button" className={!type?"active":""} aria-pressed={!type} onClick={()=>chooseType("")}>{tr("Todos os tipos")}</button>{typeChoices.map(t=><button key={t.id} type="button" aria-pressed={type===t.id} className={type===t.id?"active":""} onClick={()=>chooseType(t.id)}>{tr(t.label)}<span>{t.count}</span></button>)}</div>}
      
    </aside>
    <section className="catalog-content" aria-label={tr("Produtos do catálogo")}>
      {showHeading&&<div className="catalog-intro"><h1 id="catalog-title">{category==="todos"?tr("Todos os produtos"):tr(categories.find(c=>c.slug===category)?.name??"Categoria")}</h1><p>{tr("Pesquisa ou escolhe uma categoria para encontrares o que procuras.")}</p></div>}
      <div className="catalog-toolbar"><label className="searchbox"><span aria-hidden="true">⌕</span><input type="text" inputMode="search" enterKeyHint="search" aria-label={tr("Pesquisar produtos")} placeholder={tr("Vibrador, sugador, massajador...")} ref={searchRef} defaultValue={initialQuery} onInput={e=>updateQuery(e.currentTarget.value)} onChange={e=>updateQuery(e.target.value)}/></label>{query&&<button type="button" className="catalog-clear-search" aria-label={tr("Limpar pesquisa")} onClick={()=>updateQuery("")}>{tr("Limpar pesquisa")}</button>}<label className="sortbox">{tr("Ordenar")} <select value={sort} onChange={e=>{void loadAll().catch(()=>{});setSort(e.target.value);setOffset(0);setLimit(pageSize);}}><option value="original">{tr("Ordem do catálogo")}</option><option value="az">{tr("Nome A–Z")}</option>{catalog.products.some(p=>p.price!==null)&&<option value="price">{tr("Menor preço")}</option>}</select></label></div>
      <div className="mobile-filters"><label>{tr("ESCOLHER CATEGORIA")} <select value={category} onChange={e=>chooseCategory(e.target.value)}><option value="todos">{tr("Todos os produtos")}</option><optgroup label={tr("Por tipo de produto")}>{choices.filter(c=>c.kind==="product").map(c=><option value={c.slug} key={c.slug}>{tr(c.name)}</option>)}</optgroup></select></label>{category!=="todos"&&typeChoices.length>1&&<label>{tr("TIPO DE PRODUTO")} <select value={type} onChange={e=>chooseType(e.target.value)}><option value="">{tr("Todos os tipos")}</option>{typeChoices.map(t=><option key={t.id} value={t.id}>{tr(t.label)} ({t.count})</option>)}</select></label>}</div>
      <div className="catalog-budget"><label className="sortbox">{budgetLabel} <select value={budget} onChange={e=>chooseBudget(e.target.value)}><option value="">{budgetAll}</option>{budgetOptions.map(limit=><option key={limit} value={limit}>{budgetTo} {limit} €</option>)}</select></label></div>
      {(query||category!=="todos"||type||budget)&&<div className="retail-filter-active"><span>{category==="todos"?tr("Pesquisa"):tr(categories.find(c=>c.slug===category)?.name||"Categoria")}{type&&" · "+tr(subcategoryLabels[type]||type)}{query&&" · "+query}{budget&&" · "+budgetTo+" "+budget+" €"}</span><button type="button" onClick={reset}>{tr("Limpar filtros ×")}</button></div>}
      <p className="results-label" role="status">{loading?tr("A carregar produtos…"):loadError?tr("Não foi possível atualizar os filtros. Tenta novamente."):<>{fullCatalog?filtered.length:initialCount} {(fullCatalog?filtered.length:initialCount)===1?tr("produto encontrado"):tr("produtos encontrados")}{offset?tr(" · a mostrar ")+(offset+1)+"–"+Math.min(offset+limit,fullCatalog?filtered.length:initialCount):(fullCatalog?filtered.length:initialCount)>limit?tr(" · a mostrar ")+limit:""}</>}</p>
      {catalog.stale?<div className="no-results"><h2>{tr("Catálogo em atualização.")}</h2><p>{tr("Aguardamos a sincronização do parceiro.")}</p></div>:(fullCatalog?filtered.length:initialCount)?<><h2 className="sr-only">{tr("Produtos do catálogo")}</h2><div className="real-product-grid">{(fullCatalog?filtered.slice(offset,offset+limit):catalog.products).map((p,i)=><ProductCard key={p.id} product={p} locale={locale} priority={i===0} eager={i<2}/>)}</div>{offset>0&&<a className="retail-more" style={{width:"fit-content"}} href={href(catalogueHref(offset/pageSize,category,query,type,budget))}>{tr("← Página anterior")}</a>}{(fullCatalog?filtered.length:initialCount)>offset+limit&&<a className="retail-more" style={{width:"fit-content"}} href={href(catalogueHref(Math.floor((offset+limit)/pageSize)+1,category,query,type,budget))} onClick={e=>{if(e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();const href=e.currentTarget.href;void loadAll().then(()=>setLimit(n=>n+pageSize)).catch(()=>{window.location.href=href;});}}}>{tr("Mostrar mais produtos")} ({(fullCatalog?filtered.length:initialCount)-offset-limit}) ↓</a>}</>:<div className="no-results"><h2>{tr("Não há artigos nesta seleção.")}</h2><p>{tr("Experimenta outro tipo ou uma categoria com produtos disponíveis.")}</p><button type="button" className="button button-dark" onClick={reset}>{tr("VER TODOS OS PRODUTOS")}</button></div>}
      <div className="catalog-bottom"><p>{catalog.updatedAt&&<>{tr("Catálogo atualizado em")} {new Date(catalog.updatedAt).toLocaleString(locale.language,{timeZone:"Europe/Lisbon",dateStyle:"short",timeStyle:"short"})}. </>}{tr("A seleção usa títulos e descrições fornecidos pelo parceiro. Confirma preços, envio e especificações antes de comprar.")}</p><a href={href("/afiliacao")}>{tr("INFORMAÇÃO DE AFILIAÇÃO ↗")}</a></div>
    </section>
  </div>;
}
