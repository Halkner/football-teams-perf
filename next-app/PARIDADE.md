# Paridade entre Vite e Next

Leitura estática. Nenhuma linha desta tabela representa aprovação em navegador. A referência é frontend/src. O Next monta a árvore de App.tsx dentro de ui/Frame.tsx e adapta as URLs, a sessão e os dados. A tela inicial de espera usa NavigationBar e Feedback compartilhados. PendingShell adapta a navegação antes da montagem da aplicação, enquanto a conta ainda não foi identificada. O Next mantém conteúdo próprio para acesso sem JavaScript e mensagens específicas de link removido, sessão ausente ou acesso restrito.

| Tela | Código compartilhado e diferenças encontradas | Conferência desktop | Conferência mobile |
|---|---|---|---|
| Início | App, ProjectionGrid, ProjectionCard e CreatorPage. Favorito e última seleção usados nas entradas sem parâmetros. A prévia local usa dados sintéticos. | Hover, foco e setas dos seletores, cards, data e troca de temporada | Menu, abas fixas, escudos, largura e toque |
| Detalhes e histórico | Chart, ChartDetail, Accuracy, Breakdown, Share. Contexto público guardado no histórico para Voltar após recarga. | Adversários, tooltip, teclado, palpites e download | Rodadas, arraste, toque, abrir e fechar palpites |
| Comparação | Comparison e useClubPlans. Mesma origem de cenários por time e temporada. | Filtro de equipes e remoção da segunda série | Seleção de outro time e rolagem do painel |
| Criador | CreatorPage e Author. Endereço próprio em /criador. | Copiar link, abrir card e voltar ao perfil | Voltar pelo sistema e restaurar posição |
| Calendário | Calendar e useTabChoice. Seleção e origem dependem do histórico da aba. | Mês, mando, situação, projeção e retorno | Filtros, data provisória e toque em jogo |
| Classificação | Ranking e SeasonSummary. A URL pode conter equipe e temporada. | Seleção, destaque e foco ao voltar | Legenda, colunas, rolagem e retorno |
| Minhas projeções | MyPlans, Transfer, ImportPlans e PublishPreview. Entradas diretas usam a seleção salva. | Ações, duplicar, excluir, publicar, importar e exportar | Menu de três pontos, confirmação e rascunhos |
| Editor | Editor e DirectEditor. Abertura direta de visitante permite simular localmente. Mensagem de rascunho ao voltar. | Lote, desfazer, revisão, logo, Escape e perda de conexão | Teclado virtual, painéis, gesto Voltar e saída com alterações |
| Login e perfil | Account, PublicForm e ActionDialog. Cookies no Next. Tratamento dos dois retornos OAuth. | Cancelamento, foco, avatar e atualização de perfil | Retorno do Google, menu, foto e fechar teclado |
| Administração | Admin, confirmAction e publicationSync. Mesmo controle de papel da interface. | Permissões, criador principal, fixação e remoção | Confirmações, edição e lista longa |
| Ajuda | Help no menu compartilhado. O cabeçalho de espera usa a mesma ajuda em modo visitante. | Abrir, Escape e retorno de foco | Abrir pelo menu, rolar, fechar e reabrir |

Em todas as telas, comparar primeira visita, recarga, conexão lenta, ausência de dados, erro parcial e nova tentativa. Comparar as duas larguras com os mesmos dados e a mesma conta simulada. A configuração pública do servidor, o armazenamento por origem e os cookies podem mudar o resultado. Não usar dados de produção para simular falhas.

## Espera e falhas — implementação pendente de validação

- Abrir a página com rede lenta e cache vazio. Conferir marca, equipe e temporada, atalhos, Ajuda, Tab, Escape, toque fora do menu e barra inferior. O cabeçalho provisório usa navegação por URL até a montagem do App.
- Comparar carregamento do clube, perfil de criador, biblioteca, editor e administração. Com redução de movimento ativa, o indicador deve permanecer estático.
- Conferir falha parcial preservando simulações locais e jogos. Tentar novamente deve repetir a leitura sem duplicar conteúdo ou enviar dados.
- Diferenciar sessão ausente, falta de permissão, publicação removida, erro de consulta e falha de carregamento da interface. Para falha do próprio código da interface, a tentativa recarrega a página.
- Verificar se a troca entre espera e conteúdo final acontece sem cabeçalhos duplicados e se a navegação funciona após a recuperação. Conferir também a resposta sem JavaScript.
