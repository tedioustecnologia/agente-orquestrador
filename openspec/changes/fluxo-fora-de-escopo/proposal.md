# Proposta: Fluxo Explícito de Fora de Escopo (OUT_OF_SCOPE)

## Por quê
Quando o cliente faz uma pergunta totalmente fora dos domínios atendidos pelos subagentes (ex.: *"você poderia me dizer se o Palmeiras tem mundial?"*), o Agente Orquestrador precisa reconhecer que nenhum subagente atende àquele assunto e informar educadamente que não sabe falar sobre o tema, listando os assuntos disponíveis.

## O que muda
- Adiciona `MIN_CANDIDATE_SCORE` e validação de escopo no `agente-orquestrador` antes e depois da delegação.
- Introduz o veredito `OUT_OF_SCOPE` no Modelo de Decisão (Judge) e no `trace` do Inspector.
- Endurece a verificação `isOutOfScope` nos 3 subagentes (`subagent-saldo`, `subagent-cartoes`, `subagent-seguro-vida`) como defesa em profundidade.
