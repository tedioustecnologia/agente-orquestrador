## Why

Atualmente o Agente Orquestrador utiliza o mesmo modelo genérico (`llama3.2:3b`) tanto para conversação quanto para julgamento de respostas (`JUDGE_MODEL`). Modelos generativos genéricos apresentam maior variância de formato, viés de verbosidade e não fornecem uma arquitetura explícita de decisão em cascata inspirada em modelos de decisão *System 1* (primitivas `Noul`, `Choice` e `Score` com confiança e escalação seletiva). Adotar um modelo especializado em avaliação local — **Atla Selene Mini (`atla/selene-mini`)** rodando no Ollama — com cascata de confiança eleva a precisão do Judge mantendo 100% de privacidade local no Docker.

## What Changes

- **Infraestrutura Ollama (`docker-compose.yml`, `.env`, `.env.example`):** adicionar `DECISION_MODEL=atla/selene-mini`, `DECISION_CONFIDENCE_THRESHOLD=0.80` e `DECISION_CASCADE_ENABLED=true`, com download automático no `ollama-init`.
- **Decision Engine estilo Jev (`services/agente-orquestrador/src/decision-engine.ts` e `judge.ts`):**
  - Implementar as primitivas tipadas `Noul` (verificação binária de escopo) e `Choice + Score` (rubrica 1–5 nativa do `atla/selene-mini` combinada a veredito estruturado).
  - Implementar **arquitetura em cascata ("Accept When Confident, Escalate When Unsure")**: quando a confiança do `atla/selene-mini` atingir o limiar (`>= DECISION_CONFIDENCE_THRESHOLD`), o veredito é aceito imediatamente; abaixo do limiar (ou em caso de falha/timeout), o sistema escala para o `JUDGE_MODEL` de fallback e sinaliza `escalated: true` no trace.
- **Contratos e Inspector (`packages/shared-contracts`, `services/agente-orquestrador`, `apps/chat-web`):** estender `DecisionVerdict` com metadados opcionais (`decision_model`, `confidence`, `escalated`, `rubric_score`) e exibir esses indicadores no painel **Inspector** em Angular.

## Capabilities

### New Capabilities
- *(nenhuma nova capability de topo; evolução das capabilities existentes)*

### Modified Capabilities
- `infra-docker-ollama`: suporte e pull automático de `DECISION_MODEL` (`atla/selene-mini`) no `ollama-init` e passagem de variáveis de cascata ao orquestrador.
- `agente-orquestrador`: substituição do julgamento simples por Decision Engine com `atla/selene-mini` em rubrica 1–5 + veredito estruturado e cascata de confiança com escalação automática.
- `chat-angular-inspector`: exibição no painel Inspector do modelo decisor usado, nota da rubrica, confiança e flag de escalação em cascata por hop.

## Impact

- `docker-compose.yml`, `.env`, `.env.example`
- `packages/shared-contracts/src/index.ts`
- `services/agente-orquestrador/src/decision-engine.ts` (novo)
- `services/agente-orquestrador/src/judge.ts`
- `services/agente-orquestrador/src/index.ts`
- `apps/chat-web/src/app/app.component.ts`
