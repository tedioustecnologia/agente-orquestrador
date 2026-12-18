# Design Técnico: Oportunidade de Venda + Subagente Informacional

1. **Skill Compartilhada de Oportunidade de Venda (`skill-oportunidade-venda`):**
   - No `agente-orquestrador`: ativada como skill efêmera da rodada quando o cliente manifesta dor/necessidade aberta (ex.: violência, proteção, viagem, interesse em produto) ou quando ocorre handoff `product_not_owned`.
   - Em todos os subagentes (`saldo`, `cartoes`, `seguro-vida`, `informacional`): instrução embutida de postura consultiva (sempre responder à necessidade e, quando pertinente, apresentar benefício/oferta relevante sem ser invasivo).
2. **Gate de Escopo Consultivo:**
   - O `scope-gate` passa a classificar em `in_scope: true` tanto perguntas diretas sobre produtos quanto **dores/situações de vida com oportunidade de venda** (ex.: violência/segurança -> proteção/seguro de vida; viagem/benefícios -> cartão black/crédito).
   - Assuntos sem relação com serviços financeiros ou proteção (ex.: futebol, esportes, política) continuam retornando `OUT_OF_SCOPE`.
3. **Subagente Informacional (`subagent-informacional:3004`):**
   - Atende dúvidas gerais sobre produtos e benefícios.
   - Recebe handoff automático do orquestrador quando outro especialista retorna `status: "product_not_owned"` (ex.: cliente pergunta *"me fale do meu cartão black"*, `subagent-cartoes` verifica que ele possui apenas Platinum e sinaliza `product_not_owned` -> orquestrador chama `subagent-informacional` informando que o cliente não possui o Cartão Black, que responde com empatia explicando os diferenciais do Cartão Black e como solicitar).
