/**
 * ChromaDB service for managing embeddings and semantic search
 * Connects to existing ChromaDB server populated by Python migration script
 */

const { ChromaClient } = require("chromadb");
const {
  CHROMA_HOST,
  CHROMA_PORT,
  CHROMA_AUTH_TOKEN,
  CHROMA_USE_SSL,
} = require("../constants/env.constant");

const COLLECTION_NAME = "clinical_trials";
// Support both local and remote ChromaDB instances
// For Lightsail: Set CHROMA_HOST to your Lightsail instance IP or domain
// Example: CHROMA_HOST=12.345.67.89 or CHROMA_HOST=your-domain.com

let chromaClient = null;
let chromaCollection = null;
let embeddingModel = null;
let isInitialized = false;

/**
 * Initialize the embedding model (same as Python script)
 * Matches Python script (script.py lines 76-81):
 * - Model: sentence-transformers/all-MiniLM-L6-v2
 * - Max sequence length: 512 (Python sets model.max_seq_length = 512)
 * - Normalization: normalize_embeddings=True
 * 
 * JavaScript equivalent:
 * - Model: Xenova/all-MiniLM-L6-v2 (same model, JavaScript port)
 * - Max sequence length: handled automatically by the library
 * - Normalization: normalize: true
 */
async function initializeEmbeddingModel() {
  if (embeddingModel) {
    return embeddingModel;
  }

  try {
    console.log("Loading embedding model (all-MiniLM-L6-v2)...");
    const { pipeline } = await import("@xenova/transformers");
    embeddingModel = await pipeline(
      "feature-extraction",
      "Xenova/all-MiniLM-L6-v2"
    );
    console.log("✓ Embedding model loaded");
    return embeddingModel;
  } catch (error) {
    console.error("Error loading embedding model:", error);
    throw error;
  }
}

/**
 * Generate embedding for a text query using the same model as Python script
 * Matches Python script's search function (script.py lines 302-306):
 *   query_embedding = self.model.encode(
 *       [query],
 *       convert_to_numpy=True,
 *       normalize_embeddings=True
 *   ).tolist()[0]
 * 
 * @param {string} text - Text to generate embedding for
 * @returns {Promise<number[]>} Embedding vector (normalized for cosine similarity)
 */
async function generateEmbedding(text) {
  if (!embeddingModel) {
    await initializeEmbeddingModel();
  }

  try {
    // Generate embedding with normalization (matches Python script's normalize_embeddings=True)
    // Mean pooling is default for sentence transformers (used in Python script)
    const output = await embeddingModel(text, {
      pooling: "mean",
      normalize: true  // Matches Python: normalize_embeddings=True
    });

    // Convert tensor output to array
    // Handle different output formats from @xenova/transformers
    let embedding;
    if (output && output.data) {
      // If output has .data property (TypedArray)
      embedding = Array.from(output.data);
    } else if (Array.isArray(output)) {
      // If output is already an array
      embedding = output;
    } else if (output && typeof output.tolist === 'function') {
      // If output has tolist method
      embedding = output.tolist();
    } else {
      // Try to convert directly
      embedding = Array.from(output);
    }

    // Ensure we have a valid array
    if (!Array.isArray(embedding) || embedding.length === 0) {
      throw new Error("Failed to generate valid embedding array");
    }

    return embedding;
  } catch (error) {
    console.error("Error generating embedding:", error);
    throw error;
  }
}

/**
 * Initialize ChromaDB client and collection
 * Connects to the existing ChromaDB server created by Python migration
 * @returns {Promise<boolean>} True if initialized successfully, false otherwise
 */
async function initializeChromaDB() {
  if (isInitialized && chromaCollection) {
    return true;
  }

  try {
    // Initialize embedding model first
    await initializeEmbeddingModel();

    // Build ChromaDB client configuration
    // For remote Lightsail instance, use the public IP or domain
    const protocol = CHROMA_USE_SSL ? "https" : "http";
    const clientConfig = {
      path: `${protocol}://${CHROMA_HOST}:${CHROMA_PORT}`
    };

    // Add authentication if token is provided
    if (CHROMA_AUTH_TOKEN) {
      clientConfig.auth = {
        provider: "token",
        credentials: CHROMA_AUTH_TOKEN
      };
    }

    // Initialize ChromaDB client
    chromaClient = new ChromaClient(clientConfig);

    // Test connection to ChromaDB server
    try {
      await chromaClient.heartbeat();
      console.log(`✓ Connected to ChromaDB server at ${protocol}://${CHROMA_HOST}:${CHROMA_PORT}`);
    } catch (err) {
      console.warn(`⚠️  ChromaDB server not available at ${protocol}://${CHROMA_HOST}:${CHROMA_PORT}`);
      console.warn("   Error:", err.message);
      console.warn("   Semantic search will not be available until ChromaDB server is accessible");
      console.warn(`   Make sure ChromaDB is running on port ${CHROMA_PORT} and accessible from this server`);
      return false;
    }

    // Get the collection created by Python migration script
    try {
      chromaCollection = await chromaClient.getCollection({
        name: COLLECTION_NAME
      });
      
      const count = await chromaCollection.count();
      console.log(`✓ ChromaDB collection '${COLLECTION_NAME}' loaded: ${count} clinical trials`);
      isInitialized = true;
      return true;
    } catch (err) {
      console.warn(`⚠️  ChromaDB collection '${COLLECTION_NAME}' not found: ${err.message}`);
      console.warn("   Run the Python migration script (migrate_to_chroma.py) first to populate ChromaDB");
      return false;
    }
  } catch (error) {
    console.error("Error initializing ChromaDB:", error);
    return false;
  }
}

/**
 * Check if ChromaDB is available
 * @returns {boolean}
 */
function isAvailable() {
  return isInitialized && chromaCollection !== null;
}

/**
 * Query ChromaDB for similar trials
 * @param {number[]} queryEmbedding - Query embedding vector
 * @param {Object} options - Query options
 * @param {number} options.nResults - Number of results to return (default: 20)
 * @param {Object} options.filters - Metadata filters (phase, country, status, etc.)
 * @returns {Promise<Object>} Query results with ids, metadatas, documents, and distances
 */
async function querySimilarTrials(queryEmbedding, options = {}) {
  if (!chromaCollection) {
    throw new Error("ChromaDB collection not initialized");
  }

  // Validate embedding
  if (!Array.isArray(queryEmbedding) || queryEmbedding.length === 0) {
    throw new Error("queryEmbedding must be a non-empty array");
  }

  const { nResults = 20, filters = {} } = options;
  
  // Validate nResults
  if (typeof nResults !== 'number' || nResults < 1) {
    throw new Error("nResults must be a positive number");
  }

  // Build where clause from filters
  // Note: Matches Python script's search function (line 308-313)
  // Python script supports: phase, country, status, study_type, sex
  // However, phase is stored as comma-separated string in Python script (e.g., "PHASE1, PHASE3")
  // So exact phase filtering in ChromaDB won't work correctly - we handle phase filtering in MongoDB instead
  const whereClause = {};
  const supportedFilters = ["phase", "country", "status", "study_type", "sex", "city", "state"];
  
  for (const key of supportedFilters) {
    if (filters[key]) {
      whereClause[key] = filters[key];
    }
  }

  // Query ChromaDB
  // Matches Python script's search function (script.py lines 316-320):
  //   results = self.chroma_collection.query(
  //       query_embeddings=[query_embedding],
  //       where=where_clause if where_clause else None,
  //       n_results=top_k
  //   )
  const queryParams = {
    queryEmbeddings: [queryEmbedding],  // Python: query_embeddings=[query_embedding]
    nResults: nResults  // Python: n_results=top_k
  };

  // Add where clause if filters exist (Python: where=where_clause if where_clause else None)
  if (Object.keys(whereClause).length > 0) {
    queryParams.where = whereClause;
  }

  try {
    const results = await chromaCollection.query(queryParams);
    return results;
  } catch (error) {
    console.error("Error querying ChromaDB:", error);
    
    // If the error is due to too many results, provide a helpful message
    if (error.message && (
      error.message.includes('too many') || 
      error.message.includes('limit') ||
      error.message.includes('server encountered an error')
    )) {
      throw new Error(`ChromaDB query failed: Requested too many results (${nResults}). Try reducing the number of results or use pagination.`);
    }
    
    throw new Error(`ChromaDB query failed: ${error.message}`);
  }
}

/**
 * Semantic search for clinical trials
 * @param {string} queryText - Search query text (e.g., condition, disease, treatment)
 * @param {Object} options - Search options
 * @param {number} options.nResults - Number of results to return (default: 20)
 * @param {Object} options.filters - Metadata filters
 * @param {string} options.filters.phase - Study phase (e.g., "PHASE3")
 * @param {string} options.filters.country - Country
 * @param {string} options.filters.status - Overall status (e.g., "RECRUITING")
 * @param {string} options.filters.study_type - Study type
 * @param {string} options.filters.sex - Eligible sex (e.g., "ALL", "MALE", "FEMALE")
 * @returns {Promise<Object>} Search results with NCT IDs, metadata, and relevance scores
 */
async function semanticSearch(queryText, options = {}) {
  try {
    // Validate input
    if (!queryText || typeof queryText !== 'string' || queryText.trim().length === 0) {
      return {
        success: false,
        message: "Query text is required and must be a non-empty string",
        results: []
      };
    }

    if (!isAvailable()) {
      const initialized = await initializeChromaDB();
      if (!initialized) {
        return {
          success: false,
          message: "ChromaDB not available",
          results: []
        };
      }
    }

    // Generate embedding for the query using the same model as Python
    const queryEmbedding = await generateEmbedding(queryText.trim());

    // Query ChromaDB
    const results = await querySimilarTrials(queryEmbedding, options);

    // Format results
    // Note: Python script stores NCT ID as the document ID in ChromaDB
    // Metadata structure from Python script:
    // - nct_id: NCT identifier (snake_case in metadata)
    // - mongo_id: MongoDB ObjectId
    // - status, phase (comma-separated), brief_title, country, city, state, study_type, start_date, min_age, sex
    const formattedResults = [];
    if (results && results.ids && Array.isArray(results.ids) && results.ids[0] && Array.isArray(results.ids[0])) {
      const ids = results.ids[0];
      const metadatas = results.metadatas?.[0] || [];
      const distances = results.distances?.[0] || [];
      
      for (let i = 0; i < ids.length; i++) {
        const distance = distances[i];
        const metadata = metadatas[i] || {};
        
        // Extract NCT ID - Python script stores it as document ID, with fallback to metadata.nct_id
        const nctId = ids[i] || metadata.nct_id || null;
        
        formattedResults.push({
          nctId: ids[i] || null,
          metadata: metadatas[i] || {},
          distance: distance !== undefined && distance !== null ? distance : null,
          relevanceScore: distance !== undefined && distance !== null 
            ? (1 - distance) // Convert distance to similarity
            : null
        });
      }
    }

    return {
      success: true,
      query: queryText,
      filters: options.filters || {},
      totalResults: formattedResults.length,
      results: formattedResults
    };
  } catch (error) {
    console.error("Error in semantic search:", error);
    // Ensure error message is properly extracted
    const errorMessage = error.message || error.toString() || 'Unknown error';
    return {
      success: false,
      message: errorMessage,
      results: []
    };
  }
}

/**
 * Get collection statistics
 * @returns {Promise<Object>} Collection statistics
 */
async function getCollectionStats() {
  try {
    if (!isAvailable()) {
      await initializeChromaDB();
    }

    if (!chromaCollection) {
      return { available: false };
    }

    const count = await chromaCollection.count();
    return {
      available: true,
      collectionName: COLLECTION_NAME,
      totalDocuments: count,
      host: CHROMA_HOST,
      port: CHROMA_PORT
    };
  } catch (error) {
    console.error("Error getting collection stats:", error);
    return { available: false, error: error.message };
  }
}

// Initialize on module load
initializeChromaDB().catch(err => {
  console.error("Failed to initialize ChromaDB:", err);
});

module.exports = {
  initializeChromaDB,
  isAvailable,
  semanticSearch,
  generateEmbedding,
  querySimilarTrials,
  getCollectionStats
};