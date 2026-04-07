require('dotenv').config();
const esService = require('./esService');
const client = require('./elastic');

async function verify() {
  console.log('--- Verifying Elasticsearch Setup ---');

  try {
    const info = await client.info();
    console.log(`Connected. Elasticsearch version: ${info.version.number}`);

    const aliasExists = await client.indices.existsAlias({ name: 'gates_index' });
    if (aliasExists) {
      const aliasInfo = await client.indices.getAlias({ name: 'gates_index' });
      console.log('Alias "gates_index" → indices:', Object.keys(aliasInfo));

      try {
        const results = await esService.searchGates('test', 1);
        console.log(`Search OK — ${results.length} result(s) returned.`);
      } catch (err) {
        console.warn('Search failed (possibly empty index):', err.message);
      }
    } else {
      console.log('Alias "gates_index" does not exist. Run POST /create-index first.');
    }

    console.log('--- Verification complete ---');
  } catch (err) {
    console.error('Verification failed:', err);
    process.exit(1);
  }
}

verify();