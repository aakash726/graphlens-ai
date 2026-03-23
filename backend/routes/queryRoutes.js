import { Router } from 'express';
import { runNaturalLanguageQuery } from '../services/nlQueryService.js';

const router = Router();

router.post('/', async (req, res) => {
  try {
    const { question } = req.body;
    const response = await runNaturalLanguageQuery(question);
    if (!response.allowed) {
      return res.status(400).json(response);
    }
    return res.json(response);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

export default router;
