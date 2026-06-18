#!/usr/bin/env python3
"""
Copy local ChromaDB embeddings to ChromaDB Cloud
"""

import chromadb
import os

# ChromaDB Cloud credentials
CLOUD_API_KEY = 'ck-EPPa8V57FsVfBUhyr6sT9Hu62oTPPsAFugoXq1udQZf4'
CLOUD_TENANT = '08364af4-0b84-45d3-a0ea-52d7d3d0da60'
CLOUD_DATABASE = 'clinicalchat'

# Local ChromaDB paths to try
LOCAL_PATHS = [
    './chromadb_data',
    './clinicalchat-server-main/chromadb_data'
]

COLLECTION_NAME = 'clinical_trials_embeddings'

def copy_to_cloud():
    print("=" * 60)
    print("Copying Local ChromaDB to ChromaDB Cloud")
    print("=" * 60)
    
    # Step 1: Connect to local database
    print(f"\n📂 Step 1: Connecting to local database...")
    local_client = None
    local_collection = None
    
    for local_path in LOCAL_PATHS:
        try:
            if os.path.exists(local_path):
                print(f"   Trying: {local_path}")
                local_client = chromadb.PersistentClient(path=local_path)
                local_collection = local_client.get_collection(name=COLLECTION_NAME)
                print(f"   ✓ Found collection '{COLLECTION_NAME}' in {local_path}")
                break
        except Exception as e:
            print(f"   ✗ Not found in {local_path}: {e}")
            continue
    
    if not local_collection:
        print("✗ Could not find local ChromaDB collection!")
        return
    
    # Get local data
    print(f"\n📊 Step 2: Fetching data from local collection...")
    try:
        local_count = local_collection.count()
        print(f"   ✓ Found {local_count:,} embeddings locally")
        
        # Get all data
        print(f"   Fetching all data...")
        all_data = local_collection.get()
        print(f"   ✓ Retrieved {len(all_data['ids'])} items")
    except Exception as e:
        print(f"✗ Error fetching local data: {e}")
        return
    
    # Step 3: Connect to ChromaDB Cloud
    print(f"\n☁️  Step 3: Connecting to ChromaDB Cloud...")
    print(f"   Database: {CLOUD_DATABASE}")
    print(f"   Tenant: {CLOUD_TENANT}")
    try:
        cloud_client = chromadb.CloudClient(
            api_key=CLOUD_API_KEY,
            tenant=CLOUD_TENANT,
            database=CLOUD_DATABASE
        )
        print("   ✓ Connected to ChromaDB Cloud")
    except Exception as e:
        print(f"✗ Error connecting to ChromaDB Cloud: {e}")
        return
    
    # Step 4: Create or get cloud collection
    print(f"\n📦 Step 4: Setting up cloud collection '{COLLECTION_NAME}'...")
    try:
        # Try to get existing collection
        cloud_collection = cloud_client.get_collection(name=COLLECTION_NAME)
        existing_count = cloud_collection.count()
        print(f"   ⚠️  Collection already exists with {existing_count:,} items")
        response = input("   Do you want to add to existing collection? (y/n): ")
        if response.lower() != 'y':
            print("   Aborted.")
            return
    except:
        # Collection doesn't exist, create it
        cloud_collection = cloud_client.create_collection(name=COLLECTION_NAME)
        print(f"   ✓ Created new collection")
    
    # Step 5: Upload in batches
    print(f"\n⬆️  Step 5: Uploading embeddings to ChromaDB Cloud...")
    batch_size = 100
    total_items = len(all_data['ids'])
    total_batches = (total_items + batch_size - 1) // batch_size
    
    uploaded = 0
    for i in range(0, total_items, batch_size):
        batch_num = i // batch_size + 1
        end_idx = min(i + batch_size, total_items)
        
        batch_ids = all_data['ids'][i:end_idx]
        batch_embeddings = all_data.get('embeddings', [None] * total_items)[i:end_idx] if 'embeddings' in all_data else None
        batch_documents = all_data.get('documents', [None] * total_items)[i:end_idx] if 'documents' in all_data else None
        batch_metadatas = all_data.get('metadatas', [None] * total_items)[i:end_idx] if 'metadatas' in all_data else None
        
        # Filter out None values
        if batch_embeddings:
            batch_embeddings = [e for e in batch_embeddings if e is not None]
        if batch_documents:
            batch_documents = [d for d in batch_documents if d is not None]
        if batch_metadatas:
            batch_metadatas = [m for m in batch_metadatas if m is not None]
        
        try:
            add_params = {'ids': batch_ids}
            if batch_embeddings and len(batch_embeddings) > 0:
                add_params['embeddings'] = batch_embeddings
            if batch_documents and len(batch_documents) > 0:
                add_params['documents'] = batch_documents
            if batch_metadatas and len(batch_metadatas) > 0:
                add_params['metadatas'] = batch_metadatas
            
            cloud_collection.add(**add_params)
            uploaded += len(batch_ids)
            print(f"   ✓ Batch {batch_num}/{total_batches}: Uploaded {len(batch_ids)} items (Total: {uploaded}/{total_items})")
        except Exception as e:
            print(f"   ✗ Error uploading batch {batch_num}: {e}")
            continue
    
    # Step 6: Verify
    print(f"\n✅ Step 6: Verifying upload...")
    try:
        final_count = cloud_collection.count()
        print(f"   ✓ Cloud collection now has {final_count:,} embeddings")
        print(f"\n🎉 Upload complete!")
    except Exception as e:
        print(f"   ⚠️  Could not verify: {e}")
    
    print("\n" + "=" * 60)
    print("Next steps:")
    print("1. Update your Flask backend environment variables:")
    print("   CHROMA_HOST=<your-chromadb-cloud-host>")
    print("   CHROMA_PORT=443")
    print("   CHROMA_AUTH_TOKEN=ck-EaPMeqeZexrdLwzPxDMR9d2cThq1EJtNcFPb9MewFkkN")
    print("2. Or use CloudClient in your code with:")
    print(f"   tenant='{CLOUD_TENANT}'")
    print(f"   database='{CLOUD_DATABASE}'")
    print("3. Redeploy your Flask backend")
    print("=" * 60)

if __name__ == '__main__':
    copy_to_cloud()

