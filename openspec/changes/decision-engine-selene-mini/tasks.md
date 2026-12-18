## 1. Infraestrutura Docker e Variáveis de Ambiente
- [x] 1.1 Adicionar `DECISION_MODEL=atla/selene-mini`, `DECISION_CONFIDENCE_THRESHOLD=0.80`, `DECISION_CASCADE_ENABLED=true` e `DECISION_TIMEOUT_MS=45000` em `.env`, `.env.example` e `docker-compose.yml`.
- [x] 1.2 Atualizar o script de `ollama-init` no `docker-compose.yml` para baixar `DECISION_MODEL` automaticamente.

## 2. Contratos e Decision Engine no Agente Orquestrador
- [x] 2.1 Estender `DecisionVerdict` em `packages/shared-contracts/src/index.ts` e `services/agente-orquestrador/src/judge.ts` com `decision_model`, `rubric_score`, `confidence` e `escalated`.
- [x] 2.2 Criar `services/agente-orquestrador/src/decision-engine.ts` implementando avaliação com `atla/selene-mini` (template nativo `**Reasoning:**` / `**Verdict:**` / `**Result:** 1-5`) e lógica de confiança/cascata.
- [x] 2.3 Integrar `decision-engine.ts` em `judge.ts` mantendo os atalhos determinísticos (`product_not_owned`, `out_of_scope`, `error`) e escalação para `JUDGE_MODEL` quando `confidence < threshold`.

## 3. Frontend Angular Inspector
- [x] 3.1 Atualizar `ChatTrace` e o template do painel **Inspector** em `apps/chat-web/src/app/app.component.ts` para exibir modelo decisor, rubrica (`X/5`), confiança e badge de cascata.

## 4. Build, Download do Modelo e Validação Ao Vivo
- [x] 4.1 Baixar `atla/selene-mini` no container `ao-ollama` e rebuildar `agente-orquestrador` e `chat-web`.
- [x] 4.2 Validar via `POST /api/chat` os 3 cenários (consulta saldo, `product_not_owned` -> informacional e pergunta fora de escopo) confirmando `decision_model: "atla/selene-mini"` no trace.
