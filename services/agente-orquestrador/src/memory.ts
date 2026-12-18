import { Redis } from 'ioredis';

export interface TurnRecord {
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

export interface SessionState {
  session_id: string;
  recent_turns: TurnRecord[];
  rolling_summary: string;
  entities: Record<string, string>;
  active_subagent: string | null;
}

const REDIS_URL = process.env.REDIS_URL || 'redis://redis-cache:6379';
const SESSION_TTL = Number(process.env.SESSION_TTL_SECONDS || 1800);
const MAX_TURNS = 8;

export const redis = new Redis(REDIS_URL);

function keyFor(sessionId: string): string {
  return `ao:session:${sessionId}`;
}

export async function getSession(sessionId: string): Promise<SessionState> {
  const raw = await redis.get(keyFor(sessionId));
  if (raw) {
    return JSON.parse(raw) as SessionState;
  }
  return {
    session_id: sessionId,
    recent_turns: [],
    rolling_summary: '',
    entities: {},
    active_subagent: null
  };
}

export async function saveSession(state: SessionState): Promise<void> {
  state.recent_turns = state.recent_turns.slice(-MAX_TURNS);
  const summaryLines = state.recent_turns
    .slice(-4)
    .map((t) => `${t.role === 'user' ? 'Cliente' : 'Atendimento'}: ${t.content.slice(0, 120)}`);
  state.rolling_summary = summaryLines.join(' | ');
  await redis.set(keyFor(state.session_id), JSON.stringify(state), 'EX', SESSION_TTL);
}

export async function clearSession(sessionId: string): Promise<void> {
  await redis.del(keyFor(sessionId));
}
