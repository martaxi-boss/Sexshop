# SEO e idiomas — prioridade Portugal

- As rotas portuguesas /pt/inicio, /pt/catalogo e /pt/categoria/... são estáveis e constituem o âmbito editorial prioritário. As versões espanholas equivalentes ficam preparadas e indexáveis. As rotas originais permanecem.
- A interface suporta PT-PT, ES, FR, DE e EN. A origem de idioma adaptativo é o país obtido localmente pelo Nginx (DB-IP Country Lite, CC BY 4.0). PT, ES, FR e DE recebem esses idiomas; os restantes e desconhecidos recebem EN. O idioma escolhido na rota tem precedência. Sem redirecionamento automático, cookie de idioma ou consulta externa por visitante.
- A aplicação só pode escutar no loopback; o proxy de confiança deve substituir X-Sevelora-Country. A geolocalização não decide expedição nem identifica nacionalidade. A funcionalidade adaptativa requer SEVELORA_GEO_LANGUAGE_ENABLED=true no ambiente de execução, após validação.
- A fonte original do fornecedor e os guias extensos permanecem em português. Uma tradução local só pode substituir nome e descrição na apresentação se existir sidecar aprovado para o hash exato do original. Nunca alterar preços, disponibilidade, imagens ou ligações. A cache candidata não é pública; a ausência de aprovação implica fallback PT-PT. As restantes variantes explícitas não entram no sitemap; canonical original e noindex.
- Métricas locais: pedidos HTTP observados, não pessoas únicas, cliques GSC ou vendas. Comparação semanal só quando os registos retidos permitem; rotas explícitas não indicam o país real. Search Console e relatórios ViveLaVita são fontes separadas.
- DB-IP: https://db-ip.com/ (atribuição no rodapé quando ativo). A tabela local é gerada offline; atualizar por release validada. Não guardar IPs de visitantes nesta tabela ou nos relatórios agregados.

## Evidência e validação contínua

A auditoria técnica de 13/12/2026 confirmou 333 URLs XML/TXT e rastreio técnico sem erros, conforme [49170708479](https://github.com/martaxi-boss/VPS/actions/runs/49170708479). A indexação efetiva, a última leitura de cada sitemap e o estado CrUX devem ser confirmados no Search Console e em dados reais; não presumir aceitação do XML pela resposta HTTP. A evidência anterior fica no histórico Git.
