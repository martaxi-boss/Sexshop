/** Contract of the exact vendored, dependency-free Core-sites adapter. */
export type RoutingPolicy = {
 enabled:boolean;
 default_language:string;
 fallback_language:string;
 country_languages:Record<string,string>;
 locale_prefixes:Record<string,string>;
 public_paths:string[];
 public_prefixes:string[];
 excluded_prefixes?:string[];
 localized_home_paths?:Record<string,string>;
};
export type LanguageResolution={
 language:string|null;
 source:"unmanaged"|"explicit"|"default"|"geo";
 prefix:string|null;
 base_path:string|null;
 cache_control:string|null;
};
export function validateLanguageRouting(policy:RoutingPolicy):RoutingPolicy;
export function resolveLanguage(policy:RoutingPolicy,path:string,country?:string|null):LanguageResolution;
export function localizedPath(policy:RoutingPolicy,prefix:string,path:string):string;
export function safePath(path:unknown):boolean;
