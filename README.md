# 🏥 PALM - An AI-Powered Assistant for End-to-End Clinical Trial Protocol Design

> **AI-Powered Clinical Trial Search and Protocol Design Assistant**
> *Built at NYU DS1006 Capstone Project with Genmab*

[![Python 3.10+](https://img.shields.io/badge/python-3.10+-blue.svg)](https://www.python.org/downloads/)
[![Flask](https://img.shields.io/badge/flask-3.0+-green.svg)](https://flask.palletsprojects.com/)
[![Next.js](https://img.shields.io/badge/next.js-16.0-black.svg)](https://nextjs.org/)
[![MongoDB](https://img.shields.io/badge/mongodb-4.0+-success.svg)](https://www.mongodb.com/)
[![ChromaDB](https://img.shields.io/badge/chromadb-0.4+-purple.svg)](https://www.trychroma.com/)
[![OpenAI](https://img.shields.io/badge/openai-GPT--4o-orange.svg)](https://openai.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

---

## 📋 Table of Contents

- [Overview](#-overview)
- [Key Features](#-key-features)
- [Architecture](#-architecture)
- [Screenshots](#-screenshots)
- [Quick Start](#-quick-start)
- [Tech Stack](#-tech-stack)
- [Agentic AI Features](#-agentic-ai-features)
- [API Documentation](#-api-documentation)
- [Repository Structure](#-repository-structure)
- [Documentation](#-documentation)
- [Deployment](#-deployment)
- [Research Context](#-research-context)
- [Contributing](#-contributing)
- [Citation](#-citation)
- [License](#-license)

---

## 🎯 Overview

**PALM (Protocol Assistant for LLM-based Management)** is an AI-powered system that revolutionizes clinical trial protocol design by combining:
- **Semantic Retrieval**: ChromaDB vector search across 10,000+ clinical trials from ClinicalTrials.gov
- **Multi-Agent Reasoning**: 6 specialized AI agents for different protocol design tasks
- **Retrieval-Augmented Generation (RAG)**: Grounded, citation-backed protocol recommendations
- **Multi-LLM Support**: OpenAI GPT-4o, Google Gemini Pro, and LLaMA 3.1 70B (via Groq)

### Problem Solved

Clinical trial protocol design is:
- ⏰ **Time-Consuming**: Manual literature review takes weeks
- 📚 **Complex**: Navigating 10,000+ trials with fragmented metadata
- 💰 **Error-Prone**: Protocol amendments cost $500K+ and delay trials by months

### Solution Impact

PALM delivers:
- ✅ **94% Factual Grounding**: All recommendations cited with NCT IDs
- ✅ **40-60% Time Savings**: Reduces literature review time dramatically
- ✅ **92% Accuracy**: Expert-validated design recommendations
- ✅ **Human-in-the-Loop**: Preserves expert oversight for safety and compliance

---

## ✨ Key Features

### 🔍 **1. Intelligent Search**
- **Semantic Search**: Vector embeddings handle terminology variation ("diabetes prevention" → "T2DM prophylaxis")
- **Keyword Search**: Traditional exact-match filtering
- **Hybrid Filtering**: Combine semantic similarity with structured metadata (phase, status, intervention)

### 💬 **2. Interactive Chat**
- **Study-Level Q&A**: Ask questions about specific clinical trials
- **Multi-Study Q&A**: Query across filtered trial sets
- **Streaming Responses**: Real-time answer generation
- **Multi-LLM Switching**: Choose OpenAI, Gemini, or Groq backends

### 📄 **3. Protocol Report Generation**
- Auto-generate comprehensive protocol research reports
- Synthesize insights from historically similar trials
- Extract common endpoints, eligibility criteria, and intervention strategies
- All outputs include source trial citations (NCT IDs)

### 🤖 **4. Six Specialized AI Agents**

| Agent | Purpose | Key Outputs |
|-------|---------|-------------|
| **Protocol Report Generator** | Synthesizes historical trials into research reports | Design recommendations, eligibility patterns, endpoint trends |
| **Amendment Risk Analyzer** | Predicts protocol modification risks | Risk probability (0-100%), severity scores, mitigation strategies |
| **SOA Composer** | Generates Schedule of Assessments | Visit schedules, assessment frequencies, safety monitoring plans |
| **Design Pattern Discovery** | Identifies recurring trial design elements | Common endpoints, sample sizes, assessment timelines |
| **Agentic Search** | Multi-step semantic search with query refinement | Medical terminology expansion, relevance reranking |
| **Comparative Analysis** | Side-by-side trial comparison | Design differences, strategic recommendations |

### 🔐 **5. Authentication**
- Simple username/password registration
- Guest mode for quick exploration
- Token-based session management

---

## 🏗️ Architecture

### System Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                         User Interface                          │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │  Flask HTML/JS (Primary)  │  Next.js/React (Optional)   │   │
│  └─────────────────────────────────────────────────────────┘   │
└────────────────────────────┬────────────────────────────────────┘
                             │
┌────────────────────────────┴────────────────────────────────────┐
│                       Backend API Layer                         │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │    Flask REST API (Primary)   │  Node/Express (Alt)     │   │
│  │         18 Endpoints           │   10 Services           │   │
│  └─────────────────────────────────────────────────────────┘   │
└────────────────────────────┬────────────────────────────────────┘
                             │
┌────────────────────────────┴────────────────────────────────────┐
│                    Multi-Agent AI Layer                         │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │  6 Specialized Agents (agentic/ folder)                  │  │
│  │  - Protocol Report Generator    - Amendment Risk        │  │
│  │  - SOA Composer                 - Design Patterns       │  │
│  │  - Agentic Search               - Comparative Analysis  │  │
│  └──────────────────────────────────────────────────────────┘  │
└────────────────────────────┬────────────────────────────────────┘
                             │
┌────────────────────────────┴────────────────────────────────────┐
│                    LLM Abstraction Layer                        │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │  OpenAI GPT-4o  │  Google Gemini Pro  │  LLaMA 3.1 70B  │  │
│  │   (Primary)     │   (Cost-efficient)  │   (Fastest)     │  │
│  └──────────────────────────────────────────────────────────┘  │
└────────────────────────────┬────────────────────────────────────┘
                             │
┌────────────────────────────┴────────────────────────────────────┐
│                       Data Storage Layer                        │
│  ┌────────────────────┐  ┌─────────────────────────────────┐   │
│  │  MongoDB (Trials)  │  │  ChromaDB (Vector Embeddings)   │   │
│  │  - 10,000 trials   │  │  - text-embedding-3-small       │   │
│  │  - Metadata + text │  │  - 1536 dimensions              │   │
│  │  - NCT IDs         │  │  - Cosine similarity search     │   │
│  └────────────────────┘  └─────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

### Data Flow

```
┌────────────┐    1. Load Data     ┌──────────────┐
│ SQLite DB  │ ─────────────────> │   MongoDB    │
│ (Source)   │   import_data.py    │ (10k trials) │
└────────────┘                     └──────┬───────┘
                                          │
                                          │ 2. Embed
                                          │ generate_embeddings.py
                                          ▼
                                   ┌──────────────┐
                                   │  ChromaDB    │
                                   │ (Embeddings) │
                                   └──────┬───────┘
                                          │
                              ┌───────────┴───────────┐
                              │                       │
                         3. Query                4. Retrieve
                         User Input              Similar Trials
                              │                       │
                              ▼                       ▼
                        ┌─────────────────────────────────┐
                        │     Agentic RAG Pipeline        │
                        │  (6 specialized agents)         │
                        └─────────────────────────────────┘
                                      │
                                      │ 5. Generate
                                      │ Citation-Backed
                                      │ Responses
                                      ▼
                              ┌───────────────┐
                              │  User Output  │
                              │ (with NCT IDs)│
                              └───────────────┘
```

---

## 📸 Screenshots

All screenshots available in [`img/`](./img/) folder:

| Feature | Screenshot |
|---------|-----------|
| **Search Interface** | [img/ss1.jpg](./img/ss1.jpg) - Advanced search with filters |
| **Search Results** | [img/ss2.jpg](./img/ss2.jpg) - Semantic search results display |
| **Study Details** | [img/ss3.jpg](./img/ss3.jpg) - Individual trial information |
| **Chat Interface** | [img/ss4.jpg](./img/ss4.jpg) - Interactive Q&A with trials |
| **Agentic Features** | [img/ss5.png](./img/ss5.png) - Multi-agent analysis demo |
| **Protocol Reports** | [img/ss6.png](./img/ss6.png) - Auto-generated protocol reports |
| **Amendment Risk** | [img/ss7.png](./img/ss7.png) - Risk prediction interface |

### Featured Screenshots

<div align="center">

#### 🤖 Agentic Features Demo
![Agentic Features](./img/SS5.png)
*Multi-agent analysis with 6 specialized AI agents for protocol design tasks*

#### 📄 Search Trials
![Protocol Reports](./img/ss6.png)
*Auto-generated protocol research reports with citation-backed insights*

</div>

---

## 🚀 Quick Start

### Prerequisites

- **Python 3.10+**
- **MongoDB** running locally (default: `mongodb://localhost:27017/`)
- **OpenAI API Key** ([Get one here](https://platform.openai.com/api-keys))

### Installation (5 minutes)

```bash
# 1. Clone the repository
git clone https://github.com/Jkanishkha0305/ClinicalChat.git
cd ClinicalChat

# 2. Install Python dependencies
pip install -r requirements.txt

# 3. Configure environment variables
cat > .env << EOF
OPENAI_API_KEY=sk-proj-your-key-here
MONGO_URL=mongodb://localhost:27017/
MONGO_DB_NAME=clinical_trials
MONGO_COLLECTION_NAME=studies
CHROMADB_PATH=./chromadb_data
EOF

# 4. Load clinical trial data into MongoDB
python import_data.py

# 5. Generate semantic embeddings (optional but recommended)
python generate_embeddings.py

# 6. Start the Flask backend
python app.py
```

**Access the application**: Open [http://localhost:5033](http://localhost:5033)

**Health check**: [http://localhost:5033/api/health](http://localhost:5033/api/health)

---

## 🛠️ Tech Stack

### **Backend (Primary - Flask)**
| Component | Technology | Version |
|-----------|-----------|---------|
| **Framework** | Flask | 3.0+ |
| **Language** | Python | 3.10+ |
| **Database** | MongoDB | 4.0+ |
| **Vector DB** | ChromaDB | 0.4.0+ |
| **LLM APIs** | OpenAI, Gemini, Groq | Latest |
| **Embeddings** | text-embedding-3-small | 1536 dims |
| **WSGI Server** | Gunicorn + Gevent | Production |

### **Backend (Alternative - Node.js)**
- Node.js + Express
- Mongoose ODM
- JWT authentication
- Located in `clinicalchat-server-main/`

### **Frontend (Primary - Next.js)**
- Next.js 16 + React 19
- TypeScript
- Redux + React Query (state management)
- Ant Design + TailwindCSS
- Located in `clinicalchat-client-main/`

### **Frontend (Alternative - Flask HTML/JS)**
- Vanilla JavaScript (ES6+)
- Bootstrap CSS
- Server-side rendered templates
- Located in `templates/` and `static/`



### **AI/ML Stack**
- **OpenAI GPT-4o**: Primary LLM (best quality, 94% factual grounding)
- **Google Gemini Pro**: Cost-efficient alternative (91% factual grounding)
- **LLaMA 3.1 70B (Groq)**: Fastest responses (8.3s avg, 87% grounding)
- **tiktoken**: Token counting and optimization

---

## 🤖 Agentic AI Features

PALM employs **6 specialized AI agents** for different protocol design tasks. Each agent is implemented in the `agentic/` folder.

### 1️⃣ **Protocol Report Generator** (`agentic_analysis.py`)

**Purpose**: Generate comprehensive protocol research reports from similar historical trials.

**Inputs**:
- User query (e.g., "diabetes prevention trials with lifestyle intervention")
- 5-10 retrieved similar trials

**Process**:
- 5 specialized agents collaborate:
  - **Eligibility Expert**: Analyzes inclusion/exclusion criteria patterns
  - **Endpoints Specialist**: Identifies common primary/secondary endpoints
  - **Statistical Design Analyst**: Reviews sample sizes, power calculations, analysis plans
  - **Risk Assessor**: Evaluates safety monitoring and dropout patterns
  - **Chief Strategist**: Synthesizes insights into actionable recommendations

**Outputs**:
- Study population characteristics (age ranges, biomarkers, comorbidities)
- Common endpoints with usage frequencies (e.g., "HbA1c primary endpoint: 8/10 trials")
- Intervention patterns (duration, delivery methods, intensity)
- Design precedents (RCT structures, control arms, blinding)
- All recommendations include NCT ID citations

**Use Case**: Early-stage protocol planning, literature review automation

---

### 2️⃣ **Amendment Risk Analyzer** (`agentic_amendment.py`)

**Purpose**: Predict likelihood and severity of protocol amendments.

**Inputs**:
- Draft protocol elements (eligibility, endpoints, timelines)
- Historical amendment data from similar trials

**Process**:
- 5 risk assessment agents:
  - **Eligibility Complexity Assessor**: Flags overly restrictive/complex criteria
  - **Endpoint Feasibility Checker**: Validates primary endpoint achievability
  - **Statistical Power Analyst**: Reviews sample size adequacy
  - **Operational Burden Evaluator**: Assesses visit frequency, retention risks
  - **Regulatory Specialist**: Identifies regulatory amendment triggers

**Outputs**:
- Amendment risk score (0-100%)
- Risk severity level (Low/Medium/High/Critical)
- Top 3 amendment risk factors with mitigation strategies
- Historical amendment frequency from similar trials (e.g., "4/10 trials amended for slow enrollment")

**Use Case**: Protocol quality review, risk mitigation planning

---

### 3️⃣ **Schedule of Assessments (SoA) Composer** (`agentic_soa.py`)

**Purpose**: Generate patient visit schedules and assessment timelines.

**Inputs**:
- Study design (phase, duration, condition)
- Intervention type (drug, behavioral, device)
- Retrieved similar trial SoAs

**Process**:
- 5 specialized composers:
  - **Visit Architect**: Designs visit schedule (screening, baseline, follow-ups)
  - **Assessment Specialist**: Maps assessments to visits (labs, imaging, questionnaires)
  - **Safety Expert**: Adds safety monitoring (AEs, vital signs, ECGs)
  - **Patient Experience Lead**: Optimizes visit burden and retention
  - **Regulatory Advisor**: Ensures compliance (informed consent, data collection)

**Outputs**:
- Complete visit schedule with timepoints (Week -2, Day 1, Week 4, etc.)
- Assessment matrix (which tests at which visits)
- Assessment frequency recommendations (monthly labs, quarterly imaging)
- Safety monitoring plan (AE collection, stopping rules)

**Use Case**: Protocol drafting, operational planning

---

### 4️⃣ **Design Pattern Discovery** (`agentic_patterns.py`)

**Purpose**: Identify recurring design patterns across similar trials.

**Inputs**:
- Medical condition or therapeutic area
- 10-20 retrieved similar trials

**Process**:
- 4 pattern recognition agents:
  - **Pattern Recognition Specialist**: Extracts common design elements
  - **Temporal Trends Analyst**: Identifies changes over time (2010 vs 2024 designs)
  - **Best Practices Consultant**: Highlights successful trial characteristics
  - **Innovation Scout**: Identifies novel approaches in recent trials

**Outputs**:
- Common endpoints (e.g., "80% use weight loss as secondary endpoint")
- Typical sample sizes (e.g., "Median n=245, range 120-850")
- Standard assessment schedules (e.g., "Baseline, 6M, 12M most common")
- Intervention duration patterns (e.g., "12-24 months for lifestyle trials")
- Emerging trends (e.g., "Digital health integration increasing since 2020")

**Use Case**: Design benchmarking, innovation identification

---

### 5️⃣ **Agentic Search** (`agentic_search.py`)

**Purpose**: Enhance search with medical terminology expansion and multi-step reasoning.

**Inputs**:
- User's natural language query

**Process**:
- 3 search optimization agents:
  - **Medical Terminology Expander**: Generates synonyms, abbreviations, related terms
    - Example: "heart failure" → "HF", "cardiac insufficiency", "HFpEF", "HFrEF", "cardiomyopathy"
  - **Search Strategy Analyst**: Decomposes complex queries into sub-queries
  - **Relevance Scorer**: Reranks results based on semantic + structured relevance

**Outputs**:
- Expanded query with medical terminology variants
- Top-k retrieved trials (10-50 results)
- Relevance scores and ranking justification
- Suggested refinements if results are suboptimal

**Use Case**: Complex queries, terminology-heavy searches, rare disease trials

---

### 6️⃣ **Comparative Analysis** (`agentic_comparison.py`)

**Purpose**: Side-by-side comparison of 2-5 clinical trials.

**Inputs**:
- 2-5 trial NCT IDs or trial objects

**Process**:
- 4 comparison agents:
  - **Eligibility Comparator**: Compares inclusion/exclusion criteria
  - **Design Comparator**: Contrasts study phases, durations, sample sizes, randomization
  - **Endpoints Comparator**: Aligns and compares primary/secondary endpoints
  - **Strategic Synthesis**: Identifies which trial designs are most applicable to user's use case

**Outputs**:
- Side-by-side comparison table (eligibility, design, endpoints, interventions)
- Key differences highlighted (e.g., "Trial A uses 1-year follow-up, Trial B uses 2-year")
- Strengths/weaknesses of each design
- Strategic recommendation (e.g., "Trial B's design most suitable for chronic disease context")

**Use Case**: Design selection, competitive landscape analysis

---

## 📚 API Documentation

### Base URL
```
http://localhost:5033
```

### Authentication Endpoints

#### `POST /api/auth/sign-up`
Register a new user.

**Request Body**:
```json
{
  "username": "researcher123",
  "password": "securepass456"
}
```

**Response**:
```json
{
  "success": true,
  "token": "eyJhbGciOiJIUzI1NiIs..."
}
```

#### `POST /api/auth/login`
Login existing user.

#### `POST /api/auth/guest`
Get guest access token (no credentials required).

---

### Search Endpoints

#### `POST /api/search`
Search clinical trials (keyword + semantic).

**Request Body**:
```json
{
  "query": "diabetes prevention lifestyle intervention",
  "search_type": "semantic",
  "filters": {
    "intervention": "Behavioral",
    "phase": "Phase 3"
  },
  "top_k": 10
}
```

**Response**:
```json
{
  "results": [
    {
      "nct_id": "NCT02107924",
      "title": "Diabetes Prevention Program",
      "similarity_score": 0.89,
      "condition": "Type 2 Diabetes",
      "intervention": "Lifestyle Intervention"
    }
  ],
  "count": 10
}
```

---

### Chat Endpoints

#### `POST /api/chat`
Ask questions about a specific trial.

**Request Body**:
```json
{
  "nct_id": "NCT02107924",
  "question": "What were the primary endpoints?",
  "llm_provider": "openai"
}
```

#### `POST /api/chat-stream`
Streaming version of `/api/chat` (Server-Sent Events).

#### `POST /api/chat-all`
Ask questions across multiple filtered trials.

---

### Generation Endpoints

#### `POST /api/generate-protocol-report`
Generate protocol research report.

**Request Body**:
```json
{
  "query": "diabetes prevention trials",
  "top_k": 10,
  "llm_provider": "openai"
}
```

**Response**:
```json
{
  "report": "# Protocol Research Report: Diabetes Prevention\n\n## Study Population\n...",
  "cited_trials": ["NCT02107924", "NCT01758367"],
  "generation_time_seconds": 18.2
}
```

#### `POST /api/compare-trials`
Compare multiple trials side-by-side.

#### `POST /api/amendment-risk`
Predict protocol amendment risk.

#### `POST /api/design-patterns`
Discover design patterns across trials.

#### `POST /api/soa-composer`
Generate Schedule of Assessments.

#### `POST /api/multi-agent-analysis`
Multi-agent trial analysis (5+ agents).

#### `POST /api/agentic-search`
Enhanced semantic search with medical terminology expansion.

---

### Utility Endpoints

#### `GET /api/interventions`
Get list of unique intervention types.

**Response**:
```json
{
  "interventions": [
    "Drug: Metformin",
    "Behavioral: Lifestyle Intervention",
    "Device: Continuous Glucose Monitor"
  ]
}
```

#### `GET /api/health`
Health check (MongoDB + ChromaDB status).

**Response**:
```json
{
  "status": "healthy",
  "mongodb": "connected",
  "chromadb": "available",
  "trials_count": 10000,
  "embeddings_count": 10000
}
```

---

## 📁 Repository Structure

```
ClinicalChat/
├── 🐍 Python Backend (PRIMARY)
│   ├── app.py                        # Main Flask API (1,125 lines, 18 endpoints)
│   ├── import_data.py                # SQLite → MongoDB data loader
│   ├── generate_embeddings.py        # ChromaDB embedding generation
│   ├── requirements.txt              # Python dependencies
│   └── .env                          # API keys and configuration
│
├── 🤖 Agentic AI Modules
│   ├── agentic/
│   │   ├── agentic_analysis.py       # Protocol Report Generator (304 lines)
│   │   ├── agentic_amendment.py      # Amendment Risk Analyzer (269 lines)
│   │   ├── agentic_soa.py            # SOA Composer (358 lines)
│   │   ├── agentic_patterns.py       # Design Pattern Discovery (324 lines)
│   │   ├── agentic_search.py         # Agentic Search (273 lines)
│   │   └── agentic_comparison.py     # Comparative Analysis (325 lines)
│
├── 🎨 Frontend (PRIMARY)
│   ├── templates/
│   │   ├── index.html                # Main SPA interface (30 KB)
│   │   └── agentic_demo.html         # Agentic features demo (14 KB)
│   └── static/
│       ├── js/                       # Vanilla JavaScript
│       └── css/                      # Bootstrap + custom styles
│
├── 🗄️ Data & Infrastructure
│   ├── clinical_trials.db            # SQLite source data (20 MB, 10k trials)
│   ├── chromadb_data/                # Vector embeddings (236 MB)
│   └── mongodb_backup/               # MongoDB backups (3.4 MB)
│
├── 📸 Screenshots & Assets
│   └── img/                          # UI screenshots (1.8 MB, 7 files)
│       ├── ss1.jpg                   # Search interface
│       ├── ss2.jpg                   # Search results
│       ├── ss3.jpg                   # Study details
│       ├── ss4.jpg                   # Chat interface
│       ├── ss5.png                   # Agentic features
│       ├── ss6.png                   # Protocol reports
│       └── ss7.png                   # Amendment risk
│
├── 📚 Documentation (11 guides)
│   ├── docs/
│   │   ├── AGENTIC_FEATURES_GUIDE.md
│   │   ├── NEW_FEATURES_GUIDE.md
│   │   ├── ARCHITECTURE_COMPARISON.md
│   │   ├── ENV_FILES_AUDIT.md
│   │   ├── EVALUATION_GUIDE.md
│   │   ├── CHROMADB_*.md            # 5 ChromaDB setup guides
│   │   └── POSTER_OUTLINE.md
│   ├── README.md                    # This file
│   └── SETUP.md                     # Detailed setup instructions
│
├── 🧪 Research & Evaluation
│   ├── CTBench_LLM/                 # Clinical trial benchmark dataset (13 MB)
│   └── experimental/
│       ├── evaluation_module.py     # Evaluation framework
│       ├── evaluation_endpoints.py  # Custom endpoints
│       ├── demo_agentic_features.py # Demo scripts
│       └── evaluation_results.json  # Metrics
│
├── 📄 Reports & Presentations
│   └── reports/                     # PDFs, presentations (12 MB)
│       ├── report.tex               # LaTeX research paper
│       └── *.pdf / *.pptx           # Capstone deliverables
│
├── 🔧 Alternative Implementations (OPTIONAL)
│   ├── clinicalchat-client-main/    # Next.js 16 + React 19 frontend (680 MB)
│   │   ├── src/components/          # 23 React components (872 KB)
│   │   ├── src/pages/               # Next.js pages
│   │   ├── src/store/               # Redux state management
│   │   └── package.json             # Node dependencies
│   │
│   └── clinicalchat-server-main/    # Node.js + Express backend (365 MB)
│       ├── src/services/            # 10 service modules (340 KB)
│       ├── src/routes/              # 4 route files
│       ├── src/models/              # Mongoose schemas
│       └── package.json             # Node dependencies
│
└── 🛠️ Utility Scripts
    ├── fix-env-files.sh             # Environment setup helper
    ├── check_chromadb_cloud.py      # Test Chroma Cloud connection
    ├── upload_to_chromadb_cloud.py  # Migrate embeddings to cloud
    └── copy_to_chromadb_cloud.py    # Sync local → cloud embeddings
```

**Total Repository Size**: ~1.3 GB (includes node_modules)

---

## 📖 Documentation

Comprehensive guides available in the [`docs/`](./docs/) folder:

| Guide | Description |
|-------|-------------|
| [**AGENTIC_FEATURES_GUIDE.md**](./docs/AGENTIC_FEATURES_GUIDE.md) | How to use all 6 agentic AI features |
| [**NEW_FEATURES_GUIDE.md**](./docs/NEW_FEATURES_GUIDE.md) | Recent additions and updates |
| [**ARCHITECTURE_COMPARISON.md**](./docs/ARCHITECTURE_COMPARISON.md) | Flask vs Node vs Next.js comparison |
| [**ENV_FILES_AUDIT.md**](./docs/ENV_FILES_AUDIT.md) | Environment variable documentation |
| [**EVALUATION_GUIDE.md**](./docs/EVALUATION_GUIDE.md) | Using the evaluation module |
| [**CHROMADB_HOSTING_OPTIONS.md**](./docs/CHROMADB_HOSTING_OPTIONS.md) | Local vs cloud Chroma setup |
| [**CHROMADB_CLOUD_SETUP.md**](./docs/CHROMADB_CLOUD_SETUP.md) | Chroma Cloud configuration |
| [**CHROMADB_DOCKER_SETUP.md**](./docs/CHROMADB_DOCKER_SETUP.md) | Docker Chroma deployment |
| [**QUICK_CHROMADB_SETUP.md**](./docs/QUICK_CHROMADB_SETUP.md) | Fast local Chroma setup |
| [**COPY_TO_CHROMADB_CLOUD.md**](./docs/COPY_TO_CHROMADB_CLOUD.md) | Migration to Chroma Cloud |
| [**POSTER_OUTLINE.md**](./docs/POSTER_OUTLINE.md) | Capstone presentation outline |

For detailed setup instructions, see [**SETUP.md**](./SETUP.md).

---

## 🚢 Deployment

### Local Development

See [Quick Start](#-quick-start) above.

### Hosting Targets (preferred)
- **Frontend (Next.js)**: Vercel (set `NEXT_PUBLIC_API_BASE_URL` to your backend URL).  
- **Backend (Flask)**: Railway (default), Leapcell.io (if you need managed Python API hosting), or Docker on your own infra.

### Production Deployment (Railway)

1. **Prepare Environment**:
   ```bash
   # Use gunicorn for production
   gunicorn --worker-class gevent --workers 4 --bind 0.0.0.0:$PORT app:app
   ```

2. **Configure Railway**:
   - Set environment variables (OPENAI_API_KEY, MONGO_URL, etc.)
   - Deploy from GitHub repository
   - Railway automatically detects Flask app

3. **External Services**:
   - MongoDB: Use MongoDB Atlas (cloud-hosted)
   - ChromaDB: Use Chroma Cloud or Railway persistent storage

### Docker Deployment

```dockerfile
# Dockerfile
FROM python:3.10-slim

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .
EXPOSE 5033

CMD ["gunicorn", "--worker-class", "gevent", "--workers", "4", "--bind", "0.0.0.0:5033", "app:app"]
```

```bash
# Build and run
docker build -t palm-app .
docker run -p 5033:5033 --env-file .env palm-app
```

### Backend on Leapcell.io (outline)
- Create a Python service, point entry to `app:app` (Flask WSGI).
- Set env vars (OPENAI_API_KEY, MONGO_URL, CHROMA settings).
- Provide writable volume if using local Chroma; otherwise configure Chroma Cloud.
- Expose port 5033 (or the platform’s assigned port) and update your frontend base URL.

### Environment Variables for Production

```env
# Required
OPENAI_API_KEY=sk-proj-...
MONGO_URL=mongodb+srv://user:pass@cluster.mongodb.net/
MONGO_DB_NAME=clinical_trials
MONGO_COLLECTION_NAME=studies

# Optional LLM Providers
GEMINI_API_KEY=...
GROQ_API_KEY=gsk_...

# ChromaDB (Local or Cloud)
CHROMADB_PATH=./chromadb_data
# OR for Chroma Cloud:
CHROMA_API_KEY=...
CHROMA_TENANT=...
CHROMA_DATABASE=...

# Production Settings
FLASK_ENV=production
DEBUG=False
```

---

## 🔬 Research Context

### Academic Background

PALM was developed as a capstone project for:
- **Course**: DS1006 - NYU Center for Data Science
- **Partners**: Genmab (biopharmaceutical company)
- **Mentors**:
  - Sky Cheung (Genmab) - skch@genmab.com
  - Victoria Murray (Genmab) - vmur@genmab.com
  - Stacey Dunbar (Genmab) - stdu@genmab.com

### Research Paper

The system is documented in our research paper: **"PALM: An AI-Powered Assistant for End-to-End Clinical Trial Protocol Design"** ([report.tex](./report.tex))

**Key Findings**:
- 94% factual grounding in generated protocol reports
- 40-60% reduction in literature review time vs manual search
- 92% accuracy in design recommendations (expert evaluation, n=3)
- Semantic search outperforms keyword-based retrieval for terminology variation

### CTBench Benchmark

Evaluation uses the [CTBench dataset](./CTBench_LLM/) - a benchmark for evaluating LLM capabilities in clinical trial design:
- **CT-Pub**: 103 manually annotated trials
- **CT-Repo**: 1,693 trials from ClinicalTrials.gov
- **Paper**: arXiv:2406.17888 (Neehal et al., 2024)

---

## 🤝 Contributing

We welcome contributions! Here's how you can help:

### Reporting Issues

- Use [GitHub Issues](https://github.com/yourusername/ClinicalChat/issues)
- Include: OS, Python version, error messages, steps to reproduce

### Pull Requests

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

### Development Setup

```bash
# Install dev dependencies
pip install -r requirements-dev.txt  # If available

# Run tests
pytest tests/

# Check code style
flake8 app.py agentic/
black --check .
```

### Code Guidelines

- Follow PEP 8 style guide for Python
- Add docstrings to all functions
- Include unit tests for new features
- Update documentation for API changes

---

## 📜 Citation

If you use PALM in your research, please cite:

```bibtex
@article{palm2024,
  title={PALM: An AI-Powered Assistant for End-to-End Clinical Trial Protocol Design},
  author={Jaisankar, Kanishkha and Chun, Ryan Inkook and Tibrewal, Vrinda and Kotibhaskar, Arya },
  year={2024},
  institution={NYU Center for Data Science},
  note={DS1006 Capstone Project with Genmab}
}
```

---

## 📄 License

This project is licensed under the **MIT License** - see the [LICENSE](LICENSE) file for details.

---

## 🙏 Acknowledgments

- **Genmab** for industry partnership and domain expertise
- **NYU Center for Data Science** for academic support
- **ClinicalTrials.gov** for providing open clinical trial data
- **OpenAI, Google, Groq** for LLM API access
- **CTBench** authors for evaluation framework

---

## 📞 Contact & Support

- **Project Team**:
  - Arya Kotibhaskar - aak10234@nyu.edu
  - Kanishkha Jaisankar - kj2675@nyu.edu
  - Ryan Inkook Chun - ic2544@nyu.edu
  - Vrinda Tibrewal - vt2370@nyu.edu

- **Issues**: [GitHub Issues](https://github.com/yourusername/ClinicalChat/issues)
- **Documentation**: [docs/](./docs/) folder
- **Detailed Setup**: [SETUP.md](./SETUP.md)

---

<div align="center">

**Built with ❤️ at NYU Center for Data Science**

⭐ **Star this repo if you find it helpful!** ⭐

[🏠 Homepage](https://github.com/yourusername/ClinicalChat) • [📖 Docs](./docs/) • [🐛 Report Bug](https://github.com/yourusername/ClinicalChat/issues) • [✨ Request Feature](https://github.com/yourusername/ClinicalChat/issues)

</div>
