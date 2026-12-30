# Contador local Sevelora

Adaptado do contador de referências Nginx do Low Cost Europa, sem serviços pagos,
cookies, pixels externos ou dependências Python adicionais.

- Fonte exclusiva: /var/log/nginx/sevelora.access.log e rotações.
- Relatório privado: /srv/projects/Sexshop/.local-metrics/traffic.json (0600).
- Início real da medição: recording-started.txt; não reconstruir visitas anteriores.
- GitHub Actions no repositório VPS instala, verifica e atualiza o agregado de hora
  a hora. O Summary da execução apresenta a contagem diária e origens.
- Distingue pedidos de páginas, pedidos Next.js RSC (navegação/pré-carregamento),
  Google, Meta, outros motores, referências internas e origem desconhecida.
- Robôs reconhecidos e ensaios marcados são excluídos dos pedidos de páginas.
- Não são pessoas únicas nem clientes confirmados. As referências podem ser
  omitidas ou falsificadas. Os cliques afiliados e vendas são contabilizados pelo programa do parceiro atual.
- O JSON derivado não contém IP, user agent, referência integral, pesquisa ou
  identificadores de produtos. Os logs operacionais Nginx mantêm as permissões
  restritas e a rotação existente do servidor.
- O instalador só altera a configuração Nginx da Sevelora; guarda cópia privada,
  valida nginx -t e repõe a configuração se a validação/reload falhar. É idempotente.
- Os próximos deploys da configuração devem preservar a diretiva
  access_log /var/log/nginx/sevelora.access.log combined;
  A instalação ocorre após publicação validada ou operação manual. A tarefa horária verifica a configuração instalada sem reinstalar o contador.

Validação: python3 -m unittest discover -s tests -p test_sevelora_metrics.py -v

Para indexação e sitemaps, consultar `seo-idiomas-portugal.md` e os controlos no `BOOTSTRAP.md`. Não usar o contador Nginx como prova de indexação.

O contador inclui o índice e os três guias portugueses. Separa os pedidos de auditoria do Core, os testes de disponibilidade e a navegação marcada com `_sevelora_qa=navigation-v1`. O filtro também abrange a ligação seguinte quando o navegador envia a referência interna marcada. Um teste antigo sem identificador pode continuar indistinguível de uma visita. O recálculo só abrange os registos ainda disponíveis.
