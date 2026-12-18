# Spec: Fluxo de Fora de Escopo no Agente Orquestrador

## ADDED Requirements

### Requirement: Detecção e resposta para perguntas fora de escopo
O `agente-orquestrador` SHALL verificar se a pergunta do cliente pertence a pelo menos um dos domínios registrados no catálogo de subagentes (por score mínimo no Qdrant e classificação de escopo). Quando nenhum subagente atender ao assunto, o orquestrador SHALL retornar `final_verdict: "OUT_OF_SCOPE"` e informar educadamente ao cliente que não sabe falar sobre aquele assunto, listando os temas atendidos.

#### Scenario: Pergunta totalmente fora do domínio bancário
- **WHEN** o cliente pergunta "você poderia me dizer se o Palmeiras tem mundial?"
- **THEN** o orquestrador classifica a rodada como `OUT_OF_SCOPE`, não delega (ou interrompe se todos os subagentes retornarem `out_of_scope`) e responde avisando que não sabe falar sobre esse assunto e listando Saldo/Extrato, Cartões (Crédito/Débito) e Seguro de Vida.
