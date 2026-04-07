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
  database: process.env.DB_NAME,
});

const BULK_CHUNK_SIZE = parseInt(process.env.BULK_CHUNK_SIZE || '5000', 10);

/**
 * Full bulk sync using streaming + zero-downtime alias swap
 */
async function bulkSyncAll() {
  const newIndexName = `gates_index_${Date.now()}`;
  console.log(`Starting bulk sync → ${newIndexName}`);

  await esService.createIndex(newIndexName);

  const pgClient = await pg.connect();
  try {
    const stream = pgClient.query(
      new QueryStream('SELECT id, project_name_in_english, project_name_in_nepali FROM gates')
    );

    let chunk = [];
    let totalIndexed = 0;

    for await (const row of stream) {
      chunk.push(
        { index: { _index: newIndexName, _id: String(row.id) } },
        {
          id: row.id,
          project_name_in_english: row.project_name_in_english,
          project_name_in_nepali: row.project_name_in_nepali,
        }
      );

      if (chunk.length >= BULK_CHUNK_SIZE * 2) {
        await client.bulk({ body: chunk });
        totalIndexed += chunk.length / 2;
        console.log(`Indexed ${totalIndexed} records...`);
        chunk = [];
      }
    }

    if (chunk.length > 0) {
      await client.bulk({ body: chunk });
      totalIndexed += chunk.length / 2;
      console.log(`Indexed ${totalIndexed} records total.`);
    }

    await client.indices.refresh({ index: newIndexName });
    await esService.updateAlias(newIndexName);
    console.log(`Bulk sync complete. Alias → ${newIndexName}`);
  } finally {
    pgClient.release();
  }
}

/**
 * Create a fresh index and point the alias at it
 */
async function createIndex() {
  const indexName = `gates_index_${Date.now()}`;
  await esService.createIndex(indexName);
  await esService.updateAlias(indexName);
  console.log(`Index ${indexName} created and aliased.`);
}

/**
 * Real-time index of a single gate
 */
async function indexGate(gate) {
  await esService.indexGate(gate);
  console.log(`Gate ${gate.id} indexed.`);
}

module.exports = { createIndex, bulkSyncAll, indexGate };