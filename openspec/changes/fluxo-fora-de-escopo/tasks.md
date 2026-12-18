# Tasks: Fluxo Fora de Escopo (OUT_OF_SCOPE)

- [x] 1.1 Adicionar `OUT_OF_SCOPE` aos contratos compartilhados (`packages/shared-contracts/src/index.ts`) e ao Judge (`services/agente-orquestrador/src/judge.ts`).
- [x] 1.2 Implementar Gate de Escopo (`MIN_CANDIDATE_SCORE` + verificação de aderência aos domínios registrados) em `services/agente-orquestrador/src/index.ts` e expor `MIN_CANDIDATE_SCORE` no `docker-compose.yml` e `.env`.
- [x] 1.3 Endurecer `isOutOfScope` nos 3 subagentes (`subagent-saldo`, `subagent-cartoes`, `subagent-seguro-vida`) com validação positiva de domínio.
- [x] 1.4 Rebuildar os containers alterados (`docker compose up -d --build`) e validar ao vivo com a pergunta fora de escopo ("Palmeiras tem mundial?") e uma pergunta válida de domínio.
