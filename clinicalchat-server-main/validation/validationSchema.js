const joi = require("joi");
const validate = require("./validationQuery");

module.exports = {
  // ------------------------- Params Validation Schema -------------------------------------
  uniqueIdParams: joi.object().keys({
    uniqueId: validate.uniqueId,
  }),

  nctIdParams: joi.object().keys({
    nctId: joi.string().required().trim().uppercase(),
  }),

  sessionIdParams: joi.object().keys({
    sessionId: joi.string().required().trim(),
  }),

  // ------------------------- Body Validation Schema ---------------------------------------

  // ----------------- Auth Validation ---------------------------------
  signupSchema: joi.object().keys({
    username: validate.reqString.min(3),
    email: validate.optionalString.email().allow('', null), // Make email optional
    password: validate.reqPassword.min(6),
    confirmPassword: joi.string().valid(joi.ref("password")).required(),
  }),

  loginSchema: joi.object().keys({
    username: validate.reqString, // Can be username or email
    password: validate.reqPassword,
  }),

  verifyEmailSchema: joi.object().keys({
    token: validate.reqString,
  }),

  resendVerificationSchema: joi.object().keys({
    email: validate.email,
  }),

  updateEmailSchema: joi.object().keys({
    email: validate.email,
  }),

  updateUsernameSchema: joi.object().keys({
    username: validate.reqString.min(3).max(50),
  }),

  updatePasswordSchema: joi.object().keys({
    currentPassword: validate.reqPassword,
    newPassword: validate.reqPassword.min(6),
    confirmPassword: joi.string().valid(joi.ref("newPassword")).required(),
  }),

  changeEmailBeforeVerificationSchema: joi.object().keys({
    username: validate.reqString, // Can be username or email
    password: validate.reqPassword,
    newEmail: validate.email,
  }),

  forgotPasswordSchema: joi.object().keys({
    username: validate.reqString, // Can be email or username
  }),

  resetPasswordSchema: joi.object().keys({
    token: validate.reqString,
    password: validate.reqPassword.min(6),
    confirmPassword: joi.string().valid(joi.ref("password")).required(),
  }),

  // ----------------- Search Validation ---------------------------------
  searchSchema: joi.object().keys({
    query: validate.optionalString.max(2000), // Natural language query for semantic search (optional)
    condition: validate.optionalString.max(500),
    intervention: validate.optionalString.max(500),
    location: validate.optionalString.max(200),
    status: joi.array().items(joi.string()).allow(null),
    studyType: joi.array().items(joi.string()).allow(null),
    phase: joi.array().items(joi.string()).allow(null),
    sex: joi.string().valid("FEMALE", "MALE", "ALL", "").allow(null),
    ageGroups: joi.array().items(joi.string()).allow(null),
    healthyVolunteers: validate.optionalBoolean,
    hasResults: joi.string().valid("true", "false", "").allow(null),
    hasProtocol: validate.optionalBoolean,
    hasSAP: validate.optionalBoolean,
    hasICF: validate.optionalBoolean,
    funderType: joi.array().items(joi.string()).allow(null),
    studyStartFrom: joi.alternatives().try(
      joi.date().iso(),
      joi.string().allow("", null),
      joi.valid(null, "")
    ),
    studyStartTo: joi.alternatives().try(
      joi.date().iso(),
      joi.string().allow("", null),
      joi.valid(null, "")
    ),
    primaryCompletionFrom: joi.alternatives().try(
      joi.date().iso(),
      joi.string().allow("", null),
      joi.valid(null, "")
    ),
    primaryCompletionTo: joi.alternatives().try(
      joi.date().iso(),
      joi.string().allow("", null),
      joi.valid(null, "")
    ),
    title: validate.optionalString.max(500),
    outcome: validate.optionalString.max(500),
    sponsor: validate.optionalString.max(200),
    nctId: validate.optionalString.max(11),
    fdaaa801Violation: validate.optionalBoolean,
    page: joi.number().integer().min(1).default(1),
    per_page: joi.number().integer().min(1).max(100).default(20),
    sessionId: validate.optionalString, // Optional session ID for logged-in users
    useSemanticSearch: joi.boolean().default(false), // Enable semantic search using ChromaDB
    maxSemanticResults: joi.number().integer().min(1).max(30000).default(1000), // Maximum results for semantic search
  }),

  // ----------------- Chat Validation ---------------------------------
  chatSingleStudySchema: joi.object().keys({
    nctId: validate.reqString.trim().uppercase(),
    question: validate.reqString,
    chatSessionId: validate.optionalString, // Optional chat session ID for logged-in users
    provider: joi.string().valid("openai", "gemini", "grok").optional(), // Optional AI provider selection
    model: joi.string().optional(), // Optional AI model name (e.g., 'gpt-5.1', 'gemini-3-pro-preview')
  }),

  studyIdParams: joi.object().keys({
    studyId: joi.string().required().trim().uppercase(),
  }),

  studyChatParams: joi.object().keys({
    studyId: joi.string().required().trim().uppercase(),
    chatSessionId: joi.string().required().trim(),
  }),

  chatAllStudiesSchema: joi.object().keys({
    filters: joi.object().allow(null),
    question: validate.reqString,
    advancedMode: joi.boolean().default(false),
    sessionId: validate.optionalString,
    provider: joi.string().valid("openai", "gemini", "grok").optional(), // Optional AI provider selection
    model: joi.string().optional(), // Optional AI model name (e.g., 'gpt-5.1', 'gemini-3-pro-preview')
  }),

  // ----------------- Chat Session Validation ---------------------------------
  createSessionSchema: joi.object().keys({
    title: validate.optionalString.max(120),
    description: validate.optionalString,
  }),

  updateSessionSchema: joi.object().keys({
    title: validate.optionalString.max(120),
    description: validate.optionalString,
    last_filters: joi.object().allow(null),
    custom_questions: joi.array().items(joi.string()).allow(null),
  }),

  updateSessionQuestionsSchema: joi.object().keys({
    questions: joi.array().items(joi.string().min(1).max(500)).required().min(1),
  }),

  updateChatQuestionsSchema: joi.object().keys({
    sessionId: validate.reqString.trim(),
    questions: joi.array().items(joi.string().min(1).max(500)).required().min(1),
    saveAsDefault: joi.boolean().default(false),
  }),

  updatePreferencesSchema: joi.object().keys({
    default_chat_questions: joi.array().items(joi.string().min(1).max(500)).optional().min(1),
    default_study_chat_questions: joi.array().items(joi.string().min(1).max(500)).optional().min(1),
    ai_provider: joi.string().valid("openai", "gemini", "grok").optional(), // Optional AI provider selection
    ai_model: joi.string().valid(
      "gpt-5.1", "gpt-5", "gpt-5-mini", "gpt-5-nano", "gpt-4.1-mini", "gpt-4.1-nano", "gpt-4o-mini",
      "gemini-3-pro-preview", "gemini-2.5-pro", "gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash", "gemini-2.0-flash-lite"
    ).optional(), // Optional AI model selection
  }).or("default_chat_questions", "default_study_chat_questions", "ai_provider", "ai_model"), // At least one field must be provided

  updateUserSettingsSchema: joi.object().keys({
    theme: joi.string().valid("light", "dark", "system").optional(),
    visible_models: joi.array().items(joi.string().valid(
      "gpt-5.1", "gpt-5", "gpt-5-mini", "gpt-5-nano", "gpt-4.1-mini", "gpt-4.1-nano", "gpt-4o-mini",
      "gemini-3-pro-preview", "gemini-2.5-pro", "gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash", "gemini-2.0-flash-lite"
    )).optional().min(0),
    report_format: joi.string().valid("standard", "styled", "professional").optional(),
  }).or("theme", "visible_models", "report_format"), // At least one field must be provided

  updateStudyChatQuestionsSchema: joi.object().keys({
    questions: joi.array().items(joi.string().min(1).max(500)).required().min(1),
    saveAsDefault: joi.boolean().default(false),
    studyId: validate.optionalString.trim().uppercase(),
    chatSessionId: validate.optionalString.trim(),
  }),
  // ----------------- Report Generation Validation ---------------------------------
  generateProtocolReportSchema: joi.object().keys({
    condition: validate.reqString.max(500),
    intervention: validate.optionalString.max(500),
    sessionId: validate.optionalString, // Optional session ID for logged-in users
    format: joi.string().valid('standard', 'styled', 'professional').default('styled'), // Report format
  }),

  generateChatReportSchema: joi.object().keys({
    sessionId: validate.reqString.trim(), // Required session ID
    format: joi.string().valid('standard', 'styled', 'professional').default('styled'), // Report format
  }),

  generateStudyChatReportSchema: joi.object().keys({
    studyId: validate.reqString.trim().uppercase(), // Required study ID (NCT ID)
    chatSessionId: validate.optionalString.trim(), // Optional chat session ID
    format: joi.string().valid('standard', 'styled', 'professional').default('styled'), // Report format
  }),

  chatReportSchema: joi.object().keys({
    question: validate.reqString.max(2000), // Required question
    filters: joi.object().optional(), // Optional search filters
    advancedMode: joi.boolean().default(false), // Optional advanced mode
    provider: validate.optionalString, // Optional AI provider
    model: validate.optionalString, // Optional AI model
    format: joi.string().valid('standard', 'styled', 'professional').optional(), // Optional report format (uses user preference if not provided)
    sessionId: validate.optionalString.trim(), // Optional session ID
  }),

  // ----------------- Semantic Search Validation ---------------------------------
  semanticSearchSchema: joi.object().keys({
    query: validate.reqString.max(2000), // Required search query/description text
    page: joi.number().integer().min(1).default(1),
    per_page: joi.number().integer().min(1).max(100).default(20),
    maxSemanticResults: joi.number().integer().min(1).max(30000).default(1000), // Maximum results for semantic search
    sessionId: validate.optionalString, // Optional session ID for logged-in users
    // Optional filters to refine results
    status: joi.array().items(joi.string()).allow(null),
    studyType: joi.array().items(joi.string()).allow(null),
    phase: joi.array().items(joi.string()).allow(null),
    sex: joi.string().valid("FEMALE", "MALE", "ALL", "").allow(null),
    ageGroups: joi.array().items(joi.string()).allow(null),
    healthyVolunteers: validate.optionalBoolean,
    hasResults: joi.string().valid("true", "false", "").allow(null),
    hasProtocol: validate.optionalBoolean,
    hasSAP: validate.optionalBoolean,
    hasICF: validate.optionalBoolean,
    funderType: joi.array().items(joi.string()).allow(null),
    location: validate.optionalString.max(200),
    studyStartFrom: joi.alternatives().try(
      joi.date().iso(),
      joi.string().allow("", null),
      joi.valid(null, "")
    ),
    studyStartTo: joi.alternatives().try(
      joi.date().iso(),
      joi.string().allow("", null),
      joi.valid(null, "")
    ),
    primaryCompletionFrom: joi.alternatives().try(
      joi.date().iso(),
      joi.string().allow("", null),
      joi.valid(null, "")
    ),
    primaryCompletionTo: joi.alternatives().try(
      joi.date().iso(),
      joi.string().allow("", null),
      joi.valid(null, "")
    ),
  }),
};


