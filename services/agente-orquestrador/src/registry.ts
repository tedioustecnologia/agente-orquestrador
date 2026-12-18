export interface AgentCard {
  agent_id: string;
  name: string;
  domain: string;
  endpoint: string;
  description: string;
  when_to_call: string[];
  when_not_to_call: string[];
  timeout_ms: number;
  risk_level: 'low' | 'medium' | 'high';
}

export interface CandidateMatch {
  card: AgentCard;
  score: number;
}

const QDRANT_URL = process.env.QDRANT_URL || 'http://qdrant-vectordb:6333';
const COLLECTION = process.env.QDRANT_COLLECTION || 'agent_cards';
const OLLAMA_URL = process.env.OLLAMA_URL || 'http://ollama:11434';
const EMBED_MODEL = process.env.EMBED_MODEL || 'nomic-embed-text';
const SUBAGENT_URLS = (process.env.SUBAGENT_URLS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const cardsMap = new Map<string, AgentCard>();

async function embedText(text: string): Promise<number[]> {
  const res = await fetch(`${OLLAMA_URL}/api/embeddings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: EMBED_MODEL, prompt: text }),
    signal: AbortSignal.timeout(20000)
  });
  if (!res.ok) throw new Error(`Ollama embed HTTP ${res.status}`);
  const data = (await res.json()) as { embedding: number[] };
  return data.embedding;
}

async function ensureCollection(vectorSize: number): Promise<void> {
  const check = await fetch(`${QDRANT_URL}/collections/${COLLECTION}`);
  if (check.ok) return;

  const create = await fetch(`${QDRANT_URL}/collections/${COLLECTION}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      vectors: { size: vectorSize, distance: 'Cosine' }
    })
  });
  if (!create.ok) {
    throw new Error(`Qdrant create collection failed: ${await create.text()}`);
  }
}

export async function syncSubagentsToVectorDb(): Promise<AgentCard[]> {
  const loaded: AgentCard[] = [];

  for (let i = 0; i < SUBAGENT_URLS.length; i++) {
    const url = SUBAGENT_URLS[i];
    try {
      const res = await fetch(`${url}/.well-known/agent-card.json`, {
        signal: AbortSignal.timeout(8000)
      });
      if (!res.ok) continue;
      const card = (await res.json()) as AgentCard;
      card.endpoint = url;
      cardsMap.set(card.agent_id, card);
      loaded.push(card);

      const docText = [
        `${card.name} (${card.domain})`,
        card.description,
        `Quando chamar: ${card.when_to_call.join('; ')}`
      ].join('\n');

      const vector = await embedText(docText);
      await ensureCollection(vector.length);

      await fetch(`${QDRANT_URL}/collections/${COLLECTION}/points?wait=true`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          points: [{ id: i + 1, vector, payload: card }]
        })
      });
    } catch (err) {
      console.error(`Falha ao sincronizar subagente ${url}:`, err);
    }
  }

  return loaded;
}

export function listRegisteredAgents(): AgentCard[] {
  return Array.from(cardsMap.values());
}

export function selectTopSubagents(
  candidates: CandidateMatch[],
  maxSelected = 3
): CandidateMatch[] {
  return [...candidates]
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, maxSelected));
}

export async function searchCandidateAgents(
  originalQuery: string,
  topK?: number
): Promise<CandidateMatch[]> {
  if (cardsMap.size === 0) {
    await syncSubagentsToVectorDb();
  }

  const effectiveLimit = topK ?? Math.max(cardsMap.size, 20);

  try {
    const queryVector = await embedText(originalQuery);
    const res = await fetch(`${QDRANT_URL}/collections/${COLLECTION}/points/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        vector: queryVector,
        limit: effectiveLimit,
        with_payload: true
      }),
      signal: AbortSignal.timeout(10000)
    });

    if (!res.ok) throw new Error(`Qdrant search HTTP ${res.status}`);
    const data = (await res.json()) as {
      result: Array<{ score: number; payload: AgentCard }>;
    };

    return data.result
      .map((item) => ({
        card: item.payload,
        score: Number(item.score.toFixed(4))
      }))
      .sort((a, b) => b.score - a.score);
  } catch {
    // Fallback lexical simples se embeddings estiverem indisponíveis
    const lower = originalQuery.toLowerCase();
    return Array.from(cardsMap.values()).map((card) => {
      const hay = `${card.name} ${card.domain} ${card.description} ${card.when_to_call.join(' ')}`.toLowerCase();
      const hits = lower.split(/\s+/).filter((w) => w.length > 3 && hay.includes(w)).length;
      return { card, score: Math.min(0.95, 0.3 + hits * 0.15) };
    }).sort((a, b) => b.score - a.score).slice(0, effectiveLimit);
  }
}
