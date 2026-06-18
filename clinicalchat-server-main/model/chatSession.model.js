const mongoose = require("mongoose");

const chatSessionSchema = new mongoose.Schema(
  {
    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "User ID Must Be Required"],
    },
    title: {
      type: String,
      default: "New Chat",
      maxlength: [120, "Title must be less than 120 characters"],
    },
    description: {
      type: String,
      default: "Start a new conversation about clinical trials",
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
    last_filters: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    last_report_filters: {
      type: {
        condition: {
          type: String,
          required: true,
        },
        intervention: {
          type: String,
          default: null,
        },
      },
      default: null,
    },
    reports: [
      {
        condition: {
          type: String,
          required: true,
        },
        intervention: {
          type: String,
          default: null,
        },
        report: {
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
    chat_reports: [
      {
        question: {
          type: String,
          required: true,
        },
        report: {
          type: String,
          required: true,
        },
        format: {
          type: String,
          enum: ["standard", "styled", "professional"],
          default: "styled",
        },
        filters: {
          type: mongoose.Schema.Types.Mixed,
          default: {},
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
    conversation_reports: [
      {
        questions: {
          type: [String],
          required: true,
        },
        report: {
          type: String,
          required: true,
        },
        format: {
          type: String,
          enum: ["standard", "styled", "professional"],
          default: "styled",
        },
        filters: {
          type: mongoose.Schema.Types.Mixed,
          default: {},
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

// Indexes for faster queries
chatSessionSchema.index({ user_id: 1, updated_at: -1 });

const ChatSession = mongoose.model("ChatSession", chatSessionSchema);

module.exports = ChatSession;


