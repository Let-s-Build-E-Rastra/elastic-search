const client = require('./elastic');

const INDEX_ALIAS = 'gates_index';

const esService = {
  /**
   * Search gates with normalized scores
   */
  async searchGates(query, fiscalYear, size = 10) {
    const searchArgs = {
      index: INDEX_ALIAS,
      query: {
        bool: {
          must: [
            {
              multi_match: {
                query,
                fields: ['project_name_in_english', 'project_name_in_nepali'],
                fuzziness: 'AUTO'
              }
            }
          ],
          filter: fiscalYear ? [{ term: { fiscal_year: fiscalYear } }] : []
        }
      },
      size
    };

    const result = await client.search(searchArgs);
    const hits = result.hits.hits;
    const maxScore = result.hits.max_score || 1;

    return hits.map(hit => ({
      id: hit._id,
      ...hit._source,
      score: hit._score,
      normalized_score: hit._score / maxScore,
      percentage: ((hit._score / maxScore) * 100).toFixed(2)
    }));
  },

  /**
   * Index a single gate
   */
  async indexGate(gate) {
    return client.index({
      index: INDEX_ALIAS,
      id: String(gate.id),
      document: {
        id: gate.id,
        project_name_in_english: gate.project_name_in_english,
        project_name_in_nepali: gate.project_name_in_nepali,
        fiscal_year: gate.fiscal_year
      }
    });
  },

  /**
   * Create index with proper mappings and settings
   */
  async createIndex(indexName) {
    await client.indices.create({
      index: indexName,
      body: {
        settings: {
          number_of_shards: 1,
          number_of_replicas: 1,
          refresh_interval: '30s' // Longer refresh interval for better indexing performance
        },
        mappings: {
          properties: {
            id: { type: 'integer' },
            project_name_in_english: { type: 'text' },
            project_name_in_nepali: { type: 'text' },
            fiscal_year: { type: 'keyword' }
          }
        }
      }
    });
  },

  /**
   * Update alias to point to new index and remove old ones
   */
  async updateAlias(newIndexName) {
    const exists = await client.indices.existsAlias({ name: INDEX_ALIAS });
    const actions = [{ add: { index: newIndexName, alias: INDEX_ALIAS } }];

    if (exists) {
      const oldIndices = await client.indices.getAlias({ name: INDEX_ALIAS });
      Object.keys(oldIndices).forEach(index => {
        if (index !== newIndexName) {
          actions.push({ remove_index: { index } });
        }
      });
    }

    await client.indices.updateAliases({ body: { actions } });
  }
};

module.exports = esService;
