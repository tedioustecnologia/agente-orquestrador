# Spec: Subagente Informacional

## ADDED Requirements

### Requirement: Atendimento a dúvidas gerais e apresentação de produtos
O `subagent-informacional` (`:3004`) SHALL expor `GET /health`, `GET /.well-known/agent-card.json` e `POST /a2a/execute`, respondendo dúvidas institucionais/gerais sobre produtos (Cartão Black, Cartão Platinum, Seguro de Vida, Conta Corrente) e aplicando postura consultiva de oportunidade de venda.

#### Scenario: Cliente faz pergunta geral sobre produto
- **WHEN** o cliente pergunta "quais os benefícios do cartão black?" ou recebe handoff `product_not_owned`
- **THEN** o `subagent-informacional` apresenta os benefícios reais do produto do catálogo e oferece o próximo passo consultivo.
