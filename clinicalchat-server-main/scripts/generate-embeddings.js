/**
 * Generate embeddings for clinical trials and store in ChromaDB
 * This script processes all trials in MongoDB and creates vector embeddings for semantic search
 * Uses OpenAI embeddings (text-embedding-ada-002) for high-quality embeddings
 * 
 * Usage: node scripts/generate-embeddings.js
 */

require("dotenv").config();
const { ChromaClient } = require("chromadb");
const { OpenAI } = require("openai");
const mongoose = require("mongoose");
const path = require("path");
const fs = require("fs");
const Study = require("../model/study.model");
const { MONGODB_DEV_URL, MONGO_DB_NAME, OPENAI_API_KEY } = require("../constants/env.constant");

// Configuration
const CHROMADB_PATH = path.join(__dirname, "../chromadb_data");
const COLLECTION_NAME_CHROMA = "clinical_trials_embeddings";

// Ensure ChromaDB directory exists
if (!fs.existsSync(CHROMADB_PATH)) {
  fs.mkdirSync(CHROMADB_PATH, { recursive: true });
}

// Initialize OpenAI client
if (!OPENAI_API_KEY) {
  console.error("\n⚠️  ERROR: OPENAI_API_KEY not found!");
  console.error("Please set OPENAI_API_KEY in your .env file");
  process.exit(1);
}

const openai = new OpenAI({ apiKey: OPENAI_API_KEY });

/**
 * Create a rich text representation of a trial for embedding
 * @param {Object} trial - Trial document from MongoDB
 * @returns {string} Text representation for embedding
 */
function createTextForEmbedding(trial) {
  const parts = [];

  // Title (most important)
  const title = trial.protocolSection?.identificationModule?.briefTitle || 
                trial.protocolSection?.identificationModule?.officialTitle;
  if (title) {
    parts.push(`Title: ${title}`);
  }

  // Conditions
  const conditions = trial.protocolSection?.conditionsModule?.conditions || [];
  if (conditions && conditions.length > 0) {
    const conditionsStr = Array.isArray(conditions) 
      ? conditions.join(", ") 
      : conditions;
    parts.push(`Conditions: ${conditionsStr}`);
  }

  // Interventions
  const interventions = trial.protocolSection?.armsInterventionsModule?.interventions || [];
  if (interventions && interventions.length > 0) {
    const interventionNames = interventions
      .map(i => i.name || "")
      .filter(Boolean)
      .join(", ");
    if (interventionNames) {
      parts.push(`Interventions: ${interventionNames}`);
    }
  }

  // Summary (truncated to avoid too much text)
  const description = trial.protocolSection?.descriptionModule?.briefSummary || "";
  if (description) {
    const summary = description.substring(0, 500); // Limit to 500 chars
    parts.push(`Summary: ${summary}`);
  }

  // Status
  const status = trial.protocolSection?.statusModule?.overallStatus || "";
  if (status) {
    parts.push(`Status: ${status}`);
  }

  return parts.join(" | ");
}

/**
 * Main function to generate embeddings
 */
async function main() {
  console.log("=".repeat(70));
  console.log("Clinical Trials Embeddings Generation");
  console.log("=".repeat(70));

  try {
    // Step 1: Connect to MongoDB
    console.log("\n[1/5] Connecting to MongoDB...");
    await mongoose.connect(MONGODB_DEV_URL + MONGO_DB_NAME);
    console.log("✓ Connected to MongoDB");

    const totalTrials = await Study.countDocuments({});
    console.log(`✓ Found ${totalTrials.toLocaleString()} trials`);

    // Step 2: Initialize OpenAI client
    console.log("\n[2/5] Initializing OpenAI embeddings API");
    console.log("Using text-embedding-ada-002 (1536 dimensions)");
    console.log("✓ OpenAI client ready");

    // Step 3: Initialize ChromaDB
    console.log(`\n[3/5] Initializing ChromaDB at: ${CHROMADB_PATH}`);
    console.log("Note: ChromaDB server must be running on http://localhost:8000");
    console.log("Start it with: chroma run --path ./chromadb_data --host localhost --port 8000");
    console.log("Or use Docker: docker run -p 8000:8000 -v $(pwd)/chromadb_data:/chroma/chroma chromadb/chroma\n");
    
    // ChromaDB Node.js client connects to a running ChromaDB server
    // For persistent storage, ChromaDB server must be running with --path option
    // Default connection: http://localhost:8000
    const chromaClient = new ChromaClient({
      path: "http://localhost:8000"
    });

    // Test connection
    try {
      await chromaClient.heartbeat();
      console.log("✓ Connected to ChromaDB server");
    } catch (err) {
      console.error("\n❌ ERROR: Could not connect to ChromaDB server!");
      console.error("Please make sure ChromaDB server is running on http://localhost:8000");
      console.error("\nTo start ChromaDB server:");
      console.error("  Option 1: pip install chromadb && chroma run --path ./chromadb_data");
      console.error("  Option 2: docker run -p 8000:8000 -v $(pwd)/chromadb_data:/chroma/chroma chromadb/chroma");
      throw new Error("ChromaDB server not available. Please start the server first.");
    }

    // Delete existing collection if it exists (for clean start)
    try {
      await chromaClient.deleteCollection({ name: COLLECTION_NAME_CHROMA });
      console.log("✓ Deleted existing collection");
    } catch (err) {
      // Collection doesn't exist, which is fine - ignore the error
      if (!err.message.includes("not found") && !err.message.includes("does not exist")) {
        console.log("Note: Could not delete collection (may not exist)");
      }
    }

    // Create new collection
    let chromaCollection;
    try {
      chromaCollection = await chromaClient.createCollection({
        name: COLLECTION_NAME_CHROMA,
        metadata: { description: "Clinical trials semantic search embeddings" }
      });
      console.log(`✓ Created ChromaDB collection: ${COLLECTION_NAME_CHROMA}`);
    } catch (err) {
      // If collection already exists, get it
      if (err.message.includes("already exists") || err.message.includes("duplicate")) {
        chromaCollection = await chromaClient.getCollection({ name: COLLECTION_NAME_CHROMA });
        console.log(`✓ Using existing ChromaDB collection: ${COLLECTION_NAME_CHROMA}`);
      } else {
        throw err;
      }
    }

    // Step 4: Process all trials and generate embeddings
    console.log(`\n[4/5] Processing ${totalTrials.toLocaleString()} trials and generating embeddings...`);
    console.log("(This may take 5-10 minutes depending on your machine)");

    const batchSize = 100;
    let processedCount = 0;
    const totalBatches = Math.ceil(totalTrials / batchSize);

    for (let i = 0; i < totalTrials; i += batchSize) {
      const batchNumber = Math.floor(i / batchSize) + 1;
      process.stdout.write(`\rProcessing batch ${batchNumber}/${totalBatches}...`);

      // Fetch batch from MongoDB
      const trials = await Study.find({})
        .skip(i)
        .limit(batchSize)
        .lean();

      if (trials.length === 0) break;

      // Prepare data for this batch
      const ids = [];
      const texts = [];
      const metadatas = [];

      for (const trial of trials) {
        const nctId = trial.protocolSection?.identificationModule?.nctId || 
                      trial._id.toString();

        // Create text for embedding
        const text = createTextForEmbedding(trial);

        // Create metadata (store key info for retrieval)
        const conditions = trial.protocolSection?.conditionsModule?.conditions || [];
        const interventions = trial.protocolSection?.armsInterventionsModule?.interventions || [];
        const title = trial.protocolSection?.identificationModule?.briefTitle || "";

        const metadata = {
          nct_id: nctId,
          title: title.substring(0, 500), // Chroma has limits
          status: trial.protocolSection?.statusModule?.overallStatus || "",
          conditions: JSON.stringify(conditions).substring(0, 500),
          interventions: JSON.stringify(interventions.map(i => i.name || "")).substring(0, 500)
        };

        ids.push(nctId);
        texts.push(text);
        metadatas.push(metadata);
      }

      // Generate embeddings using OpenAI
      const response = await openai.embeddings.create({
        model: "text-embedding-ada-002",
        input: texts
      });

      const embeddings = response.data.map(item => item.embedding);

      // Store in ChromaDB
      await chromaCollection.add({
        ids: ids,
        embeddings: embeddings,
        documents: texts,
        metadatas: metadatas
      });

      processedCount += trials.length;

      // Small delay to avoid rate limits
      await new Promise(resolve => setTimeout(resolve, 500));
    }

    console.log(`\n✓ Successfully processed ${processedCount.toLocaleString()} trials`);

    // Step 5: Test the embeddings
    console.log("\n[5/5] Testing semantic search...");
    const testQuery = "diabetes treatment";

    // Generate embedding for test query
    const queryResponse = await openai.embeddings.create({
      model: "text-embedding-ada-002",
      input: [testQuery]
    });
    const queryEmbedding = queryResponse.data[0].embedding;

    const collection = await chromaClient.getCollection({ name: COLLECTION_NAME_CHROMA });
    const results = await collection.query({
      queryEmbeddings: [queryEmbedding],
      nResults: 3
    });

    console.log(`\n✓ Test query: '${testQuery}'`);
    console.log("Top 3 semantic matches:");
    if (results.ids && results.ids[0] && results.metadatas && results.metadatas[0]) {
      for (let i = 0; i < Math.min(3, results.ids[0].length); i++) {
        const metadata = results.metadatas[0][i];
        console.log(`\n  ${i + 1}. ${metadata.nct_id}`);
        console.log(`     ${metadata.title.substring(0, 100)}...`);
      }
    }

    const finalCount = await collection.count();
    console.log("\n" + "=".repeat(70));
    console.log("✓ Embeddings generation complete!");
    console.log("=".repeat(70));
    console.log(`\nChromaDB location: ${CHROMADB_PATH}`);
    console.log(`Total embeddings: ${finalCount}`);
    console.log("\nYou can now use semantic search in your application!");

  } catch (error) {
    console.error("\n❌ Error generating embeddings:", error);
    process.exit(1);
  } finally {
    // Close MongoDB connection
    await mongoose.connection.close();
    console.log("\n✓ MongoDB connection closed");
    process.exit(0);
  }
}

// Run the script
if (require.main === module) {
  main();
}

module.exports = { createTextForEmbedding };

