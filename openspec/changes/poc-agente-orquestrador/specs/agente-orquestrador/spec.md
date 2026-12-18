# Spec: Agente Orquestrador (Atendimento Agnóstico)

## ADDED Requirements

### Requirement: Atendimento agnóstico com descoberta e delegação
O `agente-orquestrador` SHALL NÃO conter regras de negócio de saldo, cartões ou seguro de vida; ele SHALL descobrir candidatos no Qdrant via Agent Cards, delegar via HTTP com timeout e aguardar o retorno.

#### Scenario: Delegação bem-sucedida com aprovação do Modelo de Decisão
- **WHEN** o cliente pergunta sobre saldo, fatura/cartão ou seguro de vida
- **THEN** o orquestrador recupera os candidatos no Qdrant usando a pergunta original, delega ao subagente mais aderente, submete o retorno ao Modelo de Decisão e devolve a resposta formatada ao cliente junto com o `trace` da rodada.

### Requirement: Memória de curto prazo em Redis
O `agente-orquestrador` SHALL manter contexto de curto prazo por `session_id` no `redis-cache` (últimos turnos, resumo rolante e entidades) com TTL configurável.

#### Scenario: Continuidade entre turnos
- **WHEN** o cliente envia uma segunda mensagem referenciando o assunto anterior
- **THEN** o orquestrador carrega o estado da sessão no Redis e fornece contexto mínimo ao subagente sem perder a pergunta original.

### Requirement: Guardrails de entrada, delegação e saída
O `agente-orquestrador` SHALL aplicar guardrails para bloquear tentativas de prompt injection, mascarar dados sensíveis (CPF/cartão) em logs e impedir vazamento de detalhes internos na resposta final.

#### Scenario: Detecção de prompt injection
- **WHEN** o cliente envia instruções para ignorar regras do sistema ou revelar prompts internos
- **THEN** o guardrail de entrada bloqueia a requisição de forma educada antes de acionar subagentes.

### Requirement: Instanciação efêmera de Skill por rodada
O `agente-orquestrador` SHALL selecionar no máximo uma skill do catálogo local (`skills/index.json`) aplicável à rodada atual, injetar seu conteúdo apenas naquela execução e descartá-la ao finalizar o turno.

#### Scenario: Ativação de skill de atendimento na rodada
- **WHEN** a mensagem do cliente exige desambiguação, tratamento de reclamação sensível ou confirmação de ação crítica
- **THEN** o orquestrador carrega a skill correspondente naquela rodada, registra o nome da skill no `trace` e não persiste o corpo da skill na memória de curto prazo.

### Requirement: Modelo de Decisão (Judge)
O `agente-orquestrador` SHALL avaliar o retorno do subagente comparando-o com a pergunta original e o histórico, emitindo um veredito estruturado (`APPROVE_AND_RESPOND`, `REDELEGATE`, `CLARIFY_WITH_USER` ou `ESCALATE_OR_REDIRECT`) com limite máximo de 2 saltos (`max_hops = 2`).

#### Scenario: Redelegação quando o primeiro subagente não resolve
- **WHEN** o Modelo de Decisão classifica o retorno do primeiro subagente como `REDELEGATE` e existe um segundo candidato
- **THEN** o orquestrador delega ao próximo candidato respeitando `max_hops = 2` e registra ambos os saltos no `trace`.
