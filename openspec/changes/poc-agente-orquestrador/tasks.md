# Tasks: PoC Agente Orquestrador

## 1. Estrutura Base e Infraestrutura Docker
- [x] 1.1 Criar `.env.example`, `.gitignore`, `README.md` e `docker-compose.yml` com os serviços separados (`chat-web`, `agente-orquestrador`, `redis-cache`, `qdrant-vectordb`, `ollama`, `ollama-init`, `subagent-saldo`, `subagent-cartoes`, `subagent-seguro-vida`).
- [x] 1.2 Criar contratos TypeScript compartilhados em `packages/shared-contracts` (`AgentCard`, `DelegationRequest`, `DelegationResponse`, `DecisionVerdict`, `ChatTrace`).

## 2. Subagentes Especialistas (Node.js + TypeScript)
- [x] 2.1 Implementar `services/subagent-saldo` (Dockerfile, `agent-card.json`, dados mockados, integração Ollama e endpoints `/health`, `/.well-known/agent-card.json`, `/a2a/execute`).
- [x] 2.2 Implementar `services/subagent-cartoes` (crédito e débito: limite, fatura, contestação e bloqueio com sinalização de confirmação).
- [x] 2.3 Implementar `services/subagent-seguro-vida` (apólice, coberturas, beneficiários e sinistro).

## 3. Agente Orquestrador (Node.js + TypeScript)
- [x] 3.1 Implementar catálogo de Skills efêmeras (`skills/index.json` e arquivos `.md`: `skill-desambiguacao.md`, `skill-cliente-irritado.md`, `skill-confirmacao-acao-sensivel.md`) e o `JIT Skill Loader`.
- [x] 3.2 Implementar `Guardrails` (entrada: prompt injection + mascaramento PII; saída: saneamento de internos).
- [x] 3.3 Implementar `Short-Term Memory` em Redis (`session_id`, últimos turnos, resumo rolante, entidades e TTL).
- [x] 3.4 Implementar `Agent Registry` com indexação e busca vetorial dos Agent Cards no Qdrant usando embeddings do Ollama.
- [x] 3.5 Implementar `Decision Model (Judge)` via Ollama com veredito estruturado (`APPROVE_AND_RESPOND`, `REDELEGATE`, `CLARIFY_WITH_USER`, `ESCALATE_OR_REDIRECT`) e loop de redelegação (`max_hops = 2`).
- [x] 3.6 Expor API HTTP (`POST /api/chat`, `GET /api/agents`, `DELETE /api/session/:id`, `GET /health`) e `Dockerfile`.

## 4. Frontend Chat em Angular
- [x] 4.1 Estruturar projeto Angular standalone em `apps/chat-web` com interface de chat, gestão de `session_id`, botões de exemplos rápidos e painel lateral **Inspector** exibindo o `trace` da rodada.
- [x] 4.2 Configurar `Dockerfile` multi-stage (build Angular + Nginx com proxy `/api/` -> `agente-orquestrador:3000`).

## 5. Validação e Qualidade
- [x] 5.1 Validar especificações com `openspec validate poc-agente-orquestrador` e `docker compose config`.
- [x] 5.2 Subir a stack com `docker compose up --build` e executar os testes ponta a ponta no chat Angular.
- [x] 5.3 Verificar ausência total de nomes proibidos no repositório.
