// Locale policy for the European interface. No cookies, external API or IP storage.
import {categoryBySlug} from "./sevelora-data";
import {messages} from "./sevelora-translations";
export const languages=["pt-PT","es","fr","de","en"] as const;
export type Language=(typeof languages)[number];
export type LocaleContext={language:Language;prefix:string;geo:boolean};
export const defaultLocale:LocaleContext={language:"pt-PT",prefix:"",geo:false};
const byCountry:Record<string,Language>={PT:"pt-PT",ES:"es",FR:"fr",DE:"de",GB:"en"};
const byPrefix:Record<string,Language>={pt:"pt-PT",es:"es",fr:"fr",de:"de",en:"en"};
export function countryLanguage(country:string|null):Language{
 return country&&Object.hasOwn(byCountry,country)?(byCountry[country]??"en"):"en";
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
 return {path:rest,prefix:match[1],language:byPrefix[match[1]]??"pt-PT"};
}
export function resolveLocale(path:string,country:string|null,enabled:boolean):LocaleContext{
 const explicit=explicitRoute(path);
 if(explicit)return {language:explicit.language,prefix:explicit.prefix,geo:enabled};
 if(enabled&&publicDocument(path)&&path!=="/categoria/vitalidade-sexual")
    return {language:countryLanguage(country),prefix:"",geo:true};
 return {language:"pt-PT",prefix:"",geo:enabled};
}
export function localizedHref(prefix:string,path:string):string{
 if(!Object.hasOwn(byPrefix,prefix)||!path.startsWith("/")||path.startsWith("//"))return path;
 const pathname=path.split("?")[0]??"";
 if(pathname==="/categoria/vitalidade-sexual"||!publicDocument(pathname))return path;
 return "/"+prefix+(pathname==="/"?"/inicio"+path.slice(1):path);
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
