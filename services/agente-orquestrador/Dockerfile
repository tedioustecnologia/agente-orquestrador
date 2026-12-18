FROM node:22-alpine AS builder
WORKDIR /app
COPY services/agente-orquestrador/package.json ./
RUN npm install
COPY services/agente-orquestrador/tsconfig.json ./
COPY services/agente-orquestrador/src ./src
RUN npm run build

FROM node:22-alpine
WORKDIR /app
COPY services/agente-orquestrador/package.json ./
RUN npm install --omit=dev
COPY --from=builder /app/dist ./dist
COPY services/agente-orquestrador/skills ./skills
EXPOSE 3000
CMD ["node", "dist/index.js"]
