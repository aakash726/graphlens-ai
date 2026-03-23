import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';

import { closeDriver, verifyConnection } from './db/neo4j.js';
import graphRoutes from './routes/graphRoutes.js';
import queryRoutes from './routes/queryRoutes.js';
import healthRoutes from './routes/healthRoutes.js';

dotenv.config();

const app = express();
const port = Number(process.env.PORT || 4000);

app.use(cors());
app.use(express.json());

app.get('/', (req, res) => {
  res.send('GraphLens Backend is Running 🚀');
});

app.use('/health', healthRoutes);
app.use('/graph', graphRoutes);
app.use('/query', queryRoutes);

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

async function start() {
  try {
    await verifyConnection();
    app.listen(port, () => {
      console.log(`[server] GraphLens backend listening on http://localhost:${port}`);
    });
  } catch (error) {
    console.error('[server] Failed to start:', error.message);
    process.exit(1);
  }
}

start();

process.on('SIGINT', async () => {
  await closeDriver();
  process.exit(0);
});
