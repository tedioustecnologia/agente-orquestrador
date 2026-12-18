## ADDED Requirements

### Requirement: Download automático do modelo de decisão Atla Selene Mini
O serviço `ollama-init` MUST baixar automaticamente o modelo configurado em `DECISION_MODEL` (padrão `atla/selene-mini`) quando diferente de `CHAT_MODEL` e `JUDGE_MODEL`, e o `agente-orquestrador` MUST receber as variáveis `DECISION_MODEL`, `DECISION_CONFIDENCE_THRESHOLD`, `DECISION_CASCADE_ENABLED` e `DECISION_TIMEOUT_MS`.

#### Scenario: Subida da stack com DECISION_MODEL padrão
- **WHEN** a stack é iniciada com `docker compose up`
- **THEN** o `ollama-init` baixa `atla/selene-mini` no volume persistente do Ollama antes da inicialização do `agente-orquestrador`.
