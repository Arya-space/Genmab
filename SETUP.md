# 🛠️ PALM Setup Guide

Complete setup instructions for the PALM (Protocol Assistant for LLM-based Management) system.

---

## 📑 Table of Contents

- [Overview](#overview)
- [Prerequisites](#prerequisites)
- [Quick Start (5 Minutes)](#quick-start-5-minutes)
- [Detailed Setup](#detailed-setup)
  - [1. Environment Setup](#1-environment-setup)
  - [2. Database Configuration](#2-database-configuration)
  - [3. Data Loading](#3-data-loading)
  - [4. Semantic Search Setup](#4-semantic-search-setup)
  - [5. Running the Application](#5-running-the-application)
- [Alternative Implementations](#alternative-implementations)
- [Production Deployment](#production-deployment)
- [Troubleshooting](#troubleshooting)
- [Testing](#testing)
- [Performance Optimization](#performance-optimization)

---

## Overview

PALM has **three implementation options**:

1. **Flask Backend + HTML/JS Frontend** ⭐ **RECOMMENDED** (Primary canonical stack)
2. **Node.js/Express Backend** (Alternative)
3. **Next.js/React Frontend** (Alternative modern UI)

This guide focuses on the **Flask backend** (option 1), with additional sections for alternatives.

---

## Prerequisites

### Required Software

| Component | Version | Installation |
|-----------|---------|-------------|
| **Python** | 3.10+ | [python.org/downloads](https://www.python.org/downloads/) |
| **MongoDB** | 4.0+ | [mongodb.com/try/download/community](https://www.mongodb.com/try/download/community) |
| **pip** | Latest | Included with Python |

### Required API Keys

| Service | Purpose | Free Tier | Get Key |
|---------|---------|-----------|---------|
| **OpenAI** | GPT-4o LLM (required) | $5 credit | [platform.openai.com/api-keys](https://platform.openai.com/api-keys) |
| **Google Gemini** | Gemini Pro LLM (optional) | Yes | [ai.google.dev](https://ai.google.dev/) |
| **Groq** | LLaMA 3.1 70B (optional) | Yes | [console.groq.com](https://console.groq.com/) |

### System Requirements

- **RAM**: 4 GB minimum, 8 GB recommended
- **Disk Space**: 2 GB (includes data + embeddings)
- **OS**: macOS, Linux, or Windows

---

## Quick Start (5 Minutes)

```bash
# 1. Clone repository
git clone https://github.com/yourusername/ClinicalChat.git
cd ClinicalChat

# 2. Install dependencies
pip install -r requirements.txt

# 3. Start MongoDB (if not running)
# macOS/Linux:
mongod --dbpath ~/data/db
# Windows:
# "C:\Program Files\MongoDB\Server\X.X\bin\mongod.exe"

# 4. Create .env file
cat > .env << 'EOF'
OPENAI_API_KEY=sk-proj-YOUR-KEY-HERE
MONGO_URL=mongodb://localhost:27017/
MONGO_DB_NAME=clinical_trials
MONGO_COLLECTION_NAME=studies
CHROMADB_PATH=./chromadb_data
EOF

# 5. Load trial data
python import_data.py

# 6. Generate embeddings (optional, recommended for semantic search)
python generate_embeddings.py

# 7. Run Flask app
python app.py
```

**Access**: Open [http://localhost:5033](http://localhost:5033)

---

## Detailed Setup

### 1. Environment Setup

#### 1.1 Clone Repository

```bash
git clone https://github.com/yourusername/ClinicalChat.git
cd ClinicalChat
```

#### 1.2 Create Virtual Environment (Recommended)

```bash
# Create virtual environment
python3 -m venv venv

# Activate virtual environment
# macOS/Linux:
source venv/bin/activate
# Windows:
# venv\Scripts\activate

# Upgrade pip
pip install --upgrade pip
```

#### 1.3 Install Python Dependencies

```bash
pip install -r requirements.txt
```

**Dependencies installed** (15 packages):
- `flask` (3.0+) - Web framework
- `flask-cors` - Cross-origin resource sharing
- `pymongo` - MongoDB driver
- `openai` - OpenAI API client
- `google-generativeai` - Gemini API client
- `groq` - Groq API client
- `chromadb` (0.4.0+) - Vector database
- `tiktoken` - Token counting
- `gunicorn` - Production WSGI server
- `gevent` - Async worker
- `markdown` - Markdown rendering
- `requests` - HTTP library
- `python-dotenv` - Environment variables
- `bcrypt` - Password hashing
- `tqdm` - Progress bars

#### 1.4 Configure Environment Variables

Create a `.env` file in the repository root:

```bash
# Create .env file
touch .env
```

**Minimal Configuration** (required):
```env
OPENAI_API_KEY=sk-proj-YOUR-OPENAI-KEY-HERE
```

**Full Configuration** (recommended):
```env
# ========================================
# REQUIRED: OpenAI API Key
# ========================================
OPENAI_API_KEY=sk-proj-YOUR-KEY-HERE

# ========================================
# OPTIONAL: Additional LLM Providers
# ========================================
GEMINI_API_KEY=YOUR-GEMINI-KEY-HERE
GROQ_API_KEY=gsk_YOUR-GROQ-KEY-HERE

# ========================================
# MongoDB Configuration
# ========================================
MONGO_URL=mongodb://localhost:27017/
MONGO_DB_NAME=clinical_trials
MONGO_COLLECTION_NAME=studies

# ========================================
# ChromaDB Configuration (Local)
# ========================================
CHROMADB_PATH=./chromadb_data

# ========================================
# OPTIONAL: ChromaDB Cloud Configuration
# (Only if using Chroma Cloud)
# ========================================
# CHROMA_API_KEY=your-chroma-cloud-api-key
# CHROMA_TENANT=your-tenant-id
# CHROMA_DATABASE=your-database-name

# ========================================
# Flask Configuration (Optional)
# ========================================
# FLASK_ENV=development
# DEBUG=True
```

**⚠️ Security Warning**: Never commit `.env` to Git! Add it to `.gitignore`.

```bash
# Add .env to .gitignore
echo ".env" >> .gitignore
```

---

### 2. Database Configuration

#### 2.1 Install MongoDB

**macOS** (via Homebrew):
```bash
brew tap mongodb/brew
brew install mongodb-community@7.0
brew services start mongodb-community@7.0
```

**Ubuntu/Debian**:
```bash
wget -qO - https://www.mongodb.org/static/pgp/server-7.0.asc | sudo apt-key add -
echo "deb [ arch=amd64,arm64 ] https://repo.mongodb.org/apt/ubuntu jammy/mongodb-org/7.0 multiverse" | sudo tee /etc/apt/sources.list.d/mongodb-org-7.0.list
sudo apt-get update
sudo apt-get install -y mongodb-org
sudo systemctl start mongod
```

**Windows**:
1. Download installer from [mongodb.com/try/download/community](https://www.mongodb.com/try/download/community)
2. Run installer and select "Complete" installation
3. Choose "Install MongoDB as a Service"
4. MongoDB will start automatically

#### 2.2 Verify MongoDB is Running

```bash
# Check MongoDB status
# macOS:
brew services list | grep mongodb
# Linux:
sudo systemctl status mongod
# Windows:
# sc query MongoDB

# Test connection
mongosh --eval "db.version()"
```

Expected output: `7.0.x` (or your installed version)

#### 2.3 Create Database (Automatic)

The database and collection will be created automatically when you run `import_data.py` in the next step.

**Manual creation** (optional):
```bash
mongosh

# In MongoDB shell:
use clinical_trials
db.createCollection("studies")
exit
```

---

### 3. Data Loading

#### 3.1 Load Clinical Trial Data

The repository includes `clinical_trials.db` (20 MB SQLite file) containing ~10,000 clinical trials from ClinicalTrials.gov.

```bash
python import_data.py
```

**Expected Output**:
```
Connecting to MongoDB...
Connected to MongoDB successfully
Loading data from clinical_trials.db...
Found 10000 trials in SQLite database
Importing trials to MongoDB...
Inserted 1000/10000 trials...
Inserted 2000/10000 trials...
...
Inserted 10000/10000 trials...
✅ Successfully imported 10000 trials to MongoDB
```

**Verify Data Load**:
```bash
mongosh clinical_trials --eval "db.studies.countDocuments()"
# Expected: 10000
```

#### 3.2 Inspect Sample Trial

```bash
mongosh clinical_trials --eval "db.studies.findOne()"
```

**Sample Document Structure**:
```json
{
  "_id": "NCT02107924",
  "nct_id": "NCT02107924",
  "title": "Diabetes Prevention Program (DPP)",
  "condition": "Type 2 Diabetes Mellitus",
  "intervention": "Behavioral: Lifestyle Intervention",
  "summary": "The DPP is a clinical trial to determine...",
  "phase": "Phase 3",
  "recruitment_status": "Completed",
  "enrollment": 3234,
  "start_date": "1996-07-01",
  "completion_date": "2001-08-31",
  "primary_outcome": "Incidence of diabetes",
  "secondary_outcome": "Cardiovascular disease events",
  "eligibility_criteria": "Inclusion: BMI ≥24 kg/m², Age ≥25...",
  "study_design": "Randomized, Parallel Assignment..."
}
```

---

### 4. Semantic Search Setup

#### 4.1 Generate ChromaDB Embeddings

**Purpose**: Creates vector embeddings for semantic search (terminology-robust search).

```bash
python generate_embeddings.py
```

**What This Does**:
1. Reads all 10,000 trials from MongoDB
2. Concatenates relevant fields (title, summary, condition, intervention)
3. Generates 1536-dimensional embeddings using OpenAI's `text-embedding-3-small`
4. Stores embeddings in local ChromaDB at `./chromadb_data/`
5. Processes in batches of 100 to respect API rate limits

**Expected Output**:
```
Connecting to MongoDB...
✅ MongoDB connected: 10000 trials found

Initializing ChromaDB...
✅ ChromaDB client initialized at ./chromadb_data
✅ Collection 'clinical_trials_embeddings' created

Starting embedding generation...
Batch 1/100: Embedding trials 1-100...
Batch 2/100: Embedding trials 101-200...
...
Batch 100/100: Embedding trials 9901-10000...

✅ Successfully generated embeddings for 10000 trials
📦 Embeddings stored in ./chromadb_data
💰 Estimated cost: ~$0.50 (based on OpenAI pricing)
⏱️  Total time: 8 minutes
```

**Cost Estimate**:
- Model: `text-embedding-3-small` ($0.00002 per 1K tokens)
- Average tokens per trial: ~250
- Total tokens: 2,500,000
- **Total cost: ~$0.05** (very affordable!)

#### 4.2 Verify Embeddings

```bash
python -c "
import chromadb
client = chromadb.PersistentClient(path='./chromadb_data')
collection = client.get_collection('clinical_trials_embeddings')
print(f'✅ Embeddings loaded: {collection.count()} trials')
"
```

Expected: `✅ Embeddings loaded: 10000 trials`

#### 4.3 Test Semantic Search

```bash
python -c "
import chromadb
from openai import OpenAI

client_chroma = chromadb.PersistentClient(path='./chromadb_data')
collection = client_chroma.get_collection('clinical_trials_embeddings')

client_openai = OpenAI()
query_embedding = client_openai.embeddings.create(
    input='diabetes prevention lifestyle intervention',
    model='text-embedding-3-small'
).data[0].embedding

results = collection.query(query_embeddings=[query_embedding], n_results=3)
print('Top 3 similar trials:')
for i, (nct_id, distance) in enumerate(zip(results['ids'][0], results['distances'][0]), 1):
    print(f'{i}. {nct_id} (similarity: {1-distance:.2f})')
"
```

Expected output:
```
Top 3 similar trials:
1. NCT02107924 (similarity: 0.89)
2. NCT01758367 (similarity: 0.87)
3. NCT03143816 (similarity: 0.85)
```

---

### 5. Running the Application

#### 5.1 Start Flask Backend

```bash
python app.py
```

**Expected Output**:
```
 * Serving Flask app 'app'
 * Debug mode: on
✅ MongoDB connected: 10000 trials available
✅ ChromaDB initialized: 10000 embeddings available
WARNING: This is a development server. Do not use it in a production deployment.
Use a production WSGI server instead.
 * Running on http://127.0.0.1:5033
Press CTRL+C to quit
```

#### 5.2 Test Health Endpoint

```bash
curl http://localhost:5033/api/health
```

**Expected Response**:
```json
{
  "status": "healthy",
  "mongodb": {
    "status": "connected",
    "trials_count": 10000,
    "database": "clinical_trials",
    "collection": "studies"
  },
  "chromadb": {
    "status": "available",
    "embeddings_count": 10000,
    "collection": "clinical_trials_embeddings"
  },
  "llm_providers": {
    "openai": "configured",
    "gemini": "not_configured",
    "groq": "not_configured"
  }
}
```

#### 5.3 Access Web Interface

Open your browser and navigate to:
```
http://localhost:5033
```

You should see the PALM interface with:
- Search bar (keyword + semantic search)
- Filter options (intervention, phase, status)
- Chat interface
- Agentic features panel

---

## Alternative Implementations

### Option 2: Next.js Frontend (React UI)

**Purpose**: Modern, responsive UI with TypeScript, Redux, and Ant Design.

#### Setup

```bash
cd clinicalchat-client-main

# Install dependencies
npm install

# Configure API endpoint
cat > .env.local << 'EOF'
NEXT_PUBLIC_API_BASE_URL=http://localhost:5033
NEXT_PUBLIC_APP_URL=http://localhost:3000
EOF

# Start development server
npm run dev
```

**Access**: [http://localhost:3000](http://localhost:3000)

**Note**: Requires Flask backend running on port 5033.

#### Tech Stack
- Next.js 16
- React 19
- TypeScript
- Redux (state management)
- React Query (data fetching)
- Ant Design (UI components)
- TailwindCSS (styling)

---

### Option 3: Node.js/Express Backend

**Purpose**: Alternative backend implementation with similar features (lacks agentic modules).

#### Setup

```bash
cd clinicalchat-server-main

# Install dependencies
npm install

# Configure environment
cp .env.example .env
# Edit .env with your API keys and MongoDB URL

# Start development server
npm run dev
```

**Access**: [http://localhost:5033](http://localhost:5033) (or configured PORT)

#### Tech Stack
- Node.js 16+
- Express 4.x
- Mongoose (MongoDB ODM)
- JWT authentication
- OpenAI, Gemini, Groq integrations

**Limitations**:
- ❌ No agentic features (6 specialized agents)
- ❌ No ChromaDB integration
- ✅ Has basic search, chat, protocol reports

---

## Production Deployment

### Option 1: Railway

#### 1. Prepare for Deployment

```bash
# Create Procfile
echo "web: gunicorn --worker-class gevent --workers 4 --bind 0.0.0.0:\$PORT app:app" > Procfile

# Create requirements.txt if not exists
pip freeze > requirements.txt

# Commit changes
git add Procfile requirements.txt
git commit -m "Add Railway deployment config"
```

#### 2. Deploy to Railway

1. **Sign up**: [railway.app](https://railway.app/)
2. **New Project** → **Deploy from GitHub repo**
3. **Connect Repository**: Select your ClinicalChat repo
4. **Configure Environment Variables**:
   ```
   OPENAI_API_KEY=sk-proj-...
   MONGO_URL=mongodb+srv://user:pass@cluster.mongodb.net/clinical_trials
   GEMINI_API_KEY=...
   GROQ_API_KEY=...
   CHROMADB_PATH=/app/chromadb_data
   PORT=5033
   ```
5. **Deploy**: Railway auto-detects Flask and deploys

#### 3. Setup External Services

**MongoDB Atlas** (Free Tier):
1. Sign up at [mongodb.com/cloud/atlas](https://www.mongodb.com/cloud/atlas)
2. Create free cluster (512 MB storage)
3. Create database user and whitelist Railway IP
4. Get connection string → add to Railway `MONGO_URL`

**ChromaDB Cloud** (Optional):
1. Sign up at [trychroma.com](https://trychroma.com/)
2. Create tenant and database
3. Get API key → add to Railway env vars

---

### Option 2: Docker

#### 1. Create Dockerfile

```dockerfile
# Dockerfile
FROM python:3.10-slim

# Install system dependencies
RUN apt-get update && apt-get install -y \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

# Set working directory
WORKDIR /app

# Copy requirements
COPY requirements.txt .

# Install Python dependencies
RUN pip install --no-cache-dir -r requirements.txt

# Copy application code
COPY . .

# Create data directories
RUN mkdir -p /app/chromadb_data

# Expose port
EXPOSE 5033

# Run with gunicorn
CMD ["gunicorn", "--worker-class", "gevent", "--workers", "4", "--bind", "0.0.0.0:5033", "app:app"]
```

#### 2. Create docker-compose.yml

```yaml
# docker-compose.yml
version: '3.8'

services:
  mongodb:
    image: mongo:7.0
    container_name: palm-mongodb
    ports:
      - "27017:27017"
    volumes:
      - mongodb_data:/data/db
    environment:
      MONGO_INITDB_DATABASE: clinical_trials

  flask-app:
    build: .
    container_name: palm-flask
    ports:
      - "5033:5033"
    env_file:
      - .env
    environment:
      MONGO_URL: mongodb://mongodb:27017/
      CHROMADB_PATH: /app/chromadb_data
    volumes:
      - ./chromadb_data:/app/chromadb_data
      - ./clinical_trials.db:/app/clinical_trials.db
    depends_on:
      - mongodb

volumes:
  mongodb_data:
```

#### 3. Build and Run

```bash
# Build image
docker-compose build

# Start services
docker-compose up -d

# Load data
docker-compose exec flask-app python import_data.py

# Generate embeddings
docker-compose exec flask-app python generate_embeddings.py

# View logs
docker-compose logs -f flask-app

# Stop services
docker-compose down
```

**Access**: [http://localhost:5033](http://localhost:5033)

---

### Option 3: AWS EC2

#### 1. Launch EC2 Instance

- **AMI**: Ubuntu 22.04 LTS
- **Instance Type**: t3.medium (2 vCPU, 4 GB RAM)
- **Storage**: 30 GB gp3
- **Security Group**: Allow ports 22 (SSH), 5033 (Flask), 27017 (MongoDB)

#### 2. Connect and Setup

```bash
# SSH into instance
ssh -i your-key.pem ubuntu@your-ec2-ip

# Update system
sudo apt update && sudo apt upgrade -y

# Install Python 3.10+
sudo apt install -y python3.10 python3.10-venv python3-pip

# Install MongoDB
wget -qO - https://www.mongodb.org/static/pgp/server-7.0.asc | sudo apt-key add -
echo "deb [ arch=amd64,arm64 ] https://repo.mongodb.org/apt/ubuntu jammy/mongodb-org/7.0 multiverse" | sudo tee /etc/apt/sources.list.d/mongodb-org-7.0.list
sudo apt update
sudo apt install -y mongodb-org
sudo systemctl start mongod
sudo systemctl enable mongod

# Clone repository
git clone https://github.com/yourusername/ClinicalChat.git
cd ClinicalChat

# Setup virtual environment
python3 -m venv venv
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Configure environment
nano .env  # Add your API keys

# Load data
python import_data.py
python generate_embeddings.py

# Run with gunicorn (production)
gunicorn --worker-class gevent --workers 4 --bind 0.0.0.0:5033 app:app --daemon

# Setup systemd service (persistent)
sudo nano /etc/systemd/system/palm.service
```

**palm.service**:
```ini
[Unit]
Description=PALM Flask Application
After=network.target mongod.service

[Service]
User=ubuntu
WorkingDirectory=/home/ubuntu/ClinicalChat
Environment="PATH=/home/ubuntu/ClinicalChat/venv/bin"
ExecStart=/home/ubuntu/ClinicalChat/venv/bin/gunicorn --worker-class gevent --workers 4 --bind 0.0.0.0:5033 app:app

[Install]
WantedBy=multi-user.target
```

```bash
# Start service
sudo systemctl start palm
sudo systemctl enable palm
sudo systemctl status palm
```

---

## Troubleshooting

### Common Issues

#### 1. MongoDB Connection Error

**Error**:
```
pymongo.errors.ServerSelectionTimeoutError: localhost:27017: [Errno 61] Connection refused
```

**Solutions**:
```bash
# Check if MongoDB is running
# macOS:
brew services list | grep mongodb
# If not running:
brew services start mongodb-community

# Linux:
sudo systemctl status mongod
# If not running:
sudo systemctl start mongod

# Windows:
sc query MongoDB
# If not running:
net start MongoDB
```

#### 2. OpenAI API Key Error

**Error**:
```
openai.AuthenticationError: Incorrect API key provided
```

**Solutions**:
```bash
# Verify .env file exists
ls -la .env

# Check key format (should start with sk-proj-)
cat .env | grep OPENAI_API_KEY

# Test key manually
curl https://api.openai.com/v1/models \
  -H "Authorization: Bearer $OPENAI_API_KEY"
```

#### 3. ChromaDB Not Found

**Error**:
```
WARNING: ChromaDB not available. Falling back to keyword search.
```

**Solutions**:
```bash
# Generate embeddings
python generate_embeddings.py

# Verify embeddings directory
ls -lh chromadb_data/

# Check collection exists
python -c "
import chromadb
client = chromadb.PersistentClient(path='./chromadb_data')
print(client.list_collections())
"
```

#### 4. Import Data Fails

**Error**:
```
sqlite3.OperationalError: unable to open database file
```

**Solutions**:
```bash
# Verify SQLite file exists
ls -lh clinical_trials.db

# Check file permissions
chmod 644 clinical_trials.db

# Verify MongoDB is accessible
mongosh --eval "db.version()"
```

#### 5. Port Already in Use

**Error**:
```
OSError: [Errno 48] Address already in use
```

**Solutions**:
```bash
# Find process using port 5033
# macOS/Linux:
lsof -i :5033
# Windows:
netstat -ano | findstr :5033

# Kill process
kill -9 <PID>

# Or change port in app.py:
# app.run(host='0.0.0.0', port=5034, debug=True)
```

#### 6. Missing Dependencies

**Error**:
```
ModuleNotFoundError: No module named 'flask'
```

**Solutions**:
```bash
# Ensure virtual environment is activated
source venv/bin/activate  # macOS/Linux
# venv\Scripts\activate  # Windows

# Reinstall dependencies
pip install --force-reinstall -r requirements.txt

# Verify installation
pip list | grep flask
```

#### 7. Embeddings Generation Slow

**Issue**: `generate_embeddings.py` taking >30 minutes.

**Solutions**:
```bash
# Check internet connection
ping api.openai.com

# Reduce batch size (edit generate_embeddings.py):
# BATCH_SIZE = 50  # Instead of 100

# Use progress bars
# Already included via tqdm

# Skip if already generated
# Check: ls -lh chromadb_data/
```

---

## Testing

### Manual Testing

#### Test Search Endpoint

```bash
curl -X POST http://localhost:5033/api/search \
  -H "Content-Type: application/json" \
  -d '{
    "query": "diabetes prevention",
    "search_type": "semantic",
    "top_k": 5
  }'
```

#### Test Chat Endpoint

```bash
curl -X POST http://localhost:5033/api/chat \
  -H "Content-Type: application/json" \
  -d '{
    "nct_id": "NCT02107924",
    "question": "What were the primary endpoints?",
    "llm_provider": "openai"
  }'
```

#### Test Protocol Report Generation

```bash
curl -X POST http://localhost:5033/api/generate-protocol-report \
  -H "Content-Type: application/json" \
  -d '{
    "query": "diabetes prevention trials",
    "top_k": 10,
    "llm_provider": "openai"
  }'
```

### Automated Testing

#### Run Evaluation Module

```bash
cd experimental
python evaluation_module.py
```

#### Run Demo Script

```bash
python experimental/demo_agentic_features.py
```

---

## Performance Optimization

### Database Indexes

Add MongoDB indexes for faster queries:

```bash
mongosh clinical_trials

# Create indexes
db.studies.createIndex({ "nct_id": 1 })
db.studies.createIndex({ "condition": 1 })
db.studies.createIndex({ "intervention": 1 })
db.studies.createIndex({ "recruitment_status": 1 })
db.studies.createIndex({ "phase": 1 })

# Compound index for common queries
db.studies.createIndex({ "condition": 1, "intervention": 1, "phase": 1 })

# Text index for keyword search
db.studies.createIndex({ "title": "text", "summary": "text" })

# Verify indexes
db.studies.getIndexes()
```

### ChromaDB Optimization

```python
# In generate_embeddings.py, increase batch size for faster generation
BATCH_SIZE = 200  # Instead of 100

# Use parallel processing (if supported)
import concurrent.futures
```

### Caching

Add Redis caching for frequent queries:

```bash
# Install Redis
brew install redis  # macOS
sudo apt install redis-server  # Linux

# Start Redis
redis-server

# Install Python Redis client
pip install redis

# Add to app.py:
import redis
cache = redis.Redis(host='localhost', port=6379, db=0)
```

### Gunicorn Optimization

```bash
# Optimal worker count: (2 x CPU cores) + 1
gunicorn --worker-class gevent \
         --workers 9 \
         --worker-connections 1000 \
         --max-requests 10000 \
         --max-requests-jitter 1000 \
         --timeout 120 \
         --bind 0.0.0.0:5033 \
         app:app
```

---

## Additional Resources

### Documentation

- [AGENTIC_FEATURES_GUIDE.md](./docs/AGENTIC_FEATURES_GUIDE.md) - How to use 6 agentic AI features
- [ARCHITECTURE_COMPARISON.md](./docs/ARCHITECTURE_COMPARISON.md) - Flask vs Node vs Next.js
- [CHROMADB_HOSTING_OPTIONS.md](./docs/CHROMADB_HOSTING_OPTIONS.md) - Local vs cloud Chroma setup
- [ENV_FILES_AUDIT.md](./docs/ENV_FILES_AUDIT.md) - Complete environment variable reference

### External Links

- [Flask Documentation](https://flask.palletsprojects.com/)
- [MongoDB Documentation](https://docs.mongodb.com/)
- [ChromaDB Documentation](https://docs.trychroma.com/)
- [OpenAI API Reference](https://platform.openai.com/docs/api-reference)
- [ClinicalTrials.gov API](https://clinicaltrials.gov/data-api/api)

---

## Support

If you encounter issues not covered in this guide:

1. **Check Documentation**: See [`docs/`](./docs/) folder for detailed guides
2. **Search Issues**: [GitHub Issues](https://github.com/yourusername/ClinicalChat/issues)
3. **Open New Issue**: Include OS, Python version, error logs, steps to reproduce
4. **Contact Team**:
   - Arya Kotibhaskar - aak10234@nyu.edu
   - Kanishkha Jaisankar - kj2675@nyu.edu
   - Ryan Inkook Chun - ic2544@nyu.edu
   - Vrinda Tibrewal - vt2370@nyu.edu

---

<div align="center">

**🎉 Setup Complete! Now run `python app.py` and start exploring clinical trials with AI assistance! 🎉**

[🏠 Back to README](./README.md) • [📖 Documentation](./docs/) • [🐛 Report Issues](https://github.com/yourusername/ClinicalChat/issues)

</div>
