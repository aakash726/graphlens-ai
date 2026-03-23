import { Router } from 'express';
import { fetchGraphSnapshot, fetchGraphStats } from '../services/queryExecutionService.js';
import { ingestSampleDataset } from '../services/ingestionService.js';
import { ingestSapDataset } from '../services/sapIngestionService.js';

const router = Router();

router.get('/snapshot', async (req, res) => {
  try {
    const limit = Number(req.query.limit || 250);
    const graph = await fetchGraphSnapshot(limit);
    res.json(graph);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/stats', async (req, res) => {
  try {
    const stats = await fetchGraphStats();
    res.json(stats);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/ingest', async (req, res) => {
  try {
    await ingestSampleDataset();
    res.json({ success: true, message: 'Sample dataset ingested successfully.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/ingest-sap', async (req, res) => {
  try {
    const clearExisting = req.body?.clearExisting !== false;
    const batchSize = Number(req.body?.batchSize || 1000);
    const result = await ingestSapDataset({ clearExisting, batchSize });
    res.json({ success: true, message: 'SAP O2C dataset ingested successfully.', ...result });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
