import { readFileSync } from 'node:fs';
import { join } from 'node:path';

interface SkillIndexEntry {
  id: string;
  title: string;
  file: string;
  trigger_keywords: string[];
}

export interface InstantiatedSkill {
  id: string;
  title: string;
  reason: string;
  instructions: string;
}

const SKILLS_DIR = join(process.cwd(), 'skills');
const skillIndex: SkillIndexEntry[] = JSON.parse(
  readFileSync(join(SKILLS_DIR, 'index.json'), 'utf-8')
);

export function loadSkillById(id: string, reason: string): InstantiatedSkill | null {
  const entry = skillIndex.find((s) => s.id === id);
  if (!entry) return null;
  const instructions = readFileSync(join(SKILLS_DIR, entry.file), 'utf-8');
  return {
    id: entry.id,
    title: entry.title,
    reason,
    instructions
  };
}

export function instantiateTurnSkill(message: string): InstantiatedSkill | null {
  const lower = message.toLowerCase();

  for (const entry of skillIndex) {
    const matched = entry.trigger_keywords.find((kw) => lower.includes(kw));
    if (matched) {
      if (
        entry.id === 'skill-desambiguacao' &&
        /(saldo|extrato|cartão|cartao|fatura|limite|seguro|apólice|apolice|sinistro|violenta|violência|black)/.test(lower)
      ) {
        continue;
      }
      const instructions = readFileSync(join(SKILLS_DIR, entry.file), 'utf-8');
      return {
        id: entry.id,
        title: entry.title,
        reason: `Gatilho detectado na rodada: "${matched}"`,
        instructions
      };
    }
  }

  return null;
}
