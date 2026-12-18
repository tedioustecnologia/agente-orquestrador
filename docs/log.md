# Histórico de Alterações da Documentação

## 2026-12-18

- Atualizada documentação (`docs/arquitetura.md`, `README.md`) para refletir:
  - Decision Engine com `atla/selene-mini` (rubrica 1–5) e cascata de confiança (`openspec/changes/decision-engine-selene-mini/`).
  - Regra de seleção Top 3 (`MAX_SELECTED_SUBAGENTS=3`) exibindo todos os candidatos no trace e no Inspector.
  - Fallback automático para `subagent-informacional` com base RAG e resposta educada quando não houver conhecimento na base.
  - Retry automático de sincronização de subagentes no boot (`syncWithRetry`).
- Criado bundle de documentação técnica em `docs/` seguindo o padrão OKF v0.3:
  - `docs/index.md` com mapa de navegação.
  - `docs/arquitetura.md` com Diagrama C1, Diagrama C2, 3 Diagramas de Sequência, Diagrama de Classes/Módulos, estrutura de pastas, matriz de dependências e variáveis de ambiente.
  - `docs/guia-novos-subagentes.md` com passo a passo completo para criar, registrar e testar novos subagentes e skills efêmeras.
- Atualizado `README.md` na raiz do projeto para refletir os 4 subagentes ativos e apontar para `docs/`.
