FROM node:22-alpine AS builder
WORKDIR /app
COPY services/subagent-informacional/package.json ./
RUN npm install
COPY services/subagent-informacional/tsconfig.json ./
COPY services/subagent-informacional/src ./src
RUN npm run build

FROM node:22-alpine
WORKDIR /app
COPY services/subagent-informacional/package.json ./
RUN npm install --omit=dev
COPY --from=builder /app/dist ./dist
COPY services/subagent-informacional/agent-card.json ./agent-card.json
EXPOSE 3004
CMD ["node", "dist/index.js"]
