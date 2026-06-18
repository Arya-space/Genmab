# Copy ChromaDB Embeddings to ChromaDB Cloud

## Step 1: Login to ChromaDB Cloud

```bash
chroma login
```

This will open a browser for authentication.

## Step 2: Copy Local Database to Cloud

Based on your setup, you have ChromaDB data in:
- `/Users/j_kanishkha/ClinicalChat/chromadb_data`
- `/Users/j_kanishkha/ClinicalChat/clinicalchat-server-main/chromadb_data`

### Option A: Copy from root chromadb_data
```bash
cd /Users/j_kanishkha/ClinicalChat
chroma copy --all --from-local --to-cloud --db chromadb_data
```

### Option B: Copy from server chromadb_data
```bash
cd /Users/j_kanishkha/ClinicalChat/clinicalchat-server-main
chroma copy --all --from-local --to-cloud --db chromadb_data
```

### Option C: Specify collection name (if you know it)
```bash
chroma copy --collection clinical_trials_embeddings --from-local --to-cloud --db chromadb_data
```

## Step 3: Get ChromaDB Cloud Connection Details

After copying, ChromaDB Cloud will give you:
- Host URL
- API Key
- Port (usually 443 for HTTPS)

## Step 4: Update Flask Backend Environment Variables

In your LeapCell Flask backend, set:
```
CHROMA_HOST=your-chromadb-cloud-host.chromadb.io
CHROMA_PORT=443
CHROMA_AUTH_TOKEN=your-api-key-here
```

## Step 5: Update Flask Code (if needed)

The code already supports ChromaDB Cloud via HttpClient, but you may need to add authentication.

