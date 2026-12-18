FROM node:22-alpine AS builder
WORKDIR /app
COPY services/subagent-cartoes/package.json ./
RUN npm install
COPY services/subagent-cartoes/tsconfig.json ./
COPY services/subagent-cartoes/src ./src
RUN npm run build

FROM node:22-alpine
WORKDIR /app
COPY services/subagent-cartoes/package.json ./
RUN npm install --omit=dev
COPY --from=builder /app/dist ./dist
COPY services/subagent-cartoes/agent-card.json ./agent-card.json
EXPOSE 3002
CMD ["node", "dist/index.js"]
