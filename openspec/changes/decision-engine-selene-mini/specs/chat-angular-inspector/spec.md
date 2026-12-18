## ADDED Requirements

### Requirement: Exibição dos metadados do Decision Engine no Inspector
O painel **Inspector** em `apps/chat-web` MUST exibir, para cada hop de delegação, o modelo decisor utilizado (`decision_model`), a nota da rubrica (`rubric_score/5`), a confiança e um indicador visual caso tenha ocorrido escalação em cascata (`escalated`).

#### Scenario: Inspeção de uma rodada avaliada pelo Atla Selene Mini
- **WHEN** o usuário visualiza o trace de uma mensagem no painel Inspector
- **THEN** o card do hop mostra `atla/selene-mini`, a nota da rubrica, a confiança e o status de cascata (`direto` ou `escalado`).
