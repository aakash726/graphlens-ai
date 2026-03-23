import { buildAnswerPrompt } from './prompts.js';
import { callLlm } from './provider.js';

function fallbackAnswer(rows) {
  const preview = rows.slice(0, 5);
  return `Returned ${rows.length} row(s). Top results: ${JSON.stringify(preview)}`;
}

export async function formatAnswer(question, cypher, rows) {
  if (!rows || rows.length === 0) {
    return 'No matching records were found in the dataset for this question.';
  }

  const prompt = buildAnswerPrompt(question, cypher, rows);
  try {
    return await callLlm(prompt);
  } catch {
    return fallbackAnswer(rows);
  }
}
