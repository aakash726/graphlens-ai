import React, { useEffect, useMemo, useRef, useState } from 'react';
import cytoscape from 'cytoscape';
import CytoscapeComponent from 'react-cytoscapejs';
import fcose from 'cytoscape-fcose';
import InteractiveDataCard from '../components/InteractiveDataCard.jsx';

cytoscape.use(fcose);

const colorByLabel = {
  Customer: '#3ca8a1',
  SalesOrder: '#ef8354',
  Order: '#ef8354',
  OrderItem: '#f6bd60',
  Product: '#84a59d',
  Delivery: '#7d53de',
  Invoice: '#e56b6f',
  JournalEntry: '#5d6d7e',
  Payment: '#00a896'
};

function getEntityId(node) {
  return (
    node.customerId ||
    node.orderId ||
    node.productId ||
    node.invoiceId ||
    node.paymentId ||
    node.deliveryId ||
    node.orderItemId ||
    node.journalEntryId ||
    ''
  );
}

function formatLabel(type, entityId) {
  const compactId = String(entityId || '').slice(0, 14);
  return compactId ? `${type}\n${compactId}` : type;
}

function buildElements(nodes, edges, highlights = []) {
  const highlighted = new Set(highlights || []);
  const hasFocus = highlighted.size > 0;
  const nodeElements = nodes.map((node) => ({
    classes: highlighted.has(node.id) ? 'highlighted' : hasFocus ? 'dimmed' : '',
    data: {
      id: node.id,
      label: formatLabel(node.label, getEntityId(node)),
      type: node.label,
      raw: JSON.stringify(node, null, 2)
    }
  }));

  const edgeElements = edges.map((edge) => {
    const isFocusedEdge = highlighted.has(edge.source) || highlighted.has(edge.target);
    return {
      classes: hasFocus && !isFocusedEdge ? 'dimmed' : '',
      data: {
        id: edge.id,
        source: edge.source,
        target: edge.target,
        label: edge.label
      }
    };
  });

  return [...nodeElements, ...edgeElements];
}

export default function GraphView({
  nodes,
  edges,
  highlights,
  minimized = false,
  resultCards = [],
  focusNodeIds = [],
  focusKey = 0
}) {
  const elements = buildElements(nodes, edges, highlights);
  const cyRef = useRef(null);
  const [collapsedCardIds, setCollapsedCardIds] = useState(() => new Set());
  const [dismissedCardIds, setDismissedCardIds] = useState(() => new Set());
  const focusedIds = useMemo(() => focusNodeIds.filter(Boolean), [focusNodeIds]);
  const visibleCards = useMemo(
    () => resultCards.filter((card) => !dismissedCardIds.has(card.id)),
    [resultCards, dismissedCardIds]
  );

  useEffect(() => {
    setCollapsedCardIds(new Set());
    setDismissedCardIds(new Set());
  }, [focusKey]);

  const toggleCardCollapsed = (cardId) => {
    setCollapsedCardIds((previous) => {
      const next = new Set(previous);
      if (next.has(cardId)) {
        next.delete(cardId);
      } else {
        next.add(cardId);
      }
      return next;
    });
  };

  const dismissCard = (cardId) => {
    setDismissedCardIds((previous) => {
      const next = new Set(previous);
      next.add(cardId);
      return next;
    });
  };

  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) {
      return;
    }

    cy.layout({
      name: 'fcose',
      animate: false,
      randomize: true,
      fit: true,
      quality: 'default',
      padding: 56,
      gravity: 0.07,
      idealEdgeLength: 220,
      nodeRepulsion: 36000,
      edgeElasticity: 0.16,
      nestingFactor: 0.9
    }).run();
  }, [nodes, edges]);

  useEffect(() => {
    const cy = cyRef.current;
    if (!cy || focusedIds.length === 0) {
      return;
    }

    const targets = cy.collection(
      focusedIds
        .map((id) => cy.getElementById(id))
        .filter((item) => item && item.length > 0)
    );

    if (targets.length === 0) {
      return;
    }

    const withNeighbors = targets.union(targets.connectedEdges()).union(targets.neighborhood('node'));
    cy.animate(
      {
        fit: {
          eles: withNeighbors,
          padding: 130
        },
        duration: 500
      },
      {
        easing: 'ease-in-out-cubic'
      }
    );
  }, [focusedIds, focusKey]);

  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) {
      return;
    }

    const allNodes = cy.nodes();
    if (allNodes.length === 0) {
      return;
    }

    if (minimized) {
      cy.animate(
        {
          fit: {
            eles: allNodes,
            padding: 48
          },
          duration: 450
        },
        {
          easing: 'ease-in-out-cubic'
        }
      );
      return;
    }

    cy.animate(
      {
        zoom: 1,
        center: {
          eles: allNodes
        },
        duration: 450
      },
      {
        easing: 'ease-in-out-cubic'
      }
    );
  }, [minimized]);

  return (
    <div className="graph-canvas-wrapper">
      <CytoscapeComponent
        elements={elements}
        style={{ width: '100%', height: '100%' }}
        cy={(cy) => {
          cyRef.current = cy;
          cy.minZoom(0.16);
          cy.maxZoom(2.1);
          cy.userPanningEnabled(true);
          cy.userZoomingEnabled(true);

          if (cy.scratch('_configured')) {
            return;
          }

          cy.on('mouseover', 'node', (event) => {
            const node = event.target;
            node.addClass('hovered');
            node.connectedEdges().addClass('edge-hovered');
            node.neighborhood('node').addClass('neighbor-hovered');
          });

          cy.on('mouseout', 'node', (event) => {
            const node = event.target;
            node.removeClass('hovered');
            node.connectedEdges().removeClass('edge-hovered');
            node.neighborhood('node').removeClass('neighbor-hovered');
          });

          cy.on('tap', 'node', (event) => {
            cy.nodes().removeClass('selected-node');
            event.target.addClass('selected-node');
          });

          cy.on('tap', (event) => {
            if (event.target === cy) {
              cy.nodes().removeClass('selected-node');
            }
          });

          cy.scratch('_configured', true);
        }}
        wheelSensitivity={0.16}
        textureOnViewport
        motionBlur
        stylesheet={[
        {
          selector: 'node',
          style: {
            label: 'data(label)',
            'font-size': 5,
            'text-wrap': 'wrap',
            'text-max-width': '58px',
            color: '#0f172a',
            'text-background-color': '#ffffff',
            'text-background-opacity': 0.92,
            'text-background-shape': 'roundrectangle',
            'text-background-padding': 2,
            'text-opacity': 0,
            shape: 'ellipse',
            'background-color': '#ffffff',
            'border-color': (ele) => colorByLabel[ele.data('type')] || '#7b8794',
            'border-width': 1.7,
            width: 8,
            height: 8,
            opacity: 0.9
          }
        },
        {
          selector: 'node.highlighted',
          style: {
            'border-width': 2,
            'border-color': '#1d4ed8',
            'background-color': '#ffffff',
            'text-opacity': 1,
            width: 10,
            height: 10
          }
        },
        {
          selector: 'node.hovered',
          style: {
            'border-color': '#1d4ed8',
            'border-width': 2,
            'text-opacity': 1,
            width: 11,
            height: 11,
            'z-index': 999
          }
        },
        {
          selector: 'node.selected-node',
          style: {
            'border-width': 2.4,
            'border-color': '#0f4cbd',
            'text-opacity': 1,
            width: 12,
            height: 12
          }
        },
        {
          selector: 'node.dimmed',
          style: {
            opacity: 0.2
          }
        },
        {
          selector: 'node.neighbor-hovered',
          style: {
            opacity: 1
          }
        },
        {
          selector: 'edge',
          style: {
            width: 0.85,
            'line-color': '#87ceeb',
            'curve-style': 'bezier',
            opacity: 0.9
          }
        },
        {
          selector: 'edge.edge-hovered',
          style: {
            width: 2.2,
            'line-color': '#4fb8df',
            opacity: 1
          }
        },
        {
          selector: 'edge.dimmed',
          style: {
            opacity: 0.15
          }
        }
      ]}
      />

      {visibleCards.length > 0 ? (
        <aside className="graph-query-card" aria-live="polite">
          <h4>Matched Details</h4>
          <div className="graph-query-card-list">
            {visibleCards.map((card) => {
              const collapsed = collapsedCardIds.has(card.id);
              return (
                <InteractiveDataCard
                  key={card.id}
                  title={card.type}
                  subtitle={card.entityId || 'No external ID'}
                  collapsed={collapsed}
                  onToggle={() => toggleCardCollapsed(card.id)}
                  onClose={() => dismissCard(card.id)}
                  className="graph-query-card-item"
                >
                  {card.details.map(([key, value]) => (
                    <div key={`${card.id}-${key}`} className="graph-query-card-row">
                      <span>{key}</span>
                      <strong>{String(value)}</strong>
                    </div>
                  ))}
                </InteractiveDataCard>
              );
            })}
          </div>
        </aside>
      ) : null}
    </div>
  );
}
