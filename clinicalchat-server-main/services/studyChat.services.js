const StudyChat = require("../model/studyChat.model");
const mongoose = require("mongoose");

const studyChatService = {
  /**
   * Create or get a study chat conversation
   * @param {string} userId - User ID
   * @param {string} studyId - Study NCT ID
   * @param {string|null} chatSessionId - Optional chat session ID
   * @returns {Object} Study chat document
   */
  async createOrGetStudyChat(userId, studyId, chatSessionId = null) {
    try {
      // Try to find existing study chat
      const query = {
        user_id: new mongoose.Types.ObjectId(userId),
        study_id: studyId.toUpperCase().trim(),
        chat_session_id: chatSessionId ? new mongoose.Types.ObjectId(chatSessionId) : null,
      };

      let studyChat = await StudyChat.findOne(query).lean();

      if (!studyChat) {
        // Create new study chat
        studyChat = await StudyChat.create({
          user_id: new mongoose.Types.ObjectId(userId),
          study_id: studyId.toUpperCase().trim(),
          chat_session_id: chatSessionId ? new mongoose.Types.ObjectId(chatSessionId) : null,
          messages: [],
        });
        studyChat = studyChat.toObject();
      }

      return this.sanitizeStudyChat(studyChat);
    } catch (err) {
      console.error("Error creating/getting study chat:", err);
      throw err;
    }
  },

  /**
   * Append a message to a study chat
   * @param {string} userId - User ID
   * @param {string} studyId - Study NCT ID
   * @param {string|null} chatSessionId - Optional chat session ID
   * @param {Object} message - Message object { role, content, metadata }
   * @returns {Object|null} Updated study chat or null
   */
  async appendMessage(userId, studyId, chatSessionId, message) {
    try {
      const query = {
        user_id: new mongoose.Types.ObjectId(userId),
        study_id: studyId.toUpperCase().trim(),
        chat_session_id: chatSessionId ? new mongoose.Types.ObjectId(chatSessionId) : null,
      };

      const studyChat = await StudyChat.findOneAndUpdate(
        query,
        {
          $push: { messages: message },
          $set: { updated_at: new Date() },
        },
        { new: true }
      ).lean();

      return studyChat ? this.sanitizeStudyChat(studyChat) : null;
    } catch (err) {
      console.error("Error appending message to study chat:", err);
      return null;
    }
  },

  /**
   * Store question and answer in study chat
   * @param {string} userId - User ID
   * @param {string} studyId - Study NCT ID
   * @param {string|null} chatSessionId - Optional chat session ID
   * @param {string} question - User's question
   * @param {string} answer - AI's answer
   * @param {Object} metadata - Optional metadata
   * @returns {Object|null} Updated study chat or null
   */
  async storeExchange(userId, studyId, chatSessionId, question, answer, metadata = {}) {
    try {
      const timestamp = new Date();

      // Create or get study chat
      let studyChat = await this.createOrGetStudyChat(userId, studyId, chatSessionId);

      // Ensure provider is stored in metadata if provided
      const messageMetadata = { ...metadata };
      if (metadata && metadata.provider) {
        messageMetadata.provider = metadata.provider;
      }

      // Append user question
      const userMessage = {
        role: "user",
        content: question,
        created_at: timestamp,
        metadata: messageMetadata,
      };

      // Append assistant answer
      const assistantMessage = {
        role: "assistant",
        content: answer,
        created_at: timestamp,
        metadata: messageMetadata,
      };

      // Update study chat with both messages
      const query = {
        user_id: new mongoose.Types.ObjectId(userId),
        study_id: studyId.toUpperCase().trim(),
        chat_session_id: chatSessionId ? new mongoose.Types.ObjectId(chatSessionId) : null,
      };

      const updatedStudyChat = await StudyChat.findOneAndUpdate(
        query,
        {
          $push: {
            messages: { $each: [userMessage, assistantMessage] },
          },
          $set: { updated_at: timestamp },
        },
        { new: true }
      ).lean();

      return updatedStudyChat ? this.sanitizeStudyChat(updatedStudyChat) : null;
    } catch (err) {
      console.error("Error storing exchange in study chat:", err);
      return null;
    }
  },

  /**
   * Get study chat by user, study, and optional session
   * @param {string} userId - User ID
   * @param {string} studyId - Study NCT ID
   * @param {string|null} chatSessionId - Optional chat session ID
   * @returns {Object|null} Study chat or null
   */
  async getStudyChat(userId, studyId, chatSessionId = null) {
    try {
      const query = {
        user_id: new mongoose.Types.ObjectId(userId),
        study_id: studyId.toUpperCase().trim(),
        chat_session_id: chatSessionId ? new mongoose.Types.ObjectId(chatSessionId) : null,
      };

      const studyChat = await StudyChat.findOne(query).lean();

      return studyChat ? this.sanitizeStudyChat(studyChat) : null;
    } catch (err) {
      console.error("Error getting study chat:", err);
      return null;
    }
  },

  /**
   * List all study chats for a user
   * @param {string} userId - User ID
   * @param {string|null} chatSessionId - Optional filter by chat session ID
   * @returns {Array} List of study chats
   */
  async listStudyChats(userId, chatSessionId = null) {
    try {
      const query = {
        user_id: new mongoose.Types.ObjectId(userId),
      };

      if (chatSessionId) {
        query.chat_session_id = new mongoose.Types.ObjectId(chatSessionId);
      }

      const studyChats = await StudyChat.find(query)
        .sort({ updated_at: -1 })
        .lean();

      return studyChats.map((chat) => this.sanitizeStudyChat(chat));
    } catch (err) {
      console.error("Error listing study chats:", err);
      return [];
    }
  },

  /**
   * Delete a study chat
   * @param {string} userId - User ID
   * @param {string} studyId - Study NCT ID
   * @param {string|null} chatSessionId - Optional chat session ID
   * @returns {boolean} Success status
   */
  async deleteStudyChat(userId, studyId, chatSessionId = null) {
    try {
      const query = {
        user_id: new mongoose.Types.ObjectId(userId),
        study_id: studyId.toUpperCase().trim(),
        chat_session_id: chatSessionId ? new mongoose.Types.ObjectId(chatSessionId) : null,
      };

      const result = await StudyChat.deleteOne(query);

      return result.deletedCount > 0;
    } catch (err) {
      console.error("Error deleting study chat:", err);
      return false;
    }
  },

  /**
   * Update custom questions for a study chat
   * @param {string} userId - User ID
   * @param {string} studyId - Study NCT ID
   * @param {string|null} chatSessionId - Optional chat session ID
   * @param {Array<string>} questions - Array of questions
   * @returns {Object|null} Updated study chat or null
   */
  async updateQuestions(userId, studyId, chatSessionId, questions) {
    try {
      // Create or get study chat first
      await this.createOrGetStudyChat(userId, studyId, chatSessionId);

      const query = {
        user_id: new mongoose.Types.ObjectId(userId),
        study_id: studyId.toUpperCase().trim(),
        chat_session_id: chatSessionId ? new mongoose.Types.ObjectId(chatSessionId) : null,
      };

      const studyChat = await StudyChat.findOneAndUpdate(
        query,
        {
          $set: {
            custom_questions: questions,
            updated_at: new Date(),
          },
        },
        { new: true }
      ).lean();

      return studyChat ? this.sanitizeStudyChat(studyChat) : null;
    } catch (err) {
      console.error("Error updating study chat questions:", err);
      return null;
    }
  },

  /**
   * Sanitize study chat document for response
   * @param {Object} studyChat - Study chat document
   * @returns {Object} Sanitized study chat
   */
  sanitizeStudyChat(studyChat) {
    if (!studyChat) {
      return null;
    }

    return {
      id: studyChat._id.toString(),
      user_id: studyChat.user_id.toString(),
      chat_session_id: studyChat.chat_session_id ? studyChat.chat_session_id.toString() : null,
      study_id: studyChat.study_id,
      messages: (studyChat.messages || []).map((msg) => ({
        role: msg.role,
        content: msg.content,
        created_at: msg.created_at || msg.createdAt,
        metadata: msg.metadata || {},
      })),
      custom_questions: studyChat.custom_questions || null,
      created_at: studyChat.created_at || studyChat.createdAt,
      updated_at: studyChat.updated_at || studyChat.updatedAt,
    };
  },
};

module.exports = studyChatService;

