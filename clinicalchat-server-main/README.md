# Clinical Trials Search Application - Node.js/Express Server

This is the Node.js/Express conversion of the Python Flask Clinical Trials Search Application.

## Features

- **Search & Filter**: Advanced search functionality for clinical trial studies
- **Semantic Search**: AI-powered semantic search using ChromaDB embeddings
- **Report Generation**: Generate comprehensive protocol research reports
- **AI Chat**: OpenAI-powered chat about individual studies or filtered collections
- **User Authentication**: JWT-based authentication with guest mode support
- **Chat Sessions**: Persistent chat session management for authenticated users
- **Statistics**: Aggregated statistics on filtered studies

## Setup

1. Install dependencies:
```bash
npm install
```

2. Create a `.env` file in the root directory:
```
PORT=5033
NODE_ENV=development
MONGODB_DEV_URL=mongodb://localhost:27017/
MONGO_DB_NAME=clinical_trials
MONGO_COLLECTION_NAME=studies
JWT_SECRET_KEY=your-secret-key-here
OPENAI_API_KEY=your-openai-api-key-here
```

3. Setup ChromaDB for Semantic Search (Optional but Recommended):
   
   **Option 1: Using Python ChromaDB CLI**
   ```bash
   pip install chromadb
   chroma run --path ./chromadb_data --host localhost --port 8000
   ```
   
   **Option 2: Using Docker**
   ```bash
   docker run -d -p 8000:8000 -v $(pwd)/chromadb_data:/chroma/chroma chromadb/chroma
   ```
   
   **Option 3: Using the provided script**
   ```bash
   chmod +x scripts/start-chromadb.sh
   ./scripts/start-chromadb.sh
   ```

4. Generate Embeddings (One-time setup, after ChromaDB is running):
   ```bash
   npm run generate-embeddings
   ```
   This will process all trials and create embeddings for semantic search.

5. Start the server:
   ```bash
   npm run dev  # Development mode with nodemon
   # or
   npm start    # Production mode
   ```

## API Endpoints

### Authentication
- `POST /api/auth/sign-up` - User registration
- `POST /api/auth/login` - User login
- `POST /api/auth/guest` - Guest mode access

### Search
- `POST /api/search` - Search studies with filters
  - Use `useSemanticSearch: true` in request body to enable semantic search
- `GET /api/study/:nctId` - Get single study by NCT ID
- `POST /api/statistics` - Get statistics for filtered studies
- `POST /api/generate-protocol-report` - Generate protocol research report
  - Requires: `condition` (required), `intervention` (optional)
- `GET /api/health` - Health check endpoint

### Chat
- `POST /api/chat` - Chat about a single study
- `POST /api/chat-all` - Chat about filtered studies collection

### Chat Sessions (Authenticated)
- `GET /api/chat-sessions` - List user's chat sessions
- `POST /api/chat-sessions` - Create new chat session
- `GET /api/chat-sessions/:sessionId` - Get session details
- `PATCH /api/chat-sessions/:sessionId` - Update session
- `DELETE /api/chat-sessions/:sessionId` - Delete session

## Project Structure

```
clinical-server/
├── config/          # Configuration files (MongoDB, etc.)
├── constants/       # Environment constants
├── controller/      # Request handlers
│   ├── auth/       # Authentication controllers
│   └── app/        # Application controllers
├── helper/         # Utility functions
├── middleware/     # Express middleware
├── model/          # Mongoose models
├── routes/         # Route definitions
├── services/       # Business logic layer
├── validation/     # Input validation schemas
└── index.js        # Application entry point
```

## Architecture

Follows the same layered architecture pattern as the server-reference:
- **Routes** → **Controllers** → **Services** → **Models** → **Database**
- JWT-based authentication
- Centralized error handling
- Input validation with Joi
- Production-ready encryption support


