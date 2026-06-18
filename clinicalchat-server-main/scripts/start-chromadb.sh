#!/bin/bash
# Script to start ChromaDB server with persistent storage (v1.3+)

CHROMADB_PATH="./chromadb_data"

echo "Starting ChromaDB server with persistent storage at: $CHROMADB_PATH"
echo "ChromaDB will be available at: http://localhost:8000"
echo ""
echo "To stop the server, press Ctrl+C"
echo ""

# Activate virtual environment
if [ -d "venv" ]; then
  source venv/bin/activate
fi

# Ensure dependencies
pip install fastapi uvicorn > /dev/null 2>&1

# Run server
python scripts/start_chromadb.py

