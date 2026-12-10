# Migração do catálogo Sevelora para ViveLaVita

Estado: catálogo ViveLaVita em produção desde 10/12/2026, publicado pelo Action da VPS com rollback preservado. A auditoria editorial PT-PT dos 300 artigos continua pendente.

## Fonte e seleção

- Feed oficial CSV em português, Top 2.000; URL pessoal apenas em `/srv/projects/Sexshop/.private/vivelavita-feed-url`, modo 0600, proprietário `ubuntu`. Nunca guardar a URL em Git, logs ou variáveis públicas.
- `scripts/vivelavita-selection.json` fixa 300 IDs por categoria, sem duplicar variantes com o mesmo `item_group_id`. A seleção inicial privilegia a ordem recomendada no feed; títulos e descrições são os do fornecedor e exigem revisão editorial PT-PT; a publicação técnica não equivale a aprovação comercial dos textos.
- `scripts/sync-vivelavita.mjs` valida origem HTTPS, atribuição afiliada, preços EUR, stock e categoria. Escreve atomicamente `data/vivelavita-catalog.json` e conserva o ficheiro anterior em caso de falha.
- A aplicação lê este catálogo apenas com `CATALOG_SOURCE=vivelavita`; o caminho Diversual antigo serve de rollback até terminar a migração.

## Corte controlado na VPS — executado em 10/12/2026

1. Instalar a URL pessoal no ficheiro privado acima com `install-vivelavita-secret.mjs` e o envelope cifrado para a chave pública gerada pelo preflight da VPS. O link em claro não entra em argumentos de shell, inputs de workflow ou commits. Eliminar a chave de transferência privada depois da instalação validada.
2. Executar a sincronização uma vez e validar o JSON: `merchantId=vivelavita`, `feedId=pt-top2000`, até 300 produtos, links afiliados HTTPS e preços EUR.
3. Pendente: rever editorialmente os 300 IDs e os respetivos nomes, descrições, fotografias e categorias; corrigir traduções e descrições incoerentes.
4. No workflow de deploy por SHA fixo da VPS, configurar `CATALOG_SOURCE=vivelavita` no build e no serviço Node, preservar o release anterior e publicar o novo SHA testado.
5. Ativar `sexshop-vivelavita-sync.timer` (08:40 Europe/Madrid, após a atualização do fornecedor às 08:05) e desativar o timer Diversual após confirmar a nova montra. Verificar 200 no catálogo e fichas, 404 nos IDs antigos, sitemap e links `rel="sponsored"`.
6. Reverter o SHA e `CATALOG_SOURCE` para a configuração anterior se os checks de produção falharem. Não apagar o catálogo Diversual até terminar a janela de rollback.

O arquivo CSV recebido é uma fotografia de um dia. Uma importação dessa cópia não substitui a validação do feed diário na VPS.

## Correção de categorias — 10/12/2026

O proprietário retirou a categoria Kits & Acessórios. A seleção de 300 artigos conserva os nove IDs:

| ID | Produto | Categoria atual |
| --- | --- | --- |
| 9023910 | Conjunto de bala e acessórios | Brinquedos a Dois |
| 9011926 | Conjunto Onyx+ e Pearl2+ | Brinquedos a Dois |
| 9011864 | Conjunto Titan e Cliona | Brinquedos a Dois |
| 9005445 | Conjunto de presente Je Joue | Brinquedos a Dois |
| 9009062 | Dado de posições | Brinquedos a Dois |
| 10992 | Conjunto de brinquedos | Brinquedos a Dois |
| 9011385 | Jogo de cartas | Brinquedos a Dois |
| 9030548 | Anel vibratório com gel | Anéis Penianos |
| 9026122 | Anel vibratório com gel | Anéis Penianos |

A navegação e o sitemap deixam de listar Kits & Acessórios. O endereço anterior redireciona para Brinquedos a Dois. A curadoria antiga Diversual mantém-se isolada para rollback do release anterior.
