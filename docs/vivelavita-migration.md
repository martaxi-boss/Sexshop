# Operação ViveLaVita
Único fornecedor da Sevelora. A seleção em scripts/vivelavita-selection.json contém 300 IDs revistos por categoria. Produtos fora de stock são omitidos, sendo admissível uma seleção publicada de 200–300 itens.
A sincronização diária usa o ficheiro privado já configurado na VPS e grava data/vivelavita-catalog.json atomicamente. A aplicação valida a identidade do catálogo e deixa de mostrar ofertas se tiver mais de 72h sem atualização. A CI usa fixtures sintéticas, sem credenciais ou cliques reais.
Manter nove categorias comerciais, a secção independente sem ofertas, redireções 308, sitemap XML/TXT e rollback de release ViveLaVita. Rever PT-PT, preços, fotografias e indexação real no Search Console.
