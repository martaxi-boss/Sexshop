// Locale policy for the European interface. No cookies, external API or IP storage.
import {categoryBySlug} from "./sevelora-data";
import {messages} from "./sevelora-translations";
export const languages=["pt-PT","es","fr","de","en"] as const;
export type Language=(typeof languages)[number];
export type LocaleContext={language:Language;prefix:string;geo:boolean};
export const defaultLocale:LocaleContext={language:"pt-PT",prefix:"",geo:false};
const byCountry:Record<string,Language>={PT:"pt-PT",ES:"es",FR:"fr",DE:"de",GB:"en"};
export const localeRoutes=[{prefix:"pt",language:"pt-PT",hreflang:"pt-PT"},{prefix:"es",language:"es",hreflang:"es-ES"},{prefix:"fr",language:"fr",hreflang:"fr"},{prefix:"de",language:"de",hreflang:"de"},{prefix:"en",language:"en",hreflang:"en"}] as const;
const byPrefix:Record<string,Language>=Object.fromEntries(localeRoutes.map(x=>[x.prefix,x.language]));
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
 if(path==="/"){
    const language=enabled?countryLanguage(country):"pt-PT";
    return {language,prefix:language==="pt-PT"?"pt":language,geo:enabled};
 }
 return {language:"pt-PT",prefix:"",geo:enabled};
}
export function localizedHref(prefix:string,path:string):string{
 if(!Object.hasOwn(byPrefix,prefix)||!path.startsWith("/")||path.startsWith("//"))return path;
 const pathname=path.split("?")[0]??"";
 if(pathname==="/guias"||pathname==="/categoria/vitalidade-sexual"||!publicDocument(pathname))return path;
 return "/"+prefix+(pathname==="/"?"/inicio"+path.slice(1):path);
}
// Historical unprefixed commercial documents are retired to a stable PT URL.
// This excludes the adaptive home, Portuguese guides, preview category and unknown paths.
export function retiredAliasTarget(path:string):string|null{
 return path!=="/"&&(seoLocalizedPath(path)||seoProductPath(path))?"/pt"+path:null;
}
// Explicit, stable language versions are indexed only for translated
// editorial pages and current approved product text. The adaptive home points to
// the explicit language it serves. Portuguese is also the default destination.
export function seoProductPath(path:string):boolean{
 return /^\/produto\/[0-9]+(?:-[0-9]+)?$/.test(path.split("?")[0]??"");
}
export function seoLocalizedPath(path:string):boolean{
 const p=path.split("?")[0]??"";
 return p==="/"||p==="/catalogo"||p==="/sobre"||p==="/afiliacao"||
  (p.startsWith("/categoria/")&&!!categoryBySlug(p.slice("/categoria/".length)));
}
export function seoLanguages(path:string,approvedProductLanguages:readonly Language[]=[]):readonly Language[]{
 if(seoProductPath(path))return languages.filter(language=>approvedProductLanguages.includes(language));
 return seoLocalizedPath(path)?languages:[];
}
export function localeAlternates(ctx:LocaleContext,path:string,approvedProductLanguages:readonly Language[]=[]){
 const eligible=seoLanguages(path,approvedProductLanguages);
 const indexed=eligible.includes(ctx.language);
 const prefix=ctx.prefix||(ctx.language==="pt-PT"?"pt":ctx.language);
 const canonical=indexed?localizedHref(prefix,path):
  seoProductPath(path)&&eligible.includes("pt-PT")?localizedHref("pt",path):path;
 return {canonical,...(eligible.length&&indexed?{languages:{
  ...Object.fromEntries(localeRoutes.filter(x=>eligible.includes(x.language)).map(x=>[x.hreflang,localizedHref(x.prefix,path)])),
  "x-default":localizedHref("pt",path)
 }}:{})};
}
export function explicitNoindex(ctx:LocaleContext,path:string,approvedProductLanguages:readonly Language[]=[]):boolean{
 return (!!ctx.prefix||seoProductPath(path))&&!seoLanguages(path,approvedProductLanguages).includes(ctx.language);
}
export function translate(language:Language,text:string):string{
 return language==="pt-PT"?text:messages.get(text)?.[language]??text;
}
