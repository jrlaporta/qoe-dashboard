# Deploy externo sem créditos Manus

## Arquitetura escolhida

- Aplicação: Render Web Service no plano Free.
- Banco: Supabase PostgreSQL no plano Free.
- Código: repositório GitHub privado ou público.
- Acesso: login próprio por usuário e senha configurados como variáveis protegidas no Render.
- Arquivos: o Excel é processado pela aplicação e os fatos normalizados são gravados no PostgreSQL; o filesystem do Render não é usado como fonte persistente.

## Referências oficiais consultadas

- Render — deploy de Node/Express: https://render.com/docs/deploy-node-express-app
- Render — primeiro deploy: https://render.com/docs/your-first-deploy
- Render — serviços gratuitos: https://render.com/docs/free
- Supabase — conexão ao PostgreSQL: https://supabase.com/docs/guides/database/connecting-to-postgres
- Supabase — Auth: https://supabase.com/docs/guides/auth
- Supabase — preços e limites: https://supabase.com/pricing

## Limitações esperadas

O serviço gratuito do Render pode dormir quando não recebe tráfego; o primeiro acesso após inatividade pode demorar. O plano gratuito do Supabase possui limites de armazenamento, usuários e tráfego que devem ser acompanhados. Nenhum crédito Manus é consumido pela aplicação hospedada fora do Manus; créditos só seriam usados para futuras alterações feitas dentro do Manus.

## Variáveis do Render

```text
DATABASE_URL=<Session Pooler connection string do Supabase>
QOE_USERNAME=<usuário do sistema>
QOE_PASSWORD=<senha forte do sistema>
SESSION_SECRET=<segredo aleatório longo>
PORT=10000
NODE_ENV=production
```

## Publicação rápida

### 1. Criar o banco no Supabase

1. Acesse https://supabase.com/dashboard e crie um projeto.
2. Em **Project Settings → Database → Connect**, copie a conexão **Session pooler** em formato URI. Ela deve começar com `postgresql://` e conter a senha do banco.
3. Não coloque essa URI em arquivo, commit ou mensagem pública. Ela será colada somente no campo secreto do Render.

O servidor cria automaticamente as tabelas `qoe_imports` e `qoe_scores` na primeira inicialização. Não é necessário usar o Supabase Auth nesta versão: o acesso é controlado pelo usuário e senha do próprio sistema.

### 2. Colocar o código no GitHub

No terminal, dentro desta pasta:

```bash
git switch external-deploy
git add .
git commit -m "feat: prepare external Render Supabase deployment"
git remote add github https://github.com/SEU_USUARIO/qoe-dashboard.git
git push -u github external-deploy
```

Se você criar o repositório com a branch `main` como padrão, no GitHub selecione `external-deploy` ao configurar o Render, ou renomeie essa branch para `main` antes do push.

### 3. Criar o serviço no Render

1. Acesse https://dashboard.render.com e escolha **New → Web Service**.
2. Conecte o repositório GitHub e selecione a branch externa.
3. Use `pnpm install --frozen-lockfile && pnpm build` no **Build Command**.
4. Use `pnpm start` no **Start Command**.
5. Adicione as variáveis secretas: `DATABASE_URL`, `QOE_USERNAME`, `QOE_PASSWORD` e `SESSION_SECRET`.
6. Adicione `NODE_ENV=production` e confirme o **Health Check Path** como `/api/health`.
7. Clique em **Create Web Service**. O link público aparecerá ao final do deploy.

### 4. Primeiro uso

Abra o link do Render, entre com `QOE_USERNAME` e `QOE_PASSWORD`, e envie a planilha Excel pelo próprio dashboard. A importação substitui os dados do mês de referência de forma idempotente; a tela abre com a última importação processada.

A atualização pode ser diária e cumulativa. Se a nova planilha trouxer novamente os dias 1 a 22 e acrescentar o dia 23, o sistema apaga e regrava somente o mês informado dentro de uma transação. Assim, os dias repetidos não geram duplicidade e uma falha durante a gravação não deixa o mês parcialmente apagado.

## Checklist local antes do push

```bash
pnpm check
pnpm test
pnpm build
NODE_ENV=production PORT=3000 DATABASE_URL='' pnpm start
curl http://localhost:3000/api/health
```

O teste completo legado (`pnpm test:legacy`) inclui testes do antigo OAuth/MySQL do Manus e não é o comando de validação da branch externa. A validação externa usa `pnpm test`, que cobre as regras de datas, janela de 7 dias e classificação de ofensora.
