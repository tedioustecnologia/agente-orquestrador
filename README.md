# Agente Orquestrador — PoC Multiagente em Docker

PoC containerizada demonstrando um **Agente Orquestrador** de atendimento agnóstico em Node.js/TypeScript com:
- **Memória de curto prazo** isolada por sessão (`redis-cache`)
- **Base vetorial** para descoberta dinâmica de subagentes via Agent Cards (`qdrant-vectordb`)
- **Guardrails** de entrada (prompt injection + mascaramento PII) e saída
- **Skills efêmeras por rodada** (instanciadas sob demanda e descartadas ao fim do turno)
- **Modelo de Decisão (Judge)** via **Ollama local** validando o retorno do subagente contra a pergunta original
- **3 Subagentes especialistas** isolados (`subagent-saldo`, `subagent-cartoes`, `subagent-seguro-vida`)
- **Frontend Angular** (`chat-web`) com painel **Inspector** da rodada

## Governança OpenSpec
Todas as especificações, decisões de design e tasks estão versionadas em `openspec/changes/poc-agente-orquestrador/`.

## Como executar
```bash
cp .env.example .env
docker compose up --build
```
- **Chat Angular + Inspector:** `http://localhost:4200`
- **API Agente Orquestrador:** `http://localhost:3000/health`
- **Dashboard Qdrant:** `http://localhost:6333/dashboard`
