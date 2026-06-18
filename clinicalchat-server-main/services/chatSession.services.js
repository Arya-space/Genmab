const { extractTitleFromPrompt } = require("../helper/generater");
const ChatSession = require("../model/chatSession.model");
const mongoose = require("mongoose");

// Create service object to enable 'this' binding
const chatSessionService = {
  /**
   * Create a new chat session
   * @param {string} userId - User ID
   * @param {string} title - Session title
   * @param {string} description - Session description
   * @param {Object} lastFilters - Last used filters
   * @returns {Object} Created session
   */
  async createSession(userId, title = "New Chat", description = "Start a new conversation about clinical trials", lastFilters = null) {
    try {
      const session = await ChatSession.create({
        user_id: new mongoose.Types.ObjectId(userId),
        title,
        description,
        last_filters: lastFilters,
        messages: [],
      });

      return this.sanitizeSession(session);
    } catch (err) {
      console.error("Error creating session:", err);
      throw err;
    }
  },

  /**
   * List all sessions for a user
   * @param {string} userId - User ID
   * @returns {Array} List of sessions
   */
  async listSessions(userId) {
    try {
      const sessions = await ChatSession.find({
        user_id: new mongoose.Types.ObjectId(userId),
      })
        .sort({ updated_at: 1 })
        .lean();

      return sessions.map((session) => this.sanitizeSession(session));
    } catch (err) {
      console.error("Error listing sessions:", err);
      throw err;
    }
  },

  /**
   * Get a single session by ID
   * @param {string} sessionId - Session ID
   * @param {string} userId - User ID
   * @returns {Object|null} Session or null
   */
  async getSession(sessionId, userId) {
    try {
      const session = await ChatSession.findOne({
        _id: new mongoose.Types.ObjectId(sessionId),
        user_id: new mongoose.Types.ObjectId(userId),
      }).lean();

      if (!session) {
        return null;
      }

      return this.sanitizeSessionWithMessages(session);
    } catch (err) {
      console.error("Error getting session:", err);
      return null;
    }
  },

  /**
   * Append a message to a session
   * @param {string} sessionId - Session ID
   * @param {string} userId - User ID
   * @param {Object} message - Message object
   * @returns {Object|null} Updated session or null
   */
  async appendMessage(sessionId, userId, message) {
    try {
      const session = await ChatSession.findOneAndUpdate(
        {
          _id: new mongoose.Types.ObjectId(sessionId),
          user_id: new mongoose.Types.ObjectId(userId),
        },
        {
          $push: { messages: message },
          $set: { updated_at: new Date() },
        },
        { new: true }
      ).lean();

      return session ? this.sanitizeSessionWithMessages(session) : null;
    } catch (err) {
      console.error("Error appending message:", err);
      return null;
    }
  },

  /**
   * Update session title (only if still default)
   * @param {string} sessionId - Session ID
   * @param {string} userId - User ID
   * @param {string} title - New title
   */
  async updateTitle(sessionId, userId, title) {
    try {
      await ChatSession.findOneAndUpdate(
        {
          _id: new mongoose.Types.ObjectId(sessionId),
          user_id: new mongoose.Types.ObjectId(userId),
          $or: [
            { title: { $in: [null, "", "New Chat"] } },
            { title: { $exists: false } },
          ],
        },
        {
          $set: {
            title: title.substring(0, 120),
            updated_at: new Date(),
          },
        }
      );
    } catch (err) {
      console.error("Error updating title:", err);
    }
  },

  /**
   * Update session description
   * @param {string} sessionId - Session ID
   * @param {string} userId - User ID
   * @param {string} description - New description
   */
  async updateDescription(sessionId, userId, description) {
    try {
      await ChatSession.findOneAndUpdate(
        {
          _id: new mongoose.Types.ObjectId(sessionId),
          user_id: new mongoose.Types.ObjectId(userId),
          $or: [
            { description: { $in: [null, "", "Start a new conversation about clinical trials"] } },
            { description: { $exists: false } },
          ],
        },
        { $set: { description: description, updated_at: new Date() } }
      );
    } catch (err) {
      console.error("Error updating description:", err);
    }
  },

  /**
   * Update session
   * @param {string} sessionId - Session ID
   * @param {string} userId - User ID
   * @param {Object} updateData - Update data
   * @returns {Object|null} Updated session or null
   */
  async updateSession(sessionId, userId, updateData) {
    try {
      const update = {
        ...updateData,
        updated_at: new Date(),
      };

      if (updateData.title) {
        update.title = updateData.title.substring(0, 120);
      }

      const session = await ChatSession.findOneAndUpdate(
        {
          _id: new mongoose.Types.ObjectId(sessionId),
          user_id: new mongoose.Types.ObjectId(userId),
        },
        { $set: update },
        { new: true }
      ).lean();

      return session ? this.sanitizeSession(session) : null;
    } catch (err) {
      console.error("Error updating session:", err);
      return null;
    }
  },

  /**
   * Create or update session with filters (for search operations)
   * @param {string} sessionId - Session ID (optional)
   * @param {string} userId - User ID
   * @param {Object} filters - Search filters
   * @returns {Object} Session result with session info
   */
  async createOrUpdateSessionWithFilters(sessionId, userId, filters) {
    try {
      let session;

      if (!sessionId || sessionId === "") {
        // Create new session
        session = await this.createSession(userId, "New Chat", "Start a new conversation about clinical trials", filters);
        return session;
      } else {
        // Try to get existing session
        session = await this.getSession(sessionId, userId);
        
        if (!session) {
          // Session doesn't exist or doesn't belong to user, create new one
          session = await this.createSession(userId, "New Chat", "Start a new conversation about clinical trials", filters);
          return session;
        } else {
          // Update existing session with new filters
          const updatedSession = await this.updateSession(sessionId, userId, {
            last_filters: filters,
          });
          
          return updatedSession || session;
        }
      }
    } catch (err) {
      console.error("Error creating/updating session with filters:", err);
      throw err;
    }
  },

  /**
   * Delete a session
   * @param {string} sessionId - Session ID
   * @param {string} userId - User ID
   * @returns {boolean} Success status
   */
  async deleteSession(sessionId, userId) {
    try {
      const result = await ChatSession.deleteOne({
        _id: new mongoose.Types.ObjectId(sessionId),
        user_id: new mongoose.Types.ObjectId(userId),
      });

      return result.deletedCount > 0;
    } catch (err) {
      console.error("Error deleting session:", err);
      return false;
    }
  },

  /**
   * Store question in session (for chat-all endpoint)
   * @param {string} sessionId - Session ID (optional)
   * @param {string} userId - User ID
   * @param {string} question - User question
   * @param {Object} metadata - Additional metadata
   * @returns {Object} Session result
   */
  async storeQuestion(sessionId, userId, question, metadata = {}) {
    try {
      let session;

      // Extract filters from metadata
      const filters = metadata.filters || null;

      if (!sessionId || sessionId === "") {
        // Create new session
        session = await this.createSession(userId, extractTitleFromPrompt(question), question, filters);
        sessionId = session.id;
      } else {
        // Get or create session
        session = await this.getSession(sessionId, userId);
        if (!session) {
          // Session doesn't exist or doesn't belong to user, create new one
          session = await this.createSession(userId, extractTitleFromPrompt(question), question, filters);
          sessionId = session.id;
        } else {
          // Update last_filters if filters are provided
          if (filters !== null) {
            await ChatSession.findOneAndUpdate(
              {
                _id: new mongoose.Types.ObjectId(sessionId),
                user_id: new mongoose.Types.ObjectId(userId),
              },
              {
                $set: {
                  last_filters: filters,
                  updated_at: new Date(),
                },
              }
            );
          }
        }
      }

      const timestamp = new Date();

      // Store minimal metadata in messages (without filters to avoid duplication)
      const messageMetadata = {};
      if (metadata) {
        for (const [key, value] of Object.entries(metadata)) {
          if (key !== "filters") {
            messageMetadata[key] = value;
          }
        }
      }
      
      // Ensure provider is stored in metadata if provided
      if (metadata && metadata.provider) {
        messageMetadata.provider = metadata.provider;
      }

      const userMessage = {
        role: "user",
        content: question,
        created_at: timestamp,
        metadata: messageMetadata,
      };

      // Append user message
      await this.appendMessage(sessionId, userId, userMessage);

      // Update title with first question if session title still default
      await this.updateTitle(sessionId, userId, extractTitleFromPrompt(question));

      // Update description with first qurstion if session title still default
      await this.updateDescription(sessionId, userId, question);

      // Get updated session
      const updatedSession = await this.getSession(sessionId, userId);

      return updatedSession;
    } catch (err) {
      console.error("Error storing question:", err);
      throw err;
    }
  },

  /**
   * Store answer in session (for chat-all endpoint, after question is stored)
   * @param {string} sessionId - Session ID
   * @param {string} userId - User ID
   * @param {string} answer - Assistant answer
   * @param {Object} metadata - Additional metadata
   * @returns {Object} Session result
   */
  async storeAnswer(sessionId, userId, answer, metadata = {}) {
    try {
      // Verify session exists and belongs to user
      const session = await this.getSession(sessionId, userId);
      if (!session) {
        throw new Error("Session not found or doesn't belong to user");
      }

      const timestamp = new Date();

      // Store minimal metadata in messages (without filters to avoid duplication)
      const messageMetadata = {};
      if (metadata) {
        for (const [key, value] of Object.entries(metadata)) {
          if (key !== "filters") {
            messageMetadata[key] = value;
          }
        }
      }
      
      // Ensure provider is stored in metadata if provided
      if (metadata.provider) {
        messageMetadata.provider = metadata.provider;
      }

      const assistantMessage = {
        role: "assistant",
        content: answer,
        created_at: timestamp,
        metadata: messageMetadata,
      };

      // Append assistant message
      await this.appendMessage(sessionId, userId, assistantMessage);

      // Update last_filters if filters are provided in metadata
      const filters = metadata.filters || null;
      if (filters !== null) {
        await ChatSession.findOneAndUpdate(
          {
            _id: new mongoose.Types.ObjectId(sessionId),
            user_id: new mongoose.Types.ObjectId(userId),
          },
          {
            $set: {
              last_filters: filters,
              updated_at: new Date(),
            },
          }
        );
      }

      // Get updated session
      const updatedSession = await this.getSession(sessionId, userId);

      return updatedSession;
    } catch (err) {
      console.error("Error storing answer:", err);
      throw err;
    }
  },

  /**
   * Store protocol report in session
   * @param {string} sessionId - Session ID (optional)
   * @param {string} userId - User ID
   * @param {string} condition - Condition used for report
   * @param {string} intervention - Intervention used for report (optional)
   * @param {string} report - Generated report HTML
   * @param {Object} metadata - Report metadata
   * @returns {Object} Session result
   */
  /**
   * Create a placeholder report (with filters but no content yet)
   * @param {string} sessionId - Session ID (optional)
   * @param {string} userId - User ID
   * @param {string} condition - Condition/disease
   * @param {string} intervention - Optional intervention/treatment
   * @returns {Object} Session result with reportId
   */
  async createPlaceholderReport(sessionId, userId, condition, intervention) {
    try {
      let session;

      // Create report filters object (only condition and intervention)
      const reportFilters = {
        condition: condition,
        intervention: intervention || null,
      };

      if (!sessionId || sessionId === "") {
        // Create new session with a descriptive title
        const title = `Protocol Report: ${condition}${intervention ? ` - ${intervention}` : ''}`;
        session = await this.createSession(
          userId,
          title,
          `Protocol research report for ${condition}`,
          null // Don't set last_filters for report generation
        );
        sessionId = session.id;
      } else {
        // Get or create session
        session = await this.getSession(sessionId, userId);
        if (!session) {
          // Session doesn't exist or doesn't belong to user, create new one
          const title = `Protocol Report: ${condition}${intervention ? ` - ${intervention}` : ''}`;
          session = await this.createSession(
            userId,
            title,
            `Protocol research report for ${condition}`,
            null
          );
          sessionId = session.id;
        }
      }

      const timestamp = new Date();

      // Create placeholder report object (with empty report content)
      const placeholderReport = {
        condition: condition,
        intervention: intervention || null,
        report: "", // Empty report - will be filled when generation completes
        created_at: timestamp,
        metadata: {
          isGenerating: true, // Flag to indicate report is being generated
        },
      };

      // Update session: add placeholder report to reports array and update last_report_filters
      const updatedSession = await ChatSession.findOneAndUpdate(
        {
          _id: new mongoose.Types.ObjectId(sessionId),
          user_id: new mongoose.Types.ObjectId(userId),
        },
        {
          $push: { reports: placeholderReport },
          $set: {
            last_report_filters: reportFilters,
            updated_at: new Date(),
          },
        },
        { new: true }
      ).lean();

      // Get the report ID (it's the last item in the reports array)
      const reportId = updatedSession.reports[updatedSession.reports.length - 1]._id.toString();

      // Update title if session title is still default
      if (updatedSession && (updatedSession.title === "New Chat" || updatedSession.title.startsWith("New Chat"))) {
        await this.updateTitle(
          sessionId,
          userId,
          `Protocol Report: ${condition}${intervention ? ` - ${intervention}` : ''}`
        );
      }

      // Get updated session
      const finalSession = await this.getSession(sessionId, userId);

      return {
        session_id: sessionId,
        session: finalSession,
        last_report_filters: reportFilters,
        reportId: reportId,
      };
    } catch (err) {
      console.error("Error creating placeholder report:", err);
      throw err;
    }
  },

  /**
   * Remove a placeholder report if generation was cancelled
   * @param {string} sessionId - Session ID
   * @param {string} userId - User ID
   * @param {string} reportId - Report ID to remove
   * @returns {boolean} Success status
   */
  async removePlaceholderReport(sessionId, userId, reportId, forceRemove = false) {
    try {
      // Build query - if forceRemove is true, remove regardless of isGenerating status
      const query = {
        _id: new mongoose.Types.ObjectId(sessionId),
        user_id: new mongoose.Types.ObjectId(userId),
        "reports._id": new mongoose.Types.ObjectId(reportId),
      };
      
      // Only check isGenerating if not forcing removal
      if (!forceRemove) {
        query["reports.metadata.isGenerating"] = true;
      }
      
      const result = await ChatSession.findOneAndUpdate(
        query,
        {
          $pull: {
            reports: { _id: new mongoose.Types.ObjectId(reportId) }
          }
        }
      );
      return result !== null;
    } catch (err) {
      console.error("Error removing placeholder report:", err);
      return false;
    }
  },

  /**
   * Update an existing report with the generated content
   * @param {string} sessionId - Session ID
   * @param {string} userId - User ID
   * @param {string} reportId - Report ID to update
   * @param {string} report - Generated report content
   * @param {Object} metadata - Additional metadata
   * @returns {Object} Session result
   */
  async updateProtocolReport(sessionId, userId, reportId, report, metadata = {}) {
    try {
      // Update the specific report in the reports array
      const updatedSession = await ChatSession.findOneAndUpdate(
        {
          _id: new mongoose.Types.ObjectId(sessionId),
          user_id: new mongoose.Types.ObjectId(userId),
          "reports._id": new mongoose.Types.ObjectId(reportId),
        },
        {
          $set: {
            "reports.$.report": report,
            "reports.$.metadata": {
              ...metadata,
              isGenerating: false, // Mark as completed
            },
            updated_at: new Date(),
          },
        },
        { new: true }
      ).lean();

      if (!updatedSession) {
        throw new Error("Report not found or session not found");
      }

      // Get updated session
      const finalSession = await this.getSession(sessionId, userId);

      return {
        session_id: sessionId,
        session: finalSession,
      };
    } catch (err) {
      console.error("Error updating protocol report:", err);
      throw err;
    }
  },

  /**
   * Store a complete protocol report (legacy method - creates report in one step)
   * @param {string} sessionId - Session ID (optional)
   * @param {string} userId - User ID
   * @param {string} condition - Condition/disease
   * @param {string} intervention - Optional intervention/treatment
   * @param {string} report - Generated report content
   * @param {Object} metadata - Additional metadata
   * @returns {Object} Session result
   */
  async storeProtocolReport(sessionId, userId, condition, intervention, report, metadata = {}) {
    try {
      let session;

      // Create report filters object (only condition and intervention)
      const reportFilters = {
        condition: condition,
        intervention: intervention || null,
      };

      if (!sessionId || sessionId === "") {
        // Create new session with a descriptive title
        const title = `Protocol Report: ${condition}${intervention ? ` - ${intervention}` : ''}`;
        session = await this.createSession(
          userId,
          title,
          `Protocol research report for ${condition}`,
          null // Don't set last_filters for report generation
        );
        sessionId = session.id;
      } else {
        // Get or create session
        session = await this.getSession(sessionId, userId);
        if (!session) {
          // Session doesn't exist or doesn't belong to user, create new one
          const title = `Protocol Report: ${condition}${intervention ? ` - ${intervention}` : ''}`;
          session = await this.createSession(
            userId,
            title,
            `Protocol research report for ${condition}`,
            null
          );
          sessionId = session.id;
        }
      }

      const timestamp = new Date();

      // Create report object
      const reportObject = {
        condition: condition,
        intervention: intervention || null,
        report: report,
        created_at: timestamp,
        metadata: metadata || {},
      };

      // Update session: add report to reports array and update last_report_filters
      await ChatSession.findOneAndUpdate(
        {
          _id: new mongoose.Types.ObjectId(sessionId),
          user_id: new mongoose.Types.ObjectId(userId),
        },
        {
          $push: { reports: reportObject },
          $set: {
            last_report_filters: reportFilters,
            updated_at: new Date(),
          },
        }
      );

      // Update title if session title is still default
      const currentSession = await this.getSession(sessionId, userId);
      if (currentSession && (currentSession.title === "New Chat" || currentSession.title.startsWith("New Chat"))) {
        await this.updateTitle(
          sessionId,
          userId,
          `Protocol Report: ${condition}${intervention ? ` - ${intervention}` : ''}`
        );
      }

      // Get updated session
      const updatedSession = await this.getSession(sessionId, userId);

      return {
        session_id: sessionId,
        session: updatedSession,
        last_report_filters: reportFilters,
      };
    } catch (err) {
      console.error("Error storing protocol report:", err);
      throw err;
    }
  },

  /**
   * Store chat report in session (separate from messages and protocol reports)
   * @param {string} sessionId - Session ID (optional)
   * @param {string} userId - User ID
   * @param {string} question - User question that generated the report
   * @param {string} report - Generated report content
   * @param {string} format - Report format (standard, styled, professional)
   * @param {Object} filters - Filters used for the report
   * @param {Object} metadata - Additional metadata
   * @returns {Object} Session result
   */
  async storeChatReport(sessionId, userId, question, report, format = "styled", filters = {}, metadata = {}) {
    try {
      let session;

      // Check if sessionId is valid before attempting to get session
      const isValidSessionId = sessionId && sessionId.trim() !== "" && sessionId.length === 24;

      if (!isValidSessionId) {
        // Create new session with a descriptive title based on question
        const title = question.length > 80 ? question.substring(0, 77) + "..." : question;
        session = await this.createSession(
          userId,
          `Chat Report: ${title}`,
          question,
          filters // Store the filters used for this report
        );
        sessionId = session.id;
      } else {
        // Try to get existing session
        try {
          session = await this.getSession(sessionId, userId);
          if (!session) {
            // Session doesn't exist or doesn't belong to user, create new one
            const title = question.length > 80 ? question.substring(0, 77) + "..." : question;
            session = await this.createSession(
              userId,
              `Chat Report: ${title}`,
              question,
              filters
            );
            sessionId = session.id;
          }
        } catch (err) {
          // Error getting session (e.g., invalid ObjectId), create new one
          console.warn("Error getting session, creating new one:", err.message);
          const title = question.length > 80 ? question.substring(0, 77) + "..." : question;
          session = await this.createSession(
            userId,
            `Chat Report: ${title}`,
            question,
            filters
          );
          sessionId = session.id;
        }
      }

      const timestamp = new Date();

      // Create chat report object (separate from protocol reports and messages)
      const chatReportObject = {
        question: question,
        report: report,
        format: format || "styled",
        filters: filters || {},
        created_at: timestamp,
        metadata: {
          ...metadata,
          report_type: "chat_report", // Identifies this as a chat report
        },
      };

      // Update session: add chat report to chat_reports array (NOT reports or messages)
      await ChatSession.findOneAndUpdate(
        {
          _id: new mongoose.Types.ObjectId(sessionId),
          user_id: new mongoose.Types.ObjectId(userId),
        },
        {
          $push: { chat_reports: chatReportObject },
          $set: {
            updated_at: new Date(),
          },
        }
      );

      // Update title if session title is still default
      const currentSession = await this.getSession(sessionId, userId);
      if (currentSession && (currentSession.title === "New Chat" || currentSession.title.startsWith("New Chat"))) {
        const title = question.length > 80 ? question.substring(0, 77) + "..." : question;
        await this.updateTitle(
          sessionId,
          userId,
          `Chat Report: ${title}`
        );
      }

      // Get updated session
      const updatedSession = await this.getSession(sessionId, userId);

      return {
        session_id: sessionId,
        session: updatedSession,
      };
    } catch (err) {
      console.error("Error storing chat report:", err);
      throw err;
    }
  },

  /**
   * Store conversation report in session (separate from chat_reports)
   * @param {string} sessionId - Session ID
   * @param {string} userId - User ID
   * @param {Array<string>} questions - Array of questions from conversation
   * @param {string} report - Formatted report HTML
   * @param {string} format - Report format: 'standard', 'styled', 'professional'
   * @param {Object} filters - Search filters used
   * @param {Object} metadata - Additional metadata
   * @returns {Object} Session result
   */
  async storeConversationReport(sessionId, userId, questions, report, format = "styled", filters = {}, metadata = {}) {
    try {
      let session;

      // Check if sessionId is valid before attempting to get session
      const isValidSessionId = sessionId && sessionId.trim() !== "" && sessionId.length === 24;

      if (!isValidSessionId) {
        // Create new session with a descriptive title
        const titleText = questions.length > 0 && questions[0] 
          ? (questions[0].length > 80 ? questions[0].substring(0, 77) + "..." : questions[0])
          : "Conversation Report";
        session = await this.createSession(
          userId,
          `Conversation Report: ${titleText}`,
          questions.join("\n"),
          filters
        );
        sessionId = session.id;
      } else {
        // Try to get existing session
        try {
          session = await this.getSession(sessionId, userId);
          if (!session) {
            // Session doesn't exist or doesn't belong to user, create new one
            const titleText = questions.length > 0 && questions[0] 
              ? (questions[0].length > 80 ? questions[0].substring(0, 77) + "..." : questions[0])
              : "Conversation Report";
            session = await this.createSession(
              userId,
              `Conversation Report: ${titleText}`,
              questions.join("\n"),
              filters
            );
            sessionId = session.id;
          }
        } catch (err) {
          // Error getting session (e.g., invalid ObjectId), create new one
          console.warn("Error getting session, creating new one:", err.message);
          const titleText = questions.length > 0 && questions[0] 
            ? (questions[0].length > 80 ? questions[0].substring(0, 77) + "..." : questions[0])
            : "Conversation Report";
          session = await this.createSession(
            userId,
            `Conversation Report: ${titleText}`,
            questions.join("\n"),
            filters
          );
          sessionId = session.id;
        }
      }

      const timestamp = new Date();

      // Create conversation report object (separate from chat_reports)
      const conversationReportObject = {
        questions: questions, // Array of questions
        report: report,
        format: format || "styled",
        filters: filters || {},
        created_at: timestamp,
        metadata: {
          ...metadata,
          report_type: "chat_conversation_report", // Identifies this as a conversation summary report
        },
      };

      // Update session: add conversation report to conversation_reports array (NOT chat_reports)
      await ChatSession.findOneAndUpdate(
        {
          _id: new mongoose.Types.ObjectId(sessionId),
          user_id: new mongoose.Types.ObjectId(userId),
        },
        {
          $push: { conversation_reports: conversationReportObject },
          $set: {
            updated_at: new Date(),
          },
        }
      );

      // Update title if session title is still default
      const currentSession = await this.getSession(sessionId, userId);
      if (currentSession && (currentSession.title === "New Chat" || currentSession.title.startsWith("New Chat"))) {
        const titleText = questions.length > 0 && questions[0] 
          ? (questions[0].length > 80 ? questions[0].substring(0, 77) + "..." : questions[0])
          : "Conversation Report";
        await this.updateTitle(
          sessionId,
          userId,
          `Conversation Report: ${titleText}`
        );
      }

      // Get updated session
      const updatedSession = await this.getSession(sessionId, userId);

      return {
        session_id: sessionId,
        session: updatedSession,
      };
    } catch (err) {
      console.error("Error storing conversation report:", err);
      throw err;
    }
  },

  /**
   * Store exchange (question and answer) in session
   * @param {string} sessionId - Session ID (optional)
   * @param {string} userId - User ID
   * @param {string} question - User question
   * @param {string} answer - Assistant answer
   * @param {Object} metadata - Additional metadata
   * @returns {Object} Session result
   */
  async storeExchange(sessionId, userId, question, answer, metadata = {}) {
    try {
      let session;

      // Extract filters from metadata
      const filters = metadata.filters || null;

      if (!sessionId || sessionId === "") {
        // Create new session
        session = await this.createSession(userId, "New Chat", "Start a new conversation about clinical trials", filters);
        sessionId = session.id;
      } else {
        // Get or create session
        session = await this.getSession(sessionId, userId);
        if (!session) {
          // Session doesn't exist or doesn't belong to user, create new one
          session = await this.createSession(userId, "New Chat", "Start a new conversation about clinical trials", filters);
          sessionId = session.id;
        } else {
          // Update last_filters if filters are provided
          if (filters !== null) {
            await ChatSession.findOneAndUpdate(
              {
                _id: new mongoose.Types.ObjectId(sessionId),
                user_id: new mongoose.Types.ObjectId(userId),
              },
              {
                $set: {
                  last_filters: filters,
                  updated_at: new Date(),
                },
              }
            );
          }
        }
      }

      const timestamp = new Date();

      // Store minimal metadata in messages (without filters to avoid duplication)
      const messageMetadata = {};
      if (metadata) {
        for (const [key, value] of Object.entries(metadata)) {
          if (key !== "filters") {
            messageMetadata[key] = value;
          }
        }
      }
      
      // Ensure provider is stored in metadata if provided
      if (metadata && metadata.provider) {
        messageMetadata.provider = metadata.provider;
      }

      const userMessage = {
        role: "user",
        content: question,
        created_at: timestamp,
        metadata: messageMetadata,
      };

      const assistantMessage = {
        role: "assistant",
        content: answer,
        created_at: new Date(),
        metadata: messageMetadata,
      };

      // Append messages
      await this.appendMessage(sessionId, userId, userMessage);
      await this.appendMessage(sessionId, userId, assistantMessage);

      // Update title with first question if session title still default
      await this.updateTitle(sessionId, userId, question.trim().substring(0, 60));

      // Get updated session
      const updatedSession = await this.getSession(sessionId, userId);

      return {
        session_id: sessionId,
        session: updatedSession,
        last_filters: filters || updatedSession.last_filters,
      };
    } catch (err) {
      console.error("Error storing exchange:", err);
      throw err;
    }
  },

  /**
   * Sanitize session (without messages)
   * @param {Object} session - Session document
   * @returns {Object} Sanitized session
   */
  /**
   * Update custom questions for a session
   * @param {string} sessionId - Session ID
   * @param {string} userId - User ID
   * @param {Array<string>} questions - Custom questions (null to use global default)
   * @returns {Object|null} Updated session or null
   */
  async updateSessionQuestions(sessionId, userId, questions) {
    try {
      const session = await ChatSession.findOneAndUpdate(
        {
          _id: new mongoose.Types.ObjectId(sessionId),
          user_id: new mongoose.Types.ObjectId(userId),
        },
        {
          $set: { 
            custom_questions: questions,
            updated_at: new Date() 
          },
        },
        { new: true }
      ).lean();

      return session ? this.sanitizeSession(session) : null;
    } catch (err) {
      console.error("Error updating session questions:", err);
      return null;
    }
  },


  sanitizeSession(session) {
    if (!session) {
      return null;
    }

    return {
      id: session._id.toString(),
      title: session.title || "New Chat",
      description: session.description || "",
      created_at: session.created_at || session.createdAt,
      updated_at: session.updated_at || session.updatedAt,
      last_filters: session.last_filters || null,
      last_report_filters: session.last_report_filters || null,
      custom_questions: session.custom_questions || null,
      chat_reports: (session.chat_reports || []).map((chatReport) => ({
        question: chatReport.question,
        report: chatReport.report,
        format: chatReport.format,
        filters: chatReport.filters || {},
        created_at: chatReport.created_at || chatReport.createdAt,
        metadata: chatReport.metadata || {},
      })),
      conversation_reports: (session.conversation_reports || []).map((conversationReport) => ({
        questions: conversationReport.questions || [],
        report: conversationReport.report,
        format: conversationReport.format,
        filters: conversationReport.filters || {},
        created_at: conversationReport.created_at || conversationReport.createdAt,
        metadata: conversationReport.metadata || {},
      })),
    };
  },

  /**
   * Sanitize session with messages
   * @param {Object} session - Session document
   * @returns {Object} Sanitized session with messages
   */
  sanitizeSessionWithMessages(session) {
    if (!session) {
      return null;
    }

    const sanitized = {
      _id: session._id.toString(),
      id: session._id.toString(),
      title: session.title || "New Chat",
      description: session.description || "",
      created_at: session.created_at || session.createdAt,
      updated_at: session.updated_at || session.updatedAt,
      last_filters: session.last_filters || null,
      last_report_filters: session.last_report_filters || null,
      custom_questions: session.custom_questions || null,
      messages: (session.messages || []).map((msg) => ({
        role: msg.role,
        content: msg.content,
        created_at: msg.created_at || msg.createdAt,
        metadata: msg.metadata || {},
      })),
      reports: (session.reports || []).map((report) => ({
        condition: report.condition,
        intervention: report.intervention,
        report: report.report,
        created_at: report.created_at || report.createdAt,
        metadata: report.metadata || {},
      })),
      chat_reports: (session.chat_reports || []).map((chatReport) => ({
        question: chatReport.question,
        report: chatReport.report,
        format: chatReport.format,
        filters: chatReport.filters || {},
        created_at: chatReport.created_at || chatReport.createdAt,
        metadata: chatReport.metadata || {},
      })),
      conversation_reports: (session.conversation_reports || []).map((conversationReport) => ({
        questions: conversationReport.questions || [],
        report: conversationReport.report,
        format: conversationReport.format,
        filters: conversationReport.filters || {},
        created_at: conversationReport.created_at || conversationReport.createdAt,
        metadata: conversationReport.metadata || {},
      })),
    };

    return sanitized;
  },
};

module.exports = chatSessionService;


