// Locale policy for the European interface. No cookies, external API or IP storage.
import {categoryBySlug} from "./sevelora-data";
import {messages} from "./sevelora-translations";
import {localizedPath,resolveLanguage} from "./core-language-policy.mjs";
import {languagePolicy} from "./sevelora-language-policy";
export const languages=["pt-PT","es","fr","de","en"] as const;
export type Language=(typeof languages)[number];
export type LocaleContext={language:Language;prefix:string;geo:boolean};
export const defaultLocale:LocaleContext={language:"pt-PT",prefix:"",geo:false};
// All country-to-language mappings now belong to the consumer policy.
export function countryLanguage(country:string|null):Language{
 return languageValue(resolveLanguage(languagePolicy,"/",country).language);
}
export function languageValue(value:string|null):Language{
 return languages.includes(value as Language)?value as Language:"pt-PT";
}
export function publicDocument(path:string):boolean{
 return path==="/"||["/catalogo","/guias","/sobre","/afiliacao"].includes(path)
  || /^\/categoria\/[a-z0-9-]+$/.test(path) || /^\/produto\/[0-9]+(?:-[0-9]+)?$/.test(path);
}
export function explicitRoute(path:string):{path:string;prefix:string;language:Language}|null{
 const match=/^\/(pt|es|fr|de|en)(\/.+)$/.exec(path);
 if(!match||!match[1]||!match[2])return null;
 const rest=match[2]==="/inicio"?"/":match[2];
 if(!publicDocument(rest)||rest==="/categoria/vitalidade-sexual"||
    ["/categoria/bdsm","/categoria/jogos-acessorios"].includes(rest))return null;
 const result=resolveLanguage(languagePolicy,path,null);
 if(result.source!=="explicit"||result.base_path!==rest)return null;
 return {path:rest,prefix:match[1],language:languageValue(result.language)};
}
export function resolveLocale(path:string,country:string|null,enabled:boolean):LocaleContext{
 const explicit=explicitRoute(path);
 if(explicit)return {language:explicit.language,prefix:explicit.prefix,geo:enabled};
 if(publicDocument(path)){
    const result=resolveLanguage({...languagePolicy,enabled},path,country);
    if(result.language)return {language:languageValue(result.language),prefix:"",geo:enabled};
 }
 return {language:"pt-PT",prefix:"",geo:enabled};
}
export function localizedHref(prefix:string,path:string):string{
 const pathname=path.split("?")[0]??"";
 if(!publicDocument(pathname))return path;
 return localizedPath(languagePolicy,"/"+prefix+"/",pathname)+path.slice(pathname.length);
}
export function seoLocalizedPath(path:string):boolean{
 const p=path.split("?")[0]??"";
 return p==="/"||p==="/catalogo"||
  (p.startsWith("/categoria/")&&!!categoryBySlug(p.slice("/categoria/".length)));
}
export function localeAlternates(ctx:LocaleContext,path:string){
 const localized=seoLocalizedPath(path);
 const indexed=localized&&(ctx.prefix===""||ctx.prefix==="pt"||ctx.prefix==="es");
 const canonical=indexed?localizedHref(ctx.prefix,path):path;
 return {canonical,...(localized&&indexed?{languages:{
   "pt-PT":localizedHref("pt",path),"es-ES":localizedHref("es",path),"x-default":path
 }}:{})};
}
export function explicitNoindex(ctx:LocaleContext,path:string):boolean{
 return !!ctx.prefix&&(!(ctx.prefix==="pt"||ctx.prefix==="es")||!seoLocalizedPath(path));
}
export function translate(language:Language,text:string):string{
 return language==="pt-PT"?text:messages.get(text)?.[language]??text;
}
