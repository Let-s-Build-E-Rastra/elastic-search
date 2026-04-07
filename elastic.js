require('dotenv').config();
const { Client } = require('@elastic/elasticsearch');

const client = new Client({
  node: process.env.ELASTIC_HOST,
  maxRetries: 5,
  requestTimeout: 60000,
  sniffOnStart: true,
});

module.exports = client;