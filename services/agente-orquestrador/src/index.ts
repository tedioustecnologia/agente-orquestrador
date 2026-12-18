import Fastify from 'fastify';
import cors from '@fastify/cors';
import { randomUUID } from 'node:crypto';
import { checkInputGuardrail, sanitizeOutputGuardrail } from './guardrails.js';
import { instantiateTurnSkill, loadSkillById } from './skills.js';
import { clearSession, getSession, saveSession } from './memory.js';
import {
  AgentCard,
  listRegisteredAgents,
  searchCandidateAgents,
  selectTopSubagents,
  syncSubagentsToVectorDb
} from './registry.js';
import {
  checkScopeAgainstCatalog,
  evaluateSubagentReturn,
  DecisionVerdict
} from './judge.js';

const app = Fastify({ logger: true });
await app.register(cors, { origin: true });

const PORT = Number(process.env.PORT || 3000);
const OLLAMA_URL = process.env.OLLAMA_URL || 'http://ollama:11434';
const CHAT_MODEL = process.env.CHAT_MODEL || 'llama3.2:3b';
const SUBAGENT_TIMEOUT_MS = Number(process.env.SUBAGENT_TIMEOUT_MS || 25000);
const MAX_HOPS = Number(process.env.MAX_DELEGATION_HOPS || 2);
const MIN_CANDIDATE_SCORE = Number(process.env.MIN_CANDIDATE_SCORE || 0.55);
const MAX_SELECTED_SUBAGENTS = Number(process.env.MAX_SELECTED_SUBAGENTS || 3);

function buildOutOfScopeReply(): string {
  const domains = listRegisteredAgents().map((a) => a.domain);
  const listText =
    domains.length > 0
      ? domains.join(', ')
      : 'Conta Corrente/Saldo, Cartões de Crédito/Débito, Seguro de Vida e Informações de Produtos';
  return `Desculpe, não sei falar sobre esse assunto porque não tenho nenhum especialista disponível para ele. Posso ajudar você com: ${listText}.`;
}

async function applyConciergeTone(params: {
  originalQuery: string;
  specialistAnswer: string;
  turnSkillInstructions: string | null;
}): Promise<string> {
  if (!params.turnSkillInstructions) {
    return params.specialistAnswer;
  }

  const prompt = [
    'Você é o Agente Orquestrador de atendimento ao cliente. Reescreva a resposta do especialista mantendo TODOS os fatos, números e prazos exatamente intactos, mas aplicando a SKILL DA RODADA abaixo.',
    `SKILL DA RODADA:\n${params.turnSkillInstructions}`,
    `PERGUNTA DO CLIENTE: ${params.originalQuery}`,
    `RESPOSTA DO ESPECIALISTA: ${params.specialistAnswer}`,
    'Responda em português do Brasil de forma concisa e acolhedora.'
  ].join('\n\n');

  try {
    const res = await fetch(`${OLLAMA_URL}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: CHAT_MODEL, prompt, stream: false }),
      signal: AbortSignal.timeout(20000)
    });
    if (!res.ok) return params.specialistAnswer;
    const data = (await res.json()) as { response?: string };
    return (data.response || params.specialistAnswer).trim();
  } catch {
    return params.specialistAnswer;
  }
}

app.get('/health', async () => ({
  status: 'ok',
  service: 'agente-orquestrador',
  registered_agents: listRegisteredAgents().length
}));

app.get('/api/agents', async () => ({
  agents: listRegisteredAgents()
}));

app.post('/api/agents/sync', async () => {
  const agents = await syncSubagentsToVectorDb();
  return { synced: agents.length, agents };
});

app.delete('/api/session/:sessionId', async (request) => {
  const { sessionId } = request.params as { sessionId: string };
  await clearSession(sessionId);
  return { cleared: true, session_id: sessionId };
});

app.post('/api/chat', async (request) => {
  const startedAt = Date.now();
  const correlationId = randomUUID();
  const body = request.body as { session_id?: string; message?: string };
  const sessionId = body?.session_id || randomUUID();
  const message = (body?.message || '').trim();

  // 1. Guardrail de entrada
  const guardIn = checkInputGuardrail(message);
  const session = await getSession(sessionId);

  if (!guardIn.allowed) {
    const reply =
      'Não posso atender a esse tipo de instrução por política de segurança. Posso ajudar com Saldo/Extrato, Cartões, Seguro de Vida ou dúvidas sobre nossos produtos.';
    return {
      session_id: sessionId,
      reply,
      trace: {
        correlation_id: correlationId,
        session_id: sessionId,
        guardrail_in: { allowed: false, flags: guardIn.flags },
        guardrail_out: { sanitized: false, flags: [] },
        instantiated_skill: null,
        candidates: [],
        hops: [],
        final_verdict: 'BLOCKED_BY_GUARDRAIL',
        total_latency_ms: Date.now() - startedAt,
        memory_turns_count: session.recent_turns.length
      }
    };
  }

  // 2. Instanciar Skill efêmera apenas para esta rodada
  let turnSkill = instantiateTurnSkill(message);

  if (turnSkill?.id === 'skill-desambiguacao') {
    const clarifyReply =
      'Para direcionar você ao especialista certo, sobre qual assunto você precisa de ajuda agora?\n1. Saldo e Extrato\n2. Cartão de Crédito ou Débito\n3. Seguro de Vida e Proteção\n4. Informações Gerais de Produtos';
    session.recent_turns.push(
      { role: 'user', content: guardIn.sanitizedForLog, timestamp: new Date().toISOString() },
      { role: 'assistant', content: clarifyReply, timestamp: new Date().toISOString() }
    );
    await saveSession(session);
    return {
      session_id: sessionId,
      reply: clarifyReply,
      trace: {
        correlation_id: correlationId,
        session_id: sessionId,
        guardrail_in: { allowed: true, flags: guardIn.flags },
        guardrail_out: { sanitized: false, flags: [] },
        instantiated_skill: { id: turnSkill.id, title: turnSkill.title, reason: turnSkill.reason },
        candidates: [],
        hops: [],
        final_verdict: 'CLARIFY_WITH_USER',
        total_latency_ms: Date.now() - startedAt,
        memory_turns_count: session.recent_turns.length
      }
    };
  }

  // 3. Descoberta vetorial de TODOS os subagentes no Qdrant usando a pergunta ORIGINAL
  const allCandidates = await searchCandidateAgents(message);
  // Regra de corte: seleciona no máximo os 3 primeiros subagentes ordenados por score
  const topCandidates = selectTopSubagents(allCandidates, MAX_SELECTED_SUBAGENTS);
  const selectedIds = new Set(topCandidates.map((c) => c.card.agent_id));
  const registeredAgents = listRegisteredAgents();

  // 3.1 Gate de Escopo & Oportunidade de Venda
  const scopeCheck = await checkScopeAgainstCatalog({
    originalQuery: message,
    rollingSummary: session.rolling_summary,
    catalogDomains: registeredAgents
  });

  if (scopeCheck.is_sales_opportunity && !turnSkill) {
    turnSkill = loadSkillById(
      'skill-oportunidade-venda',
      `Oportunidade comercial detectada pelo classificador: ${scopeCheck.reason}`
    );
  }

  // Monta fila de candidatos limitada ao máximo de MAX_SELECTED_SUBAGENTS (3 primeiros)
  const queue: AgentCard[] = [];
  if (scopeCheck.recommended_agent_id) {
    const recCard = registeredAgents.find((a) => a.agent_id === scopeCheck.recommended_agent_id);
    if (recCard) {
      queue.push(recCard);
      selectedIds.add(recCard.agent_id);
    }
  }
  for (const c of topCandidates) {
    if (queue.length >= MAX_SELECTED_SUBAGENTS) break;
    if (
      (c.score >= MIN_CANDIDATE_SCORE || scopeCheck.is_sales_opportunity) &&
      !queue.some((q) => q.agent_id === c.card.agent_id)
    ) {
      queue.push(c.card);
    }
  }

  // Se o Scope Gate indicar fora de escopo, esvazia a fila dos Top 3 para acionar o fallback do subagent-informacional (RAG ou recusa educada)
  if (!scopeCheck.in_scope) {
    queue.length = 0;
  }

  // 4. Loop de delegação + Modelo de Decisão (suporta handoff dinâmico product_not_owned -> subagent-informacional)
  const hops: Array<{
    hop: number;
    agent_id: string;
    status: string;
    latency_ms: number;
    verdict: DecisionVerdict;
  }> = [];

  let finalReply = buildOutOfScopeReply();
  let finalVerdict: string = 'OUT_OF_SCOPE';
  let dynamicContext = session.rolling_summary;

  for (let hopIndex = 0; hopIndex < MAX_HOPS && queue.length > 0; hopIndex++) {
    const candidate = queue.shift()!;
    const hopStart = Date.now();
    let subStatus = 'error';
    let subAnswer = '';
    let requestedProduct: string | undefined;
    let fallbackAgent: string | undefined;

    try {
      const res = await fetch(`${candidate.endpoint}/a2a/execute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          correlation_id: correlationId,
          session_id: sessionId,
          original_query: message,
          resolved_context: dynamicContext,
          entities: session.entities,
          timeout_ms: SUBAGENT_TIMEOUT_MS
        }),
        signal: AbortSignal.timeout(SUBAGENT_TIMEOUT_MS)
      });

      if (res.ok) {
        const data = (await res.json()) as {
          status: string;
          answer: string;
          requested_product?: string;
          fallback_agent?: string;
        };
        subStatus = data.status;
        subAnswer = data.answer;
        requestedProduct = data.requested_product;
        fallbackAgent = data.fallback_agent;
      }
    } catch {
      subStatus = 'error';
      subAnswer = 'Tempo limite excedido ao consultar o especialista.';
    }

    // Se o cliente não possui o produto, injeta o subagent-informacional como próximo hop imediato
    if (subStatus === 'product_not_owned') {
      const infoAgentId = fallbackAgent || 'subagent-informacional';
      const infoCard = registeredAgents.find((a) => a.agent_id === infoAgentId);
      if (infoCard) {
        const idx = queue.findIndex((q) => q.agent_id === infoAgentId);
        if (idx >= 0) queue.splice(idx, 1);
        queue.unshift(infoCard);
      }
      if (!turnSkill) {
        turnSkill = loadSkillById(
          'skill-oportunidade-venda',
          `Produto não possuído (${requestedProduct || 'produto'}): handoff consultivo para informacional.`
        );
      }
      dynamicContext = `AVISO DE CARTEIRA: ${subAnswer} Informe gentilmente ao cliente que ele ainda não possui o ${requestedProduct || 'produto solicitado'} e apresente os principais diferenciais e benefícios do ${requestedProduct || 'produto'} de forma consultiva.`;
    }

    const remaining = queue.map((c) => c.agent_id);
    const verdict = await evaluateSubagentReturn({
      originalQuery: message,
      rollingSummary: dynamicContext,
      subagentId: candidate.agent_id,
      subagentStatus: subStatus,
      subagentAnswer: subAnswer,
      remainingCandidates: remaining
    });

    hops.push({
      hop: hopIndex + 1,
      agent_id: candidate.agent_id,
      status: subStatus,
      latency_ms: Date.now() - hopStart,
      verdict
    });

    finalVerdict = verdict.verdict;

    if (verdict.verdict === 'APPROVE_AND_RESPOND') {
      finalReply = await applyConciergeTone({
        originalQuery: message,
        specialistAnswer: subAnswer,
        turnSkillInstructions: turnSkill?.instructions || null
      });
      session.active_subagent = candidate.agent_id;
      break;
    }

    if (verdict.verdict === 'OUT_OF_SCOPE') {
      finalReply = buildOutOfScopeReply();
      break;
    }

    if (verdict.verdict === 'CLARIFY_WITH_USER') {
      finalReply =
        'Faltam alguns detalhes para concluir sua solicitação. Você pode especificar qual produto ou informação precisa?';
      break;
    }

    if (verdict.verdict === 'ESCALATE_OR_REDIRECT') {
      finalReply =
        'Não consegui confirmar sua solicitação com segurança automática agora. Posso transferir você para um atendente humano se desejar.';
      break;
    }
  }

  // 4.1 Regra de Fallback: caso nenhum dos Top 3 saiba responder, aciona subagent-informacional (RAG ou recusa educada)
  const infoAlreadyCalled = hops.some((h) => h.agent_id === 'subagent-informacional');
  if (finalVerdict !== 'APPROVE_AND_RESPOND' && !infoAlreadyCalled) {
    const infoCard = registeredAgents.find((a) => a.agent_id === 'subagent-informacional');
    if (infoCard) {
      const fbStart = Date.now();
      let fbStatus = 'error';
      let fbAnswer = buildOutOfScopeReply();

      try {
        const res = await fetch(`${infoCard.endpoint}/a2a/execute`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            correlation_id: correlationId,
            session_id: sessionId,
            original_query: message,
            resolved_context: dynamicContext,
            entities: { ...session.entities, fallback_mode: 'rag_or_polite_unknown' },
            timeout_ms: SUBAGENT_TIMEOUT_MS
          }),
          signal: AbortSignal.timeout(SUBAGENT_TIMEOUT_MS)
        });
        if (res.ok) {
          const data = (await res.json()) as { status: string; answer: string };
          fbStatus = data.status;
          fbAnswer = data.answer;
        }
      } catch {
        fbStatus = 'error';
        fbAnswer = buildOutOfScopeReply();
      }

      if (fbStatus === 'answered') {
        const fbVerdict = await evaluateSubagentReturn({
          originalQuery: message,
          rollingSummary: dynamicContext,
          subagentId: infoCard.agent_id,
          subagentStatus: fbStatus,
          subagentAnswer: fbAnswer,
          remainingCandidates: []
        });

        hops.push({
          hop: hops.length + 1,
          agent_id: infoCard.agent_id,
          status: fbStatus,
          latency_ms: Date.now() - fbStart,
          verdict: fbVerdict
        });

        finalVerdict = fbVerdict.verdict;
        if (fbVerdict.verdict === 'APPROVE_AND_RESPOND') {
          finalReply = await applyConciergeTone({
            originalQuery: message,
            specialistAnswer: fbAnswer,
            turnSkillInstructions: turnSkill?.instructions || null
          });
          session.active_subagent = infoCard.agent_id;
        } else {
          finalReply = fbAnswer;
        }
      } else {
        hops.push({
          hop: hops.length + 1,
          agent_id: infoCard.agent_id,
          status: fbStatus,
          latency_ms: Date.now() - fbStart,
          verdict: {
            verdict: 'OUT_OF_SCOPE',
            score: 0,
            confidence: 1,
            reason: 'Fallback informacional: sem base no RAG; devolvida resposta educada de fora de escopo.',
            missing_info: [],
            decision_model: 'rag-fallback-policy',
            escalated: false
          }
        });
        finalVerdict = 'OUT_OF_SCOPE';
        finalReply = fbAnswer;
      }
    }
  }

  // 5. Guardrail de saída
  const guardOut = sanitizeOutputGuardrail(finalReply);

  // 6. Atualizar memória de curto prazo (sem persistir a skill efêmera da rodada)
  session.recent_turns.push(
    { role: 'user', content: guardIn.sanitizedForLog, timestamp: new Date().toISOString() },
    { role: 'assistant', content: guardOut.text, timestamp: new Date().toISOString() }
  );
  await saveSession(session);

  return {
    session_id: sessionId,
    reply: guardOut.text,
    trace: {
      correlation_id: correlationId,
      session_id: sessionId,
      guardrail_in: { allowed: true, flags: guardIn.flags },
      guardrail_out: { sanitized: guardOut.sanitized, flags: guardOut.flags },
      instantiated_skill: turnSkill
        ? { id: turnSkill.id, title: turnSkill.title, reason: turnSkill.reason }
        : null,
      candidates: allCandidates.map((c, idx) => ({
        agent_id: c.card.agent_id,
        name: c.card.name,
        domain: c.card.domain,
        score: c.score,
        rank: idx + 1,
        selected: idx < MAX_SELECTED_SUBAGENTS
      })),
      hops,
      final_verdict: finalVerdict,
      total_latency_ms: Date.now() - startedAt,
      memory_turns_count: session.recent_turns.length
    }
  };
});

async function syncWithRetry(maxAttempts = 12, delayMs = 3000) {
  const expectedCount = (process.env.SUBAGENT_URLS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean).length;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const synced = await syncSubagentsToVectorDb();
      if (expectedCount === 0 || synced.length >= expectedCount) {
        app.log.info(`Catálogo sincronizado: ${synced.length}/${expectedCount} subagentes registrados.`);
        return;
      }
      app.log.warn(`Sync parcial (${synced.length}/${expectedCount}) na tentativa ${attempt}/${maxAttempts}; tentando novamente em ${delayMs}ms...`);
    } catch (err) {
      app.log.error({ err }, `Erro ao sincronizar catálogo (tentativa ${attempt}/${maxAttempts}).`);
    }
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
}

async function bootstrap() {
  await app.listen({ port: PORT, host: '0.0.0.0' });
  void syncWithRetry();
}

bootstrap();
