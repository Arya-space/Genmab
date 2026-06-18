# migrate_to_chroma.py
import os
import sys
import time
import json
import hashlib
from datetime import datetime
from typing import Dict, List, Optional
import logging

import pymongo
from pymongo import MongoClient
from bson.objectid import ObjectId  # <-- ADD THIS LINE
import chromadb
from chromadb.config import Settings
from sentence_transformers import SentenceTransformer
from tqdm import tqdm
import numpy as np

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler('migration.log'),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger(__name__)

class ClinicalTrialsRAG:
    def __init__(self, mongo_uri="mongodb://localhost:27017/", 
                 chroma_host="localhost", chroma_port=8000, chroma_token='',
                 batch_size=100):
        """Initialize connections and models"""
        
        # MongoDB connection
        self.mongo_client = MongoClient(mongo_uri)
        self.db = self.mongo_client["clinical_trials"]  # Adjust DB name
        self.collection = self.db["studies"]  # Adjust collection name
        
        # ChromaDB connection

        if chroma_token:
            self.chroma_client = chromadb.HttpClient(
                host=chroma_host,
                port=chroma_port,
                headers={"Authorization": f"Bearer {chroma_token}"}
            )
        else:
            self.chroma_client = chromadb.HttpClient(
                host=chroma_host,
                port=chroma_port
            )
        # self.chroma_client = chromadb.HttpClient(
        #     host=chroma_host,
        #     port=chroma_port,
        #     settings=Settings(
        #         anonymized_telemetry=False,
        #         chroma_client_auth_provider="chromadb.auth.token.TokenAuthClientProvider",
        #         chroma_client_auth_credentials="3b1f0b8cfe2d44c8ad9a9b9d1e5e48a54c9a51a15cfb68f7f27c3f7a2a81b31a"
        #     )
        # )
        
        # Create or get collection with optimized settings
        self.chroma_collection = self.chroma_client.get_or_create_collection(
            name="clinical_trials",
            metadata={
                "hnsw:space": "cosine",
                "hnsw:construction_ef": 100,
                "hnsw:search_ef": 50
            }
        )
        
        # Initialize embedding model - using smaller, faster model
        logger.info("Loading embedding model...")
        self.model = SentenceTransformer(
            'sentence-transformers/all-MiniLM-L6-v2',
            device='cpu'
        )
        self.model.max_seq_length = 512  # Increase from default 256
        
        self.batch_size = batch_size
        
    def extract_searchable_text(self, trial: Dict) -> tuple[str, Dict]:
        """Extract and combine relevant fields for semantic search"""
        
        # Navigate the nested structure safely
        protocol = trial.get('protocolSection', {})
        identification = protocol.get('identificationModule', {})
        description = protocol.get('descriptionModule', {})
        conditions = protocol.get('conditionsModule', {})
        eligibility = protocol.get('eligibilityModule', {})
        arms = protocol.get('armsInterventionsModule', {})
        status = protocol.get('statusModule', {})
        
        # Build searchable text from relevant fields
        text_parts = []
        
        # Titles - High importance
        if identification.get('briefTitle'):
            text_parts.append(f"Title: {identification['briefTitle']}")
        if identification.get('officialTitle'):
            text_parts.append(f"Official Title: {identification['officialTitle']}")
        
        # NCT ID for reference
        if identification.get('nctId'):
            text_parts.append(f"NCT ID: {identification['nctId']}")
        
        # Conditions - Critical for search
        if conditions.get('conditions'):
            conditions_list = conditions['conditions']
            text_parts.append(f"Conditions: {', '.join(conditions_list)}")
        
        # Descriptions
        if description.get('briefSummary'):
            text_parts.append(f"Summary: {description['briefSummary']}")
        
        # Include detailed description but truncate if too long
        if description.get('detailedDescription'):
            detailed = description['detailedDescription'][:2000]  # Limit length
            text_parts.append(f"Description: {detailed}")
        
        # Interventions
        interventions = arms.get('interventions', [])
        if interventions:
            intervention_names = [i.get('name', '') for i in interventions]
            intervention_types = [i.get('type', '') for i in interventions]
            text_parts.append(f"Interventions: {', '.join(filter(None, intervention_names))}")
            text_parts.append(f"Intervention Types: {', '.join(filter(None, intervention_types))}")
        
        # Eligibility criteria (truncated)
        if eligibility.get('eligibilityCriteria'):
            criteria = eligibility['eligibilityCriteria'][:1000]  # Limit length
            text_parts.append(f"Eligibility: {criteria}")
        
        # Phase
        design = protocol.get('designModule', {})
        if design.get('phases'):
            text_parts.append(f"Phase: {', '.join(design['phases'])}")
        
        # Status
        if status.get('overallStatus'):
            text_parts.append(f"Status: {status['overallStatus']}")
        
        # Combine all text
        searchable_text = "\n".join(text_parts)
        
        # Prepare metadata for filtering
        metadata = {
            'nct_id': identification.get('nctId', ''),
            'mongo_id': str(trial['_id']),
            'status': status.get('overallStatus', ''),
            'phase': ', '.join(design.get('phases', [])) if design.get('phases') else '',
            'brief_title': identification.get('briefTitle', '')[:200],  # Truncate for storage
        }
        
        # Add location info if available
        locations = protocol.get('contactsLocationsModule', {}).get('locations', [])
        if locations and len(locations) > 0:
            first_location = locations[0]
            metadata['country'] = first_location.get('country', '')
            metadata['city'] = first_location.get('city', '')
            metadata['state'] = first_location.get('state', '')
        
        # Add study type
        if design.get('studyType'):
            metadata['study_type'] = design['studyType']
        
        # Add start date if available
        if status.get('startDateStruct', {}).get('date'):
            metadata['start_date'] = status['startDateStruct']['date']
            
        # Add age info from eligibility
        if eligibility.get('minimumAge'):
            metadata['min_age'] = eligibility['minimumAge']
        if eligibility.get('sex'):
            metadata['sex'] = eligibility['sex']
        
        return searchable_text, metadata
    
    def process_batch(self, trials: List[Dict]) -> tuple:
        """Process a batch of trials and return embeddings"""
        
        ids = []
        texts = []
        metadatas = []
        
        for trial in trials:
            try:
                # Extract searchable text and metadata
                search_text, metadata = self.extract_searchable_text(trial)
                
                # Skip if text is too short
                if len(search_text) < 100:
                    logger.warning(f"Skipping trial {metadata.get('nct_id')} - text too short")
                    continue
                
                # Use NCT ID as unique identifier, fallback to mongo ID
                doc_id = metadata.get('nct_id') or str(trial['_id'])
                
                ids.append(doc_id)
                texts.append(search_text)
                metadatas.append(metadata)
                
            except Exception as e:
                logger.error(f"Error processing trial {trial.get('_id')}: {e}")
                continue
        
        # Generate embeddings for the batch
        embeddings = []
        if texts:
            try:
                embeddings = self.model.encode(
                    texts,
                    batch_size=min(32, len(texts)),
                    show_progress_bar=False,
                    convert_to_numpy=True,
                    normalize_embeddings=True  # Important for cosine similarity
                ).tolist()
            except Exception as e:
                logger.error(f"Error generating embeddings: {e}")
                return [], [], [], []
        
        return ids, texts, metadatas, embeddings
    
    def migrate_data(self, resume_from: Optional[str] = None):
        """Migrate all data from MongoDB to ChromaDB"""
        
        # Get total count
        total_count = self.collection.count_documents({})
        logger.info(f"Total documents to process: {total_count}")
        
        # Track progress
        processed = 0
        failed = 0
        last_id = None
        
        # Resume logic
        query = {}
        if resume_from:
            resume_id = ObjectId(resume_from)
            query = {"_id": {"$gt": resume_id}}
            processed = self.collection.count_documents({"_id": {"$lte": resume_id}})
            logger.info(f"Resuming from document {resume_from}, {processed} already processed")
        
        # Process in batches
        with tqdm(total=total_count, initial=processed) as pbar:
            while True:
                # Fetch batch with cursor
                if last_id:
                    query = {"_id": {"$gt": last_id}}
                
                trials = list(self.collection.find(query).sort("_id", 1).limit(self.batch_size))
                
                if not trials:
                    break
                
                # Process batch
                ids, texts, metadatas, embeddings = self.process_batch(trials)
                
                # Add to ChromaDB if we have data
                if ids:
                    try:
                        self.chroma_collection.add(
                            ids=ids,
                            embeddings=embeddings,
                            documents=texts,
                            metadatas=metadatas
                        )
                        processed += len(ids)
                        logger.info(f"Added {len(ids)} documents to ChromaDB")
                    except Exception as e:
                        logger.error(f"Error adding to ChromaDB: {e}")
                        failed += len(ids)
                
                # Update progress
                pbar.update(len(trials))
                last_id = trials[-1]["_id"]
                
                # Save checkpoint every 1000 documents
                if processed % 1000 == 0:
                    checkpoint = {
                        "last_id": str(last_id),
                        "processed": processed,
                        "failed": failed,
                        "timestamp": datetime.now().isoformat()
                    }
                    with open("migration_checkpoint.json", "w") as f:
                        json.dump(checkpoint, f)
                
                # Small delay to prevent overwhelming the system
                time.sleep(0.1)
        
        logger.info(f"Migration completed! Processed: {processed}, Failed: {failed}")
        return processed, failed

    def search(self, query: str, filters: Optional[Dict] = None, top_k: int = 20):
        """Perform semantic search"""
        
        # Generate embedding for query
        query_embedding = self.model.encode(
            [query],
            convert_to_numpy=True,
            normalize_embeddings=True
        ).tolist()[0]
        
        # Build where clause from filters
        where_clause = {}
        if filters:
            for key, value in filters.items():
                if value and key in ['phase', 'country', 'status', 'study_type', 'sex']:
                    where_clause[key] = value
        
        # Search ChromaDB
        results = self.chroma_collection.query(
            query_embeddings=[query_embedding],
            where=where_clause if where_clause else None,
            n_results=top_k
        )
        
        return results

def main():
    """Main migration function"""
    
    # Check for checkpoint
    checkpoint = None
    if os.path.exists("migration_checkpoint.json"):
        with open("migration_checkpoint.json", "r") as f:
            checkpoint = json.load(f)
            logger.info(f"Found checkpoint: {checkpoint}")
            
            resume = input("Resume from checkpoint? (y/n): ")
            if resume.lower() != 'y':
                checkpoint = None
    
    # Initialize the RAG system
    rag = ClinicalTrialsRAG(
        mongo_uri=os.getenv("MONGO_URI", "mongodb://admin:exy@localhost:27017/clinical_trials?authSource=admin"),
        chroma_host=os.getenv("CHROMA_HOST", "localhost"),
        chroma_port=int(os.getenv("CHROMA_PORT", "8000")),
        chroma_token=os.getenv("CHROMA_AUTH_TOKEN"),
        batch_size=50  # Reduced for 16GB RAM
    )
    
    # Run migration
    resume_from = checkpoint['last_id'] if checkpoint else None
    processed, failed = rag.migrate_data(resume_from=resume_from)
    
    print(f"\nMigration complete!")
    print(f"Successfully processed: {processed}")
    print(f"Failed: {failed}")
    
    # Test search
    print("\nTesting search...")
    results = rag.search("heart attack treatment", filters={"phase": "PHASE3"})
    print(f"Found {len(results['ids'][0])} results")

if __name__ == "__main__":
    main()