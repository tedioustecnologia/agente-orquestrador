---
okf_version: "0.3"
type: Reference
title: Documentação Técnica — Agente Orquestrador
description: Índice central da arquitetura, fluxos, contratos, dependências e guia de criação de novos subagentes da PoC Agente Orquestrador.
tags:
  - arquitetura
  - multiagente
  - docker
  - documentacao
status: stable
generated:
  by: solutions-architect/1.0
  at: "2026-12-18T11:50:00-03:00"
sources:
  - id: repo-compose
    resource: ../docker-compose.yml
    title: Topologia Docker Compose da PoC Agente Orquestrador
  - id: repo-contracts
    resource: ../packages/shared-contracts/src/index.ts
    title: Contratos TypeScript compartilhados
---

# Documentação Técnica — Agente Orquestrador

Este diretório reúne a documentação técnica da PoC **Agente Orquestrador**, estruturada no padrão Open Knowledge Format (OKF v0.3) para divulgação progressiva[^repo-compose][^repo-contracts].

## Mapa de Documentos

| Documento | Conteúdo principal | Quando consultar |
| :--- | :--- | :--- |
| [Arquitetura e Funcionamento](arquitetura.md) | Diagrama C1 (Contexto), Diagrama C2 (Containers), Diagramas de Sequência, pipeline de execução, principais classes/interfaces, estrutura de diretórios e dependências. | Para entender como o sistema funciona de ponta a ponta ou apresentar a solução. |
| [Guia de Criação de Novos Subagentes](guia-novos-subagentes.md) | Passo a passo completo para criar um novo microserviço subagente, definir seu `agent-card.json`, implementar `/a2a/execute`, registrar no Docker Compose e testar. | Ao adicionar novos domínios especialistas ou novas skills efêmeras por rodada. |
| [Histórico de Alterações](log.md) | Registro cronológico das atualizações da documentação. | Para rastrear evolução dos artefatos de conhecimento. |

## Links Úteis do Repositório

- [README na raiz do projeto](../README.md)
- [Docker Compose](../docker-compose.yml)
- [Contratos Compartilhados](../packages/shared-contracts/src/index.ts)
- [Especificações OpenSpec](../openspec/changes/)

[^repo-compose]: Topologia de containers definida em `docker-compose.yml`.
[^repo-contracts]: Interfaces e tipos centrais definidos em `packages/shared-contracts/src/index.ts`.
