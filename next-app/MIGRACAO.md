# Contratos da migração

## Navegação

O frontend atual usa App.tsx, routes.ts e navigation.ts. A base de produção é /football-teams-perf/. As rotas por fragmento precisam de uma ponte no cliente. O servidor não recebe o fragmento. Preservar o destino OAuth antes de converter URLs. Os caminhos abaixo são propostas, exceto a prova /projecao/v1.

| Entrada Vite | Destino Next | Contrato |
|---|---|---|
| #/projecoes/ano/time | /equipes/time/ano | ProjectionGrid e ProjectionCard. Destaque por equipe e temporada, depois demais cenários. Favorito local só na entrada sem destino. |
| #/projecoes/ano/time/versão | /projecao/versão | Chart, Comparison, Breakdown, Share. Identificador público estável. Preservar confronto por mando, turno e comparação por rodada. |
| #/projecoes/ano/time/historico | /equipes/time/ano/historico | Arquivo com previsão original e resultados. |
| #/projecoes/ano/time/pessoal | /minhas | O ID só está no histórico do navegador. Resolver localmente quando disponível. Nunca deduzir identidade pelo título. |
| #/criador/id | /criador/id | CreatorPage e Author. ID público com 64 caracteres hexadecimais, homônimos separados. |
| #/calendario/ano/time e #/classificacao/ano/time | /equipes/time/ano/calendario e /classificacao/ano | Calendar e Ranking. Conservar equipe, filtros, rolagem, foco e origem da navegação. |
| #/minhas/ano/time e #/admin/ano/time | /minhas e /admin | MyPlans, Editor, ImportPlans, PublishPreview e Admin. Conteúdo privado sem cache público. Autorização no servidor e no banco. |

## Dados e identidade

- season.ts usa import.meta.glob eager para arquivos de 2026 e importa data/2027/calendar.json. Chave do palpite formada por adversário e CASA ou FORA. Data alterada não muda o palpite. Manter fuso America/Sao_Paulo e regra 3/1/0. fixture.mjs extrai somente adversários para a prova. app/plan.ts simula 88 pontos e não consulta a conta.
- publications.ts prefixa os nomes das RPCs com fc_. Leituras públicas catalog, publications, public_details e accuracy. Publicações ordenadas por fixação, prioridade e antiguidade. Não alterar a versão ao atualizar uma publicação.
- Operações autenticadas role, my_publications, author_profile, save_author, describe, publish e unpublish. Administração staff_list, add_creator, remove_creator, prefer e pin. Conferir permissões das migrations 001 a 008 antes de migrar cada uma.
- plans.ts acessa projections e predictions vinculadas por projection_id. O upsert usa também opponent e venue. Hoje há etapas separadas com compensação. Avaliar transação na etapa 4. drafts.ts lê recuperação de aba e rascunho local separados por usuário, time e temporada. Não exportar sessão ao trocar domínio.
- supabase.ts e Account.tsx inicializam OAuth Google PKCE com retorno à base, parâmetros code/error e destino em projeta:return. Isolar acesso ao navegador. VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY serão substituídas pelas equivalentes NEXT_PUBLIC_ apenas no cliente autorizado. Nenhuma configuração necessária nesta prova.

## Build e execução local

- vite.config.ts usa plugin React e React Compiler, BASE_URL e sincronização horária no desenvolvimento. O workflow deploy-pages.yml sincroniza com FOOTBALL_API_KEY no job de CI, testa alterações, versiona o JSON e publica frontend/dist. Manter o pipeline intacto até a virada. Não executar o sincronizador durante benchmarks.
- Em frontend, gerar o build com npm run build. Em next-app, usar npm ci, npm run build e npm start. Em outro terminal em next-app, executar npm test e npm run benchmark com Python, Playwright e Edge instalados. O teste cria um servidor temporário restrito ao loopback para o dist do Vite. Next usa 127.0.0.1 na porta 3187. Não iniciar outro servidor na mesma porta.
- Os tempos são medianas em ms de três execuções com contextos novos por variante e entrada direta. Lista e clique medem inserção do card e SVG no DOM. Direto visível espera curva visível e dois frames. TTFB inclui latência emulada. Bytes e recursos contam entradas locais de Resource Timing sem HTML e RPCs simuladas, inclusive entradas de cache. O JSON bruto contém também as contagens com transferência. A versão Next é uma prova estática menor sem autenticação, sem chamadas Supabase e sem paridade visual. Não interpretar diferenças como ganho do framework.
| Build | Tela | Lista fria | Quente | Clique | Reabertura | Direto visível | TTFB | Bytes lista | Bytes acumulados | Recursos lista | Recursos acumulados |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| vite | 390 | 1744 | 507 | 471 | 152 | 2626 | 123 | 460639 | 728440 | 13 | 30 |
| next | 390 | 183 | 189 | 837 | 233 | 1358 | 123 | 151083 | 256390 | 9 | 13 |
| vite | 1366 | 532 | 281 | 85 | 32 | 952 | 38 | 460639 | 728440 | 13 | 30 |
| next | 1366 | 62 | 72 | 218 | 76 | 356 | 38 | 152803 | 256390 | 11 | 13 |

## Segunda comparação · SVG e antecipação da rota em destaque

A antecipação isolada com Recharts deu 795 ms no celular e 73 ms no desktop. A terceira prova usa a rota antecipada para o único card e curva SVG com controle de rodada por teclado, toque e mouse. Preservar e validar as interações avançadas do Vite ao migrar a comparação. Não antecipar todos os cards quando houver vários. O teste mede a presença do traçado e não a conclusão da hidratação.

| Build | Tela | Lista fria | Quente | Clique | Reabertura | Direto visível | TTFB | Bytes lista | Bytes acumulados | Recursos lista | Recursos acumulados |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| vite | 390 | 1786 | 518 | 442 | 148 | 2529 | 122 | 460639 | 728440 | 13 | 30 |
| next | 390 | 191 | 187 | 364 | 26 | 496 | 122 | 151170 | 158302 | 9 | 15 |
| vite | 1366 | 540 | 279 | 90 | 32 | 976 | 38 | 460639 | 728440 | 13 | 30 |
| next | 1366 | 55 | 71 | 23 | 16 | 159 | 38 | 156177 | 156177 | 14 | 14 |

Base testada em Node 24.24.0, Next 16.5.3 e React 19.3.1. Compatibilidade documental · [Vercel Node 24](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions) · [AWS Node](https://docs.aws.amazon.com/amplify/hosting/userguide/ssr-supported-features.html) · [Adaptador Amplify para Next](https://docs.aws.amazon.com/amplify/latest/userguide/ssr-amplify-support.html). Validar runtime real na etapa de hospedagem.

## Variáveis e isolamento dos ambientes
- Vite mantém VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY. A prévia Next funciona sem configuração, com publicações simuladas e login indisponível.
- Para o Next, somente NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY podem ir ao navegador. Configurar por ambiente antes do build. SITE_URL é a origem confiável do servidor, localmente http://127.0.0.1:3187. Cadastrar /auth/callback para cada origem autorizada antes de usar OAuth real.
- PROJETA_TEST_PUBLICATION é exclusiva do processo de teste de publicações. Não configurar em hospedagem. A suíte de autenticação fornece sua própria URL e chave fictícia em loopback.
- O workflow atual usa FOOTBALL_API_KEY como segredo da atualização esportiva. Manter fora do Next. Não configurar chaves administrativas Supabase no aplicativo. Prévia externa e produção ainda não configuradas.
- Após o build, node tests/artifacts.mjs verifica padrões e valores disponíveis sem imprimir segredos. A verificação cobre arquivos estáticos, respostas pré-geradas e public. Não cobre logs de provedores ou respostas dinâmicas em produção.
- Executar npm ci e npm test em supabase/tests para verificar separadamente as migrations em memória. Os papéis e auth.uid são simulados.

## Limites locais de gravação
A proposta 009 em supabase/migrations só foi aplicada em memória. Antes de habilitar uma temporada, incluir os clubes na tabela privada season_clubs em nova migration e sincronizar teams.json. O teste compara o catálogo com o Next. As equipes de 2026 e 2027 seguem os nomes do Vite. As restrições valem para inserção de projeções e inserção ou alteração de palpites. Não apagar registros anteriores.
O limite proposto por conta em uma janela de um minuto é de 30 criações e 760 linhas de palpites, equivalentes a 20 cartelas de 38 jogos. Validar com uso real antes de habilitar. O contador é transacional e não substitui o controle de tráfego na borda. Não limita exclusão, renomeação, leitura, publicação ou tentativas rejeitadas.
Rodar npm run audit:local no next-app para verificar os dois arquivos de lock. O comando falha para alertas moderados ou superiores. Não aplica correções automáticas.


## Escudos e fontes na prévia
O gráfico exibe os 38 adversários por nome em telas grandes e os números de rodada no celular. A janela de palpites só monta imagens ao abrir e desmonta ao fechar. O escudo de Mirassol para exibição até 46 px usa WebP sem perdas a 128 px de largura. Regenerar com node badge.mjs ao trocar o SVG no frontend original. O SVG de origem permanece intacto.
O CSS reutiliza Barlow Condensed 800 itálica para subtítulos, mantém Barlow 900 itálica na marca e Inter variável latina para texto. Caracteres fora do conjunto latino usam a fonte de sistema. tests/assets.py mede recursos e deslocamentos no detalhe direto com 120 ms de latência e 4 Mbps. O teste considera o total de deslocamentos sem entrada recente, não a métrica de campo.

## Atualização do calendário
O build e o início do modo de desenvolvimento executam fixture.mjs. O comando precisa do diretório irmão frontend/data no checkout, inclusive no ambiente remoto. Usar npm run build dentro de next-app, sem chamar next build diretamente. Cada arquivo é preparado antes da substituição por rename. Validações falhas interrompem o build antes da escrita. Os arquivos inalterados não são regravados. O catálogo e a lista de adversários da simulação são pequenos. Os jogos por temporada e o histórico são módulos separados do servidor.
A versão de produção lê a fotografia do calendário incluída no build. Inicialmente manter o workflow horário de atualização do JSON de origem e fazer um build por revisão alterada. O cron sozinho não atualiza um servidor Next já em execução. Antes da publicação, testar a entrega do commit do bot no provedor escolhido, evitar gatilhos duplicados e conferir o orçamento de builds. Se a frequência não couber na franquia, avaliar um arquivo versionado externo com atualização independente. Nenhum provedor configurado nesta etapa.
