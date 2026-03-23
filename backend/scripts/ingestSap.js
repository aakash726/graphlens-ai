import { ingestSapDataset } from '../services/sapIngestionService.js';
import { closeDriver } from '../db/neo4j.js';

try {
  const result = await ingestSapDataset({ clearExisting: true, batchSize: 1000 });
  console.log('[ingest:sap] SAP O2C dataset ingestion completed.');
  console.log(JSON.stringify(result.summary, null, 2));
} catch (error) {
  console.error('[ingest:sap] Failed:', error.message);
  process.exitCode = 1;
} finally {
  await closeDriver();
}
