# Agente Orquestrador — PoC Multiagente em Docker

PoC containerizada demonstrando um **Agente Orquestrador** de atendimento agnóstico em Node.js/TypeScript com descoberta vetorial, skills efêmeras por rodada, validação por Modelo de Decisão (Judge) e 4 subagentes especialistas isolados.

## Visão Rápida (Diagrama C1 — Contexto)

```mermaid
flowchart LR
    CLIENT["Cliente"] --> PLATFORM["Plataforma Agente Orquestrador<br/>(Chat Angular + Orquestrador + 4 Subagentes + Redis + Qdrant)"]
    PLATFORM --> OLLAMA["Ollama Local<br/>(LLM + Embeddings)"]
```

## Principais Capacidades

- **Memória de curto prazo** isolada por sessão (`redis-cache`, TTL 30 min)
- **Base vetorial** para descoberta dinâmica de subagentes via `AgentCard` (`qdrant-vectordb`)
- **Guardrails** de entrada (anti-prompt injection + mascaramento PII) e saída
- **Skills efêmeras por rodada** (instanciadas sob demanda e descartadas ao fim do turno)
- **Scope Gate + Modelo de Decisão (Judge)** via **Ollama local**, com tratamento de perguntas fora de escopo (`OUT_OF_SCOPE`) e redelegação controlada (`max_hops = 2`)
- **4 Subagentes especialistas isolados:** `subagent-saldo`, `subagent-cartoes`, `subagent-seguro-vida` e `subagent-informacional` (incluindo handoff automático `product_not_owned` e abordagem consultiva de oportunidade de venda)
- **Frontend Angular 19** (`chat-web`) com painel **Inspector** em tempo real

## Documentação Técnica

- **[Índice da Documentação](docs/index.md)**
- **[Arquitetura, Diagramas (C1, C2, Sequência, Classes) e Dependências](docs/arquitetura.md)**
- **[Guia Prático: Como Criar e Registrar Novos Subagentes](docs/guia-novos-subagentes.md)**
- **[Especificações OpenSpec](openspec/changes/)**

## Como Executar

```bash
cp .env.example .env
docker compose up --build
```

- **Chat Angular + Inspector:** `http://localhost:4200`
- **API Agente Orquestrador:** `http://localhost:3000/health`
- **Catálogo de Agentes Registrados:** `http://localhost:3000/api/agents`
- **Dashboard Qdrant:** `http://localhost:6333/dashboard`
