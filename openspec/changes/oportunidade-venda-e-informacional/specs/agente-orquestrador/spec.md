# Spec: Oportunidade de Venda e Handoff Informacional no Orquestrador

## ADDED Requirements

### Requirement: Detecção de oportunidade de venda consultiva
O `agente-orquestrador` SHALL reconhecer necessidades implícitas com oportunidade comercial (ex.: preocupação com violência/segurança -> Seguro de Vida), instanciar `skill-oportunidade-venda` na rodada e direcionar ao subagente adequado em vez de classificar como `OUT_OF_SCOPE`.

#### Scenario: Cliente relata rua violenta sem citar seguro
- **WHEN** o cliente diz "não sei o que quero hoje, mas minha rua está muito violenta, o que você poderia fazer por mim?"
- **THEN** o orquestrador ativa `skill-oportunidade-venda`, aprova no `scope-gate` e delega ao `subagent-seguro-vida` para oferecer proteção adequada.

### Requirement: Handoff automático para o subagente informacional quando o cliente não possui o produto
Quando um subagente especialista retorna `status: "product_not_owned"`, o `agente-orquestrador` SHALL redelegar automaticamente na mesma rodada para o `subagent-informacional` com a informação de que o cliente não possui o produto, ativando `skill-oportunidade-venda`.

#### Scenario: Cliente pergunta sobre "meu cartão black" sem possuí-lo
- **WHEN** o cliente pergunta "me fale do meu cartão black" e o `subagent-cartoes` identifica que ele possui apenas Cartão Platinum
- **THEN** o `subagent-cartoes` retorna `status: "product_not_owned"`, o orquestrador redelega para o `subagent-informacional` e devolve uma resposta informando que ele ainda não possui o Cartão Black e apresentando os benefícios do produto.
