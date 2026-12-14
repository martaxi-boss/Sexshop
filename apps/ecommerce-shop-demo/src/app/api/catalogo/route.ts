import {getLocalizedCatalog} from "@/lib/sevelora-catalog-server";
import {languageValue} from "@/lib/sevelora-locale";

export async function GET(request:Request){
 const language=languageValue(new URL(request.url).searchParams.get("lang"));
 const catalog=await getLocalizedCatalog(language);
 const actual=new Set(catalog.products.map(p=>p.contentLanguage||"pt-PT"));
 return Response.json(catalog,{headers:{"Cache-Control":"private, no-store","Content-Language":actual.size?[...actual].join(", "):language}});
}
