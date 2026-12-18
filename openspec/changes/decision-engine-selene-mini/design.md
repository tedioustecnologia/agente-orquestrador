## Context

O `agente-orquestrador` já possui `checkScopeAgainstCatalog` (Scope Gate) e `evaluateSubagentReturn` (Judge) em `services/agente-orquestrador/src/judge.ts`. Em cenários corporativos, separar o modelo conversacional do modelo avaliador (SLMJ — *Small Language Model-as-a-Judge*) reduz vieses e melhora aderência a rubricas. O `atla/selene-mini` (Llama-3.1-8B pós-treinado via SFT/DPO para avaliação) está disponível oficialmente no Ollama e responde de forma consistente a templates com `**Reasoning:**` e `**Result:** <1-5>`.

## Goals / Non-Goals

**Goals:**
- Executar `atla/selene-mini` 100% localmente dentro do container `ao-ollama`.
- Estruturar o Decision Engine com primitivas claras (`evaluateWithSeleneRubric` para `Choice + Score` 1–5 e cascata de confiança).
- Preservar integralmente os fluxos determinísticos já validados (`product_not_owned` -> `subagent-informacional`, `out_of_scope` -> `OUT_OF_SCOPE`, `skill-oportunidade-venda`).
- Expor no `ChatTrace` e no painel **Inspector** qual modelo decidiu (`atla/selene-mini` ou fallback), a nota 1–5, a confiança e se houve escalação em cascata.

**Non-Goals:**
- Substituir o `CHAT_MODEL` dos subagentes (permanecem usando `llama3.2:3b` para manter latência controlada em CPU).
- Integrar APIs externas pagas nesta change.

## Decisions

1. **Template nativo do Atla Selene Mini para avaliação (`Choice + Score`):**
   - O `atla/selene-mini` foi treinado com rubricas explícitas no formato `**Reasoning:** ...` e `**Result:** <1-5>` (ou veredito).
   - O prompt do Decision Engine solicita explicitamente `**Reasoning:**`, `**Verdict:** <APPROVE_AND_RESPOND|REDELEGATE|CLARIFY_WITH_USER|ESCALATE_OR_REDIRECT|OUT_OF_SCOPE>` e `**Result:** <1-5>`.
   - A nota `1–5` é normalizada para `score` (`0.0–1.0`) e mapeada para uma confiança calibrada: extremos claros (`5` para aprovação clara, `1` para rejeição/fora de escopo clara) produzem alta confiança (`>= 0.85`); notas intermediárias (`2`, `3`, `4` com contradição entre veredito e nota) reduzem a confiança abaixo de `DECISION_CONFIDENCE_THRESHOLD` (`0.80`), disparando a cascata.
2. **Arquitetura em Cascata (`DECISION_CASCADE_ENABLED`):**
   - Caminho rápido: `atla/selene-mini` decide e, se `confidence >= DECISION_CONFIDENCE_THRESHOLD`, o veredito é aceito sem custo extra.
   - Caminho de escalação: se `confidence < DECISION_CONFIDENCE_THRESHOLD` (ou erro/timeout no `atla/selene-mini`), o motor escala para o `JUDGE_MODEL` (JSON estrito) e registra `escalated: true` no `DecisionVerdict`.
3. **Timeout adaptado para modelo 8B em CPU:**
   - Como `atla/selene-mini` é um modelo 8B rodando em Ollama local (possivelmente em CPU), o timeout do Decision Engine será configurável via `DECISION_TIMEOUT_MS` (padrão `45000` ms) com `num_predict` limitado (`180` tokens) e `temperature: 0` para manter respostas determinísticas e rápidas.

## Risks / Trade-offs

- **Download inicial (~4.9 GB):** `ollama-init` levará alguns minutos na primeira subida para baixar `atla/selene-mini`; os volumes persistentes `ollama_data` evitam novos downloads.
- **Latência em CPU sem GPU:** um modelo 8B em CPU é mais lento que 3B; por isso limitamos `num_predict: 180`, `temperature: 0`, mantemos o `Scope Gate` rápido e deixamos `DECISION_MODEL` configurável no `.env`.
