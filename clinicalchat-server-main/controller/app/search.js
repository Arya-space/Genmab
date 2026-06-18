const createError = require("http-errors");
const searchServices = require("../../services/search.services");
const reportServices = require("../../services/report.services");
const chatSessionServices = require("../../services/chatSession.services");

module.exports = {
  searchStudies: async (req, res, next) => {
    try {
      const { sessionId, ...filters } = req.body;

      // Handle session creation/update for logged-in users
      const activeUser = req.user;
      let sessionInfo = null;

      if (activeUser) {
        try {
          const sessionResult = await chatSessionServices.createOrUpdateSessionWithFilters(
            sessionId,
            activeUser._id.toString(),
            filters
          );
          if (sessionResult) {
            sessionInfo = {
              id: sessionResult.id,
              title: sessionResult.title,
              description: sessionResult.description,
            };
          }
        } catch (err) {
          console.error("Error managing chat session:", err);
          // Don't fail the request if session management fails
        }
      }

      const results = await searchServices.searchStudies(filters);

      res.status(200).json({
        success: true,
        message: "Search completed successfully",
        ...results,
        ...(sessionInfo && { sessionInfo }),
      });
    } catch (err) {
      next(err);
    }
  },

  getStudyByNctId: async (req, res, next) => {
    try {
      const { nctId } = req.params;
      const study = await searchServices.getStudyByNctId(nctId);

      if (!study) {
        throw createError.NotFound("Study not found");
      }

      res.status(200).json({
        success: true,
        message: "Study fetched successfully",
        data: study,
      });
    } catch (err) {
      next(err);
    }
  },

  getStatistics: async (req, res, next) => {
    try {
      const filters = req.body || {};
      const stats = await searchServices.getStatistics(filters);

      res.status(200).json({
        success: true,
        message: "Statistics fetched successfully",
        ...stats,
      });
    } catch (err) {
      next(err);
    }
  },

  generateProtocolReport: async (req, res, next) => {
    // Declare variables outside try block for access in catch block
    const activeUser = req.user;
    let sessionInfo = null;
    let reportId = null;
    
    try {
      const { condition, intervention, sessionId, format = 'styled' } = req.body;

      if (!condition) {
        throw createError.BadRequest("Condition is required");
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

      // Step 1: Create placeholder report immediately (for logged-in users)
      if (activeUser && !clientDisconnected) {
        try {
          const placeholderResult = await chatSessionServices.createPlaceholderReport(
            sessionId,
            activeUser._id.toString(),
            condition,
            intervention || ""
          );
          if (placeholderResult) {
            sessionInfo = {
              id: placeholderResult.session_id,
              title: placeholderResult.session.title,
              description: placeholderResult.session.description,
            };
            reportId = placeholderResult.reportId;
          }
        } catch (err) {
          console.error("Error creating placeholder report:", err);
          // Continue with report generation even if placeholder creation fails
        }
      }

      // Check if client disconnected before generating report
      if (clientDisconnected || req.aborted) {
        console.log("Client disconnected, skipping report generation");
        // Remove placeholder report if it was created (force remove even if already updated)
        if (activeUser && reportId && sessionInfo) {
          try {
            await chatSessionServices.removePlaceholderReport(
              sessionInfo.id,
              activeUser._id.toString(),
              reportId,
              true // Force remove even if isGenerating is false
            );
            console.log("Removed placeholder report after client disconnect");
          } catch (err) {
            console.error("Error removing placeholder report:", err);
          }
        }
        return;
      }

      // Step 2: Generate the actual report
      // Create checkAborted function to pass to report service
      const checkAborted = () => {
        return clientDisconnected || req.aborted || res.closed || res.destroyed;
      };
      
      const result = await reportServices.generateProtocolReport({
        condition,
        intervention: intervention || "",
        format: format || 'styled',
        checkAborted: checkAborted
      });

      // Check if client disconnected after generation - BEFORE saving to database
      if (clientDisconnected || req.aborted) {
        console.log("Client disconnected after report generation, skipping save to database");
        // Remove placeholder report if it was created (force remove even if already updated)
        if (activeUser && reportId && sessionInfo) {
          try {
            await chatSessionServices.removePlaceholderReport(
              sessionInfo.id,
              activeUser._id.toString(),
              reportId,
              true // Force remove even if isGenerating is false
            );
            console.log("Removed placeholder report after client disconnect");
          } catch (err) {
            console.error("Error removing placeholder report:", err);
          }
        }
        return;
      }

      // Step 3: Update the placeholder report with the actual content (for logged-in users)
      // IMPORTANT: Check for disconnection AGAIN before saving to database
      if (activeUser && result.success && reportId && sessionInfo && !clientDisconnected && !req.aborted) {
        try {
          await chatSessionServices.updateProtocolReport(
            sessionInfo.id,
            activeUser._id.toString(),
            reportId,
            result.report,
            result.metadata
          );
        } catch (err) {
          console.error("Error updating protocol report in session:", err);
          // Don't fail the request if update fails - report was generated successfully
        }
      } else if (activeUser && result.success && !reportId && !clientDisconnected && !req.aborted) {
        // Fallback: if placeholder wasn't created, use the old method
        // Check for disconnection before saving
        if (clientDisconnected || req.aborted) {
          console.log("Client disconnected before saving report, skipping save to database");
          return;
        }
        try {
          const sessionResult = await chatSessionServices.storeProtocolReport(
            sessionId,
            activeUser._id.toString(),
            condition,
            intervention || "",
            result.report,
            result.metadata
          );
          if (sessionResult) {
            sessionInfo = {
              id: sessionResult.session_id,
              title: sessionResult.session.title,
              description: sessionResult.session.description,
            };
          }
        } catch (err) {
          console.error("Error storing protocol report in session:", err);
          // Don't fail the request if session management fails
        }
      }

      // Only send response if client is still connected
      if (!clientDisconnected && !req.aborted && !res.closed && !res.destroyed) {
      res.status(200).json({
        success: true,
        message: "Protocol report generated successfully",
        ...result,
        ...(sessionInfo && { sessionInfo }),
      });
      }
    } catch (err) {
      // Check if error is due to client disconnect or abort
      // This includes "Request cancelled by user" from the service
      if (err.message && (err.message.includes('aborted') || err.message.includes('ECONNRESET') || err.message.includes('cancel') || err.message.includes('cancelled'))) {
        console.log("Client disconnected or request cancelled during report generation:", err.message);
        // Remove placeholder report if it was created (force remove even if already updated)
        if (activeUser && reportId && sessionInfo) {
          try {
            await chatSessionServices.removePlaceholderReport(
              sessionInfo.id,
              activeUser._id.toString(),
              reportId,
              true // Force remove even if isGenerating is false
            );
            console.log("Removed placeholder report after client disconnect/cancellation");
          } catch (removeErr) {
            console.error("Error removing placeholder report:", removeErr);
          }
        }
        return;
      }
      // Also check if request was aborted (axios abort signal)
      if (req.aborted || clientDisconnected) {
        console.log("Request aborted, removing placeholder report");
        if (activeUser && reportId && sessionInfo) {
          try {
            await chatSessionServices.removePlaceholderReport(
              sessionInfo.id,
              activeUser._id.toString(),
              reportId,
              true // Force remove
            );
            console.log("Removed placeholder report after abort");
          } catch (removeErr) {
            console.error("Error removing placeholder report:", removeErr);
          }
        }
        return;
      }
      next(err);
    }
  },

  generateChatReport: async (req, res, next) => {
    try {
      const { sessionId, format = 'styled' } = req.body;

      if (!sessionId) {
        throw createError.BadRequest("Session ID is required");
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

      // Get session with messages
      const session = await chatSessionServices.getSession(sessionId, activeUser._id.toString());
      if (!session) {
        throw createError.NotFound("Session not found");
      }

      // Check if session has messages
      if (!session.messages || session.messages.length === 0) {
        throw createError.BadRequest("Session has no messages. Cannot generate report from empty conversation.");
      }

      // Check if client disconnected
      if (clientDisconnected || req.aborted) {
        console.log("Client disconnected, skipping report generation");
        return;
      }

      // Get filters from session
      const filters = session.last_filters || {};

      // Get filtered studies for context
      let studies = [];
      let totalCount = 0;
      try {
        [studies, totalCount] = await searchServices.getFilteredStudiesForChat(
          filters,
          false // Use essential mode for report generation
        );
      } catch (err) {
        console.error("Error getting filtered studies for chat report:", err);
        // Continue without studies if there's an error
        studies = [];
        totalCount = 0;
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

      // Generate the chat report
      const result = await reportServices.generateChatReport({
        messages: session.messages,
        filters: filters,
        studies: studies,
        totalCount: totalCount,
        format: format || 'styled',
        checkAborted: checkAborted
      });

      // Check if client disconnected after generation
      if (clientDisconnected || req.aborted) {
        console.log("Client disconnected after report generation, skipping save to database");
        // Note: Chat reports don't use placeholders, so nothing to remove
        return;
      }

      // Store the report in the session
      // IMPORTANT: Check for disconnection BEFORE saving to database
      if (clientDisconnected || req.aborted) {
        console.log("Client disconnected before saving chat report, skipping save to database");
        return;
      }
      
      if (result.success && !clientDisconnected && !req.aborted) {
        try {
          // Extract questions from session messages for the report
          const questions = session.messages
            .filter(msg => msg.role === 'user')
            .map(msg => {
              // Strip HTML tags from content
              const content = msg.content.replace(/<[^>]*>/g, '').trim();
              return content;
            })
            .filter(q => q.length > 0);
          
          // Store conversation report in conversation_reports array (separate from chat_reports)
          const conversationMetadata = {
            ...result.metadata,
            report_type: "chat_conversation_report", // Identifies this as a conversation summary report
          };
          
          await chatSessionServices.storeConversationReport(
            sessionId,
            activeUser._id.toString(),
            questions, // Array of questions from conversation
            result.report, // The formatted report HTML
            format || 'styled', // Report format
            filters, // Search filters used
            conversationMetadata // Metadata with report_type
          );
        } catch (err) {
          console.error("Error storing chat conversation report in session:", err);
          // Don't fail the request if storing fails - report was generated successfully
        }
      }

      // Only send response if client is still connected
      if (!clientDisconnected && !req.aborted && !res.closed && !res.destroyed) {
      res.status(200).json({
        success: true,
        message: "Chat report generated successfully",
        ...result,
        sessionInfo: {
          id: sessionId,
          title: session.title,
          description: session.description,
        },
      });
      }
    } catch (err) {
      // Check if error is due to client disconnect or abort
      if (err.message && (err.message.includes('aborted') || err.message.includes('ECONNRESET') || err.message.includes('cancel'))) {
        console.log("Client disconnected during chat report generation");
        return;
      }
      // Also check if request was aborted
      if (req.aborted || clientDisconnected) {
        console.log("Request aborted during chat report generation");
        return;
      }
      next(err);
    }
  },

  semanticSearchByText: async (req, res, next) => {
    try {
      const { query, sessionId, ...filters } = req.body;

      // Handle session creation/update for logged-in users
      const activeUser = req.user;
      let sessionInfo = null;

      if (activeUser) {
        try {
          // Create filters object for session (include query as condition)
          const sessionFilters = {
            condition: query,
            useSemanticSearch: true,
            ...filters
          };
          
          const sessionResult = await chatSessionServices.createOrUpdateSessionWithFilters(
            sessionId,
            activeUser._id.toString(),
            sessionFilters
          );
          if (sessionResult) {
            sessionInfo = {
              id: sessionResult.id,
              title: sessionResult.title,
              description: sessionResult.description,
            };
          }
        } catch (err) {
          console.error("Error managing chat session:", err);
          // Don't fail the request if session management fails
        }
      }

      // Perform semantic search
      const results = await searchServices.semanticSearchByText(query, filters);

      res.status(200).json({
        success: true,
        message: "Semantic search completed successfully",
        ...results,
        ...(sessionInfo && { sessionInfo }),
      });
    } catch (err) {
      next(err);
    }
  },
};


