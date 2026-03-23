import React, { useEffect, useMemo, useState } from 'react';
import GraphView from './graph/GraphView.jsx';
import ChatPanel from './chat/ChatPanel.jsx';
import Controls from './components/Controls.jsx';
import { buildMockEnterpriseGraph } from './graph/mockGraphData.js';
import { askQuestion, fetchGraph } from './services/api.js';

const NODE_ID_FIELDS = [
  'customerId',
  'orderId',
  'productId',
  'invoiceId',
  'paymentId',
  'deliveryId',
  'orderItemId',
  'journalEntryId',
  'accountingDocument'
];

const INTERNAL_RESULT_KEYS = new Set(['elementId', 'labels', 'type', 'startNodeElementId', 'endNodeElementId']);

function createMessage(role, content, extra = {}) {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    role,
    content,
    ...extra
  };
}

function toChatRow(rows) {
  return (rows || []).map((row) => {
    const normalized = {};

    for (const [key, value] of Object.entries(row || {})) {
      if (value === null || value === undefined) {
        continue;
      }

      if (Array.isArray(value)) {
        normalized[key] = value.join(', ');
        continue;
      }

      if (typeof value === 'object') {
        const source = value.properties && typeof value.properties === 'object' ? value.properties : value;
        for (const [nestedKey, nestedValue] of Object.entries(source)) {
          if (INTERNAL_RESULT_KEYS.has(nestedKey) || nestedValue === null || nestedValue === undefined) {
            continue;
          }
          if (normalized[nestedKey] === undefined) {
            normalized[nestedKey] = String(nestedValue);
          }
        }
        continue;
      }

      normalized[key] = String(value);
    }

    return normalized;
  });
}

function collectElementNodeIds(value, collector) {
  if (!value) {
    return;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      collectElementNodeIds(item, collector);
    }
    return;
  }

  if (typeof value === 'object') {
    if (value.type === 'node' && value.elementId) {
      collector.add(value.elementId);
      return;
    }

    for (const nested of Object.values(value)) {
      collectElementNodeIds(nested, collector);
    }
  }
}

function collectQueryValues(value, collector) {
  if (value === null || value === undefined) {
    return;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      collectQueryValues(item, collector);
    }
    return;
  }

  if (typeof value === 'object') {
    for (const nested of Object.values(value)) {
      collectQueryValues(nested, collector);
    }
    return;
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed) {
      collector.add(trimmed);
    }
    return;
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    collector.add(String(value));
  }
}

function getEntityId(node) {
  for (const field of NODE_ID_FIELDS) {
    if (node?.[field]) {
      return String(node[field]);
    }
  }
  return '';
}

function toResultCard(node) {
  const details = Object.entries(node || {})
    .filter(([key, value]) => key !== 'id' && key !== 'label' && value !== null && value !== undefined && value !== '')
    .slice(0, 6);

  return {
    id: node.id,
    type: node.label,
    entityId: getEntityId(node),
    details
  };
}

export default function App() {
  const [graph, setGraph] = useState(() => buildMockEnterpriseGraph());
  const [loading, setLoading] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [granularHidden, setGranularHidden] = useState(false);
  const [messages, setMessages] = useState([
    createMessage(
      'assistant',
      'Graph loaded with enterprise order-to-cash data. Ask for missing links, billing concentrations, or customer delivery paths.'
    )
  ]);
  const [lastCypher, setLastCypher] = useState('');
  const [lastRows, setLastRows] = useState([]);
  const [focusKey, setFocusKey] = useState(0);

  useEffect(() => {
    (async () => {
      try {
        const snapshot = await fetchGraph(4000);
        if (snapshot?.nodes?.length) {
          setGraph(snapshot);
          setMessages((prev) => [
            ...prev,
            createMessage(
              'assistant',
              `Live graph connected: loaded ${snapshot.nodes.length} nodes and ${snapshot.edges.length} edges from Neo4j.`
            )
          ]);
        }
      } catch {
        // Keep mock graph in place when backend is unavailable.
      }
    })();
  }, []);

  const visibleGraph = useMemo(() => {
    if (!granularHidden) {
      return graph;
    }

    const hiddenTypes = new Set(['OrderItem', 'Payment']);
    const keptNodes = graph.nodes.filter((node) => !hiddenTypes.has(node.label));
    const keptIds = new Set(keptNodes.map((node) => node.id));
    const keptEdges = graph.edges.filter((edge) => keptIds.has(edge.source) && keptIds.has(edge.target));
    return { nodes: keptNodes, edges: keptEdges };
  }, [graph, granularHidden]);

  const matchedNodes = useMemo(() => {
    if (!lastRows.length || !visibleGraph.nodes.length) {
      return [];
    }

    const elementIds = new Set();
    collectElementNodeIds(lastRows, elementIds);

    const queryValues = new Set();
    collectQueryValues(lastRows, queryValues);

    return visibleGraph.nodes.filter((node) => {
      if (elementIds.has(node.id)) {
        return true;
      }

      if (queryValues.has(node.id)) {
        return true;
      }

      return NODE_ID_FIELDS.some((field) => {
        const value = node[field];
        return value !== null && value !== undefined && queryValues.has(String(value));
      });
    });
  }, [lastRows, visibleGraph]);

  const highlights = useMemo(() => matchedNodes.map((node) => node.id), [matchedNodes]);

  const resultCards = useMemo(() => matchedNodes.slice(0, 7).map(toResultCard), [matchedNodes]);

  const onQuestion = async (question) => {
    setMessages((prev) => [...prev, createMessage('user', question)]);
    setLoading(true);
    try {
      const response = await askQuestion(question);
      setLastCypher(response.cypher || '');
      setLastRows(response.rows || []);
      setFocusKey((value) => value + 1);
      setMessages((prev) => [
        ...prev,
        createMessage('assistant', response.answer || 'Query executed.', {
          tableRows: toChatRow(response.rows || [])
        })
      ]);

      const snapshot = await fetchGraph(4000);
      if (snapshot?.nodes?.length) {
        setGraph(snapshot);
      }
    } catch (error) {
      setMessages((prev) => [...prev, createMessage('assistant', error.message || 'Query failed.')]);
      setLastCypher('');
      setLastRows([]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="enterprise-shell">
      <section className="workspace-layout">
        <article className="graph-surface">
          <header className="graph-header">
            <div>
              <h1>Enterprise Graph Analytics</h1>
              <p>{visibleGraph.nodes.length} nodes and {visibleGraph.edges.length} relationships in view</p>
            </div>
          </header>

          <div className="graph-stage">
            <Controls
              minimized={minimized}
              onMinimize={() => setMinimized((value) => !value)}
              onHideGranular={() => setGranularHidden(true)}
            />
            <GraphView
              nodes={visibleGraph.nodes}
              edges={visibleGraph.edges}
              highlights={highlights}
              minimized={minimized}
              resultCards={resultCards}
              focusNodeIds={highlights}
              focusKey={focusKey}
            />
          </div>
        </article>

        <ChatPanel onSubmit={onQuestion} loading={loading} messages={messages} />
      </section>
    </main>
  );
}
