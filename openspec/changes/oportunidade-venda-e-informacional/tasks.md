# Tasks: Oportunidade de Venda e Subagente Informacional

- [x] 1.1 Atualizar `packages/shared-contracts/src/index.ts` com `product_not_owned` e `requested_product`.
- [x] 1.2 Criar `services/subagent-informacional` (`Dockerfile`, `agent-card.json`, catálogo de produtos e skill de oportunidade de venda) e registrá-lo no `docker-compose.yml`.
- [x] 1.3 Adicionar `skill-oportunidade-venda` em `services/agente-orquestrador/skills/` e nos prompts/lógicas de todos os subagentes (`saldo`, `cartoes`, `seguro-vida`, `informacional`).
- [x] 1.4 Implementar verificação de posse (`product_not_owned` para Cartão Black) no `subagent-cartoes` e detecção de dor de segurança/violência no `subagent-seguro-vida`.
- [x] 1.5 Atualizar `scope-gate`, `judge.ts` e `index.ts` no `agente-orquestrador` para oportunidades de venda e handoff automático `product_not_owned -> subagent-informacional`.
- [x] 1.6 Rebuildar containers e testar ao vivo os 3 cenários (rua violenta -> Seguro de Vida, "meu cartão black" -> Cartões -> Informacional, e "Palmeiras tem mundial?" -> `OUT_OF_SCOPE`).
