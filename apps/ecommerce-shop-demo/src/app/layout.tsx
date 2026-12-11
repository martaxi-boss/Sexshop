import type {Metadata,Viewport} from "next";
import {categories} from "@/lib/sevelora-data";
import {independentCategory} from "@/lib/sevelora-independent-category";
import {getCatalog} from "@/lib/sevelora-catalog-server";
import {matchesCategory} from "@/lib/sevelora-products";
import {social,homeDescription} from "@/lib/sevelora-seo";
import "./sevelora.css";
const canonical=process.env.NEXT_PUBLIC_SITE_URL??"https://sevelora.eu";
const launch=process.env.NEXT_PUBLIC_LAUNCH==="true";
export const metadata:Metadata={metadataBase:new URL(canonical),title:{default:"Sex Shop Online em Portugal | Sevelora",template:"%s | Sevelora"},description:homeDescription,applicationName:"Sevelora",...social("Sex Shop Online em Portugal | Sevelora",homeDescription,"/"),robots:{index:launch,follow:launch},referrer:"strict-origin-when-cross-origin"};
export const viewport:Viewport={width:"device-width",initialScale:1,themeColor:"#280a1c"};
const navSlugs=["estimuladores","anal","masturbadores","bem-estar"];
export default async function RootLayout({children}:Readonly<{children:React.ReactNode}>){
  const catalog=await getCatalog();
  const shown=categories.filter(c=>!catalog.products.length||catalog.products.some(p=>matchesCategory(p,c.slug)));
  const shownProducts=shown.filter(c=>c.kind==="product");
  return <html lang="pt-PT"><body>
  <a className="skip" href="#conteudo">Saltar para conteúdo</a>
  <div className="topbar"><span>SEX SHOP ONLINE · PARA ADULTOS +18</span></div>
  <header className="header"><div className="header-inner">
    <a className="brand" href="/" aria-label="Sevelora Sex Shop início"><img className="brand-mark" src="/brand/sevelora-mark.svg" width="36" height="36" alt=""/><span className="brand-wordmark">SEVELORA<small>SEX SHOP · PORTUGAL</small></span></a>
    <nav className="desktop-nav" aria-label="Categorias principais">{shown.filter(c=>navSlugs.includes(c.slug)).map(c=><a key={c.slug} href={"/categoria/"+c.slug}>{c.name}</a>)}<a href="/catalogo" className="nav-all">Ver catálogo</a></nav>
    <div className="header-actions"><form className="header-search" action="/catalogo" method="get" role="search"><label className="sr-only" htmlFor="header-search">Pesquisar produtos</label><input id="header-search" type="search" name="q" placeholder="O que procuras?"/><button type="submit" aria-label="Pesquisar">⌕</button></form>
      <details className="mobile-menu"><summary aria-label="Abrir menu de categorias">☰ <span>MENU</span></summary><nav aria-label="Categorias no telemóvel"><a href="/catalogo">TODOS OS PRODUTOS →</a>{shownProducts.map(c=><a key={c.slug} href={"/categoria/"+c.slug}>{c.name} →</a>)}<a href={independentCategory.path}>{independentCategory.name} · Em breve →</a><a href="/guias">Guias →</a></nav></details></div>
  </div><form className="mobile-search" action="/catalogo" method="get" role="search"><label className="sr-only" htmlFor="mobile-search">Pesquisar produtos</label><input type="search" name="q" id="mobile-search" placeholder="Pesquisar sex toys e acessórios..."/><button type="submit">PROCURAR</button></form>
  </header>
  <main id="conteudo">{children}</main>
  <footer className="footer"><div className="footer-main">
    <div><a href="/" className="footer-brand">SEVELORA ✦</a><p>Uma sex shop para explorar sem tabus. Produtos reais de fornecedores parceiros aprovados, para maiores de 18 anos.</p><span className="footer-note">Montra de afiliação: não vendemos nem enviamos artigos diretamente.</span></div>
    <div><h3>SEX SHOP</h3><a href="/catalogo">Todos os produtos</a><a href="/categoria/estimuladores">Vibradores & Dildos</a><a href="/categoria/masturbadores">Masturbadores</a><a href="/categoria/aneis">Anéis Penianos</a><a href="/categoria/casais">Brinquedos a Dois</a></div>
    <div><h3>DESCOBRIR</h3><a href="/categoria/anal">Prazer Anal</a>{shownProducts.some(c=>c.slug==="feromonas")&&<a href="/categoria/feromonas">Perfumes & Feromonas</a>}<a href="/categoria/bem-estar">Lubrificantes & Cuidados</a><a href={independentCategory.path}>{independentCategory.name}</a><a href="/guias">Guias</a></div>
    <div><h3>INFORMAÇÃO</h3><a href="mailto:geral@sevelora.eu">geral@sevelora.eu</a><a href="/sobre">Sobre a Sevelora</a><a href="/afiliacao">Como funciona a afiliação</a><p>Preços finais, disponibilidade, portes e entregas são confirmados na loja parceira.</p></div>
  </div><div className="footer-bottom"><span>© {new Date().getFullYear()} Sevelora · Sex shop online em Portugal</span><span>+18 · Compra no parceiro · <a href="/afiliacao">Transparência</a></span></div></footer>
  </body></html>;
}
