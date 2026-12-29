# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is enabled on this template. See [this documentation](https://react.dev/learn/react-compiler) for more information.

Note: This will impact Vite dev & build performances.

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```

You can also install [eslint-plugin-react-x](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```

## Brasileirão 2027

Use Node 22.12+ e execute os comandos em ./frontend.

- `npm run dev` consulta a API ao iniciar e a cada hora enquanto o Vite estiver aberto.
- `npm run sync:2027` força uma consulta. A chave FOOTBALL_API_KEY vem do ambiente ou de ../backend/.env.
- `npm test` executa cenários offline com arquivos temporários.
- `npm run build` usa o último calendário salvo, sem depender de rede.

A [tabela básica do ge](https://ge.globo.com/futebol/brasileirao-serie-a/noticia/2026/12/19/brasileirao-2027-cbf-divulga-tabela.ghtml) fica em data/2027/calendar.json.
Cada par ordenado mandante/visitante mantém a rodada e a janela de datas originais.
O objeto api tem precedência na tela e recebe ID, rodada, data UTC, status e placar.
Respostas parciais preservam os demais jogos. Falhas e 404 preservam o arquivo.
Para novos critérios de projeção, use temporada, mandante e visitante como chave.
As projeções públicas e pessoais de 2027 vêm do Supabase.

Após aplicar 018 no Supabase, configure os secrets FOOTBALL_API_KEY,
SUPABASE_PUBLISHABLE_KEY e CALENDAR_SYNC_TOKEN no GitHub Actions. O último
é exibido no resultado da migração. Execute partidas.yml manualmente ou aguarde
o minuto 17 de cada hora. O workflow atualiza o banco sem escrever na main.
O JSON permanece disponível para o Vite e para contingência no Next.

## Verificações locais da experiência

Com os servidores Next (3187) e Vite (5187) abertos e Playwright para Python
com Edge instalado, rode `npm --prefix next-app run test:saving` a partir da
raiz do projeto. O teste percorre rascunho e salvamento neste dispositivo no Next,
e gravação na conta, publicação e edição privada na interface compartilhada
(Vite, com Supabase simulado). Ambos os percursos rodam a 390 e 1366 px.
A autenticação Google e o backend Next com conta real exigem uma verificação separada.

Para repetir a jornada de detalhe e comparação, deixe o Next local aberto e
rode `npm --prefix next-app run test:details`. O teste usa publicações simuladas
e uma simulação neste dispositivo em 1366, 390 e 320 px.

Para conferir os estados de carregamento, vazio, erro e nova tentativa, rode
`npm --prefix next-app run test:states` com o Next local aberto. O Playwright
simula respostas lentas, falhas e recuperação em 1366 e 390 px.

Para validar a entrada direta em /admin em 1366 e 390 px, rode
`npm --prefix next-app run test:admin-access`. O teste inicia uma cópia local
com contas simuladas de visitante, usuário comum, criador e administrador.

Na pasta frontend, rode npm run lint, npm run build e npm test. Para as jornadas, use Playwright para Python com Edge instalado. O teste usa contextos separados e intercepta as chamadas de autenticação e de dados. Com a porta 5187 livre, execute npx vite --port 5187 --strictPort e, em outro terminal em frontend, python tests/journeys.py. Também é possível indicar apenas os perfis desejados como argumentos (guest, user, creator e admin).

Para testar as migrações, use Node 22+ com @electric-sql/pglite acessível ao script supabase/tests/publications.mjs. A partir da raiz do repositório, rode node supabase/tests/publications.mjs. Ele cria um banco em memória, contas simuladas e cenários de remarcação e placar. Não usa credenciais do projeto remoto.

## Publicações e indicadores

Aplique as migrações em ordem numérica. Para instalações com as três primeiras já aplicadas, continue por 04, 05 e 06, sem repetir as anteriores. A área de criador usa Minhas projeções para editar a apresentação pública. O cálculo de acertos requer horários reais e resultados no banco. A migração 018 substitui o importador manual fixtures-sql.mjs. Não use chaves privilegiadas no frontend. A sincronização do JSON não executa SQL remoto.
