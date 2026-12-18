# Spec: Infraestrutura Docker e Ollama Local

## ADDED Requirements

### Requirement: Serviços containerizados separados
O ambiente Docker Compose SHALL executar separadamente `chat-web`, `agente-orquestrador`, `redis-cache`, `qdrant-vectordb`, `ollama`, `ollama-init`, `subagent-saldo`, `subagent-cartoes` e `subagent-seguro-vida` em uma rede interna dedicada.

#### Scenario: Subida completa da PoC
- **WHEN** o desenvolvedor executa `docker compose up --build`
- **THEN** todos os serviços sobem com healthchecks válidos e o `ollama-init` garante o download dos modelos configurados em `.env` (`CHAT_MODEL` e `EMBED_MODEL`).
