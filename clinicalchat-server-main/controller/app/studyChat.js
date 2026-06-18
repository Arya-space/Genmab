const createError = require("http-errors");
const studyChatServices = require("../../services/studyChat.services");
const reportServices = require("../../services/report.services");
const searchServices = require("../../services/search.services");
const chatSessionServices = require("../../services/chatSession.services");

module.exports = {
  /**
   * Get a specific study chat
   * GET /api/study-chats/:studyId/:chatSessionId
   */
  getStudyChat: async (req, res, next) => {
    try {
      const { studyId } = req.params;
      const { chatSessionId } = req.query; // Get from query instead of params for optional
      const userId = req.user._id.toString();

      // chatSessionId is optional - if not provided, fetch study chat without session
      const studyChat = await studyChatServices.getStudyChat(
        userId,
        studyId,
        chatSessionId && chatSessionId.trim() !== "" ? chatSessionId.trim() : null
      );

      // Return empty messages array if not found (allows starting new conversation)
      if (!studyChat) {
        return res.status(200).json({
          success: true,
          message: "Study chat not found, starting new conversation",
          studyChat: {
            study_id: studyId,
            chat_session_id: chatSessionId && chatSessionId.trim() !== "" ? chatSessionId.trim() : null,
            messages: [],
          },
        });
      }

      res.status(200).json({
        success: true,
        message: "Study chat fetched successfully",
        studyChat: studyChat,
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * List all study chats for the user
   * GET /api/study-chats?chatSessionId=xxx
   */
  listStudyChats: async (req, res, next) => {
    try {
      const { chatSessionId } = req.query;
      const userId = req.user._id.toString();

      const studyChats = await studyChatServices.listStudyChats(
        userId,
        chatSessionId || null
      );

      res.status(200).json({
        success: true,
        message: "Study chats fetched successfully",
        studyChats: studyChats,
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Delete a study chat
   * DELETE /api/study-chats/:studyId/:chatSessionId
   */
  deleteStudyChat: async (req, res, next) => {
    try {
      const { studyId, chatSessionId } = req.params;
      const userId = req.user._id.toString();

      if (!chatSessionId || chatSessionId.trim() === "") {
        throw createError.BadRequest("chatSessionId is required");
      }

      const success = await studyChatServices.deleteStudyChat(
        userId,
        studyId,
        chatSessionId.trim()
      );

      if (!success) {
        throw createError.NotFound("Study chat not found");
      }

      res.status(200).json({
        success: true,
        message: "Study chat deleted successfully",
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Generate a report from study chat conversation
   * POST /api/generate-study-chat-report
   */
  generateStudyChatReport: async (req, res, next) => {
    try {
      const { studyId, chatSessionId, format = 'styled' } = req.body;

      if (!studyId) {
        throw createError.BadRequest("Study ID is required");
      }

      // Track if client disconnected
      let clientDisconnected = false;
      
      // Listen for client disconnect
      req.on('close', () => {
        clientDisconnected = true;
      });
      
      req.on('aborted', () => {
        clientDisconnected = true;
      });

      const activeUser = req.user;
      if (!activeUser) {
        throw createError.Unauthorized("Authentication required");
      }

      // Get study chat with messages
      const studyChat = await studyChatServices.getStudyChat(
        activeUser._id.toString(),
        studyId,
        chatSessionId || null
      );

      if (!studyChat) {
        throw createError.NotFound("Study chat not found");
      }

      // Check if study chat has messages
      if (!studyChat.messages || studyChat.messages.length === 0) {
        throw createError.BadRequest("Study chat has no messages. Cannot generate report from empty conversation.");
      }

      // Check if client disconnected
      if (clientDisconnected || req.aborted) {
        console.log("Client disconnected, skipping report generation");
        return;
      }

      // Get the study document
      const study = await searchServices.getStudyByNctId(studyId);
      if (!study) {
        throw createError.NotFound("Study not found");
      }

      // Check if client disconnected before generating
      if (clientDisconnected || req.aborted) {
        console.log("Client disconnected, skipping report generation");
        return;
      }

      // Create checkAborted function to pass to report service
      const checkAborted = () => {
        return clientDisconnected || req.aborted || res.closed || res.destroyed;
      };

      // Generate the study chat report
      const result = await reportServices.generateStudyChatReport({
        messages: studyChat.messages,
        study: study,
        studyId: studyId,
        format: format || 'styled',
        checkAborted: checkAborted
      });

      // Check if client disconnected after generation - BEFORE saving to database
      if (clientDisconnected || req.aborted) {
        console.log("Client disconnected after report generation, skipping save to database");
        return;
      }

      // Store the report in the chat session (if chatSessionId exists)
      if (result.success && chatSessionId && !clientDisconnected && !req.aborted) {
        try {
          // Extract questions from study chat messages
          const questions = studyChat.messages
            .filter(msg => msg.role === 'user')
            .map(msg => {
              // Strip HTML tags from content
              const content = msg.content.replace(/<[^>]*>/g, '').trim();
              return content;
            })
            .filter(q => q.length > 0);
          
          // Combine questions into a single string for storage
          const questionText = questions.length > 0 
            ? (questions.length === 1 
                ? questions[0] 
                : questions.map((q, idx) => `${idx + 1}. ${q}`).join('\n'))
            : `Study Chat Report for ${studyId}`;
          
          // Use study title as condition, and study ID as intervention for consistency
          const studyTitle = study.protocolSection?.identificationModule?.briefTitle || studyId;
          
          // Store study chat report in chat_reports array
          // This has report_type: "study_chat_report" to distinguish from other report types
          const studyChatMetadata = {
            ...result.metadata,
            report_type: "study_chat_report", // Identifies this as a study chat report
            condition: studyTitle,
            intervention: studyId,
          };
          
          await chatSessionServices.storeChatReport(
            chatSessionId,
            activeUser._id.toString(),
            questionText, // Combined questions from study chat
            result.report, // The formatted report HTML
            format || 'styled', // Report format
            {}, // No filters for study chat (study-specific)
            studyChatMetadata // Metadata with report_type
          );
        } catch (err) {
          console.error("Error storing study chat report in session:", err);
          // Don't fail the request if storing fails - report was generated successfully
        }
      }

      // Only send response if client is still connected
      if (!clientDisconnected && !req.aborted && !res.closed && !res.destroyed) {
      res.status(200).json({
        success: true,
        message: "Study chat report generated successfully",
        ...result,
      });
      }
    } catch (err) {
      // Check if error is due to client disconnect or abort
      if (err.message && (err.message.includes('aborted') || err.message.includes('ECONNRESET') || err.message.includes('cancel'))) {
        console.log("Client disconnected during study chat report generation");
        return;
      }
      // Also check if request was aborted
      if (req.aborted || clientDisconnected) {
        console.log("Request aborted during study chat report generation");
        return;
      }
      next(err);
    }
  },
};

