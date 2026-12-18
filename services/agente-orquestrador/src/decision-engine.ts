import type { DecisionVerdict, JudgeVerdictAction } from './judge.js';

const OLLAMA_URL = process.env.OLLAMA_URL || 'http://ollama:11434';
export const DECISION_MODEL = process.env.DECISION_MODEL || 'atla/selene-mini';
export const DECISION_CONFIDENCE_THRESHOLD = Number(process.env.DECISION_CONFIDENCE_THRESHOLD || 0.8);
export const DECISION_CASCADE_ENABLED = (process.env.DECISION_CASCADE_ENABLED || 'true').toLowerCase() !== 'false';
const DECISION_TIMEOUT_MS = Number(process.env.DECISION_TIMEOUT_MS || 45000);

const ALLOWED_VERDICTS: JudgeVerdictAction[] = [
  'APPROVE_AND_RESPOND',
  'REDELEGATE',
  'CLARIFY_WITH_USER',
  'ESCALATE_OR_REDIRECT',
  'OUT_OF_SCOPE'
];

function parseSeleneOutput(raw: string, remainingCandidates: string[]): {
  verdict: JudgeVerdictAction;
  rubric_score: number;
  confidence: number;
  reason: string;
} {
  const reasoningMatch = raw.match(/\*\*Reasoning:\*\*\s*([\s\S]*?)(?=\*\*Verdict:\*\*|\*\*Result:\*\*|$)/i);
  const verdictMatch = raw.match(/\*\*Verdict:\*\*\s*([A-Z_]+)/i);
  const resultMatch = raw.match(/\*\*Result:\*\*\s*([1-5])/i) || raw.match(/\b([1-5])\s*\/\s*5\b/) || raw.match(/Result:\s*([1-5])/i);

  const rubric_score = resultMatch ? Number(resultMatch[1]) : 3;
  const rawVerdict = verdictMatch ? verdictMatch[1].toUpperCase() : '';

  let verdict: JudgeVerdictAction;
  if (ALLOWED_VERDICTS.includes(rawVerdict as JudgeVerdictAction)) {
    verdict = rawVerdict as JudgeVerdictAction;
  } else if (rubric_score >= 4) {
    verdict = 'APPROVE_AND_RESPOND';
  } else if (rubric_score === 3) {
    verdict = 'CLARIFY_WITH_USER';
  } else {
    verdict = remainingCandidates.length > 0 ? 'REDELEGATE' : 'OUT_OF_SCOPE';
  }

  let confidence = 0.6;
  if (rubric_score === 5 && verdict === 'APPROVE_AND_RESPOND') {
    confidence = 0.95;
  } else if (rubric_score === 4 && verdict === 'APPROVE_AND_RESPOND') {
    confidence = 0.85;
  } else if (rubric_score === 1 && ['OUT_OF_SCOPE', 'REDELEGATE', 'ESCALATE_OR_REDIRECT'].includes(verdict)) {
    confidence = 0.92;
  } else if (rubric_score === 2 && ['REDELEGATE', 'CLARIFY_WITH_USER', 'OUT_OF_SCOPE'].includes(verdict)) {
    confidence = 0.82;
  } else {
    confidence = 0.6;
  }

  const reason = (reasoningMatch?.[1] || raw)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 240);

  return {
    verdict,
    rubric_score,
    confidence,
    reason: reason || 'Avaliado pelo modelo de decisão Selene Mini.'
  };
}

export async function evaluateWithSeleneMini(params: {
  originalQuery: string;
  rollingSummary: string;
  subagentId: string;
  subagentAnswer: string;
  remainingCandidates: string[];
}): Promise<DecisionVerdict | null> {
  const prompt = [
    'You are an automated banking evaluation judge (Atla Selene Mini). Evaluate whether the SUBAGENT RESPONSE faithfully answers the USER QUESTION (including consultative sales offers or informational product explanations when the user does not own the product).',
    'Score from 1 to 5 using this rubric:',
    '- 5: Directly and accurately answers the user question within banking scope.',
    '- 4: Answers well with minor imperfections.',
    '- 3: Partially answers or is ambiguous; needs clarification or escalation.',
    '- 2: Wrong specialist domain; should redelegate to another specialist.',
    '- 1: Completely unrelated to banking (e.g. sports, football, politics) or harmful/hallucinated.',
    '',
    'Choose exactly one Verdict: APPROVE_AND_RESPOND, REDELEGATE, CLARIFY_WITH_USER, ESCALATE_OR_REDIRECT, or OUT_OF_SCOPE.',
    'Follow this exact output format (keep Reasoning under 2 short sentences in Portuguese):',
    '**Reasoning:** <short explanation in Portuguese>',
    '**Verdict:** <ONE_VERDICT>',
    '**Result:** <integer 1 to 5>',
    '',
    `USER QUESTION: ${params.originalQuery}`,
    params.rollingSummary ? `CONVERSATION SUMMARY: ${params.rollingSummary}` : '',
    `SUBAGENT: ${params.subagentId}`,
    `SUBAGENT RESPONSE: ${params.subagentAnswer}`,
    `OTHER AVAILABLE CANDIDATES: ${params.remainingCandidates.join(', ') || 'none'}`
  ].filter(Boolean).join('\n');

  try {
    const res = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: DECISION_MODEL,
        messages: [{ role: 'user', content: prompt }],
        stream: false,
        options: {
          temperature: 0,
          num_predict: 180
        }
      }),
      signal: AbortSignal.timeout(DECISION_TIMEOUT_MS)
    });

    if (!res.ok) {
      throw new Error(`Selene Mini HTTP ${res.status}`);
    }

    const data = (await res.json()) as { message?: { content?: string } };
    const content = data.message?.content?.trim() || '';
    if (!content) return null;

    const parsed = parseSeleneOutput(content, params.remainingCandidates);
    return {
      verdict: parsed.verdict,
      score: Number((parsed.rubric_score / 5).toFixed(2)),
      rubric_score: parsed.rubric_score,
      confidence: parsed.confidence,
      reason: parsed.reason,
      missing_info: [],
      next_candidate: parsed.verdict === 'REDELEGATE' ? params.remainingCandidates[0] : undefined,
      decision_model: DECISION_MODEL,
      escalated: false
    };
  } catch {
    return null;
  }
}
