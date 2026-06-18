# 🔐 Environment Files Audit & Setup Guide

## 📊 Current Status

### ✅ What You Have

**1. Root Flask App (.env)**
- Location: `/Users/j_kanishkha/ClinicalChat/.env`
- Status: ✅ Properly configured
- Keys: OPENAI_API_KEY, GEMINI_API_KEY (optional), GROQ_API_KEY (optional)

**2. Node.js Server (.env)**
- Location: `/Users/j_kanishkha/ClinicalChat/clinicalchat-server-main/.env`
- Status: ⚠️ Has placeholder values - needs real API keys
- Complete template with all options

**3. Next.js Client (.env)**
- Location: `/Users/j_kanishkha/ClinicalChat/clinicalchat-client-main/.env`
- Status: ⚠️ Minimal configuration - missing some keys
- Should be renamed to `.env.local` (Next.js convention)

---

## ❌ MISSING KEYS & ISSUES

### **Node.js Server (.env)** - Missing Real Values

**Critical (Must Fix):**
```env
# Currently has placeholder:
OPENAI_API_KEY=your-openai-api-key-here  # ❌ Replace with real key
JWT_SECRET_KEY=your-jwt-secret-key-change-in-production  # ⚠️ Change for security
NODE_APP_ENCRYPT_DECRYPT_SECRET_KEY=your-encryption-secret-key-change-in-production  # ⚠️ Change for security
```

**Optional (Nice to Have):**
```env
GEMINI_API_KEY=your-gemini-api-key-here  # Optional - for multi-LLM support
GROK_API_KEY=your-grok-api-key-here      # Optional - for xAI Grok
```

---

### **Next.js Client (.env)** - Missing Keys

**Current File:**
```env
PORT=5033
MONGODB_DEV_URL=mongodb://localhost:27017/
MONGO_DB_NAME=clinical_trials
MONGO_COLLECTION_NAME=studies
JWT_SECRET_KEY=test-secret-key
OPENAI_API_KEY=your-openai-key
```

**Problems:**
1. ❌ Should be named `.env.local` (Next.js convention)
2. ❌ Should NOT have backend configs (MongoDB, OpenAI)
3. ❌ Missing required `NEXT_PUBLIC_` prefixed variables

**What it SHOULD be:**
```env
# Client (.env.local)
NEXT_PUBLIC_API_BASE_URL=http://localhost:5033
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

---

## 🔧 HOW TO FIX

### **Option 1: Fix Server .env (If Using Node.js)**

```bash
cd /Users/j_kanishkha/ClinicalChat/clinicalchat-server-main

# Edit .env file
nano .env

# Update these lines:
OPENAI_API_KEY=sk-your-actual-openai-key-here
JWT_SECRET_KEY=$(openssl rand -hex 32)
NODE_APP_ENCRYPT_DECRYPT_SECRET_KEY=$(openssl rand -hex 32)

# Optional - add your other API keys:
GEMINI_API_KEY=your-actual-gemini-key
GROK_API_KEY=your-actual-grok-key
```

**Or use this automated fix:**
```bash
cd /Users/j_kanishkha/ClinicalChat/clinicalchat-server-main

# Get your OpenAI key from root .env
OPENAI_KEY=$(grep OPENAI_API_KEY ../\.env | cut -d= -f2)

# Update server .env
sed -i '' "s/OPENAI_API_KEY=.*/OPENAI_API_KEY=$OPENAI_KEY/" .env
sed -i '' "s/JWT_SECRET_KEY=.*/JWT_SECRET_KEY=$(openssl rand -hex 32)/" .env
sed -i '' "s/NODE_APP_ENCRYPT_DECRYPT_SECRET_KEY=.*/NODE_APP_ENCRYPT_DECRYPT_SECRET_KEY=$(openssl rand -hex 32)/" .env

echo "✅ Server .env updated!"
```

---

### **Option 2: Fix Client .env (If Using Next.js)**

```bash
cd /Users/j_kanishkha/ClinicalChat/clinicalchat-client-main

# Remove incorrect .env
rm .env

# Create correct .env.local
cat > .env.local << 'EOF'
# Next.js Client Environment Variables
# These are used by the frontend to connect to the backend

NEXT_PUBLIC_API_BASE_URL=http://localhost:5033
NEXT_PUBLIC_APP_URL=http://localhost:3000
EOF

echo "✅ Client .env.local created!"
```

---

## 📋 COMPLETE .ENV COMPARISON

### **Flask App (Root) - ✅ CORRECT**

```env
# Required
OPENAI_API_KEY=sk-actual-key-here

# Optional
GEMINI_API_KEY=actual-key-here
GROQ_API_KEY=actual-key-here
```

---

### **Node.js Server - Needs Real Keys**

**Required Keys:**
```env
# Server Configuration
PORT=5033
NODE_ENV=development

# Database
MONGODB_DEV_URL=mongodb://localhost:27017/
MONGO_DB_NAME=clinical_trials
MONGO_COLLECTION_NAME=studies

# Security (MUST CHANGE!)
JWT_SECRET_KEY=generate-with-openssl-rand-hex-32
NODE_APP_ENCRYPT_DECRYPT_SECRET_KEY=generate-with-openssl-rand-hex-32

# AI API (MUST ADD REAL KEY!)
OPENAI_API_KEY=sk-your-actual-openai-key-here
OPENAI_MODEL=gpt-4o-mini
OPENAI_MODEL_ADVANCED=gpt-4o
```

**Optional Keys:**
```env
# Multi-LLM Support
GEMINI_API_KEY=your-gemini-key
GROK_API_KEY=your-grok-key

# ChromaDB (for semantic search)
CHROMA_HOST=localhost
CHROMA_PORT=8000

# Client URL (for CORS)
CLIENT_HOST=http://localhost:3000
```

---

### **Next.js Client - Should be .env.local**

**ONLY These Two Lines:**
```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:5033
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

**Note:**
- Next.js only exposes variables prefixed with `NEXT_PUBLIC_`
- Backend configs (MongoDB, API keys) should NOT be here
- Use `.env.local` (not `.env`) for local development

---

## 🚨 SECURITY WARNINGS

### **Current Issues:**

1. **Weak JWT Secret in Server**
   ```env
   JWT_SECRET_KEY=your-jwt-secret-key-change-in-production  # ⚠️ TOO WEAK!
   ```
   **Fix:** Use strong random key:
   ```bash
   openssl rand -hex 32
   ```

2. **Placeholder API Keys**
   ```env
   OPENAI_API_KEY=your-openai-api-key-here  # ❌ Won't work!
   ```
   **Fix:** Copy from your working Flask .env

3. **Client Has Backend Secrets**
   ```env
   # Client .env should NOT have these:
   MONGODB_DEV_URL=...  # ❌ Security risk!
   OPENAI_API_KEY=...   # ❌ Exposed to browser!
   ```
   **Fix:** Remove all backend configs from client

---

## ✅ QUICK FIX SCRIPT

Run this to fix all .env files automatically:

```bash
#!/bin/bash

echo "🔧 Fixing environment files..."

# 1. Get API key from Flask .env
cd /Users/j_kanishkha/ClinicalChat
FLASK_OPENAI_KEY=$(grep "^OPENAI_API_KEY=" .env | cut -d= -f2)

if [ -z "$FLASK_OPENAI_KEY" ]; then
    echo "❌ No OpenAI key found in Flask .env"
    exit 1
fi

# 2. Fix Node.js Server .env
cd clinicalchat-server-main
echo "📝 Updating server .env..."

sed -i '' "s|^OPENAI_API_KEY=.*|OPENAI_API_KEY=$FLASK_OPENAI_KEY|" .env
sed -i '' "s|^JWT_SECRET_KEY=.*|JWT_SECRET_KEY=$(openssl rand -hex 32)|" .env
sed -i '' "s|^NODE_APP_ENCRYPT_DECRYPT_SECRET_KEY=.*|NODE_APP_ENCRYPT_DECRYPT_SECRET_KEY=$(openssl rand -hex 32)|" .env

echo "✅ Server .env updated"

# 3. Fix Next.js Client .env
cd ../clinicalchat-client-main
echo "📝 Updating client .env..."

rm -f .env
cat > .env.local << 'EOF'
NEXT_PUBLIC_API_BASE_URL=http://localhost:5033
NEXT_PUBLIC_APP_URL=http://localhost:3000
EOF

echo "✅ Client .env.local created"

cd ..
echo ""
echo "🎉 All environment files fixed!"
echo ""
echo "Summary:"
echo "  ✅ Flask .env - Already correct"
echo "  ✅ Server .env - Updated with real keys"
echo "  ✅ Client .env.local - Created correctly"
```

**Save this as `fix-env.sh` and run:**
```bash
chmod +x fix-env.sh
./fix-env.sh
```

---

## 📊 VERIFICATION CHECKLIST

After fixing, verify:

### **Server (.env)**
```bash
cd clinicalchat-server-main
grep "OPENAI_API_KEY=sk-" .env && echo "✅ Real OpenAI key" || echo "❌ Placeholder key"
grep "JWT_SECRET_KEY=" .env | grep -v "your-jwt" && echo "✅ Strong JWT secret" || echo "❌ Weak secret"
```

### **Client (.env.local)**
```bash
cd clinicalchat-client-main
test -f .env.local && echo "✅ .env.local exists" || echo "❌ Missing .env.local"
grep "NEXT_PUBLIC_API_BASE_URL" .env.local && echo "✅ Has API URL" || echo "❌ Missing API URL"
```

### **No Secrets in Client**
```bash
cd clinicalchat-client-main
! grep "MONGODB" .env.local && echo "✅ No database secrets" || echo "❌ Has database config (remove it!)"
! grep "^OPENAI_API_KEY" .env.local && echo "✅ No API keys" || echo "❌ Has API key (remove it!)"
```

---

## 🎯 RECOMMENDED SETUP

### **For Flask Development (Current):**
```bash
# Only need root .env
cd /Users/j_kanishkha/ClinicalChat
python3 app_simple.py
# Uses: .env with OPENAI_API_KEY
```

### **For Node.js + Next.js Development:**
```bash
# Terminal 1: Server
cd clinicalchat-server-main
npm install
# Fix .env first (see above)
npm run dev

# Terminal 2: Client
cd clinicalchat-client-main
npm install
# Create .env.local (see above)
npm run dev
```

---

## 🔐 BEST PRACTICES

1. **Never commit .env files**
   - Already in `.gitignore`
   - Use `.env.example` for templates

2. **Use strong secrets in production**
   ```bash
   openssl rand -hex 32  # Generate strong keys
   ```

3. **Separate client/server configs**
   - Client: Only `NEXT_PUBLIC_*` variables
   - Server: Database, API keys, secrets

4. **Rotate keys regularly**
   - JWT secrets
   - Encryption keys
   - API keys (if compromised)

---

## 📞 NEED HELP?

**If Server Won't Start:**
```bash
cd clinicalchat-server-main
npm run dev 2>&1 | grep -i "error"
# Check for missing .env variables
```

**If Client Can't Connect:**
```bash
cd clinicalchat-client-main
cat .env.local
# Verify NEXT_PUBLIC_API_BASE_URL matches server port
```

---

## ✅ SUMMARY

**Current Status:**
- ✅ Flask .env - Working perfectly
- ⚠️ Server .env - Has template, needs real keys
- ⚠️ Client .env - Wrong file name, wrong content

**What to Fix:**
1. Update server .env with real OpenAI key
2. Generate strong JWT/encryption secrets
3. Rename client `.env` → `.env.local`
4. Remove backend configs from client

**Quick Fix:**
Run the script above or manually update the files.

**For Capstone:**
You only need Flask .env working (already done ✅)
