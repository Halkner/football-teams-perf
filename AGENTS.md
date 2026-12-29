# Projeta FC

## Versões em produção

- Antes de publicar um novo deploy em produção, confira a versão ativa no rodapé do site ou no campo `app-version` do HTML. Builds locais e prévias não mudam a numeração.
- Use `next-app/package.json` como fonte da versão. Incremente uma vez por nova publicação com `npm --prefix next-app version patch --no-git-tag-version` a partir da raiz. Use `minor` ou `major` quando o tamanho da mudança justificar. O comando atualiza também o `package-lock.json`.
- Gere o pacote com `node next-app/package-vercel.mjs` depois de atualizar a versão. Se o primeiro envio falhar, repita o deploy da mesma versão. Se já existir uma versão igual ou superior em produção, escolha um número acima do maior antes de publicar outro pacote.
- Para publicação pelo GitHub Actions, execute **Next · CI e Vercel** na `main` com **publicar_producao** ativado. Confira a prévia e aprove o environment `vercel-production` antes da promoção. Um push na `main` atualiza apenas a prévia.
- Depois que a Vercel concluir o deploy, confira no domínio de produção se a versão no rodapé e no HTML bate com a do pacote. Registre a versão e o link do deploy em `RELATORIO.md`. Em caso de rollback para um pacote anterior, o rodapé volta a mostrar a versão desse pacote.
