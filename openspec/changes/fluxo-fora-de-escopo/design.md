# Design Técnico: Fluxo Fora de Escopo (Defesa em 2 Camadas)

1. **Camada 1 — Gate de Escopo no Agente Orquestrador:**
   - Filtra candidatos do Qdrant pelo score mínimo (`MIN_CANDIDATE_SCORE`, padrão `0.55`).
   - Executa uma verificação rápida de aderência de escopo (comparando a pergunta original + resumo com a lista de domínios registrados no catálogo) via Ollama (`format: json`) antes de delegar. Se `in_scope === false` ou nenhum candidato atingir o corte, retorna imediatamente `final_verdict: "OUT_OF_SCOPE"` com mensagem clara ao cliente.
2. **Camada 2 — Defesa em Profundidade nos Subagentes e Judge:**
   - Cada subagente valida positivamente se a pergunta (ou o contexto da sessão) pertence ao seu domínio; caso contrário devolve `status: "out_of_scope"`.
   - Se todos os candidatos testados retornarem `out_of_scope`, o Judge emite `OUT_OF_SCOPE` em vez de tentar adivinhar ou responder fora do domínio.
