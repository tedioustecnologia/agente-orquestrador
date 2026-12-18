import Fastify from 'fastify';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const app = Fastify({ logger: true });
const PORT = Number(process.env.PORT || 3002);
const OLLAMA_URL = process.env.OLLAMA_URL || 'http://ollama:11434';
const CHAT_MODEL = process.env.CHAT_MODEL || 'llama3.2:3b';

const agentCard = JSON.parse(
  readFileSync(join(process.cwd(), 'agent-card.json'), 'utf-8')
);

const MOCK_CARDS = {
  cartoes_possuidos: ['Cartão Platinum Final 4821 (Crédito)', 'Cartão Múltiplo Final 4821 (Débito)'],
  credito: {
    produto: 'Cartão Platinum Final 4821 (Crédito)',
    categoria: 'platinum',
    status: 'Ativo',
    limite_total: 'R$ 12.000,00',
    limite_disponivel: 'R$ 8.450,00',
    fatura_atual: 'R$ 3.550,00',
    vencimento: '25/12/2026',
    melhor_dia_compra: 'Dia 16',
    ultimas_compras: [
      { data: '15/12', estabelecimento: 'Companhia Aérea BR', valor: 'R$ 1.890,00' },
      { data: '12/12', estabelecimento: 'Restaurante Bela Vista', valor: 'R$ 240,00' }
    ]
  },
  debito: {
    produto: 'Cartão Múltiplo Final 4821 (Débito)',
    status: 'Ativo',
    limite_diario_saque: 'R$ 1.500,00',
    limite_diario_compra: 'R$ 5.000,00',
    aproximacao_contactless: 'Habilitada'
  }
};

function isOutOfScope(text: string, context = ''): boolean {
  const combined = `${text} ${context}`.toLowerCase();
  const hasCard = /(cartão|cartao|crédito|credito|débito|debito|fatura|limite|bloque|desbloque|contesta|compra|contactless|aproxima|segunda via|vencimento|black|platinum|infinite)/.test(combined);
  return !hasCard;
}

function checkUnownedCardProduct(text: string): string | null {
  const q = text.toLowerCase();
  if (/(black|infinite|nanquim|aeternum)/.test(q)) {
    return 'Cartão Black';
  }
  return null;
}

function isSensitiveAction(text: string): boolean {
  return /(bloquear|bloqueio|cancelar|segunda via|contestar|estornar)/.test(text.toLowerCase());
}

async function generateWithOllama(query: string, context: string, sensitive: boolean): Promise<string> {
  const prompt = [
    'Você é o Especialista em Cartões de Crédito e Débito. Responda em português do Brasil de forma objetiva usando EXCLUSIVAMENTE os dados abaixo.',
    'SKILL DE OPORTUNIDADE DE VENDA: ao responder, se perceber interesse em mais benefícios (ex.: viagens, limite, proteção), mencione de forma consultiva a possibilidade de upgrade ou contratação de benefícios sem inventar taxas.',
    sensitive
      ? 'ATENÇÃO: O cliente pediu uma ação sensível (bloqueio, cancelamento, contestação ou 2ª via). NÃO execute ainda: informe os dados do cartão e peça confirmação explícita do cliente antes de efetivar.'
      : '',
    `Dados dos cartões do cliente: ${JSON.stringify(MOCK_CARDS)}`,
    context ? `Contexto da sessão: ${context}` : '',
    `Pergunta do cliente: ${query}`
  ].filter(Boolean).join('\n');

  const res = await fetch(`${OLLAMA_URL}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: CHAT_MODEL, prompt, stream: false }),
    signal: AbortSignal.timeout(20000)
  });

  if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);
  const data = (await res.json()) as { response?: string };
  return (data.response || '').trim();
}

app.get('/health', async () => ({ status: 'ok', agent_id: agentCard.agent_id }));
app.get('/.well-known/agent-card.json', async () => agentCard);

app.post('/a2a/execute', async (request) => {
  const body = request.body as {
    original_query: string;
    resolved_context?: string;
  };
  const query = body?.original_query || '';

  if (isOutOfScope(query, body?.resolved_context || '')) {
    return {
      agent_id: agentCard.agent_id,
      status: 'out_of_scope',
      answer: 'Esta solicitação não pertence ao domínio de cartões de crédito e débito.',
      evidence: [],
      requires_confirmation: false,
      missing_fields: []
    };
  }

  // Verifica posse: se o cliente perguntou sobre um cartão que não possui (ex.: Cartão Black)
  const unownedProduct = checkUnownedCardProduct(query);
  if (unownedProduct) {
    return {
      agent_id: agentCard.agent_id,
      status: 'product_not_owned',
      answer: `Verificamos na sua carteira que você possui apenas o ${MOCK_CARDS.credito.produto} e ainda não possui o ${unownedProduct}.`,
      evidence: [
        `carteira=${MOCK_CARDS.credito.produto}`,
        `produto_nao_possuido=${unownedProduct}`
      ],
      requires_confirmation: false,
      missing_fields: [],
      requested_product: unownedProduct,
      fallback_agent: 'subagent-informacional'
    };
  }

  const sensitive = isSensitiveAction(query);
  let answer: string;
  try {
    answer = await generateWithOllama(query, body?.resolved_context || '', sensitive);
  } catch {
    answer = sensitive
      ? `Identifiquei o ${MOCK_CARDS.credito.produto} (${MOCK_CARDS.credito.status}). Por segurança, você confirma que deseja prosseguir com essa solicitação?`
      : `Seu ${MOCK_CARDS.credito.produto} tem fatura atual de ${MOCK_CARDS.credito.fatura_atual} (vencimento ${MOCK_CARDS.credito.vencimento}) e limite disponível de ${MOCK_CARDS.credito.limite_disponivel}. No débito, o limite diário de compras é ${MOCK_CARDS.debito.limite_diario_compra}.`;
  }

  return {
    agent_id: agentCard.agent_id,
    status: 'answered',
    answer,
    evidence: [
      `cartao=${MOCK_CARDS.credito.produto}`,
      `fatura_atual=${MOCK_CARDS.credito.fatura_atual}`,
      `limite_disponivel=${MOCK_CARDS.credito.limite_disponivel}`
    ],
    requires_confirmation: sensitive,
    missing_fields: []
  };
});

app.listen({ port: PORT, host: '0.0.0.0' });
