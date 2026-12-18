# Proposta: Skill de Oportunidade de Venda e Subagente Informacional

## Por quê
1. Clientes frequentemente expressam dores ou situações do dia a dia sem citar um produto bancário (ex.: *"não sei o que quero hoje, mas minha rua está muito violenta, o que você poderia fazer por mim?"*). O Agente Orquestrador e todos os subagentes precisam reconhecer essas oportunidades de venda consultiva em vez de descartá-las como fora de escopo.
2. Quando o cliente faz uma pergunta geral sobre um produto ou pergunta sobre um produto pessoal que ele ainda **não possui** (ex.: *"me fale do meu cartão black"* quando ele só tem Platinum), o sistema deve verificar a posse e acionar o **Subagente Informacional** para apresentar o produto de forma consultiva.

## O que muda
- Criação do container `subagent-informacional` (`:3004`) com base de conhecimento de produtos (Cartão Black, Cartão Platinum, Seguro de Vida, Conta Corrente) e `agent-card.json`.
- Criação da skill `skill-oportunidade-venda.md` no `agente-orquestrador` e injeção da capacidade de oportunidade de venda em todos os subagentes.
- Atualização do `scope-gate` para reconhecer necessidades/dores com potencial de oferta (ex.: segurança/violência -> Seguro de Vida) mantendo temas puramente alheios (ex.: futebol) como `OUT_OF_SCOPE`.
- Adição do status `product_not_owned` no contrato de delegação: quando `subagent-cartoes` detecta que o cliente não tem o produto citado (ex.: Cartão Black), o orquestrador redelega automaticamente para o `subagent-informacional`.
