# Design Técnico: PoC Agente Orquestrador

## Contexto
A PoC valida uma arquitetura em que o **Agente Orquestrador** não possui regras de negócio de produtos bancários. Ele concentra atendimento, contexto de curto prazo, segurança (guardrails), carregamento sob demanda de skills de atendimento válidas apenas para aquela rodada e governança de delegação via Modelo de Decisão.

## Decisões Arquiteturais
1. **Separação física por container:** cada responsabilidade (frontend, orquestrador, cache, base vetorial, LLM local e cada um dos 3 subagentes) roda em seu próprio container Docker para validar contratos HTTP/JSON reais, timeouts e isolamento de falhas.
2. **Descoberta em 2 estágios via Qdrant + Agent Cards:** no startup (e sob demanda via endpoint), o Agente Orquestrador lê `GET /.well-known/agent-card.json` de cada subagente (contendo `when_to_call` e `when_not_to_call`), gera embeddings via Ollama (`nomic-embed-text`) e indexa no Qdrant. A cada mensagem do cliente, busca os Top-K candidatos usando a pergunta original preservada (evitando desvio de intenção).
3. **Skills efêmeras por rodada (JIT):** o orquestrador mantém um índice leve (`skills/index.json`) e carrega o arquivo Markdown da skill somente durante a execução da rodada (`turn_skill`), descartando-o antes de persistir a memória curta no Redis.
4. **Modelo de Decisão (Judge) ancorado na pergunta original:** após receber o retorno do subagente, o Judge avalia o resultado contra `original_query` + `rolling_summary` e retorna um veredito estruturado (`APPROVE_AND_RESPOND`, `REDELEGATE`, `CLARIFY_WITH_USER` ou `ESCALATE_OR_REDIRECT`), com limite `max_hops = 2`.
5. **LLM Local em Docker (Ollama):** usa `ollama/ollama` com um serviço `ollama-init` que baixa automaticamente `CHAT_MODEL` (padrão leve `llama3.2:3b` para rodar bem em CPU, configurável via `.env`) e `EMBED_MODEL` (`nomic-embed-text`).

## Portas e Rede
- `chat-web`: `4200` (Nginx servindo build Angular + proxy `/api` -> `agente-orquestrador:3000`)
- `agente-orquestrador`: `3000`
- `subagent-saldo`: `3001`
- `subagent-cartoes`: `3002`
- `subagent-seguro-vida`: `3003`
- `qdrant-vectordb`: `6333`
- `redis-cache`: `6379`
- `ollama`: `11434`

## Riscos e Mitigações
- **Latência em CPU no Ollama:** usar modelo compacto (`llama3.2:3b`) como padrão, timeouts generosos na PoC e fallback determinístico caso o JSON do modelo venha malformado.
- **Ordem de subida no Docker:** `healthcheck` em Redis, Qdrant, Ollama e subagentes, além de retry automático no registro dos Agent Cards pelo orquestrador.
