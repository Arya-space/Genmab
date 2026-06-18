const createError = require("http-errors");
const searchServices = require("../../services/search.services");
const chatServices = require("../../services/chat.services");
const chatSessionServices = require("../../services/chatSession.services");
const studyChatServices = require("../../services/studyChat.services");
const userPreferencesServices = require("../../services/userPreferences.services");
const reportServices = require("../../services/report.services");
const { generateGuestSessionId, extractTitleFromPrompt } = require("../../helper/generater");

/**
 * Extract provider name from model name or return provider as-is
 * @param {string} providerOrModel - Provider name ('openai', 'gemini', 'grok') or model name ('gpt-5.1', 'gemini-3-pro-preview', etc.)
 * @returns {string} Provider name: 'openai', 'gemini', or 'grok'
 */
function getProviderFromProviderOrModel(providerOrModel) {
  if (!providerOrModel) return "openai";
  
  const normalized = providerOrModel.toLowerCase();
  
  // If it's already a provider name, return it
  if (["openai", "gemini", "grok"].includes(normalized)) {
    return normalized;
  }
  
  // If it's a model name, extract provider
  if (normalized.startsWith("gpt-")) {
    return "openai";
  }
  if (normalized.startsWith("gemini-")) {
    return "gemini";
  }
  if (normalized.startsWith("grok-")) {
    return "grok";
  }
  
  // Default fallback
  return "openai";
}

module.exports = {
  chatSingleStudyStream: async (req, res, next) => {
    try {
      const { nctId, question, chatSessionId, provider, model } = req.body;
      const activeUser = req.user;

      if (!nctId || !question) {
        throw createError.BadRequest("Missing nctId or question");
      }

      // Get AI provider/model from request or user preferences
      // If model is provided, use it directly; otherwise use provider or preferences
      let aiProvider = model || provider || "openai";
      if (activeUser && !activeUser.is_guest && !model && !provider) {
        try {
          const preferences = await userPreferencesServices.getPreferences(activeUser._id.toString());
          aiProvider = preferences.ai_model || preferences.ai_provider || "openai";
        } catch (err) {
          console.error("Error getting user preferences for provider:", err);
          // Fall back to default
        }
      }

      // Get the study
      const study = await searchServices.getStudyByNctId(nctId);
      if (!study) {
        throw createError.NotFound("Study not found");
      }

      // Set headers for SSE
      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("X-Accel-Buffering", "no"); // Disable nginx buffering

      // Track if client disconnected
      let clientDisconnected = false;
      let responseSent = false; // Track if final response has been sent
      
      // Listen for client disconnect
      req.on('close', () => {
        clientDisconnected = true;
      });
      
      req.on('aborted', () => {
        clientDisconnected = true;
      });

      // Stream chat response
      try {
        let fullAnswer = "";
        const checkAborted = () => {
          return clientDisconnected || req.aborted || res.closed || res.destroyed;
        };
        
        await chatServices.chatAboutStudyStream(study, question, (chunk) => {
          // Check if client disconnected before processing chunk
          if (checkAborted() || responseSent) {
            return;
          }
          fullAnswer += chunk;
          // Send chunk as SSE (check if connection is still open)
          if (!checkAborted() && !responseSent) {
            try {
              res.write(`data: ${JSON.stringify({ chunk, type: "content" })}\n\n`);
            } catch (writeErr) {
              // Client disconnected during write
              clientDisconnected = true;
              return;
            }
          }
        }, aiProvider, checkAborted);

        // Convert full answer to HTML
        const { marked } = require("marked");
        const answerHtml = marked(fullAnswer);

        // Check if client disconnected before saving
        if (checkAborted()) {
          console.log("Client disconnected, skipping save to database");
          if (!res.closed && !res.destroyed) {
            try {
              res.end();
            } catch (e) {
              // Ignore errors when ending already closed connection
            }
          }
          return;
        }

        // Save to study chat if user is authenticated and client didn't disconnect
        if (activeUser && !activeUser.is_guest && !checkAborted()) {
          try {
            // Update last used provider
            // Extract provider from model name if aiProvider is a model name
            const providerForUpdate = getProviderFromProviderOrModel(aiProvider);
            await userPreferencesServices.updateLastUsedProvider(activeUser._id.toString(), providerForUpdate);
            
            await studyChatServices.storeExchange(
              activeUser._id.toString(),
              nctId,
              chatSessionId || null,
              question,
              answerHtml,
              { provider: aiProvider }
            );
          } catch (err) {
            console.error("Error storing study chat:", err);
            // Continue even if storing fails
          }
        }

        // Send final message only if client is still connected and not already sent
        if (!checkAborted() && !responseSent) {
          responseSent = true; // Mark as sent to prevent duplicates
          console.log(`[chatSingleStudyStream] Sending final 'done' message`);
          res.write(`data: ${JSON.stringify({ type: "done", answer: answerHtml })}\n\n`);
          res.end();
        } else if (responseSent) {
          console.warn(`[chatSingleStudyStream] BLOCKED duplicate 'done' message (already sent)`);
        }
      } catch (err) {
        // Check if error is due to cancellation
        if (err.message && err.message.includes("cancelled")) {
          console.log("Request cancelled by user, skipping save to database");
          if (!res.closed && !res.destroyed) {
            try {
              res.end();
            } catch (e) {
              // Ignore errors when ending already closed connection
            }
          }
          return;
        }
        
        if (!clientDisconnected && !res.closed && !res.destroyed && !responseSent) {
          responseSent = true; // Mark as sent to prevent duplicates
          console.log(`[chatSingleStudyStream] Sending error message`);
          res.write(`data: ${JSON.stringify({ type: "error", error: err.message })}\n\n`);
          res.end();
        } else if (responseSent) {
          console.warn(`[chatSingleStudyStream] BLOCKED duplicate error message (already sent)`);
        }
      }
    } catch (err) {
      next(err);
    }
  },

  chatAllStudiesStream: async (req, res, next) => {
    try {
      const { filters = {}, question, advancedMode = false, sessionId, provider, model } = req.body;

      if (!question) {
        throw createError.BadRequest("Missing question");
      }

      const activeUser = req.user;

      // Get AI provider/model from request or user preferences
      // If model is provided, use it directly; otherwise use provider or preferences
      let aiProvider = model || provider || "openai";
      if (activeUser && !activeUser.is_guest && !model && !provider) {
        try {
          const preferences = await userPreferencesServices.getPreferences(activeUser._id.toString());
          aiProvider = preferences.ai_model || preferences.ai_provider || "openai";
        } catch (err) {
          console.error("Error getting user preferences for provider:", err);
          // Fall back to default
        }
      }
      let currentSessionId = sessionId;
      let sessionInfo = null;

      // Track if client disconnected and response sent
      let clientDisconnected = false;
      let responseSent = false; // Track if final response has been sent
      
      // Listen for client disconnect
      req.on('close', () => {
        clientDisconnected = true;
      });
      
      req.on('aborted', () => {
        clientDisconnected = true;
      });

      // Check if client disconnected before processing
      if (clientDisconnected || req.aborted) {
        console.log("Client disconnected before processing, skipping question storage");
        return;
      }

      // Get filtered studies
      const [studies, totalCount] = await searchServices.getFilteredStudiesForChat(
        filters,
        advancedMode
      );

      // Check if client disconnected after getting studies
      if (clientDisconnected || req.aborted) {
        console.log("Client disconnected after getting studies, skipping question storage");
        return;
      }

      if (!studies || studies.length === 0) {
        const errorMessage = "No studies found matching the filters.";
        
        // Store question and answer only if client is still connected
        if (activeUser && !clientDisconnected && !req.aborted) {
          try {
            const metadata = {
              filters: filters,
              advancedMode: advancedMode,
            };

            // Store question first - this creates or updates session
            const questionResult = await chatSessionServices.storeQuestion(
              currentSessionId,
              activeUser._id.toString(),
              question,
              { ...metadata, provider: aiProvider }
            );
            
            // Update last used provider
            // Extract provider from model name if aiProvider is a model name
            const providerForUpdate = getProviderFromProviderOrModel(aiProvider);
            await userPreferencesServices.updateLastUsedProvider(activeUser._id.toString(), providerForUpdate);

            if (questionResult) {
              currentSessionId = questionResult._id;
              sessionInfo = {
                sessionId: questionResult._id,
                title: questionResult.title,
                description: questionResult.description,
              };
            }

            // Store error answer
            if (currentSessionId) {
              const answerResult = await chatSessionServices.storeAnswer(
                currentSessionId,
                activeUser._id.toString(),
                errorMessage,
                metadata
              );
              if (answerResult) {
                sessionInfo = {
                  sessionId: answerResult._id,
                  title: answerResult.title,
                  description: answerResult.description,
                };
              }
            }
          } catch (err) {
            console.error("Error storing question/answer in session:", err);
          }
        } else if (!activeUser && !currentSessionId) {
          sessionInfo = {
            sessionId: generateGuestSessionId(),
            title: extractTitleFromPrompt(question),
            description: question,
          };
        } else if (!activeUser && currentSessionId) {
          sessionInfo = {
            sessionId: currentSessionId,
            title: sessionInfo?.title || extractTitleFromPrompt(question),
            description: sessionInfo?.description || question,
          };
        }

        // Set headers for SSE
        res.setHeader("Content-Type", "text/event-stream");
        res.setHeader("Cache-Control", "no-cache");
        res.setHeader("Connection", "keep-alive");
        res.setHeader("X-Accel-Buffering", "no");

        // Only send response if client is still connected
        if (!clientDisconnected && !req.aborted && !res.closed && !res.destroyed) {
          res.write(`data: ${JSON.stringify({ type: "error", error: errorMessage, info: "No studies to analyze", sessionInfo })}\n\n`);
          res.end();
        }
        return;
      }

      // Set headers for SSE
      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("X-Accel-Buffering", "no");

      // Stream chat response
      try {
        let fullAnswer = "";
        const checkAborted = () => {
          return clientDisconnected || req.aborted || res.closed || res.destroyed;
        };
        
        const result = await chatServices.chatAboutFilteredStudiesStream(
          studies,
          totalCount,
          question,
          advancedMode,
          (chunk) => {
            // Check if client disconnected before processing chunk
            if (checkAborted()) {
              return;
            }
            fullAnswer += chunk;
            // Send chunk as SSE (check if connection is still open)
            if (!checkAborted()) {
              try {
                res.write(`data: ${JSON.stringify({ chunk, type: "content" })}\n\n`);
              } catch (writeErr) {
                // Client disconnected during write
                clientDisconnected = true;
                return;
              }
            }
          },
          aiProvider,
          checkAborted
        );

        // Convert full answer to HTML
        const { marked } = require("marked");
        const answerHtml = marked(result.answer);

        // Check if client disconnected before saving
        if (checkAborted()) {
          console.log("Client disconnected, skipping save to database");
          if (!res.closed && !res.destroyed) {
            try {
              res.end();
            } catch (e) {
              // Ignore errors when ending already closed connection
            }
          }
          return;
        }

        // Store question and answer only if client is still connected and stream completed successfully
        if (activeUser && answerHtml && !checkAborted()) {
          try {
            const metadata = {
              filters: filters,
              advancedMode: advancedMode,
            };

            // Store question first - this creates or updates session
            const questionResult = await chatSessionServices.storeQuestion(
              currentSessionId,
              activeUser._id.toString(),
              question,
              { ...metadata, provider: aiProvider }
            );
            
            // Update last used provider
            // Extract provider from model name if aiProvider is a model name
            const providerForUpdate = getProviderFromProviderOrModel(aiProvider);
            await userPreferencesServices.updateLastUsedProvider(activeUser._id.toString(), providerForUpdate);

            if (questionResult) {
              currentSessionId = questionResult._id;
              sessionInfo = {
                sessionId: questionResult._id,
                title: questionResult.title,
                description: questionResult.description,
              };
            }

            // Store answer only if question was stored successfully
            if (currentSessionId && !checkAborted()) {
              const answerResult = await chatSessionServices.storeAnswer(
                currentSessionId,
                activeUser._id.toString(),
                answerHtml,
                { ...metadata, provider: aiProvider }
              );
              
              if (answerResult) {
                sessionInfo = {
                  sessionId: answerResult._id,
                  title: answerResult.title,
                  description: answerResult.description,
                };
              }
            }
          } catch (err) {
            console.error("Error storing question/answer in session:", err);
            // Still include session info if available
            if (sessionInfo) {
              sessionInfo = {
                sessionId: sessionInfo.sessionId,
                title: sessionInfo.title,
                description: sessionInfo.description,
              };
            }
          }
        } else if (!activeUser && !currentSessionId && !checkAborted()) {
          sessionInfo = {
            sessionId: generateGuestSessionId(),
            title: extractTitleFromPrompt(question),
            description: question,
          };
        } else if (!activeUser && currentSessionId && !checkAborted()) {
          sessionInfo = {
            sessionId: currentSessionId,
            title: sessionInfo?.title || extractTitleFromPrompt(question),
            description: sessionInfo?.description || question,
          };
        }

        // Send final message only if client is still connected and not already sent
        if (!checkAborted() && !responseSent) {
          responseSent = true; // Mark as sent to prevent duplicates
          console.log(`[chatAllStudiesStream] Sending final 'done' message`);
          res.write(`data: ${JSON.stringify({ type: "done", answer: answerHtml, info: result.info, sessionInfo })}\n\n`);
          res.end();
        } else if (responseSent) {
          console.warn(`[chatAllStudiesStream] BLOCKED duplicate 'done' message (already sent)`);
        }
      } catch (err) {
        // Check if error is due to cancellation
        if (err.message && err.message.includes("cancelled")) {
          console.log("Request cancelled by user, skipping save to database");
          if (!res.closed && !res.destroyed) {
            try {
              res.end();
            } catch (e) {
              // Ignore errors when ending already closed connection
            }
          }
          return;
        }
        
        if (!clientDisconnected && !res.closed && !res.destroyed && !responseSent) {
          responseSent = true; // Mark as sent to prevent duplicates
          console.log(`[chatAllStudiesStream] Sending error message`);
          res.write(`data: ${JSON.stringify({ type: "error", error: err.message })}\n\n`);
          res.end();
        } else if (responseSent) {
          console.warn(`[chatAllStudiesStream] BLOCKED duplicate error message (already sent)`);
        }
      }
    } catch (err) {
      next(err);
    }
  },

  chatSingleStudy: async (req, res, next) => {
    try {
      const { nctId, question, chatSessionId, provider, model } = req.body;
      const activeUser = req.user;

      if (!nctId || !question) {
        throw createError.BadRequest("Missing nctId or question");
      }

      // Get AI provider/model from request or user preferences
      // If model is provided, use it directly; otherwise use provider or preferences
      let aiProvider = model || provider || "openai";
      if (activeUser && !activeUser.is_guest && !model && !provider) {
        try {
          const preferences = await userPreferencesServices.getPreferences(activeUser._id.toString());
          aiProvider = preferences.ai_model || preferences.ai_provider || "openai";
        } catch (err) {
          console.error("Error getting user preferences for provider:", err);
          // Fall back to default
        }
      }

      // Get the study
      const study = await searchServices.getStudyByNctId(nctId);
      if (!study) {
        throw createError.NotFound("Study not found");
      }

      // Get chat response
      const result = await chatServices.chatAboutStudy(study, question, aiProvider);

      if (result.error) {
        throw createError.BadRequest(result.error);
      }

      // Save to study chat if user is authenticated
      if (activeUser && !activeUser.is_guest) {
        try {
          // Update last used provider
          // Extract provider from model name if aiProvider is a model name
          const providerForUpdate = getProviderFromProviderOrModel(aiProvider);
          await userPreferencesServices.updateLastUsedProvider(activeUser._id.toString(), providerForUpdate);
          
          const answerHtml = result.answer || "";
          await studyChatServices.storeExchange(
            activeUser._id.toString(),
            nctId,
            chatSessionId || null,
            question,
            answerHtml,
            { provider: aiProvider }
          );
        } catch (err) {
          console.error("Error storing study chat:", err);
          // Continue even if storing fails
        }
      }

      res.status(200).json({
        success: true,
        message: "Chat response generated successfully",
        ...result,
      });
    } catch (err) {
      next(err);
    }
  },

  chatAllStudies: async (req, res, next) => {
    try {
      const { filters = {}, question, advancedMode = false, sessionId, provider, model } = req.body;

      if (!question) {
        throw createError.BadRequest("Missing question");
      }

      const activeUser = req.user;

      // Get AI provider/model from request or user preferences
      // If model is provided, use it directly; otherwise use provider or preferences
      let aiProvider = model || provider || "openai";
      if (activeUser && !activeUser.is_guest && !model && !provider) {
        try {
          const preferences = await userPreferencesServices.getPreferences(activeUser._id.toString());
          aiProvider = preferences.ai_model || preferences.ai_provider || "openai";
        } catch (err) {
          console.error("Error getting user preferences for provider:", err);
          // Fall back to default
        }
      }
      let currentSessionId = sessionId;
      let sessionInfo = null;

      // Get filtered studies
      const [studies, totalCount] = await searchServices.getFilteredStudiesForChat(
        filters,
        advancedMode
      );

      if (!studies || studies.length === 0) {

        if (activeUser && currentSessionId) {
          try {
            const metadata = {
              filters: filters,
              advancedMode: advancedMode,
            };
  
            // Update with answer
            const answerResult = await chatSessionServices.storeAnswer(
              currentSessionId,
              activeUser._id.toString(),
              "No studies found matching the filters.",
              metadata
            );
  
            if (answerResult) {
              sessionInfo = {
                sessionId: answerResult._id,
                title: answerResult.title,
                description: answerResult.description,
              };
            }
          } catch (err) {
            console.error("Error storing answer in session:", err);
            // Don't fail the request if session storage fails
            // Still include session info from question storage
            if (sessionInfo) {
              sessionInfo = {
                sessionId: sessionInfo.sessionId,
                title: sessionInfo.title,
                description: sessionInfo.description,
              }
            }
          }
        } else if(!activeUser && !currentSessionId) {
          sessionInfo = {
            sessionId: generateGuestSessionId(),
            title: extractTitleFromPrompt(question),
            description: question,
          };
        } else if(!activeUser && currentSessionId) {
          // Include session info even if answer storage failed
          sessionInfo = {
            sessionId: currentSessionId,
            title: sessionInfo?.title || extractTitleFromPrompt(question),
            description: sessionInfo?.description || question,
          };
        }

        // If user is authenticated, still return session info even if no studies
        return res.status(200).json({
          success: true,
          answer: "No studies found matching the filters.",
          info: "No studies to analyze",
          ...(sessionInfo && { sessionInfo }),
        });
      }

      // Get chat response
      const result = await chatServices.chatAboutFilteredStudies(
        studies,
        totalCount,
        question,
        advancedMode,
        aiProvider
      );

      if (result.error) {
        throw createError.BadRequest(result.error);
      }

      // Update session with answer if user is authenticated
      if (activeUser && result.answer && currentSessionId) {
        try {
          const metadata = {
            filters: filters,
            advancedMode: advancedMode,
          };

          // Update with answer
          const answerResult = await chatSessionServices.storeAnswer(
            currentSessionId,
            activeUser._id.toString(),
            result.answer,
            metadata
          );

          if (answerResult) {
            sessionInfo = {
              sessionId: answerResult._id,
              title: answerResult.title,
              description: answerResult.description,
            };
          }
        } catch (err) {
          console.error("Error storing answer in session:", err);
          // Don't fail the request if session storage fails
          // Still include session info from question storage
          if (sessionInfo) {
            sessionInfo = {
              sessionId: sessionInfo.sessionId,
              title: sessionInfo.title,
              description: sessionInfo.description,
            }
          }
        }
      } else if (!activeUser && !currentSessionId) {
        // Include session info even if answer storage failed
        sessionInfo = {
          sessionId: generateGuestSessionId(),
          title: extractTitleFromPrompt(question),
          description: question,
        };
      } else if(!activeUser && currentSessionId) {
        // Include session info even if answer storage failed
        sessionInfo = {
          sessionId: currentSessionId,
          title: sessionInfo?.title || extractTitleFromPrompt(question),
          description: sessionInfo?.description || question,
        };
      }

      res.status(200).json({
        success: true,
        message: "Chat response generated successfully",
        ...result,
        ...(sessionInfo && { sessionInfo }),
      });
    } catch (err) {
      next(err);
    }
  },

  chatReport: async (req, res, next) => {
    // Declare variables outside try block for access in catch block
    const activeUser = req.user;
    let sessionInfo = null;
    
    try {
      const { filters = {}, question, advancedMode = false, provider, model, format, sessionId } = req.body;

      if (!question) {
        throw createError.BadRequest("Missing question");
      }

      let currentSessionId = sessionId;
      
      // Track if client disconnected
      let clientDisconnected = false;
      
      // Listen for client disconnect
      req.on('close', () => {
        clientDisconnected = true;
      });
      
      req.on('aborted', () => {
        clientDisconnected = true;
      });

      // Get report format from request, user preferences, or default
      let reportFormat = format || "styled";
      if (!format && activeUser && !activeUser.is_guest) {
        try {
          const settings = await userPreferencesServices.getSettings(activeUser._id.toString());
          reportFormat = settings.report_format || "styled";
        } catch (err) {
          console.error("Error getting user settings for report format:", err);
          // Fall back to default
        }
      }

      // Get AI provider/model from request or user preferences
      let aiProvider = model || provider || "openai";
      if (activeUser && !activeUser.is_guest && !model && !provider) {
        try {
          const preferences = await userPreferencesServices.getPreferences(activeUser._id.toString());
          aiProvider = preferences.ai_model || preferences.ai_provider || "openai";
        } catch (err) {
          console.error("Error getting user preferences for provider:", err);
          // Fall back to default
        }
      }

      // Create or get session for chat-report (without storing question in messages)
      // Chat-reports are stored separately in chat_reports array, not in messages
      if (activeUser && !activeUser.is_guest) {
        try {
          // Check if sessionId is valid
          const isValidSessionId = currentSessionId && currentSessionId.trim() !== "" && currentSessionId.length === 24;
          
          let session;
          if (!isValidSessionId) {
            // Create new session without storing question in messages
            const title = question.length > 80 ? question.substring(0, 77) + "..." : question;
            session = await chatSessionServices.createSession(
              activeUser._id.toString(),
              `Chat Report: ${title}`,
              question,
              filters
            );
            currentSessionId = session.id;
          } else {
            // Get existing session
            try {
              session = await chatSessionServices.getSession(currentSessionId, activeUser._id.toString());
              if (!session) {
                // Session doesn't exist, create new one
                const title = question.length > 80 ? question.substring(0, 77) + "..." : question;
                session = await chatSessionServices.createSession(
                  activeUser._id.toString(),
                  `Chat Report: ${title}`,
                  question,
                  filters
                );
                currentSessionId = session.id;
              }
            } catch (err) {
              // Invalid session ID, create new one
              console.warn("Error getting session, creating new one:", err.message);
              const title = question.length > 80 ? question.substring(0, 77) + "..." : question;
              session = await chatSessionServices.createSession(
                activeUser._id.toString(),
                `Chat Report: ${title}`,
                question,
                filters
              );
              currentSessionId = session.id;
            }
          }
          
          // Update last used provider
          const providerForUpdate = getProviderFromProviderOrModel(aiProvider);
          await userPreferencesServices.updateLastUsedProvider(activeUser._id.toString(), providerForUpdate);

          if (session) {
            sessionInfo = {
              sessionId: session.id,
              title: session.title,
              description: session.description,
            };
          }
        } catch (err) {
          console.error("Error creating/getting session for chat report:", err);
          // Continue even if session creation fails
        }
      }

      // Check if client disconnected
      if (clientDisconnected || req.aborted) {
        console.log("Client disconnected, skipping chat report generation");
        return;
      }

      // Get filtered studies
      const [studies, totalCount] = await searchServices.getFilteredStudiesForChat(
        filters,
        advancedMode
      );

      if (!studies || studies.length === 0) {
        throw createError.BadRequest("No studies found matching the filters.");
      }

      // Check if client disconnected
      if (clientDisconnected || req.aborted) {
        console.log("Client disconnected, skipping chat report generation");
        return;
      }

      // Create checkAborted function
      const checkAborted = () => {
        return clientDisconnected || req.aborted || res.closed || res.destroyed;
      };

      // Generate chat response (non-streaming)
      const chatResult = await chatServices.chatAboutFilteredStudies(
        studies,
        totalCount,
        question,
        advancedMode,
        aiProvider
      );

      if (chatResult.error) {
        throw createError.BadRequest(chatResult.error);
      }

      // Check if client disconnected after generation
      if (clientDisconnected || req.aborted) {
        console.log("Client disconnected after chat generation, skipping save to database");
        return;
      }

      // Get the answer and ensure it's a clean string
      let chatAnswer = "";
      
      if (chatResult && chatResult.answer) {
        // Ensure answer is a string
        if (typeof chatResult.answer !== "string") {
          console.error("Chat answer is not a string, type:", typeof chatResult.answer, "value:", chatResult.answer);
          throw createError.InternalServerError("Invalid response format from chat service. Please try again.");
        }
        
        // Answer is a string - strip HTML tags and decode HTML entities to get plain text
        chatAnswer = chatResult.answer
          .replace(/<[^>]*>/g, "") // Remove HTML tags
          .replace(/&nbsp;/g, " ") // Replace &nbsp; with space
          .replace(/&amp;/g, "&") // Replace &amp; with &
          .replace(/&lt;/g, "<") // Replace &lt; with <
          .replace(/&gt;/g, ">") // Replace &gt; with >
          .replace(/&quot;/g, '"') // Replace &quot; with "
          .replace(/&#39;/g, "'") // Replace &#39; with '
          .replace(/\[object Object\]/g, "") // Remove any [object Object] strings
          .trim();
      } else {
        throw createError.InternalServerError("No answer received from chat service. Please try again.");
      }

      // Ensure chatAnswer is a valid non-empty string
      if (!chatAnswer || typeof chatAnswer !== "string" || chatAnswer.trim() === "") {
        throw createError.InternalServerError("Chat answer is empty. Please try again with a different question.");
      }

      // Prepare metadata for report formatting
      const condition = filters?.condition || "Multiple Conditions";
      const intervention = filters?.intervention || null;

      const metadata = {
        messages_count: 1, // Single question-answer pair
        question: question, // Store question for chat-report display
        condition: condition,
        intervention: intervention,
        studies_analyzed: studies.length,
        total_matching: totalCount,
        advanced_mode: advancedMode,
        ai_model: aiProvider,
      };

      // Format the chat response as a report
      const formattedReport = reportServices.formatReport(
        chatAnswer,
        reportFormat,
        metadata,
        "chat"
      );

      // Check if client disconnected before saving
      if (clientDisconnected || req.aborted) {
        console.log("Client disconnected before save, skipping save to database");
        return;
      }

      // Store chat report in session if user is authenticated
      // Chat reports are stored in chat_reports array (separate from messages and protocol reports)
      if (activeUser && !activeUser.is_guest && currentSessionId && !clientDisconnected && !req.aborted) {
        try {
          // Store chat report in chat_reports array (not in messages or reports)
          const sessionResult = await chatSessionServices.storeChatReport(
            currentSessionId,
            activeUser._id.toString(),
            question,
            formattedReport,
            reportFormat, // Pass format
            filters,
            metadata
          );
          
          if (sessionResult) {
            sessionInfo = {
              sessionId: sessionResult.session_id,
              title: sessionResult.session.title,
              description: sessionResult.session.description,
            };
          }
        } catch (err) {
          console.error("Error storing chat report in session:", err);
          // Don't fail the request if storing fails
          // Still include session info from question storage
          if (sessionInfo) {
            sessionInfo = {
              sessionId: sessionInfo.sessionId,
              title: sessionInfo.title,
              description: sessionInfo.description,
            };
          }
        }
      } else if (!activeUser && !currentSessionId && !clientDisconnected && !req.aborted) {
        // Guest user - create session info
        sessionInfo = {
          sessionId: generateGuestSessionId(),
          title: extractTitleFromPrompt(question),
          description: question,
        };
      } else if (!activeUser && currentSessionId && !clientDisconnected && !req.aborted) {
        // Guest user with session
        sessionInfo = {
          sessionId: currentSessionId,
          title: sessionInfo?.title || extractTitleFromPrompt(question),
          description: sessionInfo?.description || question,
        };
      }

      // Only send response if client is still connected
      if (!clientDisconnected && !req.aborted && !res.closed && !res.destroyed) {
        res.status(200).json({
          success: true,
          message: "Chat report generated successfully",
          report: formattedReport,
          format: reportFormat,
          metadata: {
            question: question,
            condition: condition,
            intervention: intervention,
            studies_analyzed: studies.length,
            total_matching: totalCount,
            advanced_mode: advancedMode,
          },
          ...(sessionInfo && { sessionInfo: {
            id: sessionInfo.sessionId,
            title: sessionInfo.title,
            description: sessionInfo.description,
          } }),
        });
      }
    } catch (err) {
      // Only send error response if client is still connected
      if (!res.headersSent) {
        next(err);
      }
    }
  },

};


