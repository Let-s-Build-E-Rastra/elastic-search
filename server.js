require('dotenv').config();
const express = require('express');
const { createIndex, bulkSyncAll } = require('./sync');
const esService = require('./esService');

const app = express();
const cors = require('cors');

app.use(cors());
app.use(express.json());

// 1️⃣ Create Elasticsearch index (Setup/Reset)
app.post('/create-index', async (req, res) => {
  try {
    await createIndex();
    res.json({ message: 'Index and alias created successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2️⃣ Full initial bulk sync (Zero-downtime)
app.post('/bulk-sync-all', async (req, res) => {
  try {
    await bulkSyncAll();
    res.json({ message: 'Full bulk sync completed with zero downtime' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3️⃣ Add new gate (Real-time)
app.post('/add-gate', async (req, res) => {
  try {
    const gate = req.body;
    if (!gate.id) {
      return res.status(400).json({ error: 'Gate ID is required' });
    }

    await esService.indexGate(gate);
    res.json({ message: 'Gate indexed successfully' });

  } catch (err) {
    console.error('add-gate error:', err);
    res.status(500).json({ error: err.message });
  }
});

// 4️⃣ Search with normalized and percentage scores
app.get('/search', async (req, res) => {
  const { q, fiscal_year } = req.query;

  try {
    if (!q || q.trim() === '') {
      return res.status(400).json({ error: 'Search query (q) is required' });
    }

    const results = await esService.searchGates(q, fiscal_year);
    res.json(results);

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
