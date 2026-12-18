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

export interface DelegationRequest {
  correlation_id: string;
  session_id: string;
  original_query: string;
  resolved_context: string;
  entities: Record<string, string>;
  timeout_ms: number;
}

export interface DelegationResponse {
  agent_id: string;
  status: 'answered' | 'out_of_scope' | 'needs_clarification' | 'product_not_owned' | 'error';
  answer: string;
  evidence: string[];
  requires_confirmation: boolean;
  missing_fields: string[];
  requested_product?: string;
  fallback_agent?: string;
}

export type JudgeVerdictAction =
  | 'APPROVE_AND_RESPOND'
  | 'REDELEGATE'
  | 'CLARIFY_WITH_USER'
  | 'ESCALATE_OR_REDIRECT'
  | 'OUT_OF_SCOPE';

export interface DecisionVerdict {
  verdict: JudgeVerdictAction;
  score: number;
  reason: string;
  missing_info: string[];
  next_candidate?: string;
  decision_model?: string;
  rubric_score?: number;
  confidence?: number;
  escalated?: boolean;
}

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

export interface CandidateMatch {
  agent_id: string;
  name: string;
  domain: string;
  score: number;
  rank?: number;
  selected?: boolean;
}

export interface DelegationHopTrace {
  hop: number;
  agent_id: string;
  status: DelegationResponse['status'];
  latency_ms: number;
  verdict: DecisionVerdict;
}

export interface ChatTrace {
  correlation_id: string;
  session_id: string;
  guardrail_in: { allowed: boolean; flags: string[] };
  guardrail_out: { sanitized: boolean; flags: string[] };
  instantiated_skill: { id: string; title: string; reason: string } | null;
  candidates: CandidateMatch[];
  hops: DelegationHopTrace[];
  final_verdict: JudgeVerdictAction | 'BLOCKED_BY_GUARDRAIL' | 'NO_CANDIDATE';
  total_latency_ms: number;
  memory_turns_count: number;
}

export interface ChatResponse {
  session_id: string;
  reply: string;
  trace: ChatTrace;
}
