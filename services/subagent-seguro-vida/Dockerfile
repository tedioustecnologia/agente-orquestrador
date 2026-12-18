FROM node:22-alpine AS builder
WORKDIR /app
COPY services/subagent-seguro-vida/package.json ./
RUN npm install
COPY services/subagent-seguro-vida/tsconfig.json ./
COPY services/subagent-seguro-vida/src ./src
RUN npm run build

FROM node:22-alpine
WORKDIR /app
COPY services/subagent-seguro-vida/package.json ./
RUN npm install --omit=dev
COPY --from=builder /app/dist ./dist
COPY services/subagent-seguro-vida/agent-card.json ./agent-card.json
EXPOSE 3003
CMD ["node", "dist/index.js"]
