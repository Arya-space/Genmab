# ChromaDB Cloud Setup Guide

## Option 1: Use ChromaDB Cloud (Managed Service)

### Step 1: Sign up for ChromaDB Cloud
1. Go to https://www.trychroma.com/
2. Sign up for ChromaDB Cloud
3. Create a new database/project
4. Get your connection details:
   - Host URL (e.g., `xxxxx.chromadb.io`)
   - API Key
   - Port (usually 443 for HTTPS)

### Step 2: Upload Your Embeddings

You'll need to upload your local embeddings to ChromaDB Cloud. Use this Python script:

```python
import chromadb
import os

# Connect to ChromaDB Cloud
chroma_client = chromadb.HttpClient(
    host="your-host.chromadb.io",
    port=443,
    headers={"Authorization": "Bearer YOUR_API_KEY"}
)

# Connect to local database
local_client = chromadb.PersistentClient(path="./chromadb_data")
local_collection = local_client.get_collection(name="clinical_trials_embeddings")

# Get all data from local
all_data = local_collection.get()

# Create or get cloud collection
try:
    cloud_collection = chroma_client.get_collection(name="clinical_trials_embeddings")
except:
    cloud_collection = chroma_client.create_collection(name="clinical_trials_embeddings")

# Upload to cloud (in batches)
batch_size = 100
for i in range(0, len(all_data['ids']), batch_size):
    batch_ids = all_data['ids'][i:i+batch_size]
    batch_embeddings = all_data['embeddings'][i:i+batch_size] if 'embeddings' in all_data else None
    batch_documents = all_data['documents'][i:i+batch_size] if 'documents' in all_data else None
    batch_metadatas = all_data['metadatas'][i:i+batch_size] if 'metadatas' in all_data else None
    
    cloud_collection.add(
        ids=batch_ids,
        embeddings=batch_embeddings,
        documents=batch_documents,
        metadatas=batch_metadatas
    )
    print(f"Uploaded batch {i//batch_size + 1}")

print("✓ All embeddings uploaded to ChromaDB Cloud!")
```

### Step 3: Update Flask Backend Environment Variables

In LeapCell Flask backend, set:
```
CHROMA_HOST=your-host.chromadb.io
CHROMA_PORT=443
CHROMA_AUTH_TOKEN=your-api-key-here
```

## Option 2: Use Render (Free Hosting)

If ChromaDB Cloud is paid, use Render (free):

1. Deploy ChromaDB on Render (as we discussed)
2. Get URL: `chromadb-xxxx.onrender.com`
3. Set in Flask backend:
```
CHROMA_HOST=chromadb-xxxx.onrender.com
CHROMA_PORT=10000
```

## Option 3: Skip ChromaDB (Fastest)

Your app works perfectly without ChromaDB - it uses keyword search instead!

---

**The Flask code now supports ChromaDB Cloud authentication!** Just set the environment variables.

