const mongoose = require("mongoose");

const userPreferencesSchema = new mongoose.Schema(
  {
    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "User ID Must Be Required"],
      unique: true,
    },
    default_chat_questions: {
      type: [String],
      default: [
        "What are the most common interventions?",
        "How many studies are in Phase 3?",
        "Which sponsors are funding these trials?",
        "What are the primary outcomes?",
        "Summarize the recruiting studies",
      ],
    },
    default_study_chat_questions: {
      type: [String],
      default: [
        "What is the primary objective of this study?",
        "What are the inclusion and exclusion criteria?",
        "What is the study design and methodology?",
        "What are the primary and secondary endpoints?",
        "What are the potential risks and benefits?",
      ],
    },
    ai_provider: {
      type: String,
      enum: ["openai", "gemini", "grok"],
      default: "openai",
    },
    ai_model: {
      type: String,
      default: "gpt-4o-mini", // Default model
    },
    last_used_provider: {
      type: String,
      enum: ["openai", "gemini", "grok"],
      default: "openai",
    },
    // User Settings
    theme: {
      type: String,
      enum: ["light", "dark", "system"],
      default: "system",
    },
    visible_models: {
      type: [String],
      default: [
        // Default visible models for new users
        "gemini-3-pro-preview",
        "gemini-2.5-flash",
        "gemini-2.5-flash-lite",
        "gpt-5",
        "gpt-4o-mini",
        "gpt-5-mini",
      ],
    },
    report_format: {
      type: String,
      enum: ["standard", "styled", "professional"],
      default: "styled",
    },
    // Future settings can be added here
  },
  { versionKey: false, timestamps: true }
);

// Index for faster lookups
userPreferencesSchema.index({ user_id: 1 }, { unique: true });

const UserPreferences = mongoose.model("UserPreferences", userPreferencesSchema);

module.exports = UserPreferences;

