## ADDED Requirements

### Requirement: Decision Engine baseado em Atla Selene Mini com cascata de confiança
O `agente-orquestrador` MUST avaliar o retorno dos subagentes utilizando o `DECISION_MODEL` (`atla/selene-mini`) com rubrica estruturada de 1 a 5 e veredito tipado, aplicando escalação em cascata para `JUDGE_MODEL` sempre que a confiança ficar abaixo de `DECISION_CONFIDENCE_THRESHOLD` ou houver falha no decisor primário.

#### Scenario: Alta confiança no Atla Selene Mini (caminho rápido)
- **WHEN** um subagente responde adequadamente à pergunta original e o `atla/selene-mini` retorna nota alta (`5/5`) com veredito `APPROVE_AND_RESPOND`
- **THEN** o `DecisionVerdict` é aceito diretamente com `decision_model: "atla/selene-mini"`, `rubric_score: 5`, `confidence >= 0.80` e `escalated: false`.

#### Scenario: Baixa confiança ou indisponibilidade dispara cascata
- **WHEN** o `atla/selene-mini` retorna nota ambígua com confiança abaixo de `DECISION_CONFIDENCE_THRESHOLD` ou excede o timeout
- **THEN** o Decision Engine escala automaticamente a avaliação para `JUDGE_MODEL` e registra `escalated: true` no `DecisionVerdict`.

#### Scenario: Preservação de fluxos determinísticos existentes
- **WHEN** um subagente retorna `status: "product_not_owned"` ou o `Scope Gate` identifica assunto fora de escopo
- **THEN** os fluxos de handoff para `subagent-informacional` e de bloqueio `OUT_OF_SCOPE` continuam funcionando sem regressão.
