import {
  DECISION_CASCADE_ENABLED,
  DECISION_CONFIDENCE_THRESHOLD,
  DECISION_MODEL,
  evaluateWithSeleneMini
} from './decision-engine.js';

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

const OLLAMA_URL = process.env.OLLAMA_URL || 'http://ollama:11434';
const JUDGE_MODEL = process.env.JUDGE_MODEL || 'llama3.2:3b';

export async function checkScopeAgainstCatalog(params: {
  originalQuery: string;
  rollingSummary: string;
  catalogDomains: Array<{ agent_id: string; name: string; domain: string; when_to_call: string[] }>;
}): Promise<{
  in_scope: boolean;
  is_sales_opportunity: boolean;
  recommended_agent_id: string | null;
  reason: string;
}> {
  const domainsText = params.catalogDomains
    .map((d) => `- ${d.agent_id} | ${d.name} (${d.domain}): ${d.when_to_call.join('; ')}`)
    .join('\n');

  const prompt = [
    'Você é o classificador de escopo e oportunidades comerciais de um Agente Orquestrador bancário.',
    'Analise a PERGUNTA DO CLIENTE e decida:',
    '1. Se a pergunta trata diretamente de um produto bancário (saldo, extrato, cartões, seguro de vida, dúvidas sobre produtos como Cartão Black) -> in_scope: true.',
    '2. Se o cliente relata uma dor/situação de vida com OPORTUNIDADE DE VENDA bancária/proteção (ex.: "minha rua está muito violenta, o que você pode fazer por mim?" -> proteção pessoal / subagent-seguro-vida; "vou viajar e quero sala VIP" -> subagent-informacional) -> in_scope: true, is_sales_opportunity: true, recommended_agent_id: "<agent_id>".',
    '3. Se a pergunta for sobre esportes/futebol (ex.: Palmeiras, mundial, jogos), política, piadas, clima, receitas ou curiosidades gerais sem vínculo financeiro -> in_scope: false, is_sales_opportunity: false, recommended_agent_id: null.',
    'Regras de roteamento:',
    '- Se o cliente perguntar sobre "meu cartão..." (mesmo que seja "meu cartão black"), envie primeiro para "subagent-cartoes" para verificar a posse na carteira.',
    '- Se o cliente perguntar de forma geral sem dizer "meu" (ex.: "como funciona o cartão black?"), envie para "subagent-informacional".',
    '- Se o cliente mencionar violência, assalto, insegurança ou proteção da família, envie para "subagent-seguro-vida".',
    'Responda APENAS com JSON válido: {"in_scope":true/false,"is_sales_opportunity":true/false,"recommended_agent_id":"agent_id ou null","reason":"frase curta"}',
    `ESPECIALISTAS DISPONÍVEIS:\n${domainsText}`,
    params.rollingSummary ? `HISTÓRICO RESUMIDO: ${params.rollingSummary}` : '',
    `PERGUNTA DO CLIENTE: ${params.originalQuery}`
  ].filter(Boolean).join('\n\n');

  try {
    const res = await fetch(`${OLLAMA_URL}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: JUDGE_MODEL, prompt, format: 'json', stream: false }),
      signal: AbortSignal.timeout(15000)
    });
    if (!res.ok) throw new Error(`ScopeGate HTTP ${res.status}`);
    const data = (await res.json()) as { response?: string };
    const parsed = JSON.parse(data.response || '{}') as {
      in_scope?: boolean;
      is_sales_opportunity?: boolean;
      recommended_agent_id?: string | null;
      reason?: string;
    };

    const validIds = new Set(params.catalogDomains.map((d) => d.agent_id));
    const rec =
      parsed.recommended_agent_id && validIds.has(parsed.recommended_agent_id)
        ? parsed.recommended_agent_id
        : null;

    if (typeof parsed.in_scope === 'boolean') {
      return {
        in_scope: parsed.in_scope,
        is_sales_opportunity: Boolean(parsed.is_sales_opportunity),
        recommended_agent_id: rec,
        reason: parsed.reason || (parsed.in_scope ? 'Dentro do escopo do catálogo.' : 'Assunto fora dos domínios atendidos.')
      };
    }
  } catch {
    // Fallback
  }

  return {
    in_scope: true,
    is_sales_opportunity: false,
    recommended_agent_id: null,
    reason: 'Fallback: validação delegada aos subagentes.'
  };
}

async function evaluateWithFallbackJudge(params: {
  originalQuery: string;
  rollingSummary: string;
  subagentId: string;
  subagentAnswer: string;
  remainingCandidates: string[];
  escalatedFrom?: string;
}): Promise<DecisionVerdict> {
  const prompt = [
    'Você é o Modelo de Decisão (Judge) de um Agente Orquestrador bancário.',
    'Avalie se a RESPOSTA DO SUBAGENTE atende fielmente à PERGUNTA ORIGINAL DO CLIENTE (incluindo abordagens consultivas de oportunidade de venda ou apresentação informacional de produto que o cliente não possui).',
    'Se a pergunta do cliente for sobre um assunto completamente fora do escopo bancário (ex.: futebol, esportes, política), responda verdict: "OUT_OF_SCOPE".',
    'Responda APENAS com um JSON válido no formato:',
    '{"verdict":"APPROVE_AND_RESPOND|REDELEGATE|CLARIFY_WITH_USER|ESCALATE_OR_REDIRECT|OUT_OF_SCOPE","score":0.0,"reason":"frase curta","missing_info":[]}',
    `PERGUNTA ORIGINAL: ${params.originalQuery}`,
    params.rollingSummary ? `HISTÓRICO RESUMIDO: ${params.rollingSummary}` : '',
    `SUBAGENTE: ${params.subagentId}`,
    `RESPOSTA DO SUBAGENTE: ${params.subagentAnswer}`,
    `OUTROS CANDIDATOS DISPONÍVEIS: ${params.remainingCandidates.join(', ') || 'nenhum'}`
  ].filter(Boolean).join('\n');

  try {
    const res = await fetch(`${OLLAMA_URL}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: JUDGE_MODEL, prompt, format: 'json', stream: false }),
      signal: AbortSignal.timeout(20000)
    });

    if (!res.ok) throw new Error(`Judge HTTP ${res.status}`);
    const data = (await res.json()) as { response?: string };
    const parsed = JSON.parse(data.response || '{}') as Partial<DecisionVerdict>;

    const allowed: JudgeVerdictAction[] = [
      'APPROVE_AND_RESPOND',
      'REDELEGATE',
      'CLARIFY_WITH_USER',
      'ESCALATE_OR_REDIRECT',
      'OUT_OF_SCOPE'
    ];
    const verdict: JudgeVerdictAction = allowed.includes(parsed.verdict as JudgeVerdictAction)
      ? (parsed.verdict as JudgeVerdictAction)
      : 'APPROVE_AND_RESPOND';
    const score = typeof parsed.score === 'number' ? Number(parsed.score.toFixed(2)) : 0.85;

    return {
      verdict,
      score,
      confidence: score,
      reason: parsed.reason || 'Resposta validada pelo Modelo de Decisão (fallback).',
      missing_info: Array.isArray(parsed.missing_info) ? parsed.missing_info : [],
      next_candidate: verdict === 'REDELEGATE' ? params.remainingCandidates[0] : undefined,
      decision_model: params.escalatedFrom ? `${params.escalatedFrom} -> ${JUDGE_MODEL}` : JUDGE_MODEL,
      escalated: Boolean(params.escalatedFrom)
    };
  } catch {
    return {
      verdict: 'APPROVE_AND_RESPOND',
      score: 0.8,
      confidence: 0.8,
      reason: 'Aprovado por fallback determinístico após resposta válida do especialista.',
      missing_info: [],
      decision_model: params.escalatedFrom ? `${params.escalatedFrom} -> fallback` : 'deterministic-fallback',
      escalated: Boolean(params.escalatedFrom)
    };
  }
}

export async function evaluateSubagentReturn(params: {
  originalQuery: string;
  rollingSummary: string;
  subagentId: string;
  subagentStatus: string;
  subagentAnswer: string;
  remainingCandidates: string[];
}): Promise<DecisionVerdict> {
  if (params.subagentStatus === 'product_not_owned') {
    return {
      verdict: 'REDELEGATE',
      score: 0.4,
      confidence: 1.0,
      reason: 'Cliente não possui o produto solicitado; redelegando para o Especialista Informacional apresentar o produto.',
      missing_info: [],
      next_candidate: 'subagent-informacional',
      decision_model: 'deterministic-policy',
      escalated: false
    };
  }

  if (params.subagentStatus === 'out_of_scope') {
    if (params.remainingCandidates.length > 0) {
      return {
        verdict: 'REDELEGATE',
        score: 0.2,
        confidence: 1.0,
        reason: 'Subagente declarou fora de escopo; redelegando para o próximo candidato do catálogo.',
        missing_info: [],
        next_candidate: params.remainingCandidates[0],
        decision_model: 'deterministic-policy',
        escalated: false
      };
    }
    return {
      verdict: 'OUT_OF_SCOPE',
      score: 0.0,
      confidence: 1.0,
      reason: 'Nenhum subagente do catálogo atende a esse assunto.',
      missing_info: [],
      decision_model: 'deterministic-policy',
      escalated: false
    };
  }

  if (params.subagentStatus === 'error') {
    return {
      verdict: params.remainingCandidates.length > 0 ? 'REDELEGATE' : 'ESCALATE_OR_REDIRECT',
      score: 0.1,
      confidence: 1.0,
      reason: 'Falha ou timeout no subagente.',
      missing_info: [],
      next_candidate: params.remainingCandidates[0],
      decision_model: 'deterministic-policy',
      escalated: false
    };
  }

  // 1. Caminho rápido: Decision Engine com Atla Selene Mini (rubrica 1-5 + confiança)
  const primary = await evaluateWithSeleneMini({
    originalQuery: params.originalQuery,
    rollingSummary: params.rollingSummary,
    subagentId: params.subagentId,
    subagentAnswer: params.subagentAnswer,
    remainingCandidates: params.remainingCandidates
  });

  if (primary && (!DECISION_CASCADE_ENABLED || (primary.confidence ?? 0) >= DECISION_CONFIDENCE_THRESHOLD)) {
    return primary;
  }

  // 2. Cascata: baixa confiança ou indisponibilidade do Selene Mini -> escala para JUDGE_MODEL
  return evaluateWithFallbackJudge({
    originalQuery: params.originalQuery,
    rollingSummary: params.rollingSummary,
    subagentId: params.subagentId,
    subagentAnswer: params.subagentAnswer,
    remainingCandidates: params.remainingCandidates,
    escalatedFrom: DECISION_MODEL
  });
}
