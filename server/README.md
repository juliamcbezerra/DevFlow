# DevFlow API (`server/`)

API REST e WebSocket do **DevFlow**, construída com **NestJS**, **Prisma ORM**, **PostgreSQL** e **Socket.IO**.

Para visão geral do projeto, variáveis de ambiente e execução completa via Docker, consulte o [README principal](../README.md).

## Comandos Principais

```bash
# Instalar dependências
npm ci

# Banco de dados (Prisma)
npx prisma validate
npx prisma migrate deploy
npx prisma generate

# Desenvolvimento / Produção
npm run start:dev
npm run build
npm run start:prod

# Verificação de tipos e testes
npx tsc --noEmit
npm test
```

## Swagger

Quando `NODE_ENV !== 'production'`, a documentação interativa fica acessível em `http://localhost:3333/docs`.
