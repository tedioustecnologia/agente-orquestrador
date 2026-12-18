---
okf_version: "0.3"
type: Playbook
title: Guia Prático — Como Criar e Registrar Novos Subagentes
description: Passo a passo padronizado para implementar um novo microserviço subagente especialista, integrá-lo ao catálogo vetorial e adicionar skills efêmeras no Agente Orquestrador.
tags:
  - subagentes
  - playbook
  - agent-card
  - a2a
  - skills
status: stable
generated:
  by: solutions-architect/1.0
  at: "2026-12-18T11:52:00-03:00"
sources:
  - id: subagent-ref
    resource: ../services/subagent-informacional/src/index.ts
    title: Implementação de referência de subagente (subagent-informacional)
  - id: compose-ref
    resource: ../docker-compose.yml
    title: Registro de serviços e SUBAGENT_URLS no Docker Compose
  - id: skills-index
    resource: ../services/agente-orquestrador/skills/index.json
    title: Índice de skills efêmeras do Agente Orquestrador
---

# Guia Prático — Como Criar e Registrar Novos Subagentes

A arquitetura do **Agente Orquestrador** foi desenhada para descoberta dinâmica: o orquestrador **não possui código hardcoded** para cada domínio de negócio. Para adicionar um novo especialista (por exemplo, `subagent-investimentos` na porta `3005`), basta seguir os 6 passos abaixo[^subagent-ref][^compose-ref].

---

## 1. Estrutura Mínima de Arquivos

Crie um novo diretório em `services/subagent-<dominio>/` com exatamente esta estrutura:

```text
services/subagent-investimentos/
├── agent-card.json     # Metadados semânticos indexados no Qdrant
├── Dockerfile          # Build multi-stage Node.js 22 Alpine
├── package.json        # Dependência mínima: fastify ^5.2.0
├── tsconfig.json       # Configuração TypeScript ES2022 / NodeNext
└── src/
    └── index.ts        # Endpoints /health, /.well-known/agent-card.json e /a2a/execute
```

---

## 2. Criar o `agent-card.json` (Descoberta Semântica)

O `agent-card.json` é o contrato que o `agente-orquestrador` lê no boot (`GET /.well-known/agent-card.json`) para gerar embeddings e indexar no Qdrant[^compose-ref].

```json
{
  "agent_id": "subagent-investimentos",
  "name": "Especialista em Investimentos",
  "domain": "Investimentos, CDB, Renda Fixa e Fundos",
  "endpoint": "http://subagent-investimentos:3005",
  "description": "Responde consultas sobre carteira de investimentos, rentabilidade de CDB, LCI/LCA, Tesouro Direto, resgate e aplicação.",
  "when_to_call": [
    "Consulta de saldo aplicado, rentabilidade ou vencimento de CDB, LCI, LCA ou fundos",
    "Dúvidas sobre resgate ou nova aplicação em investimentos",
    "Cliente demonstra interesse em fazer o dinheiro render"
  ],
  "when_not_to_call": [
    "Saldo em conta corrente ou extrato de Pix/TED",
    "Fatura, limite ou bloqueio de cartão de crédito ou débito",
    "Seguro de vida ou sinistros"
  ],
  "timeout_ms": 25000,
  "risk_level": "medium"
}
```

### Boas práticas para melhorar o score vetorial
- **`when_to_call`:** escreva frases com a linguagem real do cliente (sinônimos, dores e intenções consultivas).
- **`when_not_to_call`:** explicite os domínios vizinhos para reduzir falsos positivos no Qdrant e ajudar o `Scope Gate`.
- **`endpoint`:** use sempre o nome do serviço no Docker Compose (`http://subagent-<dominio>:<porta>`).

---

## 3. Implementar o Microserviço (`src/index.ts`)

Todo subagente precisa expor **3 endpoints obrigatórios**[^subagent-ref]:

| Método e Rota | Finalidade |
| :--- | :--- |
| `GET /health` | Usado pelo healthcheck do Docker Compose (`{ "status": "ok", "agent_id": "..." }`). |
| `GET /.well-known/agent-card.json` | Retorna o conteúdo do `agent-card.json` para descoberta automática. |
| `POST /a2a/execute` | Recebe `DelegationRequest` e retorna `DelegationResponse`. |

### Regras essenciais dentro de `POST /a2a/execute`

1. **Defesa em profundidade (`isOutOfScope`):** valide se a `original_query` realmente pertence ao domínio do subagente. Caso contrário, retorne:
   ```json
   {
     "agent_id": "subagent-investimentos",
     "status": "out_of_scope",
     "answer": "Esta solicitação está fora do domínio de investimentos.",
     "evidence": [],
     "requires_confirmation": false,
     "missing_fields": []
   }
   ```
2. **Produto não possuído na carteira (`product_not_owned`):** se o cliente perguntar sobre um produto pessoal que não tem na carteira, retorne:
   ```json
   {
     "agent_id": "subagent-investimentos",
     "status": "product_not_owned",
     "answer": "Cliente não possui este produto na carteira.",
     "evidence": ["carteira_verificada"],
     "requires_confirmation": false,
     "missing_fields": [],
     "requested_product": "Fundo Multimercado",
     "fallback_agent": "subagent-informacional"
   }
   ```
   O `agente-orquestrador` fará o handoff automático para `subagent-informacional` com a `skill-oportunidade-venda` ativa.
3. **Ações sensíveis (`requires_confirmation: true`):** para operações que alteram estado (ex.: resgate, bloqueio, cancelamento), nunca execute automaticamente; devolva `requires_confirmation: true` para o orquestrador pedir confirmação explícita.
4. **Skill consultiva de oportunidade de venda:** inclua no prompt de sistema do subagente a diretriz de identificar oportunidades de oferta consultiva quando o cliente expressar uma necessidade aberta ligada ao seu domínio.

---

## 4. Criar `package.json`, `tsconfig.json` e `Dockerfile`

Use exatamente o mesmo padrão leve dos subagentes existentes[^subagent-ref]:

- **`package.json`:** `"type": "module"`, dependência única `fastify ^5.2.0` e `devDependencies` com `typescript ^5.7.2` e `@types/node ^22.10.0`.
- **`tsconfig.json`:** `target: "ES2022"`, `module: "NodeNext"`, `moduleResolution: "NodeNext"`, `outDir: "dist"`, `rootDir: "src"`, `strict: true`.
- **`Dockerfile` (multi-stage):**
  ```dockerfile
  FROM node:22-alpine AS builder
  WORKDIR /app
  COPY services/subagent-investimentos/package.json ./
  RUN npm install
  COPY services/subagent-investimentos/tsconfig.json ./
  COPY services/subagent-investimentos/src ./src
  RUN npm run build

  FROM node:22-alpine
  WORKDIR /app
  COPY services/subagent-investimentos/package.json ./
  RUN npm install --omit=dev
  COPY --from=builder /app/dist ./dist
  COPY services/subagent-investimentos/agent-card.json ./agent-card.json
  EXPOSE 3005
  CMD ["node", "dist/index.js"]
  ```

---

## 5. Registrar no `docker-compose.yml`

No arquivo `docker-compose.yml`[^compose-ref]:

1. Adicione o novo serviço `subagent-investimentos` na rede `ao-net` com `depends_on: ollama (service_healthy)` e `healthcheck` em `http://127.0.0.1:3005/health`.
2. No serviço `agente-orquestrador`:
   - Inclua `http://subagent-investimentos:3005` na variável `SUBAGENT_URLS`.
   - Adicione `subagent-investimentos: { condition: service_healthy }` em `depends_on`.

---

## 6. (Opcional) Adicionar uma Nova Skill Efêmera por Rodada

Se o novo domínio exigir um comportamento específico de atendimento apenas em certas rodadas (sem poluir o prompt fixo do orquestrador)[^skills-index]:

1. Crie o arquivo Markdown em `services/agente-orquestrador/skills/skill-<nome>.md` com instruções objetivas para o tom/condução da rodada.
2. Registre a entrada em `services/agente-orquestrador/skills/index.json`:
   ```json
   {
     "id": "skill-perfil-investidor",
     "title": "Qualificação de Perfil de Investidor",
     "file": "skill-perfil-investidor.md",
     "trigger_keywords": ["investir", "render", "aplicar", "cdb", "tesouro"]
   }
   ```
3. A skill será carregada automaticamente por `instantiateTurnSkill()` apenas quando a mensagem acionar os gatilhos e descartada ao fim do turno.

---

## 7. Checklist de Build e Validação

```bash
# 1. Subir o novo subagente e recriar o orquestrador para reindexar no Qdrant
docker compose up -d --build subagent-investimentos agente-orquestrador

# 2. Confirmar que o subagente aparece no catálogo do orquestrador
curl -s http://localhost:3000/api/agents | jq '.[] | {agent_id, domain, endpoint}'

# 3. Testar uma pergunta do novo domínio ponta a ponta
curl -s -X POST http://localhost:3000/api/chat \
  -H "Content-Type: application/json" \
  -d '{"session_id":"teste-novo-agente","message":"Qual a rentabilidade do meu CDB?"}' | jq '{reply, trace: {candidates: .trace.candidates, hops: .trace.hops, final_verdict: .trace.final_verdict}}'

# 4. Confirmar que uma pergunta fora de escopo continua retornando OUT_OF_SCOPE
curl -s -X POST http://localhost:3000/api/chat \
  -H "Content-Type: application/json" \
  -d '{"session_id":"teste-escopo","message":"Quem ganhou o jogo ontem?"}' | jq '.trace.final_verdict'
```

Se `registered_agents` em `GET /health` refletir o novo total e o `Inspector` em `http://localhost:4200` mostrar o novo subagente nos candidatos do Qdrant e nos hops com veredito `APPROVE_AND_RESPOND`, a integração está concluída.

[^subagent-ref]: Referência em `services/subagent-informacional/src/index.ts` e `services/subagent-informacional/Dockerfile`.
[^compose-ref]: Configuração de containers e `SUBAGENT_URLS` em `docker-compose.yml`.
[^skills-index]: Índice de skills em `services/agente-orquestrador/skills/index.json`.
