const mongoose = require("mongoose");

const studyChatSchema = new mongoose.Schema(
  {
    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "User ID Must Be Required"],
    },
    chat_session_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ChatSession",
      default: null, // Optional - links to a chat session if exists
    },
    study_id: {
      type: String,
      required: [true, "Study ID (NCT ID) Must Be Required"],
      trim: true,
      uppercase: true,
    },
    messages: [
      {
        role: {
          type: String,
          enum: ["user", "assistant"],
          required: true,
        },
        content: {
          type: String,
          required: true,
        },
        created_at: {
          type: Date,
          default: Date.now,
        },
        metadata: {
          type: mongoose.Schema.Types.Mixed,
          default: {},
        },
      },
    ],
    custom_questions: {
      type: [String],
      default: null, // null means use user's global default
    },
  },
  { versionKey: false, timestamps: true }
);

// Compound index for unique identification: user_id + chat_session_id + study_id
// This ensures we can uniquely identify a study chat conversation
// Note: We use sparse index to handle null chat_session_id values
studyChatSchema.index(
  { user_id: 1, chat_session_id: 1, study_id: 1 },
  {
    unique: true,
    sparse: true, // Allows multiple documents with null chat_session_id
    partialFilterExpression: { chat_session_id: { $ne: null } }, // Only apply uniqueness when chat_session_id is not null
  }
);

// Separate index for when chat_session_id is null (user + study only)
studyChatSchema.index(
  { user_id: 1, study_id: 1 },
  {
    unique: true,
    partialFilterExpression: { chat_session_id: null }, // Only apply when chat_session_id is null
  }
);

// Index for faster queries by user
studyChatSchema.index({ user_id: 1, updated_at: -1 });

// Index for queries by study
studyChatSchema.index({ study_id: 1 });

// Index for queries by session
studyChatSchema.index({ chat_session_id: 1 });

const StudyChat = mongoose.model("StudyChat", studyChatSchema);

module.exports = StudyChat;

