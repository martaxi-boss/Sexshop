import {getCatalog} from "@/lib/sevelora-catalog-server";

export async function GET(){
 const catalog=await getCatalog();
 return Response.json(catalog,{headers:{"Cache-Control":"private, no-store"}});
}
