import Fastify from 'fastify';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const app = Fastify({ logger: true });
const PORT = Number(process.env.PORT || 3003);
const OLLAMA_URL = process.env.OLLAMA_URL || 'http://ollama:11434';
const CHAT_MODEL = process.env.CHAT_MODEL || 'llama3.2:3b';

const agentCard = JSON.parse(
  readFileSync(join(process.cwd(), 'agent-card.json'), 'utf-8')
);

const MOCK_POLICY = {
  apolice: 'SV-2025-884120',
  plano: 'Seguro de Vida Proteção Total',
  status: 'Ativa',
  vigencia: '01/03/2025 a 01/03/2027',
  premio_mensal: 'R$ 74,90 (débito em conta todo dia 10)',
  coberturas: [
    { tipo: 'Morte Natural ou Acidental', capital: 'R$ 250.000,00' },
    { tipo: 'Invalidez Permanente Total ou Parcial por Acidente (IPA)', capital: 'R$ 250.000,00' },
    { tipo: 'Doenças Graves', capital: 'R$ 80.000,00' },
    { tipo: 'Assistência Funeral Familiar', capital: 'Inclusa até R$ 10.000,00' }
  ],
  opcoes_reforco_protecao: [
    'Upgrade de capital segurado para proteção familiar ampliada',
    'Diária por Incapacidade Temporária (DIT) em caso de afastamento por acidente',
    'Assistência 24h emergencial e proteção financeira para imprevistos urbanos'
  ],
  beneficiarios: [
    { nome: 'Ana Paula Costa (Cônjuge)', percentual: '60%' },
    { nome: 'Lucas Costa (Filho)', percentual: '40%' }
  ],
  sinistro_canal: 'Central 24h de Sinistros ou pelo app em Seguros > Acionar Sinistro'
};

function isOutOfScope(text: string, context = ''): boolean {
  const combined = `${text} ${context}`.toLowerCase();
  const hasIns = /(seguro|vida|apólice|apolice|cobertura|beneficiário|beneficiario|sinistro|funeral|capital segurado|carência|carencia|prêmio|premio|violenta|violência|violencia|insegur|assalto|roubo|proteg|proteção|protecao|acidente|família|familia|medo)/.test(combined);
  return !hasIns;
}

async function generateWithOllama(query: string, context: string): Promise<string> {
  const prompt = [
    'Você é o Especialista em Seguro de Vida e Proteção Pessoal. Responda em português do Brasil de forma acolhedora e objetiva usando EXCLUSIVAMENTE os dados abaixo.',
    'SKILL DE OPORTUNIDADE DE VENDA: se o cliente expressar preocupação com violência na rua, insegurança ou proteção familiar sem citar seguro diretamente, acolha a preocupação com empatia, mostre como o Seguro de Vida Proteção Total e as opções de reforço de proteção (IPA, DIT, assistência 24h) trazem tranquilidade financeira para ele e a família, e pergunte se deseja simular um reforço ou conhecer os detalhes.',
    'Nunca invente coberturas, valores ou beneficiários.',
    `Dados e ofertas de proteção: ${JSON.stringify(MOCK_POLICY)}`,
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
      answer: 'Esta solicitação não pertence ao domínio de seguro de vida e proteção pessoal.',
      evidence: [],
      requires_confirmation: false,
      missing_fields: []
    };
  }

  let answer: string;
  try {
    answer = await generateWithOllama(query, body?.resolved_context || '');
  } catch {
    answer = `Entendo sua preocupação com segurança. Para trazer mais tranquilidade financeira para você e sua família, contamos com o ${MOCK_POLICY.plano} (cobertura para morte natural/acidental e invalidez por acidente de R$ 250.000,00, além de opções de reforço como Diária por Incapacidade Temporária e assistência 24h). Gostaria de simular um reforço de cobertura?`;
  }

  return {
    agent_id: agentCard.agent_id,
    status: 'answered',
    answer,
    evidence: [
      `apolice=${MOCK_POLICY.apolice}`,
      `plano=${MOCK_POLICY.plano}`,
      `skill=oportunidade_venda`
    ],
    requires_confirmation: false,
    missing_fields: []
  };
});

app.listen({ port: PORT, host: '0.0.0.0' });
