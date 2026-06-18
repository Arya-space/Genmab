#!/usr/bin/env python3
"""Quick script to check ChromaDB Cloud connection and data"""

import chromadb
import os

CLOUD_API_KEY = 'ck-EPPa8V57FsVfBUhyr6sT9Hu62oTPPsAFugoXq1udQZf4'
CLOUD_TENANT = '08364af4-0b84-45d3-a0ea-52d7d3d0da60'
CLOUD_DATABASE = 'clinicalchat'

print("=" * 60)
print("Checking ChromaDB Cloud Connection")
print("=" * 60)

try:
    print(f"\nConnecting to ChromaDB Cloud...")
    print(f"  Tenant: {CLOUD_TENANT}")
    print(f"  Database: {CLOUD_DATABASE}")
    
    # Try CloudClient
    client = chromadb.CloudClient(
        api_key=CLOUD_API_KEY,
        tenant=CLOUD_TENANT,
        database=CLOUD_DATABASE
    )
    print("✓ Connected successfully!")
    
    # List collections
    print(f"\nListing collections...")
    collections = client.list_collections()
    print(f"Found {len(collections)} collection(s):")
    for col in collections:
        print(f"  - {col.name}")
    
    # Check clinical_trials_embeddings collection
    try:
        collection = client.get_collection(name='clinical_trials_embeddings')
        count = collection.count()
        print(f"\n✓ Collection 'clinical_trials_embeddings' exists!")
        print(f"  Total embeddings: {count:,}")
        
        if count > 0:
            print("\n✅ DATA IS IN CHROMADB CLOUD!")
            # Get a sample
            sample = collection.get(limit=1)
            if sample['ids']:
                print(f"  Sample ID: {sample['ids'][0]}")
        else:
            print("\n⚠️  Collection exists but is EMPTY")
            print("   You need to run generate_embeddings_to_cloud.py")
    except Exception as e:
        print(f"\n✗ Collection 'clinical_trials_embeddings' not found: {e}")
        print("   You need to run generate_embeddings_to_cloud.py")
        
except Exception as e:
    print(f"\n✗ Error connecting to ChromaDB Cloud: {e}")
    print("\nPossible issues:")
    print("1. API key might be invalid")
    print("2. Tenant ID might be incorrect")
    print("3. Database name might be wrong")
    print("4. ChromaDB Cloud API version mismatch")

print("\n" + "=" * 60)

