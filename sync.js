require('dotenv').config();
const { Pool } = require('pg');
const QueryStream = require('pg-query-stream');
const esService = require('./esService');
const client = require('./elastic');

const pg = new Pool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME
});

const BULK_CHUNK_SIZE = parseInt(process.env.BULK_CHUNK_SIZE || '5000');

/**
 * Perform full bulk sync using streaming and aliases
 */
async function bulkSyncAll() {
  const newIndexName = `gates_index_${Date.now()}`;
  console.log(`Starting bulk sync to new index: ${newIndexName}`);

  // 1. Create the new index
  await esService.createIndex(newIndexName);

  const pgClient = await pg.connect();
  try {
    const query = new QueryStream('SELECT id, project_name_in_english, project_name_in_nepali, fiscal_year FROM gates');
    const stream = pgClient.query(query);

    let chunk = [];
    let totalIndexed = 0;

    for await (const row of stream) {
      chunk.push({ index: { _index: newIndexName, _id: String(row.id) } });
      chunk.push({
        id: row.id,
        project_name_in_english: row.project_name_in_english,
        project_name_in_nepali: row.project_name_in_nepali,
        fiscal_year: row.fiscal_year
      });

      if (chunk.length >= BULK_CHUNK_SIZE * 2) {
        await client.bulk({ body: chunk });
        totalIndexed += chunk.length / 2;
        console.log(`Indexed ${totalIndexed} records...`);
        chunk = [];
      }
    }

    // Final chunk
    if (chunk.length > 0) {
      await client.bulk({ body: chunk });
      totalIndexed += chunk.length / 2;
      console.log(`Indexed ${totalIndexed} records total.`);
    }

    // 2. Refresh new index and update alias
    await client.indices.refresh({ index: newIndexName });
    await esService.updateAlias(newIndexName);

    console.log(`Full bulk sync completed. Alias updated to ${newIndexName}`);

  } catch (err) {
    console.error('Bulk sync failed:', err);
    throw err;
  } finally {
    pgClient.release();
  }
}

/**
 * Create index (initial Setup or verification)
 */
async function createIndex() {
  const indexName = `gates_index_${Date.now()}`;
  await esService.createIndex(indexName);
  await esService.updateAlias(indexName);
  console.log(`Initial index ${indexName} created and aliased.`);
}

/**
 * Real-time sync for a single project
 */
async function indexGate(gate) {
  await esService.indexGate(gate);
  console.log(`Gate ${gate.id} indexed in Elasticsearch via service`);
}

module.exports = { createIndex, bulkSyncAll, indexGate };