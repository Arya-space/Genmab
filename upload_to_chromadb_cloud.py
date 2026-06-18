#!/usr/bin/env python3
"""
Script to upload local ChromaDB embeddings to ChromaDB Cloud
"""

import chromadb
import os
from dotenv import load_dotenv

load_dotenv()

# ChromaDB Cloud connection details
CLOUD_HOST = os.getenv('CHROMA_CLOUD_HOST')  # e.g., "xxxxx.chromadb.io"
CLOUD_API_KEY = os.getenv('CHROMA_CLOUD_API_KEY')  # Your API key
CLOUD_PORT = int(os.getenv('CHROMA_CLOUD_PORT', '443'))

# Local ChromaDB path
LOCAL_DB_PATH = os.getenv('LOCAL_CHROMADB_PATH', './chromadb_data')
COLLECTION_NAME = 'clinical_trials_embeddings'

def upload_embeddings():
    print("=" * 60)
    print("ChromaDB Cloud Upload Script")
    print("=" * 60)
    
    # Connect to local database
    print(f"\n📂 Connecting to local database: {LOCAL_DB_PATH}")
    try:
        local_client = chromadb.PersistentClient(path=LOCAL_DB_PATH)
        local_collection = local_client.get_collection(name=COLLECTION_NAME)
        print(f"✓ Found local collection: {COLLECTION_NAME}")
    except Exception as e:
        print(f"✗ Error connecting to local database: {e}")
        print("\nTrying alternative path: ./clinicalchat-server-main/chromadb_data")
        try:
            local_client = chromadb.PersistentClient(path='./clinicalchat-server-main/chromadb_data')
            local_collection = local_client.get_collection(name=COLLECTION_NAME)
            print(f"✓ Found local collection: {COLLECTION_NAME}")
        except Exception as e2:
            print(f"✗ Error: {e2}")
            return
    
    # Get local data
    print(f"\n📊 Fetching data from local collection...")
    try:
        local_count = local_collection.count()
        print(f"✓ Found {local_count:,} embeddings locally")
        
        # Get all data (this might be large!)
        all_data = local_collection.get()
        print(f"✓ Retrieved {len(all_data['ids'])} items")
    except Exception as e:
        print(f"✗ Error fetching local data: {e}")
        return
    
    # Connect to ChromaDB Cloud
    print(f"\n☁️  Connecting to ChromaDB Cloud: {CLOUD_HOST}:{CLOUD_PORT}")
    if not CLOUD_HOST or not CLOUD_API_KEY:
        print("✗ Error: CHROMA_CLOUD_HOST and CHROMA_CLOUD_API_KEY must be set!")
        print("\nSet them in your .env file:")
        print("CHROMA_CLOUD_HOST=your-host.chromadb.io")
        print("CHROMA_CLOUD_API_KEY=your-api-key")
        return
    
    try:
        cloud_client = chromadb.HttpClient(
            host=CLOUD_HOST,
            port=CLOUD_PORT,
            headers={"Authorization": f"Bearer {CLOUD_API_KEY}"}
        )
        print("✓ Connected to ChromaDB Cloud")
    except Exception as e:
        print(f"✗ Error connecting to ChromaDB Cloud: {e}")
        return
    
    # Create or get cloud collection
    print(f"\n📦 Setting up cloud collection: {COLLECTION_NAME}")
    try:
        cloud_collection = cloud_client.get_collection(name=COLLECTION_NAME)
        print(f"✓ Found existing collection (has {cloud_collection.count()} items)")
        response = input("Do you want to add to existing collection? (y/n): ")
        if response.lower() != 'y':
            print("Aborted.")
            return
    except:
        cloud_collection = cloud_client.create_collection(name=COLLECTION_NAME)
        print(f"✓ Created new collection")
    
    # Upload in batches
    print(f"\n⬆️  Uploading embeddings to ChromaDB Cloud...")
    batch_size = 100
    total_batches = (len(all_data['ids']) + batch_size - 1) // batch_size
    
    for i in range(0, len(all_data['ids']), batch_size):
        batch_num = i // batch_size + 1
        batch_ids = all_data['ids'][i:i+batch_size]
        batch_embeddings = all_data.get('embeddings', [None] * len(batch_ids))[i:i+batch_size]
        batch_documents = all_data.get('documents', [None] * len(batch_ids))[i:i+batch_size]
        batch_metadatas = all_data.get('metadatas', [None] * len(batch_ids))[i:i+batch_size]
        
        try:
            cloud_collection.add(
                ids=batch_ids,
                embeddings=batch_embeddings if batch_embeddings[0] is not None else None,
                documents=batch_documents if batch_documents[0] is not None else None,
                metadatas=batch_metadatas if batch_metadatas[0] is not None else None
            )
            print(f"✓ Uploaded batch {batch_num}/{total_batches} ({len(batch_ids)} items)")
        except Exception as e:
            print(f"✗ Error uploading batch {batch_num}: {e}")
            continue
    
    # Verify upload
    print(f"\n✅ Verification...")
    try:
        final_count = cloud_collection.count()
        print(f"✓ Cloud collection now has {final_count:,} embeddings")
        print(f"✓ Upload complete!")
    except Exception as e:
        print(f"⚠️  Could not verify: {e}")
    
    print("\n" + "=" * 60)
    print("Next steps:")
    print("1. Update your Flask backend environment variables:")
    print(f"   CHROMA_HOST={CLOUD_HOST}")
    print(f"   CHROMA_PORT={CLOUD_PORT}")
    print(f"   CHROMA_AUTH_TOKEN={CLOUD_API_KEY}")
    print("2. Redeploy your Flask backend")
    print("=" * 60)

if __name__ == '__main__':
    upload_embeddings()

