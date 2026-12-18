# Spec: Subagentes Especialistas

## ADDED Requirements

### Requirement: Contrato uniforme de descoberta e execução
Cada subagente (`subagent-saldo`, `subagent-cartoes`, `subagent-seguro-vida`) SHALL expor `GET /health`, `GET /.well-known/agent-card.json` (com `when_to_call` e `when_not_to_call`) e `POST /a2a/execute`.

#### Scenario: Registro no catálogo vetorial
- **WHEN** o `agente-orquestrador` consulta `GET /.well-known/agent-card.json` de um subagente
- **THEN** recebe o contrato JSON completo com domínio, capacidades, exclusões e nível de risco.

### Requirement: Especialização isolada por domínio
- `subagent-saldo` SHALL responder consultas de saldo, extrato e lançamentos futuros com dados simulados.
- `subagent-cartoes` SHALL responder consultas de cartão de crédito/débito (limite, fatura, contestação e bloqueio exigindo confirmação).
- `subagent-seguro-vida` SHALL responder consultas de apólice, coberturas, beneficiários e sinistro de seguro de vida.

#### Scenario: Solicitação fora do domínio do subagente
- **WHEN** um subagente recebe uma pergunta fora da sua especialidade
- **THEN** ele retorna `status: "out_of_scope"` para que o Modelo de Decisão possa redelegar corretamente.
