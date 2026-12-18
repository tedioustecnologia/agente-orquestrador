# Spec: Skill de Oportunidade de Venda em Todos os Subagentes e Verificação de Posse

## ADDED Requirements

### Requirement: Postura consultiva de oportunidade de venda em todos os subagentes
Todos os subagentes (`subagent-saldo`, `subagent-cartoes`, `subagent-seguro-vida`, `subagent-informacional`) SHALL incorporar a skill de oportunidade de venda para identificar necessidades latentes e sugerir produtos/coberturas aderentes sem inventar dados.

#### Scenario: Subagente identifica dor com potencial de proteção ou oferta
- **WHEN** `subagent-seguro-vida` recebe relato de insegurança/violência na rua
- **THEN** responde com empatia apresentando coberturas relevantes de proteção pessoal e Seguro de Vida.

### Requirement: Verificação de posse de produto no subagent-cartoes
O `subagent-cartoes` SHALL verificar se o cliente possui o cartão mencionado (ex.: Cartão Black vs. Platinum) e retornar `status: "product_not_owned"` quando o cliente não possuir aquele produto.

#### Scenario: Cliente cita cartão que não consta na sua carteira
- **WHEN** o cliente pergunta "me fale do meu cartão black" e sua carteira só possui Cartão Platinum
- **THEN** `subagent-cartoes` retorna `status: "product_not_owned"`, `requested_product: "cartao_black"` e `fallback_agent: "subagent-informacional"`.
