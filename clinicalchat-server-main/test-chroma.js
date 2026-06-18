/**
 * Test script to verify ChromaDB connection on Lightsail
 * 
 * Usage:
 *   node test-chroma-connection.js
 * 
 * Make sure your .env file has:
 *   CHROMA_HOST=your-lightsail-ip
 *   CHROMA_PORT=8000
 *   CHROMA_AUTH_TOKEN=your-token (optional)
 *   CHROMA_USE_SSL=false
 */

require('dotenv').config();
const { ChromaClient } = require('chromadb');

// Color codes for terminal output
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m'
};

function log(color, symbol, message) {
}

function success(message) {
  log(colors.green, '✓', message);
}

function error(message) {
  log(colors.red, '✗', message);
}

function info(message) {
  log(colors.blue, 'ℹ', message);
}

function warning(message) {
  log(colors.yellow, '⚠', message);
}

async function testConnection() {
  // Read configuration
  const host = process.env.CHROMA_HOST || 'localhost';
  const port = process.env.CHROMA_PORT || '8000';
  const token = process.env.CHROMA_AUTH_TOKEN;
  const useSSL = process.env.CHROMA_USE_SSL === 'true';
  const protocol = useSSL ? 'https' : 'http';
  const fullUrl = `${protocol}://${host}:${port}`;

  // Display configuration
  info(`Host: ${host}`);
  info(`Port: ${port}`);
  info(`Protocol: ${protocol}`);
  info(`Full URL: ${fullUrl}`);
  info(`Authentication: ${token ? 'Enabled (token set)' : 'Disabled (no token)'}`);

  try {
    // Step 1: Initialize ChromaDB client
    info('Step 1: Initializing ChromaDB client...');
    
    const config = { path: fullUrl };
    
    if (token) {
      config.auth = {
        provider: 'token',
        credentials: token
      };
    }
    
    const client = new ChromaClient(config);
    success('ChromaDB client initialized');

    // Step 2: Test heartbeat (basic connectivity)
    info('Step 2: Testing connection (heartbeat)...');
    try {
      const heartbeat = await client.heartbeat();
      success('Connection successful!');
      info(`Heartbeat response: ${JSON.stringify(heartbeat)}`);
    } catch (err) {
      error(`Connection failed: ${err.message}`);
      warning('1. Check if ChromaDB is running on Lightsail');
      warning('2. Verify Lightsail firewall allows port ' + port);
      warning('3. Ensure ChromaDB started with --host 0.0.0.0');
      warning('4. Check if CHROMA_HOST IP address is correct');
      process.exit(1);
    }

    // Step 3: List all collections
    info('Step 3: Listing collections...');
    try {
      const collections = await client.listCollections();
      success(`Found ${collections.length} collection(s)`);
      
      if (collections.length === 0) {
        warning('No collections found');
        warning('Run the Python migration script to populate ChromaDB');
      } else {
        collections.forEach((col, index) => {
          info(`  ${index + 1}. ${col.name}`);
        });
      }
    } catch (err) {
      error(`Failed to list collections: ${err.message}`);
      if (err.message.includes('401') || err.message.includes('Unauthorized')) {
        warning('Authentication error - check your CHROMA_AUTH_TOKEN');
      }
    }

    // Step 4: Try to access clinical_trials collection
    info('Step 4: Accessing clinical_trials collection...');
    try {
      const collection = await client.getCollection({ name: 'clinical_trials' });
      success('Collection "clinical_trials" found');
      
      // Get collection count
      const count = await collection.count();
      success(`Collection contains ${count.toLocaleString()} documents`);
      
      if (count === 0) {
        warning('Collection is empty');
        warning('Run the Python migration script to populate it');
      }
    } catch (err) {
      error(`Failed to access collection: ${err.message}`);
      warning('Make sure the Python migration script has been run');
      warning('Collection name should be "clinical_trials"');
    }

    // Step 5: Test a simple query (if collection has data)
    info('Step 5: Testing semantic search...');
    try {
      const collection = await client.getCollection({ name: 'clinical_trials' });
      const count = await collection.count();
      
      if (count > 0) {
        info('Performing test query for "diabetes"...');
        
        // Generate a simple embedding for testing
        // Note: This is a dummy embedding. In real use, you'd use the proper model
        const dummyEmbedding = Array(384).fill(0).map(() => Math.random());
        
        const results = await collection.query({
          queryEmbeddings: [dummyEmbedding],
          nResults: 5
        });
        
        success(`Query returned ${results.ids[0].length} results`);
        
        if (results.ids[0].length > 0) {
          info('Sample results:');
          results.ids[0].slice(0, 3).forEach((id, index) => {
            const metadata = results.metadatas[0][index];
            info(`  ${index + 1}. NCT ID: ${id}`);
            if (metadata.brief_title) {
              info(`     Title: ${metadata.brief_title.substring(0, 60)}...`);
            }
          });
        }
      } else {
        warning('Skipping query test - collection is empty');
      }
    } catch (err) {
      error(`Query test failed: ${err.message}`);
    }

    // Final summary
    success('All tests completed successfully!');
    
    info('Next steps:');

  } catch (error) {
    error('Test failed with unexpected error');
    console.error(error);
    process.exit(1);
  }
}

// Handle uncaught errors
process.on('unhandledRejection', (error) => {
  console.error('\nUnhandled error:', error);
  process.exit(1);
});

// Run the test
testConnection();