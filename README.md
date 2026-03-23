# GraphLens - Order-to-Cash Context Graph with LLM Querying

GraphLens unifies fragmented SAP order-to-cash tables into a single connected Neo4j graph, visualizes that graph, and enables natural-language querying through an LLM -> Cypher -> Neo4j execution pipeline.

## Demo Scope
- Unified graph model across SAP folders (not separate mini-graphs)
- Interactive Cytoscape visualization for dense enterprise graph exploration
- Chat interface with generated Cypher + returned rows (debug visibility)
- Guardrails that reject out-of-domain requests
- Real data-grounded answers from query execution

## Architecture

### Backend
- Runtime: Node.js + Express
- DB: Neo4j
- LLM providers (free-tier): Groq (default), Gemini

Core modules:
- `backend/services/sapIngestionService.js`
  - Streams JSONL files from SAP dataset folders
  - Normalizes and maps entities into one connected lifecycle graph
  - Creates relationships for full traversal from customer to payment and journal entry
- `backend/services/nlQueryService.js`
  - Orchestrates guardrails -> query generation/template -> execution -> answer formatting
- `backend/llm/queryGenerator.js`
  - Produces Cypher from NL (strictly read-only)
- `backend/services/queryTemplateService.js`
  - Deterministic templates for critical asks (highest billed products, missing links, billing flow trace)
- `backend/services/queryExecutionService.js`
  - Executes Cypher and exposes snapshot/stats helpers

Routes:
- `GET /health`
- `GET /graph/snapshot?limit=4000`
- `GET /graph/stats`
- `POST /graph/ingest-sap`
- `POST /query`

### Frontend
- Runtime: React + Vite
- Visualization: Cytoscape + fcose layout

Core modules:
- `frontend/src/graph/GraphView.jsx` for high-density graph rendering and interactions
- `frontend/src/chat/ChatPanel.jsx` for NL query input and response stream
- `frontend/src/App.jsx` orchestration, live graph loading, query execution wiring, and node highlighting

## Database Choice and Tradeoffs

Chosen DB: **Neo4j**

Why Neo4j for this task:
- Relationship-centric traversal maps directly to order-to-cash lifecycle paths
- Missing-link detection is simpler and more expressive than multi-join SQL
- Query readability is strong for interview-style traceability demonstrations

Tradeoffs:
- Graph ingest modeling effort is higher upfront than simple relational loading
- Querying ad hoc aggregates can require careful Cypher optimization at larger scales

## Unified Graph Model

### Nodes
- `Customer` (from `business_partners` + address enrichment)
- `SalesOrder` (plus compatibility label `Order`)
- `OrderItem`
- `Product`
- `Delivery`
- `Invoice`
- `JournalEntry`
- `Payment`

### Relationships
- `(Customer)-[:PLACED]->(SalesOrder)`
- `(SalesOrder)-[:HAS_ITEM]->(OrderItem)`
- `(OrderItem)-[:OF_PRODUCT]->(Product)`
- `(SalesOrder)-[:DELIVERED_AS]->(Delivery)`
- `(Delivery)-[:BILLED_AS]->(Invoice)`
- `(Invoice)-[:POSTED_AS]->(JournalEntry)`
- `(JournalEntry)-[:SETTLED_BY]->(Payment)`
- `(Invoice)-[:PAID_BY]->(Payment)`

This supports end-to-end traversal and broken-flow detection in one connected context graph.

## LLM Prompting Strategy

Two separated prompts:
- Query-generation prompt:
  - Injects strict schema + relationship contract
  - Forces Cypher-only output
  - Blocks explanatory prose
  - Encourages lifecycle-path traversal and optional matching for missing links
- Answer-formatting prompt:
  - Uses only executed rows
  - No fabrication
  - Concise factual summaries

Safety in query generator:
- Rejects write operations (`CREATE`, `MERGE`, `DELETE`, `SET`, `DROP`) from LLM output

## Guardrails

Guardrail service restricts domain usage to order-to-cash topics.
Out-of-domain prompts return:

`This system is designed to answer questions related to the dataset only.`

Rejected examples:
- general knowledge
- creative writing
- irrelevant topics

## Supported Example Queries

- "Which products are associated with the highest number of billing documents?"
- "Trace billing document 90504248 from sales order to delivery to invoice to journal entry/payment"
- "Find sales orders with incomplete flow (missing delivery or invoice)"
- "Show all customers"

## Local Run

### 1) Prerequisites
- Node.js 18+
- Neo4j running locally

### 2) Configure env
Copy:
- `backend/.env.example` -> `backend/.env`

Set values:
- `NEO4J_URI`
- `NEO4J_USER`
- `NEO4J_PASSWORD`
- One LLM key (`GROQ_API_KEY` or `GEMINI_API_KEY`)

### 3) Install
```bash
npm install
npm run install:all
```

### 4) Ingest SAP dataset
```bash
npm --prefix backend run ingest:sap
```

### 5) Start app
```bash
npm run dev
```

Frontend:
- `http://localhost:5173`

Backend:
- `http://localhost:4000`

## Validation Commands

Node/edge counts:
```cypher
MATCH (n) RETURN labels(n)[0] AS label, count(*) AS count ORDER BY count DESC;
MATCH ()-[r]->() RETURN type(r) AS rel, count(*) AS count ORDER BY count DESC;
```

Lifecycle validation:
```cypher
MATCH (c:Customer)-[:PLACED]->(o:SalesOrder)
OPTIONAL MATCH (o)-[:DELIVERED_AS]->(d:Delivery)
OPTIONAL MATCH (d)-[:BILLED_AS]->(i:Invoice)
OPTIONAL MATCH (i)-[:POSTED_AS]->(j:JournalEntry)
OPTIONAL MATCH (i)-[:PAID_BY]->(p:Payment)
RETURN c.customerId, o.orderId, d.deliveryId, i.invoiceId, j.journalEntryId, p.paymentId
LIMIT 25;
```

API stats:
- `GET /graph/stats`

## Submission Checklist (for assignment)
- Public GitHub repository
- Working demo link
- README with architecture + DB choice + prompting + guardrails
- AI coding session logs/transcripts (Cursor/Copilot/Claude/etc.)

Recommended folder for logs in repo:
- `docs/ai-session-logs/`

Place exported transcripts there before submission.
