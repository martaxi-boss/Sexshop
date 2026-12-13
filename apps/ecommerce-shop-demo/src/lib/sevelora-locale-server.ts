import "server-only";
import {headers} from "next/headers";
import {languageValue,type LocaleContext} from "./sevelora-locale";
export async function localeContext():Promise<LocaleContext>{
 const h=await headers();
 const prefix=h.get("x-sevelora-locale-prefix")??"";
 return {language:languageValue(h.get("x-sevelora-locale")),prefix:/^(pt|es|fr|de|en)$/.test(prefix)?prefix:"",geo:h.get("x-sevelora-geo")==="1"};
}
