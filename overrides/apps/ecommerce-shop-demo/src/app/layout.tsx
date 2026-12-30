import {localeContext} from "@/lib/sevelora-locale-server";
import {translate,localizedHref} from "@/lib/sevelora-locale";
import type {Metadata,Viewport} from "next";
import {categories} from "@/lib/sevelora-data";
import {independentCategory} from "@/lib/sevelora-independent-category";
import {getCatalog} from "@/lib/sevelora-catalog-server";
import {matchesCategory} from "@/lib/sevelora-products";
import {social,homeDescription} from "@/lib/sevelora-seo";
import "./sevelora.css";
const canonical=process.env.NEXT_PUBLIC_SITE_URL??"https://sevelora.eu";
const launch=process.env.NEXT_PUBLIC_LAUNCH==="true";
export async function generateMetadata():Promise<Metadata>{const ctx=await localeContext(),title=translate(ctx.language,"Sex Shop Online em Portugal | Sevelora"),description=translate(ctx.language,homeDescription);return {metadataBase:new URL(canonical),title:{default:title,template:"%s | Sevelora"},description,applicationName:"Sevelora",...social(title,description,"/",ctx.language),robots:{index:launch,follow:launch},referrer:"strict-origin-when-cross-origin"};}
export const viewport:Viewport={width:"device-width",initialScale:1,themeColor:"#280a1c"};
const navSlugs=["estimuladores","anal","masturbadores","bem-estar"];
export default async function RootLayout({children}:Readonly<{children:React.ReactNode}>){
  const ctx=await localeContext(),t=(s:string)=>translate(ctx.language,s),href=(s:string)=>localizedHref(ctx.prefix,s);
  const catalog=await getCatalog();
  const shown=categories.filter(c=>!catalog.products.length||catalog.products.some(p=>matchesCategory(p,c.slug)));
  const shownProducts=shown.filter(c=>c.kind==="product");
  return <html lang={ctx.language}><body>
  <a className="skip" href="#conteudo">{t("Saltar para conteúdo")}</a>
  <div className="topbar"><span>{t("SEX SHOP ONLINE · PARA ADULTOS +18")}</span></div>
  <header className="header"><div className="header-inner">
    <a className="brand" href={href("/")}><img className="brand-mark" src="/brand/sevelora-mark.svg" width="36" height="36" alt=""/><span className="brand-wordmark">SEVELORA<small>{t("SEX SHOP · PORTUGAL")}</small></span><span className="sr-only"> · {t("Início")}</span></a>
    <nav className="desktop-nav" aria-label={t("Categorias principais")}>{shown.filter(c=>navSlugs.includes(c.slug)).map(c=><a key={c.slug} href={href("/categoria/"+c.slug)}>{t(c.name)}</a>)}<a href={href("/catalogo")} className="nav-all">{t("Ver catálogo")}</a></nav>
    <div className="header-actions"><form className="header-search" action={href("/catalogo")} method="get" role="search"><label className="sr-only" htmlFor="header-search">{t("Pesquisar produtos")}</label><input id="header-search" type="search" name="q" placeholder={t("O que procuras?")}/><button type="submit" aria-label={t("Pesquisar")}>⌕</button></form>
      <details className="mobile-menu"><summary aria-label={t("Abrir menu de categorias")}>☰ <span>{t("MENU")}</span></summary><nav aria-label={t("Categorias no telemóvel")}><a href={href("/catalogo")}>{t("TODOS OS PRODUTOS →")}</a>{shownProducts.map(c=><a key={c.slug} href={href("/categoria/"+c.slug)}>{t(c.name)} →</a>)}<a href={independentCategory.path}><span lang="pt-PT">{independentCategory.name}</span> · {t("Em breve")} →</a><a href={href("/guias")}>{t("Guias →")}</a></nav></details></div>
  </div><form className="mobile-search" action={href("/catalogo")} method="get" role="search"><label className="sr-only" htmlFor="mobile-search">{t("Pesquisar produtos")}</label><input type="search" name="q" id="mobile-search" placeholder={t("Pesquisar sex toys e acessórios...")}/><button type="submit">{t("PROCURAR")}</button></form>
  </header>
  <main id="conteudo">{children}</main>
  <footer className="footer"><div className="footer-main">
    <div><a href={href("/")} className="footer-brand">SEVELORA ✦</a><p>{t("Uma sex shop para explorar sem tabus. Produtos reais de fornecedores parceiros aprovados, para maiores de 18 anos.")}</p><span className="footer-note">{t("Montra de afiliação: não vendemos nem enviamos artigos diretamente.")}</span></div>
    <div><h3>SEX SHOP</h3><a href={href("/catalogo")}>{t("Todos os produtos")}</a><a href={href("/categoria/estimuladores")}>{t("Vibradores & Dildos")}</a><a href={href("/categoria/masturbadores")}>{t("Masturbadores")}</a><a href={href("/categoria/aneis")}>{t("Anéis Penianos")}</a><a href={href("/categoria/casais")}>{t("Brinquedos a Dois")}</a></div>
    <div><h3>{t("DESCOBRIR")}</h3><a href={href("/categoria/anal")}>{t("Prazer Anal")}</a>{shownProducts.some(c=>c.slug==="feromonas")&&<a href={href("/categoria/feromonas")}>{t("Perfumes & Feromonas")}</a>}<a href={href("/categoria/bem-estar")}>{t("Lubrificantes & Cuidados")}</a><a href={independentCategory.path}><span lang="pt-PT">{independentCategory.name}</span></a><a href={href("/guias")}>{t("Guias")}</a></div>
    <div><h3>{t("INFORMAÇÃO")}</h3><a href="mailto:geral@sevelora.eu">geral@sevelora.eu</a><a href={href("/sobre")}>{t("Sobre a Sevelora")}</a><a href={href("/afiliacao")}>{t("Como funciona a afiliação")}</a><p>{t("Preços finais, disponibilidade, portes e entregas são confirmados na loja parceira.")}</p></div>
  </div><div className="footer-bottom"><span>© {new Date().getFullYear()} Sevelora · {t("Sex shop online em Portugal")}</span><span>+18 · {t("Compra no parceiro")} · <a href={href("/afiliacao")}>{t("Transparência")}</a></span>{ctx.geo&&<a href="https://db-ip.com">IP Geolocation by DB-IP</a>}</div><nav className="shell" aria-label={t("Idioma")}><a href="/pt/inicio" lang="pt-PT">PT</a> · <a href="/es/inicio" lang="es">ES</a> · <a href="/fr/inicio" lang="fr">FR</a> · <a href="/de/inicio" lang="de">DE</a> · <a href="/en/inicio" lang="en">EN</a></nav></footer>
  </body></html>;
}
