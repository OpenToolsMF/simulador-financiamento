# Mapa das Parcelas

Mapa das Parcelas é um simulador e uma biblioteca educativa estática para GitHub Pages. O site reúne SAC, Price, amortizações extras, correção monetária, custos mensais, gráficos, exportação em PDF, 13 guias e 6 simulações prontas em três idiomas.

O projeto usa HTML, CSS e JavaScript simples, com Eleventy apenas na etapa de geração estática. Não há framework de interface nem dependências externas via CDN. Todos os assets permanecem locais e com caminhos relativos.

## Funcionalidades

- Simulação SAC e Price.
- Taxa de juros mensal, anual efetiva ou anual nominal.
- Valor financiado, prazo, data da primeira parcela e custos extras mensais.
- Correção monetária:
  - sem correção;
  - percentual mensal fixo;
  - série mensal personalizada.
- Maior TR dos últimos 12 meses a partir do JSON local `assets/data/tr-bacen.json`.
- Taxas médias BCB por instituição para modalidades imobiliárias e veicular a partir do JSON local `assets/data/bcb-credit-rates.json`.
- Comparação financeira por banco usando as taxas médias BCB salvas localmente.
- Taxa de juros padrão anual efetiva baseada na mediana das taxas imobiliárias de mercado pós-fixadas em TR do BCB, com cache diário em `localStorage`.
- Amortizações extras pontuais ou recorrentes, com objetivo de reduzir prazo ou reduzir parcelas. Regras que coincidem no mesmo mês podem combinar os dois objetivos e são aplicadas na ordem visual dos cartões, ajustável por botões de subir e descer.
- Recálculo automático ao alterar campos.
- Persistência dos últimos valores preenchidos em `localStorage`.
- Reset do formulário preservando caches diários de TR/taxas médias BCB.
- Gráficos com Chart.js:
  - evolução do saldo devedor;
  - composição da parcela;
  - pagamento mensal;
  - custos acumulados.
- Exportação do relatório em PDF usando impressão nativa do navegador.
- Exportação do cronograma em CSV formatado ou bruto; no modo bruto, a sequência mensal usa o contrato estável `term:valor|payment:valor` com os valores efetivamente aplicados.
- Internacionalização em `pt-BR`, `en` e `es`, mantendo moeda em BRL.
- URLs públicas próprias por idioma, com `canonical`, `hreflang` e sitemap.
- Páginas institucionais de privacidade, sobre e contato para transparência e requisitos de publicação.
- Área Guias em PT-BR, inglês e espanhol, com busca local progressiva, filtros, sumários, fórmulas, tabelas e gráficos SVG acessíveis.
- Seis cenários prontos derivados no build pelo mesmo `FinanceSimulator`.
- Links de cenário `?sim=1.<base64url-json>` estritamente validados, sem resultados calculados no payload.
- Um cenário válido da URL prevalece visualmente sem apagar a simulação salva; a edição passa a ser o novo estado e há uma ação explícita para restaurar o anterior.

## Estrutura

- `src/pages/`: templates dos hubs e das páginas funcionais/institucionais.
- `src/content/guides/`: 39 Markdown localizados, organizados por idioma.
- `src/content/simulations/`: 18 Markdown de exemplos localizados.
- `src/_includes/`: layout HTML e componentes compartilhados de cabeçalho e rodapé.
- `src/_data/site.cjs`: domínio, idiomas, rotas, metadados, datas e dados estruturados.
- `src/_data/contentRegistry.cjs`: catálogo canônico de `contentId`, categorias, ordens e slugs localizados.
- `src/_data/scenarios.cjs`: cenários calculados pelo motor financeiro durante o build.
- `src/_data/contentRender.cjs`: tabelas, indicadores, CTAs e SVGs editoriais.
- `src/sitemap.njk` e `src/robots.njk`: arquivos públicos gerados a partir dos dados do site.
- `eleventy.config.js`: configuração de build, filtros de URLs relativas e cópia dos arquivos públicos.
- `_site/`: saída local gerada e não versionada.
- `assets/css/styles.css`: estilos próprios e estilos de impressão.
- `assets/js/app.js`: integração da UI, validação, persistência, gráficos, TR/taxas médias BCB e PDF.
- `assets/js/comparison.js`: tela de comparação financeira por banco.
- `assets/js/finance.js`: motor financeiro SAC/Price.
- `assets/js/i18n.js`: traduções, formatação e parsing localizado.
- `assets/js/simulation-state.js`: contrato e validação dos links de cenário.
- `assets/js/content-index.js`: busca e filtros progressivos no hub.
- `assets/data/tr-bacen.json`: janela anual versionada da série oficial SGS 226, com início, fim e taxa de cada observação.
- `assets/data/bcb-credit-rates.json`: base local versionada com taxas médias BCB por instituição para modalidades imobiliárias e veicular.
- `assets/image/`: logo e favicons.
- `assets/vendor/bootstrap/`: Bootstrap 5.3.8 local.
- `assets/vendor/chartjs/`: Chart.js 4.5.1 local.
- `scripts/update-tr-bacen.mjs`: atualização da base local da TR.
- `scripts/update-bcb-credit-rates.mjs`: atualização da base local de taxas médias BCB.
- `tests/`: testes Node sem dependências externas.
- `contracts/style.md`: contrato visual do projeto.

## Executar localmente

Instale as dependências e inicie o servidor do Eleventy:

```sh
npm ci
npm run dev
```

Depois acesse:

```text
http://localhost:8080
```

Para gerar somente os arquivos estáticos:

```sh
npm run build
```

O resultado completo será escrito em `_site/`.

Rotas públicas principais:

```text
http://localhost:8080/
http://localhost:8080/en/
http://localhost:8080/es/
http://localhost:8080/comparar/
http://localhost:8080/en/compare/
http://localhost:8080/es/comparar/
http://localhost:8080/guias/
http://localhost:8080/en/guides/
http://localhost:8080/es/guias/
http://localhost:8080/privacidade.html
http://localhost:8080/en/privacy.html
http://localhost:8080/es/privacidad.html
http://localhost:8080/sobre/
http://localhost:8080/fale-conosco/
http://localhost:8080/en/about/
http://localhost:8080/en/contact/
http://localhost:8080/es/acerca-de/
http://localhost:8080/es/contacto/
```

O idioma é definido pela URL quando a rota é explícita. A preferência salva em `localStorage` só é usada quando a URL não define idioma, e o seletor de idioma navega para a página equivalente.

As páginas localizadas mantêm no próprio HTML o corpo pré-renderizado no idioma da rota. `assets/js/i18n.js` continua sendo a fonte canônica das traduções e atualiza os textos dinâmicos; o build usa os mesmos dicionários para que crawlers, previews e navegadores sem JavaScript não recebam fallbacks em português nas rotas `/en/` e `/es/`.

A ordem do array `extraPayments` é parte do contrato da simulação v1 e define a precedência das regras que coincidem no mesmo mês. Cada parcela calculada mantém `extraPaymentCents` como total efetivamente aplicado, resume os objetivos em `extraGoal` (`term`, `payment`, `mixed` ou `null`) e expõe a sequência em `extraApplications`, com `goal`, `requestedCents` e `appliedCents` por aplicação.

Uma redução de parcela posterior preserva o ganho acumulado das aplicações para prazo, inclusive quando ele ainda não elimina um mês inteiro. Para isso, o motor reduz proporcionalmente o cronograma de referência, sem substituir seu saldo pelo saldo efetivo nem apagar essa diferença. Aportes pequenos recorrentes para prazo continuam acumulando efeito em SAC e Price, com ou sem correção monetária; o prazo efetivo permanece expresso em meses inteiros. Estratégias mistas não têm garantia universal de custo menor que estratégias exclusivamente para prazo, pois também reduzem pagamentos regulares.

Campos de taxa usam parsing próprio, sem separador de milhar: `12,095` e `12.095` significam 12,095%, enquanto campos monetários continuam aceitando agrupamento. Taxas editáveis e cenários por URL preservam a precisão numérica completa ao carregar, restaurar ou trocar o idioma; limites de casas decimais usados em textos não devem alterar os valores calculados.

Na comparação de bancos, a troca de idioma transporta os campos atuais por `sessionStorage` da mesma aba, sem incluí-los na URL. O rascunho é consumido na página de destino e preserva também campos vazios ou inválidos, sem substituí-los pelos padrões ou pela TR carregada depois. Se o navegador bloquear o armazenamento, a navegação continua disponível, mas o rascunho não pode ser transportado. Os cartões do resumo usam uma coluna no celular e mostram os valores completos, com quebra quando necessário.

O gráfico de composição soma somente juros, amortização regular, amortização extra e custos mensais. A correção monetária atualiza o saldo e aparece nos custos acumulados, mas não é um desembolso adicional na coluna da parcela. O total mensal do tooltip vem da parcela calculada, mesmo quando algum item da legenda está oculto.

Todas as páginas definem `Referrer-Policy` por meta tag como `origin`, antes dos scripts externos. A configuração do Analytics remove query strings, fragmentos e credenciais tanto de `page_location` quanto de `page_referrer`. Isso protege esses canais de telemetria sem remover o parâmetro `sim` necessário para abrir e restaurar cenários.

Os guias e exemplos são escritos em Markdown. Cada tradução compartilha um `contentId` e declara no front matter título, descrição, categoria ou cenário, revisão editorial, dependências de dados, limitações, fontes e relacionamentos. Os campos opcionais `seoTitle`, `cardDescription` e `socialImage` permitem separar o título de busca, o resumo do hub e a arte social; quando ausentes, o gerador preserva os metadados padrão. Não coloque números derivados na prosa: use o shortcode `scenarioModule`, que recalcula indicadores, tabelas, gráfico e link para o simulador.

## Validação

Com Node.js 20 e as dependências instaladas:

```sh
npm run check
git diff --check
```

`npm run check` recria `_site/` e executa todos os testes Node. Para validar somente uma parte, os arquivos em `tests/` também podem ser executados individualmente.

Os testes automatizados cobrem principalmente:

- motor financeiro SAC/Price;
- amortizações extras pontuais, recorrentes, mistas e ordenadas;
- redução de prazo e redução de parcela, inclusive em sequência no mesmo mês;
- correção monetária fixa e personalizada;
- repetição do último índice de correção quando a série é menor que o prazo;
- custos extras mensais;
- conversão de taxa anual efetiva e nominal;
- quitação sem saldo negativo;
- cenário reportado com correção monetária e amortização extra;
- dicionários e formatadores básicos de i18n;
- correspondência entre os corpos HTML pré-renderizados, os dicionários e os dados estruturados localizados;
- parser e geração dos JSONs locais da TR e das taxas médias BCB;
- comparação financeira por banco, incluindo ordenação por total pago e uso das taxas anuais BCB.
- coerência entre páginas públicas, URLs canônicas, sitemap e robots.
- catálogo exato de 13 guias e 6 exemplos por idioma, metadados editoriais e relacionamentos;
- correspondência entre os números publicados, o `FinanceSimulator` e o cenário decodificado de cada CTA;
- round-trip preservando a ordem das regras e rejeição integral de versões, Base64, tipos, tamanhos, séries e amortizações inválidas;
- 75 páginas, canonicals, `hreflang`, JSON-LD `CollectionPage`/`ItemList`/`Article`/`BreadcrumbList` e sitemap.
- execução dos scripts reais da aplicação em um adaptador DOM mínimo, sem dependências adicionais, verificando taxa padrão, cronogramas de cenário, persistência entre idiomas, comparação e composição/tooltip;
- bootstrap real do Analytics com URLs sintéticas e política de referência nas 75 páginas, incluindo parâmetros codificados, fragmentos, credenciais e entradas inválidas.

Layout, impressão, Chart.js, foco, `localStorage` e comportamento visual em 390 px devem ser confirmados pelo smoke test no navegador antes da publicação.

## Atualizar as bases locais de referência

O navegador não consulta as APIs externas. A opção “Usar TR 12m” lê `assets/data/tr-bacen.json`, cuja origem é a série oficial SGS 226 do BCB, e seleciona a maior observação da janela móvel de doze meses. O simulador repete esse percentual como correção mensal fixa para uma estimativa conservadora; isso não é uma previsão e contratos podem usar datas e critérios diferentes. A taxa de juros padrão e o modal “Consultar taxas médias BCB” leem `assets/data/bcb-credit-rates.json`.

Para atualizar manualmente:

```sh
node scripts/update-tr-bacen.mjs
node scripts/update-bcb-credit-rates.mjs
```

O workflow `.github/workflows/update-reference-rates.yml` executa as duas atualizações uma vez por semana, às segundas-feiras, com horário agendado para 10h UTC (7h de Brasília), e também pode ser disparado manualmente pelo GitHub Actions. Se houver alteração em `assets/data/tr-bacen.json` ou `assets/data/bcb-credit-rates.json`, ele cria um commit automático e chama o workflow reutilizável de publicação para o SHA recém-criado.

As três fontes (TR, taxas imobiliárias e veiculares) usam até três tentativas, com limite de 10 segundos por tentativa, incluindo a leitura do JSON. Erros de rede, timeout, HTTP 408/429/5xx e respostas vazias ou incompatíveis com JSON permitem nova tentativa; os demais erros HTTP encerram a consulta. As esperas padrão são de 1 e 2 segundos. Para HTTP 429/503, um `Retry-After` válido pode ampliar a espera até 30 segundos. JSON válido sem dados financeiros compatíveis falha na validação, sem repetir a consulta.

TR e taxas imobiliárias são obrigatórias: uma falha definitiva impede o commit e o deploy. Se apenas a API veicular falhar, o atualizador pode preservar o bloco veicular anterior, desde que ele seja válido, e registra o período preservado e a causa nos logs. Sem esse bloco, a atualização também falha. Falhas de consulta ou validação não sobrescrevem o arquivo anterior.

O job de atualização tem limite de cinco minutos e permite somente uma execução por branch por vez, sem cancelar a execução ativa. Um resumo é produzido mesmo em falhas, com o resultado de cada etapa, as referências disponíveis nos arquivos locais e a indicação explícita de preservação veicular. As datas de dados anteriores não são apresentadas como uma nova atualização.

Os atualizadores comparam o conteúdo semântico e preservam `generatedAt` quando as observações não mudam. Assim, não produzem commits ou datas editoriais artificiais.

## Publicação

O GitHub Pages usa o workflow `.github/workflows/deploy-pages.yml`:

1. instala as dependências com `npm ci`;
2. gera e testa `_site/` com `npm run check`;
3. envia `_site/` como artifact do Pages;
4. publica o artifact somente para `main`, execução manual ou chamada autorizada pelo atualizador de taxas.

Pull requests executam build e testes sem publicar. Nas configurações do repositório, a fonte do GitHub Pages deve ser **GitHub Actions**. O domínio personalizado continua definido por `CNAME` e pela configuração do Pages.

As Actions oficiais usam versões com runtime Node 24 (`checkout@v7`, `setup-node@v7`, `configure-pages@v6`, `upload-pages-artifact@v5` e `deploy-pages@v5`). O Node usado para executar o build, os testes e os atualizadores continua na versão 20, definida por `node-version`.

O artifact contém exatamente 75 páginas HTML, além de `sitemap.xml`, `robots.txt`, `CNAME`, `ads.txt` e assets locais. `_site/` é gerado e não deve ser versionado.
