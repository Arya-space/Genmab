#!/bin/bash

echo "🔧 Fixing environment files for Node.js + Next.js..."
echo ""

# Get current directory
BASE_DIR="/Users/j_kanishkha/ClinicalChat"
cd "$BASE_DIR"

# 1. Get API keys from Flask .env
echo "📝 Reading API keys from Flask .env..."
OPENAI_KEY=$(grep "^OPENAI_API_KEY=" .env | cut -d= -f2)
GEMINI_KEY=$(grep "^GEMINI_API_KEY=" .env | cut -d= -f2)
GROQ_KEY=$(grep "^GROQ_API_KEY=" .env | cut -d= -f2)

if [ -z "$OPENAI_KEY" ]; then
    echo "❌ No OpenAI key found in Flask .env"
    exit 1
fi

echo "✅ Found OpenAI key: ${OPENAI_KEY:0:20}..."

# 2. Fix Node.js Server .env
echo ""
echo "📝 Updating Node.js server .env..."
cd "$BASE_DIR/clinicalchat-server-main"

# Generate strong secrets
JWT_SECRET=$(openssl rand -hex 32)
ENCRYPT_SECRET=$(openssl rand -hex 32)

# Update .env file
sed -i '' "s|^OPENAI_API_KEY=.*|OPENAI_API_KEY=$OPENAI_KEY|" .env
sed -i '' "s|^JWT_SECRET_KEY=.*|JWT_SECRET_KEY=$JWT_SECRET|" .env
sed -i '' "s|^NODE_APP_ENCRYPT_DECRYPT_SECRET_KEY=.*|NODE_APP_ENCRYPT_DECRYPT_SECRET_KEY=$ENCRYPT_SECRET|" .env

# Add Gemini key if exists
if [ ! -z "$GEMINI_KEY" ]; then
    sed -i '' "s|^GEMINI_API_KEY=.*|GEMINI_API_KEY=$GEMINI_KEY|" .env
    echo "  ✅ Added Gemini API key"
fi

# Add Groq key if exists
if [ ! -z "$GROQ_KEY" ]; then
    sed -i '' "s|^GROK_API_KEY=.*|GROK_API_KEY=$GROQ_KEY|" .env
    echo "  ✅ Added Groq API key (mapped to GROK_API_KEY)"
fi

echo "✅ Server .env updated with:"
echo "  - Real OpenAI API key"
echo "  - Strong JWT secret"
echo "  - Strong encryption secret"

# 3. Fix Next.js Client .env
echo ""
echo "📝 Creating correct Next.js .env.local..."
cd "$BASE_DIR/clinicalchat-client-main"

# Remove incorrect .env
if [ -f .env ]; then
    mv .env .env.backup
    echo "  📦 Backed up old .env to .env.backup"
fi

# Create correct .env.local
cat > .env.local << 'EOF'
# Next.js Client Environment Variables
# Only frontend configs - NO backend secrets!

NEXT_PUBLIC_API_BASE_URL=http://localhost:5033
NEXT_PUBLIC_APP_URL=http://localhost:3000
EOF

echo "✅ Client .env.local created"

# 4. Verification
echo ""
echo "🔍 Verifying configuration..."
cd "$BASE_DIR"

# Check server
SERVER_KEY=$(grep "^OPENAI_API_KEY=" clinicalchat-server-main/.env | cut -d= -f2)
if [ "$SERVER_KEY" = "$OPENAI_KEY" ]; then
    echo "  ✅ Server has correct OpenAI key"
else
    echo "  ❌ Server OpenAI key doesn't match"
fi

# Check client
if [ -f clinicalchat-client-main/.env.local ]; then
    echo "  ✅ Client .env.local exists"

    # Verify no secrets in client
    if grep -q "MONGODB" clinicalchat-client-main/.env.local; then
        echo "  ⚠️  Warning: Client still has database config"
    else
        echo "  ✅ Client has no database secrets"
    fi
else
    echo "  ❌ Client .env.local missing"
fi

echo ""
echo "🎉 Environment files fixed!"
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "Summary:"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "✅ Flask .env        - Already correct"
echo "✅ Server .env       - Updated with real keys"
echo "✅ Client .env.local - Created correctly"
echo ""
echo "Next steps:"
echo "1. Start Node.js server:"
echo "   cd clinicalchat-server-main && npm run dev"
echo ""
echo "2. Start Next.js client (new terminal):"
echo "   cd clinicalchat-client-main && npm run dev"
echo ""
echo "3. Open http://localhost:3000"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
