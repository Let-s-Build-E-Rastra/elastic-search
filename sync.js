require('dotenv').config();
const { Pool } = require('pg');
const client = require('./elastic');

const pg = new Pool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME
});

const BULK_CHUNK_SIZE = parseInt(process.env.BULK_CHUNK_SIZE || '5000');
const INDEX_NAME = 'gates_index';

// 1️⃣ Create index if not exists
async function createIndex() {
  const exists = await client.indices.exists({ index: INDEX_NAME });
  if (!exists) {
    await client.indices.create({
      index: INDEX_NAME,
      mappings: {
        properties: {
          id: { type: 'integer' },
          project_name_in_english: { type: 'text' },
          project_name_in_nepali: { type: 'text' },
          fiscal_year: { type: 'keyword' }
        }
      }
    });
    console.log(`Index ${INDEX_NAME} created`);
  }
}

// 2️⃣ Full initial bulk sync
async function bulkSyncAll() {
  const { rows } = await pg.query(`SELECT id, project_name_in_english, project_name_in_nepali, fiscal_year FROM gates`);
  console.log(`Found ${rows.length} rows to index`);

  for (let i = 0; i < rows.length; i += BULK_CHUNK_SIZE) {
    const chunk = rows.slice(i, i + BULK_CHUNK_SIZE);
    const body = [];

    chunk.forEach(row => {
      body.push({ index: { _index: INDEX_NAME, _id: row.id } });
      body.push({
        project_name_in_english: row.project_name_in_english,
        project_name_in_nepali: row.project_name_in_nepali,
        fiscal_year: row.fiscal_year
      });
    });

    await client.bulk({ refresh: true, body });
    console.log(`Indexed rows ${i + 1} to ${i + chunk.length}`);
  }

  console.log('Full bulk sync completed');
}

// 3️⃣ Real-time sync for a single project
async function indexGate(gate) {
  await client.index({
    index: INDEX_NAME,
    id: gate.id,
    document: gate
  });
  console.log(`Gate ${gate.id} indexed in Elasticsearch`);
}

module.exports = { createIndex, bulkSyncAll, indexGate };