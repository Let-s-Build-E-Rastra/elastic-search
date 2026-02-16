require('dotenv').config();
const express = require('express');
const { createIndex, bulkSyncAll, indexGate } = require('./sync');
const { Pool } = require('pg');

const app = express();
const cors = require('cors');

app.use(cors());
app.use(express.json());

const pg = new Pool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME
});

const INDEX_NAME = 'gates_index';

// 1️⃣ Create Elasticsearch index
app.post('/create-index', async (req, res) => {
  try {
    await createIndex();
    res.json({ message: 'Index created successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2️⃣ Full initial bulk sync
app.post('/bulk-sync-all', async (req, res) => {
  try {
    await bulkSyncAll();
    res.json({ message: 'Full bulk sync completed' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3️⃣ Add new project (real-time insert)
app.post('/add-gate', async (req, res) => {
  try {
    const { project_name_in_english, project_name_in_nepali, fiscal_year } = req.body;

    const result = await pg.query(
      `INSERT INTO gates (project_name_in_english, project_name_in_nepali, fiscal_year)
       VALUES ($1, $2, $3) RETURNING *`,
      [project_name_in_english, project_name_in_nepali, fiscal_year]
    );

    const newGate = result.rows[0];

    // Index in Elasticsearch immediately
    await indexGate(newGate);

    res.json({ message: 'Gate added and indexed', gate: newGate });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
// 4️⃣ Search with normalized and percentage scores
app.get('/search', async (req, res) => {
  const { q, fiscal_year } = req.query;
  const client = require('./elastic');

  try {
    if (!q || q.trim() === '') {
      return res.status(400).json({ error: 'Search query (q) is required' });
    }

    const result = await client.search({
      index: INDEX_NAME,
      query: {
        bool: {
          must: [
            {
              multi_match: {
                query: q,
                fields: ['project_name_in_english', 'project_name_in_nepali'],
                fuzziness: 'AUTO'
              }
            }
          ],
          filter: fiscal_year ? [{ term: { fiscal_year } }] : []
        }
      },
      size: 10
    });

    const hits = result.hits.hits;
    const maxScore = result.hits.max_score || 1;

    const mappedHits = hits.map(hit => ({
      id: hit._id,
      project_name_in_english: hit._source.project_name_in_english,
      project_name_in_nepali: hit._source.project_name_in_nepali,
      fiscal_year: hit._source.fiscal_year,
      score: hit._score,
      normalized_score: hit._score / maxScore,
      percentage: ((hit._score / maxScore) * 100).toFixed(2)
    }));

    res.json(mappedHits);

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
app.listen(process.env.PORT, () => {
  console.log(`Server running on port ${process.env.PORT}`);
});