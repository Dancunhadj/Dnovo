# D Novo

Brechó premium online com loja, área do cliente e operação interna. O fluxo implementado cobre cadastro manual, proposta humana, aceite, lotes de envio, recebimento, inspeção, publicação, reserva, pagamento sandbox repasse consignado pendente e devolução integral em sandbox.

## Execução local

Requer Node.js 24 e npm.

```bash
npm ci
cp .env.example .env.local
```

Para experimentar os dados fictícios e o checkout sem cobrança, configure `DNOVO_DEMO=1` e `DNOVO_PAYMENT_SANDBOX=1` no arquivo local. Em seguida:

```bash
npm run db:setup
npm run dev
```

Abra http://localhost:3000. O PGlite executa PostgreSQL em WebAssembly e persiste em `.data/postgres`. Use um único processo por diretório local. Com `DATABASE_URL`, o aplicativo usa PostgreSQL remoto. O setup não permite carregar o seed demonstrativo em banco remoto.

O login lista as contas de demonstração quando o seed está habilitado. Os endereços `cliente@demo.dnovo.test`, `comprador@demo.dnovo.test` e `admin@demo.dnovo.test` permitem percorrer os três lados do fluxo. A senha local compartilhada é `DnovoLocal2026!`. O catálogo inclui 30 fichas de demonstração, com imagens editoriais sintéticas e algumas fichas sem foto.

Em **Minha carteira → Meus saques**, clientes com saldo financeiro podem solicitar e acompanhar transferências simuladas. O painel financeiro valida e processa os pedidos em sandbox. Em **Painel administrativo → Liquidações**, o comercial registra sugestões e aprova preços. Um desconto abaixo do piso consignado aguarda antes o aceite em **Minha conta → Autorizações de liquidação**.

## Verificações

```bash
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run e2e
```

O Playwright usa um banco separado em `.data/playwright`. Para utilizar um Chromium instalado, defina `DNOVO_CHROMIUM` com o caminho do executável.

## Deploy técnico

1. Configure um PostgreSQL dedicado, inclusive via Supabase PostgreSQL, com TLS e perfil de acesso exclusivo do backend. As tabelas têm RLS habilitada e os papéis públicos do Supabase não recebem grants. O backend aplica autorização e usa uma conexão confiável. Supabase Auth e Storage ainda não estão integrados.
2. Configure `DATABASE_URL` e execute `npm run db:setup` no ambiente de migração antes da primeira inicialização. Mantenha `DNOVO_DEMO=0` e `DNOVO_PAYMENT_SANDBOX=0` em produção. Configure `DNOVO_SITE_URL` para o domínio HTTPS.
3. Execute `npm ci && npm run build` e publique o artefato com `npm run start` ou use o preset Next.js da Vercel. Verifique `GET /api/health`. A configuração PostgreSQL remota ainda exige homologação.
4. Para rodar o build apenas no computador local com PGlite, configure `DNOVO_LOCAL_DB=1` e, em HTTP local, `DNOVO_LOCAL_HTTP=1`.
5. Configure o agendador para chamar `POST /api/precificacao` diariamente com `Authorization: Bearer <DNOVO_JOB_SECRET>`.

O checkout comercial ficará indisponível até a integração de um provedor real. Consulte o [progresso](PROGRESS.md) e a [documentação técnica](docs/arquitetura.md).

### Hostinger com Supabase

No hPanel, configure `DATABASE_URL` com a URI do **Session pooler** da aba **Connect** do Supabase. Use o usuário, host, porta e senha do banco indicados no painel. Defina `DNOVO_SITE_URL=https://dnovo.com.br`, `DNOVO_DEMO=0` e `DNOVO_PAYMENT_SANDBOX=0`.

Se o hPanel permitir editar o comando de build, use `npm run build:hostinger`. Esse comando aplica as migrações versionadas ao PostgreSQL antes de compilar e falha se a URL do banco estiver ausente. Alternativamente, execute `npm run db:setup -- --remote` em um ambiente com a variável de produção e use o comando de build padrão na Hostinger.

Após republicar, consulte `/api/health`. Um `200` confirma acesso à tabela de produtos. Se retornar `503`, procure `[dnovo:health]` ou `[dnovo:db:setup]` nos logs da Hostinger. Os diagnósticos mostram códigos de falha sem a senha ou a URL de conexão.

### E-mail (recuperação de senha e avisos)

Os e-mails saem pela caixa do domínio na Hostinger. Em **hPanel → E-mails**, crie uma caixa (por exemplo `site@dnovo.com.br`) e, nas variáveis de ambiente do site Node.js, defina `SMTP_USER` com o endereço completo da caixa e `SMTP_PASS` com a senha dela. `SMTP_HOST` (padrão `smtp.hostinger.com`), `SMTP_PORT` (padrão `465`) e `SMTP_FROM` (padrão: o próprio `SMTP_USER`) são opcionais. Republique depois de salvar.

`/api/health` mostra `"email":"configurado"` quando as variáveis estão presentes. Se o link de recuperação não chegar, procure `[dnovo:mailer]` nos logs da Hostinger: a mensagem traz o código do erro SMTP (por exemplo `EAUTH` para usuário ou senha incorretos).
