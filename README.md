# DevFlow

[![CI](https://github.com/juliamcbezerra/DevFlow/actions/workflows/ci.yml/badge.svg?branch=dev)](https://github.com/juliamcbezerra/DevFlow/actions/workflows/ci.yml)

**DevFlow** é uma rede social e hub colaborativo para desenvolvedores compartilharem projetos, discussões técnicas, comunidades e mensagens em tempo real.

---

## Funcionalidades

- **Feed Inteligente (`Para Você` e `Seguindo`):** ordenação por afinidade com tags de interesse do usuário, engajamento (votos/comentários) e conexões.
- **Projetos / Comunidades:** criação de comunidades públicas ou privadas (`isPublic`), papéis (`OWNER`, `ADMIN`, `MEMBER`), sistema de convites com validação server-side e diretório por tags populares.
- **Publicações e Discussões:** posts com suporte a Markdown e syntax highlighting, comentários aninhados em árvore e sistema de votos (`upvote`/`downvote`).
- **Perfis, Onboarding & Grafo Social:** fluxo guiado de primeiro acesso, tags de interesse, links sociais, sistema de seguidores/seguindo e sugestões de conexão.
- **Chat e Notificações em Tempo Real:** mensagens diretas 1:1 e alertas em tempo real via WebSockets (`Socket.IO`) com histórico paginado e marcação de leitura.
- **Upload de Imagens:** envio de avatares, banners e mídias para Amazon S3 com validação de tipo MIME e tamanho.
- **Autenticação & Segurança:** registro com verificação por e-mail, login com sessões persistidas no PostgreSQL (`httpOnly` cookies + JWT), recuperação de senha por código OTP, exclusão de conta, `Helmet` e rate limiting (`@nestjs/throttler`).

---

## Stack Tecnológica

| Camada | Tecnologias |
| :--- | :--- |
| **Frontend (`client/`)** | React 19, TypeScript, Vite 7, Tailwind CSS 4, React Router 7, Axios, Framer Motion, Socket.IO Client, React Markdown |
| **Backend (`server/`)** | NestJS 11, TypeScript, Prisma ORM 6, PostgreSQL 15, Passport JWT, Socket.IO, Nodemailer, AWS SDK v3 (`S3`), Helmet, Throttler |
| **Infra & CI** | Docker, Docker Compose (dev e prod), GitHub Actions |

---

## Estrutura do Repositório

```text
DevFlow/
├── .github/workflows/ci.yml   # Pipeline de CI (server, client e validação Docker)
├── client/                    # SPA React + Vite
│   ├── src/components/        # Componentes de UI, feed, modais, projetos e layout
│   ├── src/context/           # AuthContext e SocketContext
│   ├── src/pages/             # Páginas da aplicação
│   ├── src/routes/            # Rotas públicas, privadas e guard de onboarding
│   └── src/services/          # Cliente Axios e serviços de API
├── server/                    # API NestJS + WebSocket Gateway
│   ├── prisma/                # Schema Prisma e migrations PostgreSQL
│   ├── src/gateway/           # Gateway WebSocket (chat e notificações)
│   ├── src/modules/           # Módulos: auth, jwt, user, project, social, chat, notification, mail
│   └── src/upload/            # Integração Multer + AWS S3
├── docker-compose.yml         # Orquestração de produção
├── docker-compose.dev.yml     # Orquestração de desenvolvimento (hot-reload)
└── .env.example               # Modelo de variáveis de ambiente
```

---

## Configuração de Ambiente

Crie um arquivo `.env` na raiz do projeto a partir de [`.env.example`](.env.example):

| Variável | Descrição | Exemplo |
| :--- | :--- | :--- |
| `POSTGRES_USER` | Usuário do PostgreSQL | `postgres` |
| `POSTGRES_PASSWORD` | Senha do PostgreSQL | `postgres` |
| `POSTGRES_DB` | Nome do banco | `devflow` |
| `DB_PORT` | Porta exposta do banco (dev) | `5432` |
| `DATABASE_URL` | Connection string usada pelo Prisma | `postgresql://postgres:postgres@localhost:5432/devflow` |
| `NODE_ENV` | Ambiente de execução | `development` / `production` |
| `SERVER_PORT` | Porta da API NestJS | `3333` |
| `CORS_ORIGIN` | Origens permitidas (separadas por vírgula) | `http://localhost:5173` |
| `JWT_SECRET` | Segredo forte (mín. 32 caracteres) para assinar JWTs | — |
| `FRONTEND_URL` | URL base do frontend para links em e-mails | `http://localhost:5173` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Credenciais SMTP para envio de e-mails | `smtp.gmail.com`, `587`, ... |
| `BUCKET_REGION`, `BUCKET_NAME`, `AWS_ACCESS_KEY`, `AWS_SECRET_KEY` | Credenciais do bucket S3 para uploads | `us-east-1`, ... |
| `CLIENT_PORT` | Porta do frontend | `5173` |
| `VITE_API_URL` | URL da API consumida pelo frontend | `http://localhost:3333` |
| `VITE_SOCKET_URL` | URL do servidor WebSocket | `http://localhost:3333` |

---

## Como Executar

### Opção 1 — Docker Compose

**Desenvolvimento (com hot-reload):**
```bash
docker compose -f docker-compose.dev.yml up --build
```

**Produção:**
```bash
docker compose up --build -d
```

### Opção 2 — Execução Local (Node.js 20+ e PostgreSQL 15)

**1. Backend (`server/`):**
```bash
cd server
npm ci
npx prisma migrate deploy
npx prisma generate
npm run start:dev
```

**2. Frontend (`client/`):**
```bash
cd client
npm ci
npm run dev
```

A aplicação estará disponível em `http://localhost:5173` e a API em `http://localhost:3333`.

---

## Documentação da API (Swagger)

Fora de produção (`NODE_ENV !== 'production'`), a documentação interativa da API fica disponível em:

```text
http://localhost:3333/docs
```

---

## Testes, Typecheck e CI

```bash
# Backend
cd server
npx prisma validate
npx tsc --noEmit
npm run build
npm test

# Frontend
cd client
npx tsc --noEmit
npm run build
```

Todas essas etapas — além da validação de build das imagens Docker — são executadas automaticamente em [`.github/workflows/ci.yml`](.github/workflows/ci.yml) a cada `push` ou `pull_request` para `main` e `dev`.

---

## Fluxo GitFlow

- `main`: código estável de produção.
- `dev`: branch de integração contínua.
- `feat/*`, `fix/*`, `docs/*`, `chore/*`: branches curtas criadas a partir de `dev` com commits no padrão *Conventional Commits* e integradas via merge `--no-ff`.
