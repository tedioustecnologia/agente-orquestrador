import Fastify from 'fastify';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const app = Fastify({ logger: true });
const PORT = Number(process.env.PORT || 3001);
const OLLAMA_URL = process.env.OLLAMA_URL || 'http://ollama:11434';
const CHAT_MODEL = process.env.CHAT_MODEL || 'llama3.2:3b';

const agentCard = JSON.parse(
  readFileSync(join(process.cwd(), 'agent-card.json'), 'utf-8')
);

const MOCK_ACCOUNT = {
  conta: 'Ag 1234 / CC 56789-0',
  saldo_disponivel: 'R$ 4.820,50',
  saldo_bloqueado: 'R$ 150,00 (cheque em compensação)',
  limite_conta: 'R$ 2.000,00 (não utilizado)',
  ultimos_lancamentos: [
    { data: '18/12', descricao: 'Pix recebido - Maria Silva', valor: '+R$ 850,00' },
    { data: '17/12', descricao: 'Supermercado Central (Débito)', valor: '-R$ 214,30' },
    { data: '16/12', descricao: 'Conta de Energia (Débito automático)', valor: '-R$ 189,90' }
  ],
  lancamentos_futuros: [
    { data: '20/12', descricao: 'Assinatura Internet Fibra', valor: '-R$ 129,90' }
  ]
};

function isOutOfScope(text: string, context = ''): boolean {
  const combined = `${text} ${context}`.toLowerCase();
  const hasSaldo = /(saldo|extrato|conta|lançamento|lancamento|pix|ted|movimenta|dinheiro|quanto tenho|limite da conta|cheque)/.test(combined);
  return !hasSaldo;
}

async function generateWithOllama(query: string, context: string): Promise<string> {
  const prompt = [
    'Você é o Especialista em Saldo e Extrato. Responda em português do Brasil de forma objetiva e clara usando EXCLUSIVAMENTE os dados abaixo.',
    'Nunca invente valores, datas ou transações que não estejam nos dados.',
    'SKILL DE OPORTUNIDADE DE VENDA: se o cliente mencionar reserva financeira, sobra de dinheiro ou busca por proteção/crédito, responda primeiro aos dados da conta e acrescente uma breve sugestão consultiva sem ser invasivo.',
    `Dados da conta: ${JSON.stringify(MOCK_ACCOUNT)}`,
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
      answer: 'Esta solicitação não pertence ao domínio de saldo e extrato.',
      evidence: [],
      requires_confirmation: false,
      missing_fields: []
    };
  }

  let answer: string;
  try {
    answer = await generateWithOllama(query, body?.resolved_context || '');
  } catch {
    answer = `Na sua conta (${MOCK_ACCOUNT.conta}), o saldo disponível é de ${MOCK_ACCOUNT.saldo_disponivel} (com ${MOCK_ACCOUNT.saldo_bloqueado} bloqueados). Próximo lançamento futuro: ${MOCK_ACCOUNT.lancamentos_futuros[0].descricao} (${MOCK_ACCOUNT.lancamentos_futuros[0].valor} em ${MOCK_ACCOUNT.lancamentos_futuros[0].data}).`;
  }

  return {
    agent_id: agentCard.agent_id,
    status: 'answered',
    answer,
    evidence: [
      `conta=${MOCK_ACCOUNT.conta}`,
      `saldo_disponivel=${MOCK_ACCOUNT.saldo_disponivel}`,
      `saldo_bloqueado=${MOCK_ACCOUNT.saldo_bloqueado}`
    ],
    requires_confirmation: false,
    missing_fields: []
  };
});

app.listen({ port: PORT, host: '0.0.0.0' });
