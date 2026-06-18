# scripts/start_chromadb.py
import os
from chromadb.server import Server

def start_chromadb():
    # Ensure the persistence directory exists
    os.makedirs("./chromadb_data", exist_ok=True)

    # Initialize and start ChromaDB server
    server = Server(
        path="./chromadb_data",
        host="0.0.0.0",   # listen on all interfaces
        port=8000,        # your fixed port
        settings={
            "chroma_api_impl": "chromadb.api.fastapi.FastAPI",
            "allow_reset": True
        },
    )
    server.start()

if __name__ == "__main__":
    start_chromadb()
