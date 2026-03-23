import { getSession, neo4j } from '../db/neo4j.js';
import { mapNeo4jRecord } from './graphModelService.js';

function normalizeLimit(limit, fallback = 250, max = 10000) {
  const parsed = Number(limit);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  const integer = Math.floor(parsed);
  if (integer < 0) {
    return fallback;
  }

  return Math.min(integer, max);
}

export async function executeCypher(cypher, params = {}) {
  const session = getSession();
  try {
    const result = await session.executeRead((tx) => tx.run(cypher, params));
    return result.records.map(mapNeo4jRecord);
  } finally {
    await session.close();
  }
}

export async function fetchGraphSnapshot(limit = 250) {
  const session = getSession();
  try {
    const normalizedLimit = normalizeLimit(limit);
    const query = `
      MATCH (a)-[r]->(b)
      RETURN a, r, b
      LIMIT $limit
    `;

    const result = await session.executeRead((tx) => tx.run(query, { limit: neo4j.int(normalizedLimit) }));
    const nodeMap = new Map();
    const edges = [];

    for (const record of result.records) {
      const a = record.get('a');
      const b = record.get('b');
      const r = record.get('r');

      nodeMap.set(a.elementId, {
        id: a.elementId,
        label: a.labels[0],
        ...a.properties
      });
      nodeMap.set(b.elementId, {
        id: b.elementId,
        label: b.labels[0],
        ...b.properties
      });

      edges.push({
        id: r.elementId,
        source: r.startNodeElementId,
        target: r.endNodeElementId,
        label: r.type
      });
    }

    return {
      nodes: Array.from(nodeMap.values()),
      edges
    };
  } finally {
    await session.close();
  }
}

export async function fetchGraphStats() {
  const session = getSession();
  try {
    const nodeCountsResult = await session.executeRead((tx) =>
      tx.run(`
        MATCH (n)
        RETURN labels(n)[0] AS label, count(*) AS count
        ORDER BY count DESC
      `)
    );

    const edgeCountsResult = await session.executeRead((tx) =>
      tx.run(`
        MATCH ()-[r]->()
        RETURN type(r) AS relationship, count(*) AS count
        ORDER BY count DESC
      `)
    );

    const lifecycleResult = await session.executeRead((tx) =>
      tx.run(`
        MATCH (o:SalesOrder)
        OPTIONAL MATCH (o)-[:DELIVERED_AS]->(d:Delivery)
        OPTIONAL MATCH (d)-[:BILLED_AS]->(i:Invoice)
        OPTIONAL MATCH (i)-[:PAID_BY]->(p:Payment)
        RETURN count(o) AS totalSalesOrders,
               count(CASE WHEN d IS NULL THEN 1 END) AS missingDelivery,
               count(CASE WHEN d IS NOT NULL AND i IS NULL THEN 1 END) AS deliveredNotBilled,
               count(CASE WHEN i IS NOT NULL AND p IS NULL THEN 1 END) AS billedNotPaid
      `)
    );

    const nodes = nodeCountsResult.records.map((record) => ({
      label: record.get('label'),
      count: record.get('count').toNumber()
    }));

    const relationships = edgeCountsResult.records.map((record) => ({
      relationship: record.get('relationship'),
      count: record.get('count').toNumber()
    }));

    const lifecycle = lifecycleResult.records.map((record) => ({
      totalSalesOrders: record.get('totalSalesOrders').toNumber(),
      missingDelivery: record.get('missingDelivery').toNumber(),
      deliveredNotBilled: record.get('deliveredNotBilled').toNumber(),
      billedNotPaid: record.get('billedNotPaid').toNumber()
    }))[0];

    return { nodes, relationships, lifecycle };
  } finally {
    await session.close();
  }
}
