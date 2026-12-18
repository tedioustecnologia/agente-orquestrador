# Spec: Defesa em Profundidade contra Fora de Escopo nos Subagentes

## ADDED Requirements

### Requirement: Validação positiva de domínio em cada subagente
Cada subagente (`subagent-saldo`, `subagent-cartoes`, `subagent-seguro-vida`) SHALL verificar positivamente se a pergunta ou o contexto da sessão pertence ao seu domínio; caso contrário, SHALL retornar `status: "out_of_scope"` sem chamar o LLM para responder assuntos alheios.

#### Scenario: Subagente recebe pergunta de futebol ou assunto genérico
- **WHEN** um subagente recebe "o Palmeiras tem mundial?" sem contexto bancário relacionado
- **THEN** retorna `status: "out_of_scope"` imediatamente.
