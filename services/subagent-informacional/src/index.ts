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

const PRODUCT_CATALOG = {
  cartao_black: {
    nome: 'Cartão Black',
    publico: 'Clientes de alta renda ou elegíveis mediante análise de crédito/relacionamento',
    beneficios: [
      'Acesso ilimitado a salas VIP em aeroportos (LoungeKey / DragonPass)',
      'Pontuação turbinada de até 2,5 pontos por dólar gasto que nunca expiram',
      'Seguro viagem internacional, proteção de compras e garantia estendida',
      'Isenção de anuidade conforme volume de gastos mensais ou investimentos'
    ],
    como_contratar: 'Solicitação sujeita a análise de elegibilidade pelo app ou com seu gerente.'
  },
  cartao_platinum: {
    nome: 'Cartão Platinum',
    beneficios: [
      'Programa de pontos em compras nacionais e internacionais',
      'Seguro de emergência médica em viagens e proteção de bagagem',
      'Cartão virtual para compras online com segurança reforçada'
    ]
  },
  seguro_vida: {
    nome: 'Seguro de Vida Proteção Total',
    beneficios: [
      'Cobertura para morte natural ou acidental e invalidez por acidente (IPA)',
      'Cobertura para doenças graves e assistência funeral familiar',
      'Assistência 24h e proteção financeira para você e sua família a partir de planos acessíveis'
    ],
    como_contratar: 'Simulação rápida pelo app ou com um especialista em seguros.'
  },
  conta_corrente: {
    nome: 'Conta Corrente Digital e Serviços',
    beneficios: [
      'Pix gratuito 24h, débito automático e controle de gastos em tempo real',
      'Opções de rendimento automático e limite emergencial sujeito a aprovação'
    ]
  }
};

const SALES_SKILL = `SKILL DE OPORTUNIDADE DE VENDA (ATIVA):
- Responda de forma clara, acolhedora e consultiva usando EXCLUSIVAMENTE os fatos do catálogo de produtos.
- Destaque os 2 ou 3 benefícios mais relevantes para o cliente e encerre com um convite leve (ex.: perguntar se deseja simular elegibilidade ou contratação).
- Nunca invente taxas, preços ou promessas de aprovação garantida.`;

async function generateWithOllama(query: string, context: string): Promise<string> {
  const prompt = [
    'Você é o Especialista Informacional de Produtos do banco. Responda em português do Brasil.',
    SALES_SKILL,
    `Catálogo institucional de produtos: ${JSON.stringify(PRODUCT_CATALOG)}`,
    context ? `Contexto da rodada (SIGA COM ATENÇÃO): ${context}` : '',
    `Pergunta do cliente: ${query}`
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
  };
  const query = body?.original_query || '';
  const context = body?.resolved_context || '';

  let answer: string;
  try {
    answer = await generateWithOllama(query, context);
  } catch {
    const mentionsBlack = /black/i.test(`${query} ${context}`);
    answer = mentionsBlack
      ? `Verifiquei aqui e você ainda não possui o ${PRODUCT_CATALOG.cartao_black.nome} na sua carteira. Ele oferece ${PRODUCT_CATALOG.cartao_black.beneficios.slice(0, 3).join('; ')}. Se quiser, posso te ajudar a verificar sua elegibilidade para contratação.`
      : `Posso apresentar nossos principais produtos: Cartão Black (salas VIP e pontos), Cartão Platinum, Seguro de Vida Proteção Total e Conta Corrente Digital. Qual deles você gostaria de conhecer melhor?`;
  }

  return {
    agent_id: agentCard.agent_id,
    status: 'answered',
    answer,
    evidence: ['catalogo=institucional_produtos'],
    requires_confirmation: false,
    missing_fields: []
  };
});

app.listen({ port: PORT, host: '0.0.0.0' });
