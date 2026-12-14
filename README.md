# Sevelora
Montra editorial de afiliação em português de Portugal. Produção: https://sevelora.eu.

## Catálogo
Único fornecedor: ViveLaVita. Até 300 produtos selecionados, uma categoria principal por artigo, preços EUR e disponibilidade fornecida pelo parceiro. Nove categorias comerciais e uma secção independente em preparação, sem ofertas e fora do sitemap. O comprador é encaminhado para a loja parceira; a Sevelora não recebe pagamentos.

## Desenvolvimento e validação
- Node 26 e pnpm fixado pelo projeto; `pnpm install --frozen-lockfile`.
- Fonte de personalização em `overrides/apps/ecommerce-shop-demo`, espelho em `apps/ecommerce-shop-demo`. Sincronizar exclusivamente com `bash scripts/assemble-sevelora.sh`; não voltar a importar o tema demonstrativo.
- `pnpm audit --audit-level low` verifica avisos conhecidos de dependências; a auditoria não substitui análise de segurança do código. Não publicar com falhas por resolver.
- `node scripts/vivelavita-catalog-test.mjs`, `node scripts/affiliate-navigation-smoke.mjs`, `pnpm --dir apps/ecommerce-shop-demo build`, `node scripts/pagination-smoke.mjs`.
- `node scripts/vivelavita-fixture.mjs /tmp/sevelora-fixture.json` gera dados sintéticos sem feed privado. Definir VIVELAVITA_CATALOG_PATH para a fixture e executar `node scripts/smoke.mjs` contra o servidor isolado.

## Produção
GitHub Actions valida main e publica uma release por SHA na VPS, limitada a /srv/projects/Sexshop. O serviço de sincronização ViveLaVita utiliza a credencial privada já instalada e substitui o JSON atomicamente. Não divulgar a credencial, não alterar outros projetos, preservar rollback válido do fornecedor atual. Consultar BOOTSTRAP.md para regras completas.

## Traduções candidatas (sem deploy)
A integração privada MADLAD utiliza `scripts/madlad-cache.py prepare` para reutilizar traduções e guardar novos candidatos; `promote` exige manifesto editorial completo e separado. Não executar o modelo no website. Ver `docs/catalogue-localization.md`; não instalar a unidade antes de validação de capacidade e qualidade.
