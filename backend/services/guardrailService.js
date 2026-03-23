const DOMAIN_KEYWORDS = [
  'customer',
  'order',
  'sales order',
  'order item',
  'product',
  'delivery',
  'invoice',
  'billing document',
  'journal entry',
  'payment',
  'billing',
  'trace',
  'lifecycle',
  'missing'
];

const FORBIDDEN_HINTS = [
  'poem',
  'story',
  'weather',
  'capital of',
  'recipe',
  'joke',
  'movie',
  'sports'
];

export const GUARDRAIL_MESSAGE = 'This system is designed to answer questions related to the dataset only.';

export function validateUserQuery(text) {
  const normalized = (text || '').toLowerCase().trim();

  if (!normalized) {
    return { allowed: false, reason: 'empty_query' };
  }

  if (FORBIDDEN_HINTS.some((w) => normalized.includes(w))) {
    return { allowed: false, reason: 'out_of_domain_keyword' };
  }

  const isInDomain = DOMAIN_KEYWORDS.some((w) => normalized.includes(w));
  if (!isInDomain) {
    return { allowed: false, reason: 'domain_mismatch' };
  }

  return { allowed: true };
}
