function hasAny(text, patterns) {
  return patterns.some((p) => text.includes(p));
}

function extractIdentifier(question) {
  const match = question.match(/\b[A-Za-z0-9-]{6,}\b/);
  return match ? match[0] : null;
}

function escapeCypherString(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export function getTemplateCypher(question) {
  const q = question.toLowerCase();
  const identifier = extractIdentifier(question);

  if (hasAny(q, ['show all customers', 'list customers', 'all customers'])) {
    return `
      MATCH (c:Customer)
      RETURN c
      LIMIT 50
    `;
  }

  if (
    identifier &&
    hasAny(q, ['product description', 'description linked', 'description for', 'what is this product'])
  ) {
    const id = escapeCypherString(identifier);
    return `
      MATCH (p:Product)
      WHERE p.productId = '${id}'
      RETURN p.productId AS productId,
             p.name AS productDescription,
             p.language AS language
      LIMIT 10
    `;
  }

  if (
    identifier &&
    hasAny(q, ['delivery', 'deliveries']) &&
    hasAny(q, ['product', 'associated', 'linked'])
  ) {
    const id = escapeCypherString(identifier);
    return `
      MATCH (p:Product {productId: '${id}'})
      OPTIONAL MATCH (p)<-[:OF_PRODUCT]-(oi:OrderItem)<-[:HAS_ITEM]-(o:SalesOrder)-[:DELIVERED_AS]->(d:Delivery)
      RETURN p.productId AS productId,
             p.name AS productDescription,
             o.orderId AS orderId,
             d.deliveryId AS deliveryId,
             d.creationDate AS deliveryDate,
             d.status AS deliveryStatus
      ORDER BY d.creationDate DESC
      LIMIT 100
    `;
  }

  if (identifier && hasAny(q, ['journal entry', 'journal number', 'journal entry number'])) {
    const id = escapeCypherString(identifier);
    return `
      MATCH (i:Invoice)
      OPTIONAL MATCH (i)-[:POSTED_AS]->(j:JournalEntry)
      WHERE i.invoiceId = '${id}'
         OR i.accountingDocument = '${id}'
         OR j.accountingDocument = '${id}'
         OR j.journalEntryId = '${id}'
      RETURN i.invoiceId AS invoiceId,
             i.accountingDocument AS invoiceAccountingDocument,
             j.journalEntryId AS journalEntryId,
             j.accountingDocument AS journalAccountingDocument,
             j.postingDate AS postingDate
      LIMIT 25
    `;
  }

  if (
    hasAny(q, ['ordered a lot', 'order a lot', 'many orders', 'high order', 'most orders']) &&
    hasAny(q, ['haven\'t paid', 'havent paid', 'not paid', 'unpaid'])
  ) {
    return `
      MATCH (c:Customer)-[:PLACED]->(o:SalesOrder)
     WITH c, count(DISTINCT o) AS orderCount, collect(DISTINCT o) AS orders
     UNWIND orders AS o
     OPTIONAL MATCH (o)-[:DELIVERED_AS]->(:Delivery)-[:BILLED_AS]->(i:Invoice)
     WITH c, orderCount, collect(DISTINCT i) AS invoices
     WITH c,
       orderCount,
       [inv IN invoices WHERE inv IS NOT NULL AND NOT EXISTS { MATCH (inv)-[:PAID_BY]->(:Payment) }] AS unpaidInvoices
     WITH c,
       orderCount,
       size(unpaidInvoices) AS unpaidInvoiceCount,
       reduce(total = 0.0, inv IN unpaidInvoices | total + coalesce(inv.totalAmount, 0)) AS pendingAmount
      WHERE unpaidInvoiceCount > 0
      RETURN c.customerId AS customerId,
             c.name AS customerName,
             orderCount,
             unpaidInvoiceCount,
             pendingAmount
      ORDER BY orderCount DESC, pendingAmount DESC
      LIMIT 50
    `;
  }

  if (
    hasAny(q, ['haven\'t paid', 'havent paid', 'not paid', 'unpaid']) &&
    hasAny(q, ['order', 'orders'])
  ) {
    return `
      MATCH (c:Customer)-[:PLACED]->(o:SalesOrder)
      OPTIONAL MATCH (o)-[:DELIVERED_AS]->(d:Delivery)
      OPTIONAL MATCH (d)-[:BILLED_AS]->(i:Invoice)
      WITH c, o, i
      WHERE i IS NOT NULL AND NOT EXISTS { MATCH (i)-[:PAID_BY]->(:Payment) }
      RETURN c.customerId AS customerId,
             c.name AS customerName,
             o.orderId AS orderId,
             i.invoiceId AS invoiceId,
             i.totalAmount AS invoiceAmount,
             i.transactionCurrency AS transactionCurrency
      ORDER BY i.totalAmount DESC
      LIMIT 50
    `;
  }

  if (
    hasAny(q, ['pending payment', 'pending payments', 'haven\'t paid', 'havent paid', 'not paid yet', 'unpaid']) &&
    hasAny(q, ['customer', 'customers'])
  ) {
    return `
      MATCH (c:Customer)-[:PLACED]->(o:SalesOrder)
     WITH c, count(DISTINCT o) AS orderCount, collect(DISTINCT o) AS orders
     UNWIND orders AS o
     OPTIONAL MATCH (o)-[:DELIVERED_AS]->(:Delivery)-[:BILLED_AS]->(i:Invoice)
     WITH c, orderCount, collect(DISTINCT i) AS invoices
     WITH c,
       orderCount,
       [inv IN invoices WHERE inv IS NOT NULL AND NOT EXISTS { MATCH (inv)-[:PAID_BY]->(:Payment) }] AS unpaidInvoices
     WITH c,
       orderCount,
       size(unpaidInvoices) AS unpaidInvoiceCount,
       reduce(total = 0.0, inv IN unpaidInvoices | total + coalesce(inv.totalAmount, 0)) AS pendingAmount
      WHERE unpaidInvoiceCount > 0
      RETURN c.customerId AS customerId,
             c.name AS customerName,
             orderCount,
             unpaidInvoiceCount,
             pendingAmount
      ORDER BY orderCount DESC, pendingAmount DESC
      LIMIT 50
    `;
  }

  if (hasAny(q, ['delivered but not billed', 'delivered not billed', 'delivery not billed'])) {
    return `
      MATCH (o:SalesOrder)-[:DELIVERED_AS]->(d:Delivery)
      OPTIONAL MATCH (d)-[:BILLED_AS]->(i:Invoice)
      WITH o, d, i
      WHERE i IS NULL
      RETURN o.orderId AS orderId,
             d.deliveryId AS deliveryId,
             d.creationDate AS deliveryDate,
             d.status AS deliveryStatus,
             'not_billed' AS billingStatus
      ORDER BY d.creationDate DESC
      LIMIT 50
    `;
  }

  if (
    hasAny(q, [
      'highest billed products',
      'top billed products',
      'highest billing',
      'highest number of billing documents',
      'most billing documents',
      'products associated with billing documents'
    ])
  ) {
    return `
      MATCH (o:SalesOrder)-[:HAS_ITEM]->(oi:OrderItem)-[:OF_PRODUCT]->(p:Product)
      OPTIONAL MATCH (o)-[:DELIVERED_AS]->(:Delivery)-[:BILLED_AS]->(i:Invoice)
      WITH p,
           count(DISTINCT i) AS billingDocumentCount,
           sum(coalesce(i.totalAmount, 0)) AS billedAmount
      RETURN p.productId AS productId,
             coalesce(p.name, p.productId) AS productName,
             billingDocumentCount,
             billedAmount
      ORDER BY billingDocumentCount DESC, billedAmount DESC
      LIMIT 10
    `;
  }

  if (hasAny(q, ['full lifecycle', 'trace', 'order to payment', 'lifecycle'])) {
    return `
      MATCH (c:Customer)-[:PLACED]->(o:SalesOrder)
      OPTIONAL MATCH (o)-[:DELIVERED_AS]->(d:Delivery)
      OPTIONAL MATCH (d)-[:BILLED_AS]->(i:Invoice)
      OPTIONAL MATCH (i)-[:POSTED_AS]->(j:JournalEntry)
      OPTIONAL MATCH (i)-[:PAID_BY]->(p:Payment)
      RETURN c.customerId AS customerId,
             o.orderId AS orderId,
             d.deliveryId AS deliveryId,
             i.invoiceId AS invoiceId,
             j.journalEntryId AS journalEntryId,
             p.paymentId AS paymentId,
             p.status AS paymentStatus
      ORDER BY o.orderDate DESC
      LIMIT 50
    `;
  }

  if (hasAny(q, ['trace billing', 'billing document flow', 'billing document trace', 'sales order to delivery to billing'])) {
    const whereClause = identifier ? `WHERE i.invoiceId = '${escapeCypherString(identifier)}'` : '';
    return `
      MATCH (i:Invoice)
      ${whereClause}
      OPTIONAL MATCH (d:Delivery)-[:BILLED_AS]->(i)
      OPTIONAL MATCH (o:SalesOrder)-[:DELIVERED_AS]->(d)
      OPTIONAL MATCH (o)-[:HAS_ITEM]->(oi:OrderItem)-[:OF_PRODUCT]->(p:Product)
      OPTIONAL MATCH (i)-[:POSTED_AS]->(j:JournalEntry)
      OPTIONAL MATCH (i)-[:PAID_BY]->(pay:Payment)
      RETURN i.invoiceId AS invoiceId,
             o.orderId AS orderId,
             d.deliveryId AS deliveryId,
             collect(DISTINCT p.productId) AS productIds,
             j.journalEntryId AS journalEntryId,
             pay.paymentId AS paymentId,
             pay.status AS paymentStatus
      LIMIT 50
    `;
  }

  if (hasAny(q, ['missing invoice', 'missing delivery', 'broken flow', 'missing link'])) {
    return `
      MATCH (o:SalesOrder)
      OPTIONAL MATCH (o)-[:DELIVERED_AS]->(d:Delivery)
      OPTIONAL MATCH (d)-[:BILLED_AS]->(i:Invoice)
      WITH o, d, i
      WHERE d IS NULL OR i IS NULL
      RETURN o.orderId AS orderId,
             CASE WHEN d IS NULL THEN 'missing_delivery' ELSE 'delivery_present' END AS deliveryStatus,
             CASE WHEN i IS NULL THEN 'missing_invoice' ELSE 'invoice_present' END AS invoiceStatus
      ORDER BY o.orderDate DESC
      LIMIT 50
    `;
  }

  return null;
}
