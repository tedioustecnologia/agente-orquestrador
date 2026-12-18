FROM node:22-alpine AS builder
WORKDIR /app
COPY services/subagent-saldo/package.json ./
RUN npm install
COPY services/subagent-saldo/tsconfig.json ./
COPY services/subagent-saldo/src ./src
RUN npm run build

FROM node:22-alpine
WORKDIR /app
COPY services/subagent-saldo/package.json ./
RUN npm install --omit=dev
COPY --from=builder /app/dist ./dist
COPY services/subagent-saldo/agent-card.json ./agent-card.json
EXPOSE 3001
CMD ["node", "dist/index.js"]
