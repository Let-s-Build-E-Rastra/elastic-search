require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { createIndex, bulkSyncAll } = require('./sync');
const esService = require('./esService');

const app = express();
app.use(cors());
app.use(express.json());

// POST /create-index — create (or reset) the ES index and alias
app.post('/create-index', async (req, res) => {
  try {
    await createIndex();
    res.json({ message: 'Index and alias created successfully.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /bulk-sync-all — full zero-downtime sync from Postgres
app.post('/bulk-sync-all', async (req, res) => {
  try {
    await bulkSyncAll();
    res.json({ message: 'Bulk sync completed.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /add-gate — real-time single gate indexing
app.post('/add-gate', async (req, res) => {
  const gate = req.body;
  if (!gate?.id) {
    return res.status(400).json({ error: 'Gate ID is required.' });
  }
  try {
    await esService.indexGate(gate);
    res.json({ message: 'Gate indexed successfully.' });
  } catch (err) {
    console.error('add-gate error:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET /search?q=... — full-text search with normalized scores
app.get('/search', async (req, res) => {
  const { q } = req.query;
  if (!q?.trim()) {
    return res.status(400).json({ error: 'Search query (q) is required.' });
  }
  try {
    const results = await esService.searchGates(q);
    res.json(results);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));