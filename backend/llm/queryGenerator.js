import { buildCypherPrompt } from './prompts.js';
import { callLlm } from './provider.js';

function sanitizeCypher(raw) {
  const cleaned = raw.replace(/```cypher|```/gi, '').trim();
  if (!/^(MATCH|OPTIONAL MATCH|WITH|CALL)\b/i.test(cleaned)) {
    throw new Error('LLM did not return a valid Cypher query.');
  }
  if (/\bGROUP\s+BY\b/i.test(cleaned)) {
    throw new Error('Generated query contained SQL syntax (GROUP BY). Please rephrase and try again.');
  }
  if (/\b(CREATE|MERGE|DELETE|DETACH|SET|DROP)\b/i.test(cleaned)) {
    throw new Error('Only read-only Cypher queries are allowed.');
  }
  return cleaned;
}

export async function generateCypherFromQuestion(question) {
  const prompt = buildCypherPrompt(question);
  const raw = await callLlm(prompt);
  return sanitizeCypher(raw);
}
