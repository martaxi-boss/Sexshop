"use client";
import {useMemo,useState} from "react";
import {categories,subcategoryLabels} from "@/lib/sevelora-data";
import {matchesCategory} from "@/lib/sevelora-products";
import type {ProductCatalog} from "@/lib/sevelora-products";
import {ProductCard} from "./sevelora-product-card";
import {catalogueHref,pageSize} from "@/lib/sevelora-pagination";

const fold=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-PT");
export default function Catalogue({catalog,initialCategory="todos",initialQuery="",initialType="",initialPage=1}:{catalog:ProductCatalog;initialCategory?:string;initialQuery?:string;initialType?:string;initialPage?:number}){
  const [query,setQuery]=useState(initialQuery);
  const [category,setCategory]=useState(initialCategory);
  const [type,setType]=useState(initialType);
  const [sort,setSort]=useState("original");
  const [limit,setLimit]=useState(pageSize);
  const [offset,setOffset]=useState((initialPage-1)*pageSize);
  const choices=categories.filter(c=>catalog.products.some(p=>matchesCategory(p,c.slug))||c.slug===category);
  const typeChoices=useMemo(()=>{
    const options=new Map<string,number>();
    for(const p of catalog.products){
      if(!matchesCategory(p,category))continue;
      for(const typeId of p.subcategories||[])options.set(typeId,(options.get(typeId)||0)+1);
    }
    return [...options.entries()].sort((a,b)=>b[1]-a[1]).map(([id,count])=>({id,count,label:subcategoryLabels[id]||id}));
  },[catalog.products,category]);
  const filtered=useMemo(()=>{
    const term=fold(query.trim());
    let items=catalog.products.filter(p=>
      matchesCategory(p,category)&&
      (!type||(p.subcategories||[]).includes(type))&&
      (!term||fold([p.name,p.description,p.brand].join(" ")).includes(term))
    );
    if(sort==="az")items=[...items].sort((a,b)=>a.name.localeCompare(b.name,"pt-PT"));
    if(sort==="price")items=[...items].sort((a,b)=>(a.price??Infinity)-(b.price??Infinity));
    return items;
  },[catalog.products,category,type,query,sort]);
  const chooseCategory=(slug:string)=>{setCategory(slug);setType("");setLimit(pageSize);setOffset(0);};
  const chooseType=(slug:string)=>{setType(slug);setLimit(pageSize);setOffset(0);};
  const updateQuery=(value:string)=>{setQuery(value);setLimit(pageSize);setOffset(0);};
  const reset=()=>{updateQuery("");setCategory("todos");setType("");};
  return <div className="shell catalog-layout">
    <aside className="filter-sidebar" aria-label="Categorias e filtros">
      <h2>Categorias</h2>
      <button type="button" className={category==="todos"?"active":""} aria-pressed={category==="todos"} onClick={()=>chooseCategory("todos")}>Todos os produtos <span>{catalog.products.length}</span></button>
      {choices.filter(c=>c.kind==="product").map(c=><button type="button" key={c.slug} className={category===c.slug?"active":""} aria-pressed={category===c.slug} onClick={()=>chooseCategory(c.slug)}>{c.name}<span>{catalog.products.filter(p=>matchesCategory(p,c.slug)).length}</span></button>)}
    
      {category!=="todos"&&typeChoices.length>1&&<div className="subfilter-panel"><h3>Filtrar por tipo</h3><button type="button" className={!type?"active":""} aria-pressed={!type} onClick={()=>chooseType("")}>Todos os tipos</button>{typeChoices.map(t=><button key={t.id} type="button" aria-pressed={type===t.id} className={type===t.id?"active":""} onClick={()=>chooseType(t.id)}>{t.label}<span>{t.count}</span></button>)}</div>}
      
    </aside>
    <section className="catalog-content" aria-label="Produtos do catálogo">
      {initialCategory==="todos"&&<div className="catalog-intro"><h1 id="catalog-title">Todos os produtos</h1><p>Pesquisa ou escolhe uma categoria para encontrares o que procuras.</p></div>}
      <div className="catalog-toolbar"><label className="searchbox"><span aria-hidden="true">⌕</span><input type="text" inputMode="search" enterKeyHint="search" aria-label="Pesquisar produtos" placeholder="Vibrador, sugador, massajador..." value={query} onInput={e=>updateQuery(e.currentTarget.value)} onChange={e=>updateQuery(e.target.value)}/></label>{query&&<button type="button" className="catalog-clear-search" aria-label="Limpar pesquisa" onClick={()=>updateQuery("")}>Limpar pesquisa</button>}<label className="sortbox">Ordenar <select aria-label="Ordenar produtos" value={sort} onChange={e=>{setSort(e.target.value);setOffset(0);setLimit(pageSize);}}><option value="original">Ordem do catálogo</option><option value="az">Nome A–Z</option>{catalog.products.some(p=>p.price!==null)&&<option value="price">Menor preço</option>}</select></label></div>
      <div className="mobile-filters"><label>ESCOLHER CATEGORIA <select aria-label="Filtrar por categoria" value={category} onChange={e=>chooseCategory(e.target.value)}><option value="todos">Todos os produtos</option><optgroup label="Por tipo de produto">{choices.filter(c=>c.kind==="product").map(c=><option value={c.slug} key={c.slug}>{c.name}</option>)}</optgroup></select></label>{category!=="todos"&&typeChoices.length>1&&<label>TIPO DE PRODUTO <select aria-label="Filtrar por tipo" value={type} onChange={e=>chooseType(e.target.value)}><option value="">Todos os tipos</option>{typeChoices.map(t=><option key={t.id} value={t.id}>{t.label} ({t.count})</option>)}</select></label>}</div>
      {(query||category!=="todos"||type)&&<div className="retail-filter-active"><span>{category==="todos"?"Pesquisa":categories.find(c=>c.slug===category)?.name||"Categoria"}{type&&" · "+(subcategoryLabels[type]||type)}{query&&" · "+query}</span><button type="button" onClick={reset}>Limpar filtros ×</button></div>}
      <p className="results-label" role="status">{filtered.length} {filtered.length===1?"produto encontrado":"produtos encontrados"}{offset?" · a mostrar "+(offset+1)+"–"+Math.min(offset+limit,filtered.length):filtered.length>limit?" · a mostrar "+limit:""}</p>
      {catalog.stale?<div className="no-results"><h2>Catálogo em atualização.</h2><p>Aguardamos a sincronização do parceiro.</p></div>:filtered.length?<><div className="real-product-grid">{filtered.slice(offset,offset+limit).map((p,i)=><ProductCard key={p.id} product={p} priority={i===0} eager={i<2}/>)}</div>{offset>0&&<a className="retail-more" style={{width:"fit-content"}} href={catalogueHref(offset/pageSize,category,query,type)}>← Página anterior</a>}{filtered.length>offset+limit&&<a className="retail-more" style={{width:"fit-content"}} href={catalogueHref(Math.floor((offset+limit)/pageSize)+1,category,query,type)} onClick={e=>{if(e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();setLimit(n=>n+pageSize);}}}>Mostrar mais produtos ({filtered.length-offset-limit}) ↓</a>}</>:<div className="no-results"><h2>Não há artigos nesta seleção.</h2><p>Experimenta outro tipo ou uma categoria com produtos disponíveis.</p><button type="button" className="button button-dark" onClick={reset}>VER TODOS OS PRODUTOS</button></div>}
      <div className="catalog-bottom"><p>{catalog.updatedAt&&<>Catálogo atualizado em {new Date(catalog.updatedAt).toLocaleString("pt-PT",{timeZone:"Europe/Lisbon",dateStyle:"short",timeStyle:"short"})}. </>}A seleção usa títulos e descrições fornecidos pelo parceiro. Confirma preços, envio e especificações antes de comprar.</p><a href="/afiliacao">INFORMAÇÃO DE AFILIAÇÃO ↗</a></div>
    </section>
  </div>;
}
