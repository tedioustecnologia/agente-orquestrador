---
okf_version: "0.3"
type: Reference
title: Arquitetura, Diagramas e Funcionamento — Agente Orquestrador
description: Visão arquitetural completa com diagramas C1, C2, sequência, classes, pipeline de atendimento, estrutura de pastas e dependências da PoC Agente Orquestrador.
tags:
  - arquitetura
  - c4-model
  - sequencia
  - classes
  - dependencias
status: stable
generated:
  by: solutions-architect/1.0
  at: "2026-12-18T11:50:00-03:00"
sources:
  - id: compose
    resource: ../docker-compose.yml
    title: Docker Compose da PoC Agente Orquestrador
  - id: contracts
    resource: ../packages/shared-contracts/src/index.ts
    title: Contratos TypeScript compartilhados
  - id: orchestrator-src
    resource: ../services/agente-orquestrador/src/index.ts
    title: Código-fonte do Agente Orquestrador
  - id: chat-web-src
    resource: ../apps/chat-web/src/app/app.component.ts
    title: Aplicação Angular Chat + Inspector
---

# Arquitetura e Funcionamento — Agente Orquestrador

A plataforma **Agente Orquestrador** implementa o padrão de **Orquestrador Agnóstico com Catálogo Dinâmico de Agentes**: o agente principal não resolve regras de negócio diretamente, mas gerencia memória de curto prazo, aplica guardrails, instancia uma skill efêmera para a rodada, descobre semanticamente os subagentes especialistas, delega a execução e submete o retorno a um **Modelo de Decisão (Judge)** antes de responder ao cliente[^orchestrator-src].

---

## 1. Diagrama C1 (C4 Nível 1 — Contexto do Sistema)

O diagrama C1 apresenta as pessoas, o sistema central e as fronteiras externas em alto nível[^compose].

```mermaid
flowchart TB
    CLIENT["Cliente<br/>(Usuário Final)<br/>Faz perguntas sobre produtos,<br/>saldo, cartões e seguro de vida"]
    ARCH["Arquiteto / Desenvolvedor<br/>Inspeciona rastreabilidade das rodadas,<br/>scores vetoriais e vereditos do Judge"]

    subgraph SYS["Sistema Agente Orquestrador (PoC Local em Docker)"]
        PLATFORM["Plataforma Agente Orquestrador<br/>Atendimento conversacional agnóstico,<br/>descoberta vetorial, skills efêmeras,<br/>delegação multiagente e validação por Judge"]
    end

    OLLAMA["Motor de IA Local (Ollama)<br/>Geração de texto (chat/judge)<br/>e embeddings vetoriais"]

    CLIENT -- "Envia mensagens e recebe respostas<br/>(HTTP / Interface Web)" --> PLATFORM
    ARCH -- "Acompanha trace no Inspector<br/>e dashboard vetorial" --> PLATFORM
    PLATFORM -- "Inferência LLM e Embeddings<br/>(HTTP JSON local)" --> OLLAMA
```

---

## 2. Diagrama C2 (C4 Nível 2 — Containers e Topologia Docker)

Todos os componentes executam isolados na rede bridge `ao-net` definida em `docker-compose.yml`[^compose].

```mermaid
flowchart LR
    USER["Navegador"] --> WEB["chat-web<br/>Angular 19 + Nginx<br/>:4200"]
    WEB -- "Proxy /api/*" --> ORCH["agente-orquestrador<br/>Node.js 22 + Fastify<br/>:3000"]

    ORCH --> REDIS["redis-cache<br/>Redis 7 Alpine<br/>:6379"]
    ORCH --> QDRANT["qdrant-vectordb<br/>Qdrant Vector DB<br/>:6333"]
    ORCH --> OLLAMA["ollama<br/>LLM + Embeddings<br/>:11435 -> 11434"]

    ORCH -- "A2A HTTP" --> S1["subagent-saldo<br/>Node.js + Fastify :3001"]
    ORCH -- "A2A HTTP" --> S2["subagent-cartoes<br/>Node.js + Fastify :3002"]
    ORCH -- "A2A HTTP" --> S3["subagent-seguro-vida<br/>Node.js + Fastify :3003"]
    ORCH -- "A2A HTTP" --> S4["subagent-informacional<br/>Node.js + Fastify :3004"]

    S1 --> OLLAMA
    S2 --> OLLAMA
    S3 --> OLLAMA
    S4 --> OLLAMA
```

### Resumo dos Containers

| Container | Imagem / Stack | Porta Host | Responsabilidade |
| :--- | :--- | :---: | :--- |
| `ao-chat-web` | Angular 19 + Nginx | `4200` | Chat do cliente + painel lateral **Inspector** exibindo skill ativa, candidatos, hops, veredito e latência[^chat-web-src]. |
| `ao-agente-orquestrador` | Node.js 22 + TS + Fastify | `3000` | Guardrails In/Out, memória Redis, JIT Skill Loader, busca no Qdrant, Scope Gate, delegação e Judge[^orchestrator-src]. |
| `ao-redis-cache` | `redis:7-alpine` | `6379` | Memória de curto prazo por `session_id` com TTL configurável (`SESSION_TTL_SECONDS=1800`)[^compose]. |
| `ao-qdrant-vectordb` | `qdrant/qdrant:latest` | `6333` | Armazenamento vetorial dos `AgentCard`s na coleção `agent_cards`[^compose]. |
| `ao-ollama` / `ao-ollama-init` | `ollama/ollama:latest` | `11435` | Modelos locais (`llama3.2:3b` para chat/fallback, `atla/selene-mini` para decisão/rubrica 1–5 e `nomic-embed-text` para embeddings), baixados automaticamente no boot[^compose]. |
| `ao-subagent-saldo` | Node.js 22 + TS + Fastify | `3001` | Especialista em conta corrente, saldo, extrato e Pix/TED. |
| `ao-subagent-cartoes` | Node.js 22 + TS + Fastify | `3002` | Especialista em cartão de crédito/débito com checagem de posse na carteira. |
| `ao-subagent-seguro-vida` | Node.js 22 + TS + Fastify | `3003` | Especialista em seguro de vida e proteção pessoal/familiar consultiva. |
| `ao-subagent-informacional` | Node.js 22 + TS + Fastify | `3004` | Especialista com base RAG de produtos/serviços, apresentação consultiva e fallback educado quando nenhum dos Top 3 souber responder. |

---

## 3. Diagramas de Sequência

### 3.1 Fluxo Principal — Atendimento com Descoberta, Delegação e Judge

```mermaid
sequenceDiagram
    autonumber
    actor Cliente
    participant Web as chat-web (Angular)
    participant Orch as agente-orquestrador
    participant Redis as redis-cache
    participant Qdrant as qdrant-vectordb
    participant Sub as Subagente Especialista
    participant Ollama as ollama (LLM/Embed)

    Cliente->>Web: Envia mensagem no chat
    Web->>Orch: POST /api/chat { session_id, message }
    Orch->>Orch: checkInputGuardrail(message)<br/>(anti-injection + máscara PII)
    Orch->>Redis: getSession(session_id)
    Redis-->>Orch: SessionState (turnos + entidades)
    Orch->>Orch: instantiateTurnSkill(message)<br/>(carrega skill efêmera da rodada)

    Orch->>Ollama: POST /api/embeddings (pergunta original)
    Ollama-->>Orch: Vetor de embedding
    Orch->>Qdrant: POST /collections/agent_cards/points/search
    Qdrant-->>Orch: Top-K CandidateMatch (com score)

    Orch->>Ollama: checkScopeAgainstCatalog (Scope Gate)
    Ollama-->>Orch: { in_scope: true }

    loop Até MAX_DELEGATION_HOPS (padrão: 2)
        Orch->>Sub: POST /a2a/execute { original_query, resolved_context, entities }
        Sub->>Ollama: Gera resposta de domínio (+ skill consultiva)
        Ollama-->>Sub: Texto de domínio
        Sub-->>Orch: DelegationResponse { status, answer, evidence }
        Orch->>Ollama: evaluateSubagentReturn (Modelo de Decisão / Judge)
        Ollama-->>Orch: DecisionVerdict (APPROVE / REDELEGATE / CLARIFY / ESCALATE / OUT_OF_SCOPE)
    end

    Orch->>Ollama: applyConciergeTone (aplica tom + skill da rodada)
    Ollama-->>Orch: Resposta final ao cliente
    Orch->>Orch: sanitizeOutputGuardrail(reply)<br/>(remove termos internos)
    Orch->>Redis: saveSession(state atualizado com TTL)
    Orch->>Orch: Descarta skill efêmera da rodada
    Orch-->>Web: 200 OK { session_id, reply, trace }
    Web-->>Cliente: Exibe resposta + atualiza painel Inspector
```

### 3.2 Fluxo de Handoff Automático (`product_not_owned` -> Informacional)

Quando o cliente pergunta sobre um produto pessoal que **não possui** na carteira (ex.: *"me fale do meu cartão black"*), o subagente transacional detecta a ausência e dispara handoff automático para o `subagent-informacional` com a `skill-oportunidade-venda`[^orchestrator-src].

```mermaid
sequenceDiagram
    autonumber
    actor Cliente
    participant Orch as agente-orquestrador
    participant Cartoes as subagent-cartoes
    participant Info as subagent-informacional
    participant Judge as Judge (Ollama)

    Cliente->>Orch: "me fale do meu cartão black"
    Orch->>Cartoes: Hop 1 — POST /a2a/execute
    Cartoes->>Cartoes: Verifica carteira do cliente (possui apenas Platinum)
    Cartoes-->>Orch: status: "product_not_owned"<br/>requested_product: "Cartão Black"<br/>fallback_agent: "subagent-informacional"
    Orch->>Orch: Ativa skill-oportunidade-venda<br/>e injeta handoff_reason nas entities
    Orch->>Info: Hop 2 — POST /a2a/execute
    Info-->>Orch: status: "answered" (avisa que não possui + apresenta Cartão Black)
    Orch->>Judge: Avalia resposta vs. pergunta original
    Judge-->>Orch: verdict: "APPROVE_AND_RESPOND"
    Orch-->>Cliente: Resposta consultiva unificada
```

### 3.3 Fluxo Fora de Escopo (`OUT_OF_SCOPE`)

```mermaid
sequenceDiagram
    autonumber
    actor Cliente
    participant Orch as agente-orquestrador
    participant Qdrant as qdrant-vectordb
    participant Gate as Scope Gate (Ollama)

    Cliente->>Orch: "Você sabe se o Palmeiras tem mundial?"
    Orch->>Qdrant: Busca semântica de candidatos
    Qdrant-->>Orch: Candidatos (score baixo ou falso positivo)
    Orch->>Gate: checkScopeAgainstCatalog(original_query, catalog)
    Gate-->>Orch: { in_scope: false, reason: "esportes" }
    Orch-->>Cliente: Final Verdict: OUT_OF_SCOPE<br/>"Desculpe, não sei falar sobre esse assunto... Posso ajudar com: ..."
```

---

## 4. Como o Projeto Funciona (Ciclo de Vida)

### 4.1 Inicialização (Bootstrap)

1. `ollama` sobe e `ollama-init` baixa automaticamente os modelos definidos em `.env` (`CHAT_MODEL`, `JUDGE_MODEL` e `EMBED_MODEL`)[^compose].
2. Os 4 subagentes sobem de forma independente expondo `GET /health`, `GET /.well-known/agent-card.json` e `POST /a2a/execute`.
3. O `agente-orquestrador` chama `syncSubagentsToVectorDb()` no `bootstrap()`:
   - Faz `GET /.well-known/agent-card.json` em cada URL listada em `SUBAGENT_URLS`.
   - Concatena `name`, `domain`, `description`, `when_to_call` e `when_not_to_call`.
   - Gera o embedding no Ollama (`nomic-embed-text`) e faz upsert na coleção `agent_cards` do Qdrant.

### 4.2 Execução de uma Rodada (`POST /api/chat`)

1. **Guardrail de Entrada (`guardrails.ts`):** bloqueia padrões de *prompt injection* e mascara dados sensíveis (CPF e números de cartão) antes de qualquer chamada a LLM.
2. **Memória de Curto Prazo (`memory.ts`):** lê `SessionState` do Redis (`session:<session_id>`), mantendo os últimos turnos, resumo rolante e entidades coletadas.
3. **Instanciação de Skill Efêmera (`skills.ts`):** lê o índice leve `skills/index.json` e carrega o arquivo Markdown da skill correspondente apenas para aquela rodada (`skill-cliente-irritado`, `skill-confirmacao-acao-sensivel`, `skill-oportunidade-venda` ou `skill-desambiguacao`), descartando-a ao finalizar o turno.
4. **Descoberta Semântica + Regra Top 3 (`registry.ts`):** consulta **todos** os subagentes no Qdrant usando **sempre a pergunta original** (evitando *intent drift*), exibe todos no trace/Inspector com `rank` e `selected`, e recorta **no máximo os 3 primeiros** (`MAX_SELECTED_SUBAGENTS=3`) para a fila de delegação.
5. **Scope Gate (`judge.ts`):** valida `MIN_CANDIDATE_SCORE` e executa `checkScopeAgainstCatalog` para barrar assuntos sem especialista antes de gastar chamadas em subagentes.
6. **Delegação + Decision Engine em Cascata (`decision-engine.ts` e `judge.ts`):** envia `DelegationRequest` aos candidatos do Top 3; trata `product_not_owned` (handoff automático para `subagent-informacional`) e avalia o retorno com **`atla/selene-mini`** (rubrica `1–5` + confiança). Se `confidence >= DECISION_CONFIDENCE_THRESHOLD` (`0.80`), decide direto; abaixo do corte ou em timeout, escala em cascata para `JUDGE_MODEL` (`escalated: true`). Caso nenhum dos Top 3 saiba responder, aciona automaticamente o **`subagent-informacional`** em modo fallback para responder via **RAG** ou recusar educadamente (`OUT_OF_SCOPE`).
7. **Tom de Atendimento + Guardrail de Saída:** `applyConciergeTone` formata a resposta com a skill da rodada e `sanitizeOutputGuardrail` impede vazamento de nomes internos de subagentes ou detalhes técnicos.

---

## 5. Principais Classes, Interfaces e Módulos

O backend adota módulos TypeScript coesos (estilo funcional com contratos tipados em `@agente-orquestrador/shared-contracts`) e o frontend utiliza Angular Standalone Components (`AppComponent`)[^contracts][^chat-web-src].

```mermaid
classDiagram
    class AppComponent {
        +string sessionId
        +string draftMessage
        +boolean sending
        +ChatMessage[] messages
        +ChatTrace selectedTrace
        +sendMessage()
        +selectTrace(trace)
        +resetSession()
    }

    class GuardrailsModule {
        +checkInputGuardrail(message)
        +sanitizeOutputGuardrail(reply)
    }

    class MemoryModule {
        +Redis redis
        +getSession(sessionId) SessionState
        +saveSession(state) void
        +clearSession(sessionId) void
    }

    class SkillsModule {
        +loadSkillById(id, reason) InstantiatedSkill
        +instantiateTurnSkill(message) InstantiatedSkill
    }

    class RegistryModule {
        +syncSubagentsToVectorDb() AgentCard[]
        +listRegisteredAgents() AgentCard[]
        +searchCandidateAgents(query, topK) CandidateMatch[]
    }

    class JudgeModule {
        +checkScopeAgainstCatalog(params) ScopeResult
        +evaluateSubagentReturn(params) DecisionVerdict
    }

    class AgentCard {
        +string agent_id
        +string name
        +string domain
        +string endpoint
        +string[] when_to_call
        +string[] when_not_to_call
        +number timeout_ms
        +string risk_level
    }

    class DelegationRequest {
        +string correlation_id
        +string session_id
        +string original_query
        +string resolved_context
        +Record entities
        +number timeout_ms
    }

    class DelegationResponse {
        +string agent_id
        +string status
        +string answer
        +string[] evidence
        +boolean requires_confirmation
        +string requested_product
        +string fallback_agent
    }

    class DecisionVerdict {
        +JudgeVerdictAction verdict
        +number score
        +string reason
        +string[] missing_info
        +string next_candidate
    }

    class SessionState {
        +string session_id
        +TurnRecord[] recent_turns
        +string rolling_summary
        +Record entities
        +string active_subagent
    }

    AppComponent --> GuardrailsModule : POST /api/chat
    GuardrailsModule --> MemoryModule
    MemoryModule --> SessionState
    RegistryModule --> AgentCard
    JudgeModule --> DecisionVerdict
    RegistryModule --> DelegationRequest
    DelegationRequest --> DelegationResponse
```

### Mapa de Módulos e Responsabilidades

| Arquivo | Principais Símbolos | Papel |
| :--- | :--- | :--- |
| `packages/shared-contracts/src/index.ts` | `AgentCard`, `DelegationRequest`, `DelegationResponse`, `DecisionVerdict`, `SessionState`, `ChatTrace`, `ChatResponse` | Contratos de dados compartilhados entre orquestrador, subagentes e UI[^contracts]. |
| `services/agente-orquestrador/src/index.ts` | `bootstrap()`, `applyConciergeTone()`, `buildOutOfScopeReply()`, rotas `/api/chat`, `/api/agents`, `/api/session/:id`, `/health` | Fluxo principal de orquestração, loop de delegação e montagem do `ChatTrace`[^orchestrator-src]. |
| `services/agente-orquestrador/src/guardrails.ts` | `checkInputGuardrail()`, `sanitizeOutputGuardrail()` | Proteção contra *prompt injection*, mascaramento de PII e sanitização da saída. |
| `services/agente-orquestrador/src/memory.ts` | `redis`, `getSession()`, `saveSession()`, `clearSession()` | Persistência da memória de curto prazo no Redis com TTL. |
| `services/agente-orquestrador/src/skills.ts` | `instantiateTurnSkill()`, `loadSkillById()`, `InstantiatedSkill` | Carregamento *just-in-time* (JIT) de skills efêmeras por turno a partir de `skills/index.json`. |
| `services/agente-orquestrador/src/registry.ts` | `syncSubagentsToVectorDb()`, `listRegisteredAgents()`, `searchCandidateAgents()` | Sincronização de `AgentCard`s e busca semântica no Qdrant via embeddings do Ollama. |
| `services/agente-orquestrador/src/judge.ts` | `checkScopeAgainstCatalog()`, `evaluateSubagentReturn()` | Gate de escopo e avaliação estruturada (Judge) do retorno dos subagentes. |
| `apps/chat-web/src/app/app.component.ts` | `AppComponent`, `ChatTrace`, `ChatMessage` | Interface web de chat e painel **Inspector** em tempo real[^chat-web-src]. |

---

## 6. Estrutura de Diretórios e Dependências

### 6.1 Árvore do Projeto

```text
agente-orquestrador/
├── docker-compose.yml                # Orquestração dos 9 containers e rede ao-net
├── .env.example                      # Variáveis de ambiente padrão
├── README.md                         # Visão geral e comandos rápidos
├── docs/                             # Documentação técnica (OKF v0.3)
│   ├── index.md
│   ├── arquitetura.md
│   ├── guia-novos-subagentes.md
│   └── log.md
├── openspec/                         # Especificações, designs e tasks de cada evolução
│   ├── config.yaml
│   └── changes/
│       ├── poc-agente-orquestrador/
│       ├── fluxo-fora-de-escopo/
│       └── oportunidade-venda-e-informacional/
├── packages/
│   └── shared-contracts/             # Contratos TypeScript compartilhados
├── services/
│   ├── agente-orquestrador/          # Serviço central + pasta skills/
│   ├── subagent-saldo/               # Especialista em Conta Corrente / Saldo
│   ├── subagent-cartoes/             # Especialista em Cartões (Crédito/Débito)
│   ├── subagent-seguro-vida/         # Especialista em Seguro de Vida
│   └── subagent-informacional/       # Especialista Informacional de Produtos
└── apps/
    └── chat-web/                     # Frontend Angular 19 + Nginx reverse proxy
```

### 6.2 Matriz de Dependências

| Módulo | Runtime (`dependencies`) | Desenvolvimento (`devDependencies`) | Ambiente / Imagem Base |
| :--- | :--- | :--- | :--- |
| `agente-orquestrador` | `fastify ^5.2.0`, `@fastify/cors ^10.0.1`, `ioredis ^5.4.2` | `typescript ^5.7.2`, `@types/node ^22.10.0` | `node:22-alpine` |
| `subagent-saldo` | `fastify ^5.2.0` | `typescript ^5.7.2`, `@types/node ^22.10.0` | `node:22-alpine` |
| `subagent-cartoes` | `fastify ^5.2.0` | `typescript ^5.7.2`, `@types/node ^22.10.0` | `node:22-alpine` |
| `subagent-seguro-vida` | `fastify ^5.2.0` | `typescript ^5.7.2`, `@types/node ^22.10.0` | `node:22-alpine` |
| `subagent-informacional` | `fastify ^5.2.0` | `typescript ^5.7.2`, `@types/node ^22.10.0` | `node:22-alpine` |
| `chat-web` | `@angular/core ^19.1.0`, `@angular/common`, `@angular/forms`, `@angular/platform-browser`, `rxjs ~7.8.0`, `zone.js ~0.15.0` | `@angular/cli ^19.1.0`, `@angular-devkit/build-angular ^19.1.0`, `typescript ~5.7.2` | Build `node:22-alpine` -> Runtime `nginx:alpine` |
| `shared-contracts` | Sem dependências externas (tipos puros TS) | — | Compilado junto aos serviços |
| Infraestrutura | `ollama/ollama:latest`, `redis:7-alpine`, `qdrant/qdrant:latest`, `curlimages/curl:8.10.1` | — | Docker Compose (`ao-net`) |

### 6.3 Variáveis de Ambiente Principais

| Variável | Padrão | Descrição |
| :--- | :--- | :--- |
| `OLLAMA_HOST_PORT` | `11435` | Porta exposta no host para o Ollama (internamente usa `11434`). |
| `CHAT_MODEL` | `llama3.2:3b` | Modelo usado pelo concierge e pelos subagentes. |
| `JUDGE_MODEL` | `llama3.2:3b` | Modelo usado pelo Scope Gate e pelo Judge. |
| `EMBED_MODEL` | `nomic-embed-text` | Modelo usado para gerar embeddings dos Agent Cards e das perguntas. |
| `SESSION_TTL_SECONDS` | `1800` | Tempo de vida da memória de curto prazo no Redis (30 minutos). |
| `SUBAGENT_TIMEOUT_MS` | `25000` | Timeout máximo de espera por resposta de um subagente. |
| `MAX_DELEGATION_HOPS` | `2` | Limite de saltos de delegação por rodada para proteger latência. |
| `MIN_CANDIDATE_SCORE` | `0.55` | Corte mínimo de similaridade vetorial no Qdrant. |
| `MAX_SELECTED_SUBAGENTS` | `3` | Limite máximo de subagentes selecionados para delegação (mantendo todos visíveis no trace). |
| `DECISION_MODEL` | `atla/selene-mini` | Modelo especializado de avaliação (SLMJ) com rubrica 1–5. |
| `DECISION_CONFIDENCE_THRESHOLD` | `0.80` | Limiar mínimo de confiança para aceitar decisão direta sem escalar na cascata. |
| `DECISION_CASCADE_ENABLED` | `true` | Habilita escalação automática para `JUDGE_MODEL` em baixa confiança ou timeout. |
| `DECISION_TIMEOUT_MS` | `45000` | Timeout do Decision Engine primário antes de acionar o fallback da cascata. |
| `SUBAGENT_URLS` | Lista das 4 URLs internas | Endpoints dos subagentes descobertos no boot do orquestrador. |

---

## Próxima Leitura

Para adicionar novos especialistas ou novas skills efêmeras, siga o [Guia de Criação de Novos Subagentes](guia-novos-subagentes.md).

[^compose]: Definido em `docker-compose.yml`.
[^contracts]: Definido em `packages/shared-contracts/src/index.ts`.
[^orchestrator-src]: Implementado em `services/agente-orquestrador/src/index.ts` e módulos auxiliares.
[^chat-web-src]: Implementado em `apps/chat-web/src/app/app.component.ts`.
