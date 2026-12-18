# Spec: Frontend Chat Angular com Inspector

## ADDED Requirements

### Requirement: Interface de chat e painel Inspector da rodada
O `chat-web` em Angular SHALL permitir ao usuário enviar mensagens para o `agente-orquestrador`, manter `session_id` (com botão de nova sessão) e exibir um painel lateral Inspector com:
- Skill instanciada na rodada (ou nenhuma)
- Candidatos recuperados do Qdrant e seus scores
- Subagente(s) acionado(s) e saltos
- Veredito do Modelo de Decisão (Judge) e justificativa
- Status de guardrails e latência total

#### Scenario: Envio de mensagem pelo chat Angular
- **WHEN** o usuário envia uma pergunta no chat Angular
- **THEN** a interface exibe a resposta do Agente Orquestrador no histórico e atualiza o painel Inspector com o `trace` completo da rodada.
