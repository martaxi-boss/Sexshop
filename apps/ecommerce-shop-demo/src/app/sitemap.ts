import type { MetadataRoute } from "next";
import { categories, guides } from "@/lib/sevelora-data";
import { getSeoCatalog } from "@/lib/sevelora-catalog-server";
import { matchesCategory } from "@/lib/sevelora-products";
import {localizedHref,seoLanguages,localeRoutes,seoProductPath} from "@/lib/sevelora-locale";
// The product feed changes after deployment; never freeze the XML at build time.
export const dynamic="force-dynamic";
export default async function sitemap():Promise<MetadataRoute.Sitemap>{
  if(process.env.NEXT_PUBLIC_LAUNCH!=="true")return [];
  const base=process.env.NEXT_PUBLIC_SITE_URL??"https://sevelora.eu";
  const {catalog,languagesByProduct}=await getSeoCatalog();
  const paths=["","/catalogo","/sobre","/afiliacao",
    ...categories.filter(c=>catalog.products.some(p=>matchesCategory(p,c.slug))).map(c=>`/categoria/${c.slug}`),
    ...catalog.products.map(p=>`/produto/${encodeURIComponent(p.id)}`)];
  const localePaths=paths.flatMap(rawPath=>{
    const path=rawPath||"/";
    const eligible=seoLanguages(path,seoProductPath(path)?languagesByProduct.get(decodeURIComponent(path.slice("/produto/".length)))??[]:[]);
    return localeRoutes.filter(locale=>eligible.includes(locale.language)).map(locale=>localizedHref(locale.prefix,path));
  });
  return ["/guias",...guides.map(g=>"/guias/"+g.slug),...localePaths].map(path=>({url:base+path,changeFrequency:"weekly",priority:path==="/pt/inicio"?1:/\/produto\//.test(path)?0.6:0.7}));
}
