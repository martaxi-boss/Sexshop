// O proxy recebe o caminho normalizado de uma rota linguística válida.
// As antigas famílias de rotas do tema não pertencem ao catálogo atual.
// Uma rota localizada que continua com prefixo não foi reconhecida pela política de idioma.
const retired = /^\/(?:products|collections|policies)(?:\/|$)/;
const unrecognizedLocale = /^\/[^/]+\/(?:inicio|catalogo|guias|sobre|afiliacao|categoria\/[^/]+|produto\/[^/]+)\/?$/;

export function isKnownPath(pathname: string): boolean {
  return !retired.test(pathname) && !unrecognizedLocale.test(pathname);
}
