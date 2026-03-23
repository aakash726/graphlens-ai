import { ingestSampleDataset } from '../services/ingestionService.js';
import { closeDriver } from '../db/neo4j.js';

try {
  await ingestSampleDataset();
  console.log('[ingest] Sample data ingested successfully.');
} catch (error) {
  console.error('[ingest] Failed:', error.message);
  process.exitCode = 1;
} finally {
  await closeDriver();
}
