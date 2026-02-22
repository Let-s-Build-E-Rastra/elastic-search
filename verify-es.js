const esService = require('./esService');
const client = require('./elastic');

async function verify() {
    console.log('--- Verifying Elasticsearch Implementation ---');

    try {
        // 1. Test Client Connection
        console.log('Testing connection...');
        const info = await client.info();
        console.log(`Connected to Elasticsearch version: ${info.version.number}`);

        // 2. Test Alias Logic
        console.log('\nChecking index alias...');
        const aliasExists = await client.indices.existsAlias({ name: 'gates_index' });
        if (aliasExists) {
            const aliasInfo = await client.indices.getAlias({ name: 'gates_index' });
            console.log('Alias "gates_index" points to:', Object.keys(aliasInfo));
        } else {
            console.log('Alias "gates_index" does not exist yet. This is expected if /create-index has not been called.');
        }

        // 3. Test Service Search (if index exists)
        if (aliasExists) {
            console.log('\nTesting service search...');
            try {
                const results = await esService.searchGates('test', null, 1);
                console.log(`Search successful, returned ${results.length} results.`);
            } catch (e) {
                console.log('Search failed (might be empty index):', e.message);
            }
        }

        console.log('\n--- Verification Script Completed ---');
    } catch (err) {
        console.error('\nVerification failed:', err);
        process.exit(1);
    }
}

verify();
