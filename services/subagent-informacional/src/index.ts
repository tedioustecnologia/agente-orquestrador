import Fastify from 'fastify';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const app = Fastify({ logger: true });
const PORT = Number(process.env.PORT || 3004);
const OLLAMA_URL = process.env.OLLAMA_URL || 'http://ollama:11434';
const CHAT_MODEL = process.env.CHAT_MODEL || 'llama3.2:3b';

const agentCard = JSON.parse(
  readFileSync(join(process.cwd(), 'agent-card.json'), 'utf-8')
);

interface RagDocument {
  id: string;
  title: string;
  keywords: string[];
  content: string;
}

const RAG_KNOWLEDGE_BASE: RagDocument[] = [
  {
    id: 'rag-cartao-black',
    title: 'Cartão Black',
    keywords: ['black', 'cartao black', 'cartão black', 'sala vip', 'loungekey', 'dragonpass', 'alta renda', 'pontos', 'anuidade'],
    content:
      'Cartão Black: voltado para clientes de alta renda ou elegíveis mediante análise de crédito/relacionamento. Benefícios: acesso ilimitado a salas VIP em aeroportos (LoungeKey / DragonPass), pontuação turbinada de até 2,5 pontos por dólar gasto que nunca expiram, seguro viagem internacional, proteção de compras e garantia estendida, além de isenção de anuidade conforme volume de gastos mensais ou investimentos. Contratação sujeita a análise de elegibilidade pelo app ou com o gerente.'
  },
  {
    id: 'rag-cartao-platinum',
    title: 'Cartão Platinum',
    keywords: ['platinum', 'cartao platinum', 'cartão platinum', 'cartao virtual', 'cartão virtual', 'bagagem'],
    content:
      'Cartão Platinum: inclui programa de pontos em compras nacionais e internacionais, seguro de emergência médica em viagens, proteção de bagagem e cartão virtual para compras online com segurança reforçada.'
  },
  {
    id: 'rag-seguro-vida',
    title: 'Seguro de Vida Proteção Total',
    keywords: ['seguro de vida', 'protecao', 'proteção', 'apolice', 'apólice', 'beneficiario', 'beneficiário', 'funeral', 'doencas graves', 'doenças graves', 'violencia', 'violência', 'familia', 'família'],
    content:
      'Seguro de Vida Proteção Total: oferece cobertura para morte natural ou acidental, invalidez por acidente (IPA), doenças graves e assistência funeral familiar, com assistência 24h e simulação rápida pelo app ou com especialista em seguros.'
  },
  {
    id: 'rag-conta-corrente',
    title: 'Conta Corrente Digital e Serviços',
    keywords: ['conta corrente', 'abrir conta', 'conta digital', 'debito automatico', 'débito automático', 'rendimento'],
    content:
      'Conta Corrente Digital: conta com Pix gratuito 24h, débito automático, controle de gastos em tempo real, opções de rendimento automático e limite emergencial sujeito a aprovação.'
  },
  {
    id: 'rag-pix-tarifas',
    title: 'Pix, TED e Tarifas Bancárias',
    keywords: ['pix', 'tarifa', 'taxa', 'ted', 'transferencia', 'transferência', 'chave pix', 'limite pix'],
    content:
      'Pix e Tarifas: transferências via Pix para pessoa física são gratuitas 24 horas por dia, todos os dias. O cliente pode cadastrar chaves (CPF, e-mail, celular ou chave aleatória) e ajustar limites diurnos e noturnos direto no aplicativo.'
  },
  {
    id: 'rag-portabilidade-salario',
    title: 'Portabilidade de Salário',
    keywords: ['portabilidade', 'salario', 'salário', 'receber salario', 'receber salário', 'conta salario', 'conta salário'],
    content:
      'Portabilidade de Salário: é gratuita e pode ser solicitada 100% pelo aplicativo informando o CNPJ do empregador e o banco de origem. O prazo de efetivação é de até 10 dias úteis, sem necessidade de ir à agência.'
  },
  {
    id: 'rag-seguranca-golpes',
    title: 'Segurança Digital e Prevenção a Golpes',
    keywords: ['golpe', 'fraude', 'phishing', 'senha', 'token', 'seguranca', 'segurança', 'link suspeito'],
    content:
      'Segurança Digital: o banco nunca solicita senhas, códigos de token ou instalação de aplicativos de acesso remoto por telefone, SMS ou WhatsApp. Em caso de suspeita de golpe, bloqueie o cartão pelo app e acione imediatamente os canais oficiais.'
  },
  {
    id: 'rag-canais-atendimento',
    title: 'Canais e Horários de Atendimento',
    keywords: ['horario', 'horário', 'atendimento', 'telefone', 'agencia', 'agência', 'sac', 'ouvidoria', 'canal'],
    content:
      'Canais de Atendimento: o chat digital e o aplicativo funcionam 24h por dia. O SAC está disponível 24h para cancelamentos, reclamações e informações gerais, e a Ouvidoria atende em dias úteis das 8h às 18h.'
  }
];

const POLITE_UNKNOWN_REPLY =
  'Desculpe, não encontrei informações sobre esse assunto na minha base de conhecimento e ainda não sei responder sobre esse tema. Posso ajudar você com dúvidas sobre nossos produtos e serviços, como Cartão Black, Cartão Platinum, Seguro de Vida, Conta Corrente, Pix, Portabilidade de Salário e Segurança Digital.';

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function retrieveRagDocuments(query: string, context: string): RagDocument[] {
  const haystack = normalizeText(`${query} ${context}`);
  const scored = RAG_KNOWLEDGE_BASE.map((doc) => {
    let score = 0;
    for (const kw of doc.keywords) {
      const normKw = normalizeText(kw);
      if (haystack.includes(normKw)) {
        score += normKw.includes(' ') ? 3 : 2;
      }
    }
    return { doc, score };
  })
    .filter((item) => item.score >= 2)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, 3).map((item) => item.doc);
}

const SALES_AND_RAG_SKILL = `DIRETRIZES DE RAG + OPORTUNIDADE DE VENDA:
- Responda em português do Brasil usando EXCLUSIVAMENTE os documentos recuperados da base RAG abaixo.
- Nunca invente informações, taxas ou promessas que não estejam nos documentos recuperados.
- Quando fizer sentido (ex.: cliente perguntou sobre produto que não possui ou benefícios), destaque 2 ou 3 diferenciais claros e encerre com um convite leve para simular elegibilidade ou contratação.`;

async function generateRagAnswer(query: string, context: string, docs: RagDocument[]): Promise<string> {
  const ragBlock = docs.map((d) => `[${d.id} - ${d.title}]\n${d.content}`).join('\n\n');

  const prompt = [
    'Você é o Especialista Informacional com acesso à base de conhecimento (RAG) do banco.',
    SALES_AND_RAG_SKILL,
    `DOCUMENTOS RECUPERADOS DO RAG:\n${ragBlock}`,
    context ? `CONTEXTO DA RODADA (SIGA COM ATENÇÃO): ${context}` : '',
    `PERGUNTA DO CLIENTE: ${query}`
  ].filter(Boolean).join('\n\n');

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
    entities?: Record<string, string>;
  };
  const query = body?.original_query || '';
  const context = body?.resolved_context || '';

  const docs = retrieveRagDocuments(query, context);

  // Se não há conhecimento no RAG para responder à pergunta, recusa educadamente
  if (docs.length === 0) {
    return {
      agent_id: agentCard.agent_id,
      status: 'out_of_scope',
      answer: POLITE_UNKNOWN_REPLY,
      evidence: ['rag=no_match'],
      requires_confirmation: false,
      missing_fields: []
    };
  }

  let answer: string;
  try {
    answer = await generateRagAnswer(query, context, docs);
  } catch {
    answer = docs.map((d) => d.content).join(' ');
  }

  return {
    agent_id: agentCard.agent_id,
    status: 'answered',
    answer,
    evidence: docs.map((d) => `rag:${d.id}`),
    requires_confirmation: false,
    missing_fields: []
  };
});

app.listen({ port: PORT, host: '0.0.0.0' });
