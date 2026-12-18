# Proposta: PoC Agente Orquestrador Multiagente em Docker

## Por quê
Precisamos validar, em ambiente local containerizado e reproduzível, uma arquitetura conversacional baseada em um **Agente Orquestrador** agnóstico que atua como especialista em atendimento e coordenação, delegando demandas de domínio para subagentes independentes sem acoplar regras de negócio no orquestrador.

## O que muda
Criação da PoC completa `agente-orquestrador` em Docker Compose com componentes separados:
- **Frontend Chat (`chat-web`):** aplicação Angular com interface de chat e painel lateral Inspector exibindo, por rodada, a skill instanciada, os candidatos recuperados da base vetorial, o subagente acionado, o veredito do Modelo de Decisão e a latência.
- **Agente Orquestrador (`agente-orquestrador`):** serviço Node.js/TypeScript responsável por guardrails (entrada/delegação/saída), memória de curto prazo (Redis), instanciação efêmera de skill por rodada, descoberta semântica de subagentes (Qdrant), delegação com timeout e avaliação por Modelo de Decisão (Ollama).
- **Serviço de Cache (`redis-cache`):** armazenamento de sessão, janela curta de turnos, resumo rolante e entidades coletadas.
- **Serviço de Base Vetorial (`qdrant-vectordb`):** indexação e busca vetorial dos Agent Cards dos subagentes.
- **LLM Local (`ollama` + `ollama-init`):** execução local de modelos de chat/decisão e embeddings dentro do próprio Docker.
- **Subagentes Especialistas (Node.js/TypeScript separados):**
  - `subagent-saldo` (consulta de saldo e extrato)
  - `subagent-cartoes` (cartão de crédito e débito)
  - `subagent-seguro-vida` (seguro de vida)

## Capacidades
### Novas Capacidades
- `infra-docker-ollama`: orquestração de 8 serviços isolados em Docker Compose com pull automático de modelos no Ollama.
- `agente-orquestrador`: atendimento agnóstico com memória curta, guardrails, skill efêmera por rodada, descoberta no Qdrant e Modelo de Decisão.
- `subagentes-especialistas`: 3 microserviços especialistas com contrato de descoberta (`/.well-known/agent-card.json`) e execução (`POST /a2a/execute`).
- `chat-angular-inspector`: frontend Angular para testar o chat e inspecionar o ciclo de decisão de cada rodada.

## Impacto
- Projeto novo criado em `/mnt/dados/Projetos/bradesco/agente-orquestrador`.
- Sem impacto em sistemas produtivos; todos os dados bancários dos subagentes são simulados (mocks estruturados).
