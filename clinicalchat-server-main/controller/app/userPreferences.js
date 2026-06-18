const createError = require("http-errors");
const userPreferencesServices = require("../../services/userPreferences.services");
const chatSessionServices = require("../../services/chatSession.services");
const userServices = require("../../services/user.services");
const emailService = require("../../services/email.service");
const User = require("../../model/user.model");

// Default questions for guest users
const DEFAULT_GUEST_QUESTIONS = [
  "What are the most common interventions?",
  "How many studies are in Phase 3?",
  "Which sponsors are funding these trials?",
  "What are the primary outcomes?",
  "Summarize the recruiting studies",
];

// Default study chat questions for guest users
const DEFAULT_GUEST_STUDY_CHAT_QUESTIONS = [
  "What is the primary objective of this study?",
  "What are the inclusion and exclusion criteria?",
  "What is the study design and methodology?",
  "What are the primary and secondary endpoints?",
  "What are the potential risks and benefits?",
];

module.exports = {
  getUserDetails: async (req, res, next) => {
    try {
      const userId = req.user._id.toString();
      
      // Get user data
      const user = await userServices.findUserById(userId);
      if (!user) {
        throw createError.NotFound("User not found");
      }

      // Sanitize user data
      const userData = userServices.sanitizeUser(user);

      // Get user preferences and settings
      const preferences = await userPreferencesServices.getPreferences(userId);
      const settings = await userPreferencesServices.getSettings(userId);

      res.status(200).json({
        success: true,
        message: "User details fetched successfully",
        data: userData,
        preferences: {
          default_chat_questions: preferences.default_chat_questions,
          default_study_chat_questions: preferences.default_study_chat_questions,
          theme: settings.theme,
          visible_models: settings.visible_models,
          report_format: settings.report_format,
        },
      });
    } catch (err) {
      next(err);
    }
  },

  getPreferences: async (req, res, next) => {
    try {
      const userId = req.user._id.toString();
      const preferences = await userPreferencesServices.getPreferences(userId);

      res.status(200).json({
        success: true,
        message: "Preferences fetched successfully",
        preferences: preferences,
      });
    } catch (err) {
      next(err);
    }
  },

  updatePreferences: async (req, res, next) => {
    try {
      const userId = req.user._id.toString();
      const { default_chat_questions, default_study_chat_questions, ai_provider, ai_model } = req.body;

      const updates = {};
      
      if (default_chat_questions !== undefined) {
        if (!Array.isArray(default_chat_questions)) {
          throw createError.BadRequest("default_chat_questions must be an array");
        }
        updates.default_chat_questions = default_chat_questions;
      }

      if (default_study_chat_questions !== undefined) {
        if (!Array.isArray(default_study_chat_questions)) {
          throw createError.BadRequest("default_study_chat_questions must be an array");
        }
        updates.default_study_chat_questions = default_study_chat_questions;
      }

      if (ai_provider !== undefined) {
        if (!["openai", "gemini", "grok"].includes(ai_provider)) {
          throw createError.BadRequest("ai_provider must be one of: openai, gemini, grok");
        }
        updates.ai_provider = ai_provider;
      }

      if (ai_model !== undefined) {
        // Validate model name format
        const validModels = [
          "gpt-5.1", "gpt-5", "gpt-5-mini", "gpt-5-nano", "gpt-4.1-mini", "gpt-4.1-nano", "gpt-4o-mini",
          "gemini-3-pro-preview", "gemini-2.5-pro", "gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash", "gemini-2.0-flash-lite"
        ];
        if (!validModels.includes(ai_model)) {
          throw createError.BadRequest(`ai_model must be one of: ${validModels.join(", ")}`);
        }
        updates.ai_model = ai_model;
        // Also update ai_provider based on model if not explicitly set
        if (ai_provider === undefined) {
          if (ai_model.startsWith("gpt-")) {
            updates.ai_provider = "openai";
          } else if (ai_model.startsWith("gemini-")) {
            updates.ai_provider = "gemini";
          } else if (ai_model.startsWith("grok-")) {
            updates.ai_provider = "grok";
          }
        }
      }

      if (Object.keys(updates).length === 0) {
        throw createError.BadRequest("No valid fields to update");
      }

      const preferences = await userPreferencesServices.updatePreferences(
        userId,
        updates
      );

      res.status(200).json({
        success: true,
        message: "Preferences updated successfully",
        preferences: preferences,
      });
    } catch (err) {
      next(err);
    }
  },

  getChatQuestions: async (req, res, next) => {
    try {
      const { sessionId } = req.query;
      const user = req.user; // May be null for guest users

      // If user is not logged in, return default guest questions
      if (!user || user.is_guest) {
        return res.status(200).json({
          success: true,
          message: "Questions fetched successfully",
          questions: DEFAULT_GUEST_QUESTIONS,
        });
      }

      const userId = user._id.toString();

      // If sessionId is provided, try to get session's custom questions
      if (sessionId && sessionId.trim() !== "") {
        const session = await chatSessionServices.getSession(sessionId.trim(), userId);
        
        if (session && session.custom_questions && session.custom_questions.length > 0) {
          return res.status(200).json({
            success: true,
            message: "Questions fetched successfully",
            questions: session.custom_questions,
            source: "session",
          });
        }
      }

      // Otherwise, return user's global preferences
      // getPreferences already ensures defaults are returned if empty
      const preferences = await userPreferencesServices.getPreferences(userId);
      const questions = preferences.default_chat_questions && preferences.default_chat_questions.length > 0
        ? preferences.default_chat_questions
        : DEFAULT_GUEST_QUESTIONS;

      return res.status(200).json({
        success: true,
        message: "Questions fetched successfully",
        questions: questions,
        source: "preferences",
      });
    } catch (err) {
      next(err);
    }
  },

  updateChatQuestions: async (req, res, next) => {
    try {
      const { sessionId, questions, saveAsDefault } = req.body;
      const user = req.user;

      // Require authentication
      if (!user || user.is_guest) {
        throw createError.Unauthorized("Authentication required to update chat questions");
      }

      const userId = user._id.toString();

      // Validate sessionId
      if (!sessionId || sessionId.trim() === "") {
        throw createError.BadRequest("sessionId is required");
      }

      // Validate questions array
      if (!Array.isArray(questions) || questions.length === 0) {
        throw createError.BadRequest("questions must be a non-empty array");
      }

      // Update session's custom questions
      const session = await chatSessionServices.updateSessionQuestions(
        sessionId.trim(),
        userId,
        questions
      );

      if (!session) {
        throw createError.NotFound("Chat session not found or does not belong to user");
      }

      const response = {
        success: true,
        message: "Chat questions updated successfully",
        session: {
          id: session.id,
          title: session.title,
          custom_questions: session.custom_questions,
        },
      };

      // If saveAsDefault is true, also update user's global preferences
      if (saveAsDefault === true) {
        const preferences = await userPreferencesServices.updateDefaultQuestions(
          userId,
          questions
        );
        response.preferences = preferences;
        response.message = "Chat questions updated successfully and saved as default";
      }

      res.status(200).json(response);
    } catch (err) {
      next(err);
    }
  },

  getStudyChatQuestions: async (req, res, next) => {
    try {
      const { studyId, chatSessionId } = req.query;
      const user = req.user; // May be null for guest users

      // If user is not logged in, return default guest questions
      if (!user || user.is_guest) {
        return res.status(200).json({
          success: true,
          message: "Study chat questions fetched successfully",
          questions: DEFAULT_GUEST_STUDY_CHAT_QUESTIONS,
        });
      }

      const userId = user._id.toString();

      // If studyId and chatSessionId are provided, try to get study chat's custom questions
      if (studyId && chatSessionId && studyId.trim() !== "" && chatSessionId.trim() !== "") {
        const studyChatServices = require("../../services/studyChat.services");
        const studyChat = await studyChatServices.getStudyChat(
          userId,
          studyId.trim(),
          chatSessionId.trim()
        );

        if (studyChat && studyChat.custom_questions && studyChat.custom_questions.length > 0) {
          return res.status(200).json({
            success: true,
            message: "Study chat questions fetched successfully",
            questions: studyChat.custom_questions,
            source: "session",
          });
        }
      }

      // Otherwise, return user's global preferences for study chat
      const preferences = await userPreferencesServices.getPreferences(userId);
      // getPreferences already ensures defaults are returned if empty, so we can use it directly
      const questions = preferences.default_study_chat_questions && preferences.default_study_chat_questions.length > 0
        ? preferences.default_study_chat_questions
        : DEFAULT_GUEST_STUDY_CHAT_QUESTIONS;

      return res.status(200).json({
        success: true,
        message: "Study chat questions fetched successfully",
        questions: questions,
        source: "preferences",
      });
    } catch (err) {
      next(err);
    }
  },

  updateStudyChatQuestions: async (req, res, next) => {
    try {
      const { questions, saveAsDefault, studyId, chatSessionId } = req.body;
      const user = req.user;

      // Require authentication
      if (!user || user.is_guest) {
        throw createError.Unauthorized("Authentication required to update study chat questions");
      }

      const userId = user._id.toString();

      // Validate questions array
      if (!Array.isArray(questions) || questions.length === 0) {
        throw createError.BadRequest("questions must be a non-empty array");
      }

      const response = {
        success: true,
        message: "Study chat questions updated successfully",
      };

      // Check if we should save to session-specific study chat
      const hasSessionId = studyId && chatSessionId && studyId.trim() !== "" && chatSessionId.trim() !== "";

      if (hasSessionId) {
        // Save to session-specific study chat
        const studyChatServices = require("../../services/studyChat.services");
        const studyChat = await studyChatServices.updateQuestions(
          userId,
          studyId.trim(),
          chatSessionId.trim(),
          questions
        );

        if (studyChat) {
          response.studyChat = studyChat;
          response.message = "Study chat questions updated successfully for this session";
        }

        // If saveAsDefault is also true, update user's global preferences
        if (saveAsDefault === true) {
          const preferences = await userPreferencesServices.updateDefaultStudyChatQuestions(
            userId,
            questions
          );
          response.preferences = preferences;
          response.message = "Study chat questions updated successfully for this session and saved as default";
        }
      } else if (saveAsDefault === true) {
        // If no sessionId but saveAsDefault is true, update user's global preferences
        const preferences = await userPreferencesServices.updateDefaultStudyChatQuestions(
          userId,
          questions
        );
        response.preferences = preferences;
        response.message = "Study chat questions updated successfully and saved as default";
      } else {
        // If no sessionId and saveAsDefault is false, show error
        throw createError.BadRequest("Please provide studyId and chatSessionId to save session-specific questions, or set saveAsDefault to true");
      }

      res.status(200).json(response);
    } catch (err) {
      next(err);
    }
  },

  updateEmail: async (req, res, next) => {
    try {
      const userId = req.user._id.toString();
      const { email } = req.body;

      if (!email) {
        throw createError.BadRequest("Email is required");
      }

      // Normalize email
      const newEmail = email.trim().toLowerCase();

      // Get current user first to check current email
      const currentUser = await userServices.findUserById(userId);
      if (!currentUser) {
        throw createError.NotFound("User not found");
      }

      // If email is the same as current verified email, no need to change
      if (currentUser.email === newEmail && currentUser.email_verified) {
        return res.status(200).json({
          success: true,
          message: "Email is already verified",
          data: userServices.sanitizeUser(currentUser),
        });
      }

      // Check if email is already registered by another user
      // Check both email and pending_email fields
      const existingUserByEmail = await User.findOne({ 
        email: newEmail,
        _id: { $ne: userId }
      });
      const existingUserByPendingEmail = await User.findOne({ 
        pending_email: newEmail,
        _id: { $ne: userId }
      });

      if (existingUserByEmail) {
        if (existingUserByEmail.email_verified) {
          throw createError.Conflict("Email is already registered and verified by another user");
        }
        // If email exists but not verified, we can allow the change
      }

      if (existingUserByPendingEmail) {
        // If another user has this as pending_email, it's also taken
        throw createError.Conflict("Email is already being used by another user");
      }

      // If email is the same as pending email, just resend verification
      if (currentUser.pending_email === newEmail) {
        // Generate new verification token if expired or missing
        let token = currentUser.email_verification_token;
        if (!token || !currentUser.email_verification_token_expires || 
            currentUser.email_verification_token_expires < new Date()) {
          token = userServices.generateVerificationToken();
          await userServices.setVerificationToken(userId, token);
        }

        // Send verification email
        try {
          await emailService.sendEmailChangeVerification(
            newEmail,
            token,
            currentUser.username
          );
        } catch (emailError) {
          console.error("Failed to send email change verification:", emailError);
          throw createError.InternalServerError("Failed to send verification email");
        }

        return res.status(200).json({
          success: true,
          message: "Verification email has been resent. Please check your email to verify the new address.",
          data: userServices.sanitizeUser(currentUser),
          requiresEmailVerification: true,
        });
      }

      // Generate verification token for new email
      const token = userServices.generateVerificationToken();
      
      // Store new email in pending_email instead of email
      // This preserves the current verified email until new one is verified
      const updateData = {
        pending_email: newEmail,
        email_verification_token: token,
        email_verification_token_expires: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
      };
      
      // If user is legacy or didn't have email before, mark as legacy
      // This allows existing users to login without email verification
      if (currentUser.is_legacy_user || !currentUser.email) {
        updateData.is_legacy_user = true;
      }
      
      const updatedUser = await userServices.updateUser(userId, updateData);

      // Send verification email to pending_email
      try {
        await emailService.sendEmailChangeVerification(
          newEmail,
          token,
          updatedUser.username
        );
      } catch (emailError) {
        console.error("Failed to send email change verification:", emailError);
        throw createError.InternalServerError("Failed to send verification email");
      }

      // Sanitize user data
      const userData = userServices.sanitizeUser(updatedUser);

      res.status(200).json({
        success: true,
        message: "Email updated. Please check your email to verify the new address.",
        data: userData,
        requiresEmailVerification: true,
      });
    } catch (err) {
      next(err);
    }
  },

  resendEmailVerification: async (req, res, next) => {
    try {
      const userId = req.user._id.toString();

      // Get current user
      const user = await userServices.findUserById(userId);
      if (!user) {
        throw createError.NotFound("User not found");
      }

      // Determine which email to verify (pending_email takes priority if exists)
      const emailToVerify = user.pending_email || user.email;
      
      if (!emailToVerify) {
        throw createError.BadRequest("No email address associated with this account");
      }

      // If current email is already verified and no pending email
      if (user.email_verified && !user.pending_email) {
        return res.status(200).json({
          success: true,
          message: "Email is already verified",
        });
      }

      // Generate new verification token if expired or missing
      let token = user.email_verification_token;
      if (!token || !user.email_verification_token_expires || 
          user.email_verification_token_expires < new Date()) {
        token = userServices.generateVerificationToken();
        await userServices.setVerificationToken(user._id, token);
      }

      // Send verification email (use pending_email if exists, otherwise current email)
      try {
        if (user.pending_email) {
          await emailService.sendEmailChangeVerification(
            emailToVerify,
            token,
            user.username
          );
        } else {
          await emailService.sendVerificationEmail(
            emailToVerify,
            token,
            user.username
          );
        }
      } catch (emailError) {
        console.error("Failed to send verification email:", emailError);
        throw createError.InternalServerError("Failed to send verification email");
      }

      res.status(200).json({
        success: true,
        message: "Verification email has been sent",
      });
    } catch (err) {
      next(err);
    }
  },

  getSettings: async (req, res, next) => {
    try {
      const userId = req.user._id.toString();
      const settings = await userPreferencesServices.getSettings(userId);

      res.status(200).json({
        success: true,
        message: "User settings fetched successfully",
        settings: settings,
      });
    } catch (err) {
      next(err);
    }
  },

  updateSettings: async (req, res, next) => {
    try {
      const userId = req.user._id.toString();
      const { theme, visible_models, report_format } = req.body;

      const updates = {};
      
      if (theme !== undefined) {
        if (!["light", "dark", "system"].includes(theme)) {
          throw createError.BadRequest("theme must be one of: light, dark, system");
        }
        updates.theme = theme;
      }

      if (visible_models !== undefined) {
        if (!Array.isArray(visible_models)) {
          throw createError.BadRequest("visible_models must be an array");
        }
        
        // Validate model names
        const validModels = [
          "gpt-5.1",
          "gpt-5",
          "gpt-5-mini",
          "gpt-5-nano",
          "gpt-4.1-mini",
          "gpt-4.1-nano",
          "gpt-4o-mini",
          "gemini-3-pro-preview",
          "gemini-2.5-pro",
          "gemini-2.5-flash",
          "gemini-2.5-flash-lite",
          "gemini-2.0-flash",
          "gemini-2.0-flash-lite",
        ];
        
        const invalidModels = visible_models.filter(
          (model) => !validModels.includes(model)
        );
        
        if (invalidModels.length > 0) {
          throw createError.BadRequest(`Invalid model(s): ${invalidModels.join(", ")}`);
        }
        
        updates.visible_models = visible_models;
      }

      if (report_format !== undefined) {
        if (!["standard", "styled", "professional"].includes(report_format)) {
          throw createError.BadRequest("report_format must be one of: standard, styled, professional");
        }
        updates.report_format = report_format;
      }

      if (Object.keys(updates).length === 0) {
        throw createError.BadRequest("No valid settings to update");
      }

      const settings = await userPreferencesServices.updateSettings(userId, updates);

      res.status(200).json({
        success: true,
        message: "User settings updated successfully",
        settings: settings,
      });
    } catch (err) {
      next(err);
    }
  },

  updateUsername: async (req, res, next) => {
    try {
      const userId = req.user._id.toString();
      const { username } = req.body;

      if (!username) {
        throw createError.BadRequest("Username is required");
      }

      const trimmedUsername = username.trim().toLowerCase();

      if (trimmedUsername.length < 3) {
        throw createError.BadRequest("Username must be at least 3 characters long");
      }

      // Check if username is already taken by another user
      const existingUser = await userServices.findUserByUsername(trimmedUsername);
      if (existingUser && existingUser._id.toString() !== userId) {
        throw createError.Conflict("Username is already taken");
      }

      // Get current user
      const currentUser = await userServices.findUserById(userId);
      if (!currentUser) {
        throw createError.NotFound("User not found");
      }

      // If username is the same, no need to update
      if (currentUser.username === trimmedUsername) {
        return res.status(200).json({
          success: true,
          message: "Username is already set to this value",
          data: userServices.sanitizeUser(currentUser),
        });
      }

      // Update username
      const updatedUser = await userServices.updateUser(userId, {
        username: trimmedUsername,
      });

      // Sanitize user data
      const userData = userServices.sanitizeUser(updatedUser);

      res.status(200).json({
        success: true,
        message: "Username updated successfully",
        data: userData,
      });
    } catch (err) {
      next(err);
    }
  },

  updatePassword: async (req, res, next) => {
    try {
      const userId = req.user._id.toString();
      const { currentPassword, newPassword, confirmPassword } = req.body;

      if (!currentPassword || !newPassword || !confirmPassword) {
        throw createError.BadRequest("All password fields are required");
      }

      if (newPassword !== confirmPassword) {
        throw createError.BadRequest("New passwords do not match");
      }

      if (newPassword.length < 6) {
        throw createError.BadRequest("Password must be at least 6 characters long");
      }

      // Get current user
      const user = await userServices.findUserById(userId);
      if (!user) {
        throw createError.NotFound("User not found");
      }

      // Verify current password
      const bcrypt = require("bcrypt");
      const isPasswordValid = await bcrypt.compare(currentPassword, user.password_hash);
      if (!isPasswordValid) {
        throw createError.Unauthorized("Current password is incorrect");
      }

      // Hash new password
      const passwordHash = await bcrypt.hash(newPassword, 10);

      // Update password
      const updatedUser = await userServices.updateUser(userId, {
        password_hash: passwordHash,
      });

      // Sanitize user data
      const userData = userServices.sanitizeUser(updatedUser);

      res.status(200).json({
        success: true,
        message: "Password updated successfully",
        data: userData,
      });
    } catch (err) {
      next(err);
    }
  },
};

