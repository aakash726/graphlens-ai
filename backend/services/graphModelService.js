export const GRAPH_SCHEMA = {
  nodes: ['Customer', 'SalesOrder', 'OrderItem', 'Product', 'Delivery', 'Invoice', 'JournalEntry', 'Payment'],
  relationships: [
    '(:Customer)-[:PLACED]->(:SalesOrder)',
    '(:SalesOrder)-[:HAS_ITEM]->(:OrderItem)',
    '(:OrderItem)-[:OF_PRODUCT]->(:Product)',
    '(:SalesOrder)-[:DELIVERED_AS]->(:Delivery)',
    '(:Delivery)-[:BILLED_AS]->(:Invoice)',
    '(:Invoice)-[:POSTED_AS]->(:JournalEntry)',
    '(:JournalEntry)-[:SETTLED_BY]->(:Payment)',
    '(:Invoice)-[:PAID_BY]->(:Payment)'
  ]
};

export const CYPHER_GUARDRAIL_SCHEMA = `
Allowed nodes:
- Customer(customerId, name, region)
- SalesOrder(orderId, customerId, orderDate, status)
- OrderItem(orderItemId, quantity, lineAmount)
- Product(productId, name, category, unitPrice)
- Delivery(deliveryId, deliveryDate, status)
- Invoice(invoiceId, invoiceDate, totalAmount)
- JournalEntry(journalEntryId, accountingDocument, postingDate, amountInTransactionCurrency)
- Payment(paymentId, paymentDate, amount, method, status)

Allowed relationships:
- (Customer)-[:PLACED]->(SalesOrder)
- (SalesOrder)-[:HAS_ITEM]->(OrderItem)
- (OrderItem)-[:OF_PRODUCT]->(Product)
- (SalesOrder)-[:DELIVERED_AS]->(Delivery)
- (Delivery)-[:BILLED_AS]->(Invoice)
- (Invoice)-[:POSTED_AS]->(JournalEntry)
- (JournalEntry)-[:SETTLED_BY]->(Payment)
- (Invoice)-[:PAID_BY]->(Payment)
`;

function toSerializable(value) {
  if (value === null || value === undefined) {
    return value;
  }

  if (typeof value?.toNumber === 'function') {
    return value.toNumber();
  }

  if (Array.isArray(value)) {
    return value.map(toSerializable);
  }

  if (value && typeof value === 'object' && Array.isArray(value.labels) && value.properties) {
    return {
      type: 'node',
      elementId: value.elementId,
      labels: value.labels,
      properties: toSerializable(value.properties)
    };
  }

  if (value && typeof value === 'object' && value.startNodeElementId && value.endNodeElementId && value.type) {
    return {
      type: 'relationship',
      elementId: value.elementId,
      label: value.type,
      startNodeElementId: value.startNodeElementId,
      endNodeElementId: value.endNodeElementId,
      properties: toSerializable(value.properties || {})
    };
  }

  if (value && typeof value === 'object') {
    const output = {};
    for (const [key, nestedValue] of Object.entries(value)) {
      output[key] = toSerializable(nestedValue);
    }
    return output;
  }

  return value;
}

export function mapNeo4jRecord(record) {
  const output = {};
  for (const key of record.keys) {
    const value = record.get(key);
    output[key] = toSerializable(value);
  }
  return output;
}
