require("dotenv").config();
const fs = require("fs");
const path = require("path");

// Try to load OpenAI key from file if not in environment
let OPENAI_API_KEY = process.env.OPENAI_API_KEY;
if (!OPENAI_API_KEY) {
  try {
    const keyPath = path.join(__dirname, "../data1/key/openai_key.txt");
    if (fs.existsSync(keyPath)) {
      OPENAI_API_KEY = fs.readFileSync(keyPath, "utf8").trim();
    }
  } catch (err) {
    console.warn("Warning: Could not load OpenAI key from file");
  }
}

module.exports = {
  // ------------ Server PORT And Type ---------------------------------
  PORT: process.env.PORT || 5033,
  NODE_ENV: process.env.NODE_ENV || "development",
  SECRET_KEY: process.env.SECRET_KEY || "dev-secret-key-change-in-production",
  DEBUG: process.env.DEBUG === "true" || process.env.NODE_ENV === "development",

  // ------------ Mongodb URL -------------------------------------------
  MONGODB_DEV_URL:
    process.env.MONGODB_DEV_URL || "mongodb://localhost:27017/",
  MONGODB_PROD_URL: process.env.MONGODB_PROD_URL,
  MONGODB_STAGE_URL: process.env.MONGODB_STAGE_URL,
  MONGO_DB_NAME: process.env.MONGO_DB_NAME || "clinical_trials",
  MONGO_COLLECTION_NAME: process.env.MONGO_COLLECTION_NAME || "studies",

  // ------------ JWT And Crypto-js Secret Key -----------------------------
  JWT_SECRET_KEY: process.env.JWT_SECRET_KEY || process.env.SECRET_KEY || "dev-secret-key-change-in-production",
  NODE_APP_ENCRYPT_DECRYPT_SECRET_KEY:
    process.env.NODE_APP_ENCRYPT_DECRYPT_SECRET_KEY || process.env.SECRET_KEY || "dev-secret-key-change-in-production",

  // ------------ OpenAI -------------------------------------------------------
  OPENAI_API_KEY: OPENAI_API_KEY,
  OPENAI_MODEL: process.env.OPENAI_MODEL || "gpt-4o-mini",
  OPENAI_MODEL_ADVANCED: process.env.OPENAI_MODEL_ADVANCED || "gpt-4o",
  OPENAI_MAX_TOKENS: parseInt(process.env.OPENAI_MAX_TOKENS || "1000", 10),
  OPENAI_MAX_TOKENS_ADVANCED: parseInt(
    process.env.OPENAI_MAX_TOKENS_ADVANCED || "2000",
    10
  ),
  OPENAI_TEMPERATURE: parseFloat(process.env.OPENAI_TEMPERATURE || "0.3"),

  // ------------ Gemini API -------------------------------------------------------
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || "",
  GEMINI_MODEL: process.env.GEMINI_MODEL || "gemini-2.0-flash-exp",
  GEMINI_MODEL_ADVANCED: process.env.GEMINI_MODEL_ADVANCED || "gemini-2.0-flash-exp",
  GEMINI_MAX_TOKENS: parseInt(process.env.GEMINI_MAX_TOKENS || "1000", 10),
  GEMINI_MAX_TOKENS_ADVANCED: parseInt(
    process.env.GEMINI_MAX_TOKENS_ADVANCED || "2000",
    10
  ),
  GEMINI_TEMPERATURE: parseFloat(process.env.GEMINI_TEMPERATURE || "0.3"),

  // ------------ Grok API (xAI) -------------------------------------------------------
  GROK_API_KEY: process.env.GROK_API_KEY || "",
  GROK_MODEL: process.env.GROK_MODEL || "grok-beta",
  GROK_MODEL_ADVANCED: process.env.GROK_MODEL_ADVANCED || "grok-beta",
  GROK_MAX_TOKENS: parseInt(process.env.GROK_MAX_TOKENS || "1000", 10),
  GROK_MAX_TOKENS_ADVANCED: parseInt(
    process.env.GROK_MAX_TOKENS_ADVANCED || "2000",
    10
  ),
  GROK_TEMPERATURE: parseFloat(process.env.GROK_TEMPERATURE || "0.3"),

  // ------------ Token limits -------------------------------------------------
  MAX_CONTEXT_TOKENS_ESSENTIAL: parseInt(
    process.env.MAX_CONTEXT_TOKENS_ESSENTIAL || "100000",
    10
  ),
  MAX_CONTEXT_TOKENS_ADVANCED: parseInt(
    process.env.MAX_CONTEXT_TOKENS_ADVANCED || "120000",
    10
  ),
  MAX_CONTEXT_TOKENS_INDIVIDUAL: parseInt(
    process.env.MAX_CONTEXT_TOKENS_INDIVIDUAL || "6000",
    10
  ),

  // ------------ Search settings -------------------------------------------------
  DEFAULT_PER_PAGE: parseInt(process.env.DEFAULT_PER_PAGE || "20", 10),
  MAX_PER_PAGE: parseInt(process.env.MAX_PER_PAGE || "100", 10),
  MAX_STUDIES_ESSENTIAL: parseInt(
    process.env.MAX_STUDIES_ESSENTIAL || "500",
    10
  ),
  MAX_STUDIES_ADVANCED: parseInt(process.env.MAX_STUDIES_ADVANCED || "100", 10),

  // ------------ Admin Panel URL ---------------------------------------------------
  CLIENT_HOST: process.env.CLIENT_HOST || "http://localhost:3000",

  // ------------ ChromaDB Configuration --------------------------------------------
  CHROMA_HOST: process.env.CHROMA_HOST || "localhost",
  CHROMA_PORT: parseInt(process.env.CHROMA_PORT || "8000", 10),
  CHROMA_AUTH_TOKEN: process.env.CHROMA_AUTH_TOKEN || "",
  CHROMA_USE_SSL: process.env.CHROMA_USE_SSL === "true", // Set to true if using HTTPS

  // ------------ Email Configuration (SMTP) --------------------------------------------
  SMTP_HOST: process.env.SMTP_HOST || "",
  SMTP_PORT: parseInt(process.env.SMTP_PORT || "587", 10),
  SMTP_SECURE: process.env.SMTP_SECURE === "true", // true for 465, false for other ports
  SMTP_USER: process.env.SMTP_USER || "",
  SMTP_PASS: process.env.SMTP_PASS || "",
  SMTP_FROM: process.env.SMTP_FROM || "noreply@clinicaltrials.com",
};


