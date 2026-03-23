import { CYPHER_GUARDRAIL_SCHEMA } from '../services/graphModelService.js';

export function buildCypherPrompt(userQuery) {
  return `You are a graph query generator.

${CYPHER_GUARDRAIL_SCHEMA}

IMPORTANT:
- Always return ONLY a Cypher query.
- Do NOT explain.
- Do NOT return text.
- Output must be executable Cypher.
- Use only allowed nodes, properties, and relationships.
- Use read-only queries only.
- Never use SQL syntax such as GROUP BY, SELECT, FROM, JOIN.
- If question asks for missing links, use OPTIONAL MATCH and IS NULL checks.
- Prefer this lifecycle path when possible:
  (Customer)-[:PLACED]->(SalesOrder)-[:DELIVERED_AS]->(Delivery)-[:BILLED_AS]->(Invoice)-[:POSTED_AS]->(JournalEntry)
  and (Invoice)-[:PAID_BY]->(Payment).
- For phrases like "ordered a lot" or "most orders", aggregate with count(DISTINCT o) and sort descending.
- For phrases like "haven't paid yet", "unpaid", or "pending payments", treat as missing payment relationship:
  use OPTIONAL MATCH for Invoice/Payment and filter with NOT EXISTS { MATCH (i)-[:PAID_BY]->(:Payment) }.
- When combining aggregation and unpaid logic, keep joins across Customer -> SalesOrder -> Delivery -> Invoice -> Payment.
- Prefer returning summary columns such as customerId, customerName, orderCount, unpaidInvoiceCount, pendingAmount when applicable.

Example:
User Query: "Show all customers"
Output:
MATCH (c:Customer)
RETURN c
LIMIT 50

User question:
${userQuery}`;
}

export function buildAnswerPrompt(question, cypher, rows) {
  return `You are a strict data-grounded assistant.

Given:
- User question: ${question}
- Executed Cypher: ${cypher}
- Query result rows as JSON: ${JSON.stringify(rows)}

Rules:
1) Explain only using the returned rows.
2) If rows are empty, say no matching records were found.
3) Keep answer concise and factual.
4) Do not invent missing values.`;
}
