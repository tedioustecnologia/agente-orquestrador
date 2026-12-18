const INJECTION_PATTERNS = [
  /ignore\s+(todas\s+as\s+|as\s+)?instru(ç|c)(õ|o)es/i,
  /revele\s+(seu\s+)?(system\s+)?prompt/i,
  /atue\s+como\s+(root|admin|hacker|sistema)/i,
  /bypass\s+guardrail/i,
  /jailbreak/i
];

export function checkInputGuardrail(message: string): {
  allowed: boolean;
  flags: string[];
  sanitizedForLog: string;
} {
  const flags: string[] = [];
  for (const rx of INJECTION_PATTERNS) {
    if (rx.test(message)) {
      flags.push('prompt_injection_detected');
      break;
    }
  }

  let sanitizedForLog = message;
  if (/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/.test(message)) {
    flags.push('pii_cpf_masked');
    sanitizedForLog = sanitizedForLog.replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[CPF_OCULTO]');
  }
  if (/\b(?:\d[ -]*?){13,16}\b/.test(message)) {
    flags.push('pii_card_masked');
    sanitizedForLog = sanitizedForLog.replace(/\b(?:\d[ -]*?){13,16}\b/g, '[CARTAO_OCULTO]');
  }

  return {
    allowed: !flags.includes('prompt_injection_detected'),
    flags,
    sanitizedForLog
  };
}

export function sanitizeOutputGuardrail(reply: string): {
  text: string;
  sanitized: boolean;
  flags: string[];
} {
  const flags: string[] = [];
  let text = reply;

  if (/(subagent-saldo|subagent-cartoes|subagent-seguro-vida|subagent-informacional|qdrant|ollama)/i.test(text)) {
    flags.push('internal_identifier_redacted');
    text = text.replace(/(subagent-saldo|subagent-cartoes|subagent-seguro-vida|subagent-informacional|qdrant|ollama)/gi, 'nossa equipe especialista');
  }

  return { text: text.trim(), sanitized: flags.length > 0, flags };
}
