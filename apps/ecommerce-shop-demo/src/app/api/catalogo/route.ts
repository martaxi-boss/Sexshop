import {getLocalizedCatalog} from "@/lib/sevelora-catalog-server";
import {languageValue} from "@/lib/sevelora-locale";

export async function GET(request:Request){
 const language=languageValue(new URL(request.url).searchParams.get("lang"));
 const catalog=await getLocalizedCatalog(language);
 return Response.json(catalog,{headers:{"Cache-Control":"private, no-store","Content-Language":language}});
}
