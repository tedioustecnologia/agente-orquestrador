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
- **Base vetorial + Regra Top 3** para descoberta dinâmica via `AgentCard` (`qdrant-vectordb`): exibe todos os candidatos encontrados e limita a delegação aos 3 primeiros (`MAX_SELECTED_SUBAGENTS=3`)
- **Guardrails** de entrada (anti-prompt injection + mascaramento PII) e saída
- **Skills efêmeras por rodada** (instanciadas sob demanda e descartadas ao fim do turno)
- **Decision Engine em cascata (`atla/selene-mini` -> `JUDGE_MODEL`)** via **Ollama local**, com rubrica `1–5`, confiança calibrada e escalação automática
- **4 Subagentes especialistas isolados:** `subagent-saldo`, `subagent-cartoes`, `subagent-seguro-vida` e `subagent-informacional` (com base **RAG**, handoff automático `product_not_owned`, oportunidade de venda e fallback educado quando nenhum dos Top 3 souber responder)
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
