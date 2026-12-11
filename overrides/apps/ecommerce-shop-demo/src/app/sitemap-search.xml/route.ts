import sitemap from "../sitemap";

const escapeXml=(value:string)=>value.replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&apos;"})[char]!);

// Alternative XML endpoint, following Low Cost Europa. The canonical sitemap
// and this endpoint read the same live catalog; neither redirects to the other.
export async function GET(){
  const entries=await sitemap();
  const body='<?xml version="1.0" encoding="UTF-8"?>\n'+
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+
    entries.map(entry=>`<url><loc>${escapeXml(entry.url)}</loc></url>`).join('\n')+
    '\n</urlset>\n';
  return new Response(body,{headers:{
    "Content-Type":"application/xml; charset=utf-8",
    "Cache-Control":"public, max-age=0, must-revalidate",
  }});
}
