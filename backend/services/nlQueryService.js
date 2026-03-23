import { generateCypherFromQuestion } from '../llm/queryGenerator.js';
import { formatAnswer } from '../llm/answerFormatter.js';
import { GUARDRAIL_MESSAGE, validateUserQuery } from './guardrailService.js';
import { executeCypher } from './queryExecutionService.js';
import { getTemplateCypher } from './queryTemplateService.js';

export async function runNaturalLanguageQuery(question) {
  const validation = validateUserQuery(question);
  if (!validation.allowed) {
    return {
      allowed: false,
      message: GUARDRAIL_MESSAGE
    };
  }

  const cypher = getTemplateCypher(question) || (await generateCypherFromQuestion(question));
  const rows = await executeCypher(cypher);
  const answer = await formatAnswer(question, cypher, rows);

  return {
    allowed: true,
    answer,
    cypher,
    rows
  };
}
