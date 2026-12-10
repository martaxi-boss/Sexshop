# Migração do catálogo Sevelora para ViveLaVita

Estado: preparação de código e seleção técnica. A produção permanece no fornecedor anterior até ao corte controlado.

## Fonte e seleção

- Feed oficial CSV em português, Top 2.000; URL pessoal apenas em `/srv/projects/Sexshop/.private/vivelavita-feed-url`, modo 0600, proprietário `ubuntu`. Nunca guardar a URL em Git, logs ou variáveis públicas.
- `scripts/vivelavita-selection.json` fixa 300 IDs por categoria, sem duplicar variantes com o mesmo `item_group_id`. A seleção inicial privilegia a ordem recomendada no feed; títulos e descrições são os do fornecedor e exigem revisão editorial PT-PT antes da publicação.
- `scripts/sync-vivelavita.mjs` valida origem HTTPS, atribuição afiliada, preços EUR, stock e categoria. Escreve atomicamente `data/vivelavita-catalog.json` e conserva o ficheiro anterior em caso de falha.
- A aplicação lê este catálogo apenas com `CATALOG_SOURCE=vivelavita`; o caminho Diversual antigo serve de rollback até terminar a migração.

## Corte controlado na VPS

1. Instalar a URL pessoal no ficheiro privado acima com `install-vivelavita-secret.mjs` e o envelope cifrado para a chave pública gerada pelo preflight da VPS. O link em claro não entra em argumentos de shell, inputs de workflow ou commits. Eliminar a chave de transferência privada depois da instalação validada.
2. Executar a sincronização uma vez e validar o JSON: `merchantId=vivelavita`, `feedId=pt-top2000`, até 300 produtos, links afiliados HTTPS e preços EUR.
3. Rever editorialmente os 300 IDs e os respetivos nomes, descrições, fotografias e categorias. Corrigir a seleção antes de publicar.
4. No workflow de deploy por SHA fixo da VPS, configurar `CATALOG_SOURCE=vivelavita` no build e no serviço Node, preservar o release anterior e publicar o novo SHA testado.
5. Ativar `sexshop-vivelavita-sync.timer` (08:40 Europe/Madrid, após a atualização do fornecedor às 08:05) e desativar o timer Diversual após confirmar a nova montra. Verificar 200 no catálogo e fichas, 404 nos IDs antigos, sitemap e links `rel="sponsored"`.
6. Reverter o SHA e `CATALOG_SOURCE` para a configuração anterior se os checks de produção falharem. Não apagar o catálogo Diversual até terminar a janela de rollback.

O arquivo CSV recebido é uma fotografia de um dia. Uma importação dessa cópia não substitui a validação do feed diário na VPS.
