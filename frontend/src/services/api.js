const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:4000';

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options
  });

  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error || payload.message || 'Request failed');
  }
  return payload;
}

export async function ingestSampleData() {
  return request('/graph/ingest', { method: 'POST' });
}

export async function ingestSapData(batchSize = 1000, clearExisting = true) {
  return request('/graph/ingest-sap', {
    method: 'POST',
    body: JSON.stringify({ batchSize, clearExisting })
  });
}

export async function fetchGraph(limit = 250) {
  return request(`/graph/snapshot?limit=${limit}`);
}

export async function askQuestion(question) {
  return request('/query', {
    method: 'POST',
    body: JSON.stringify({ question })
  });
}
