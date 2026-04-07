const client = require('./elastic');

const INDEX_ALIAS = 'gates_index';

const esService = {
  /**
   * Search gates with normalized scores
   */
  async searchGates(query, size = 10) {
    const result = await client.search({
      index: INDEX_ALIAS,
      size,
      query: {
        multi_match: {
          query,
          fields: ['project_name_in_english', 'project_name_in_nepali'],
          fuzziness: 'AUTO',
          type: 'best_fields',  // better for short queries
          operator: 'or',        // 'or' allows partial matches, 'and' is too strict
          minimum_should_match: '1',  // at least one term should match
        },
      },
    });

    const hits = result.hits.hits;
    const maxScore = result.hits.max_score || 1;

    return hits.map((hit) => ({
      id: hit._id,
      ...hit._source,
      score: hit._score,
      normalized_score: hit._score / maxScore,
      percentage: ((hit._score / maxScore) * 100).toFixed(2),
    }));
  },

  /**
   * Index a single gate document
   */
  async indexGate(gate) {
    return client.index({
      index: INDEX_ALIAS,
      id: String(gate.id),
      document: {
        id: gate.id,
        project_name_in_english: gate.project_name_in_english,
        project_name_in_nepali: gate.project_name_in_nepali,
      },
    });
  },

  /**
   * Create a new index with mappings and settings
   */
  async createIndex(indexName) {
    await client.indices.create({
      index: indexName,
      body: {
        settings: {
          number_of_shards: 1,
          number_of_replicas: 1,
          refresh_interval: '30s',
          analysis: {
            analyzer: {
              nepali_analyzer: {
                type: 'custom',
                tokenizer: 'standard',
                filter: ['lowercase', 'nepali_normalization', 'stop']
              }
            }
          }
        },
        mappings: {
          properties: {
            id: { type: 'integer' },
            project_name_in_english: { 
              type: 'text',
              analyzer: 'standard'
            },
            project_name_in_nepali: { 
              type: 'text',
              analyzer: 'nepali_analyzer'  // better for Nepali text
            },
          },
        },
      },
    });
  },

  /**
   * Atomically swap alias to new index, removing all old indices
   */
  async updateAlias(newIndexName) {
    const aliasExists = await client.indices.existsAlias({ name: INDEX_ALIAS });
    const actions = [{ add: { index: newIndexName, alias: INDEX_ALIAS } }];

    if (aliasExists) {
      const existing = await client.indices.getAlias({ name: INDEX_ALIAS });
      for (const index of Object.keys(existing)) {
        if (index !== newIndexName) {
          actions.push({ remove_index: { index } });
        }
      }
    }

    await client.indices.updateAliases({ body: { actions } });
  },
};

module.exports = esService;