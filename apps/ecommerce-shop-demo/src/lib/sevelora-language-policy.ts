// Consumer-owned language rules; Core-sites has no Sevelora configuration.
import type {RoutingPolicy} from "./core-language-policy.mjs";
export const languagePolicy:RoutingPolicy={
  "enabled": true,
  "default_language": "pt-PT",
  "fallback_language": "en",
  "country_languages": {
    "PT": "pt-PT",
    "ES": "es",
    "FR": "fr",
    "DE": "de",
    "GB": "en"
  },
  "locale_prefixes": {
    "/pt/": "pt-PT",
    "/es/": "es",
    "/fr/": "fr",
    "/de/": "de",
    "/en/": "en"
  },
  "public_paths": [
    "/",
    "/catalogo",
    "/guias",
    "/sobre",
    "/afiliacao"
  ],
  "public_prefixes": [
    "/categoria/",
    "/produto/"
  ],
  "excluded_prefixes": [
    "/categoria/vitalidade-sexual/",
    "/categoria/bdsm/",
    "/categoria/jogos-acessorios/",
    "/api/"
  ],
  "localized_home_paths": {
    "/pt/": "/pt/inicio",
    "/es/": "/es/inicio",
    "/fr/": "/fr/inicio",
    "/de/": "/de/inicio",
    "/en/": "/en/inicio"
  }
};
