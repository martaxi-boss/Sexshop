import type { MetadataRoute } from "next";
import { categories } from "@/lib/sevelora-data";
import { getCatalog } from "@/lib/sevelora-catalog-server";
import { matchesCategory } from "@/lib/sevelora-products";
import {localizedHref,seoLocalizedPath} from "@/lib/sevelora-locale";
// The product feed changes after deployment; never freeze the XML at build time.
export const dynamic="force-dynamic";
export default async function sitemap():Promise<MetadataRoute.Sitemap>{
  if(process.env.NEXT_PUBLIC_LAUNCH!=="true")return [];
  const base=process.env.NEXT_PUBLIC_SITE_URL??"https://sevelora.eu";
  const catalog=await getCatalog();
  const paths=["","/catalogo","/guias","/sobre","/afiliacao",
    ...categories.filter(c=>catalog.products.some(p=>matchesCategory(p,c.slug))).map(c=>`/categoria/${c.slug}`),
    ...catalog.products.map(p=>`/produto/${encodeURIComponent(p.id)}`)];
  const localePaths=paths.filter(path=>seoLocalizedPath(path||"/")).flatMap(path=>["pt","es"].map(locale=>localizedHref(locale,path||"/")));
  return [...paths,...localePaths].map(path=>({url:base+path,changeFrequency:"weekly",priority:path===""?1:path.startsWith("/produto/")?0.6:0.7}));
}
