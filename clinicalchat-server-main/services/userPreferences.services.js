const UserPreferences = require("../model/userPreferences.model");
const mongoose = require("mongoose");

const userPreferencesService = {
  /**
   * Get user preferences (create if doesn't exist)
   * @param {string} userId - User ID
   * @returns {Object} User preferences
   */
  async getPreferences(userId) {
    try {
      let preferences = await UserPreferences.findOne({
        user_id: new mongoose.Types.ObjectId(userId),
      }).lean();

      if (!preferences) {
        // Create default preferences
        preferences = await UserPreferences.create({
          user_id: new mongoose.Types.ObjectId(userId),
        });
        preferences = preferences.toObject();
      }

      // Ensure we always return default questions if empty
      const defaultChatQuestions = [
        "What are the most common interventions?",
        "How many studies are in Phase 3?",
        "Which sponsors are funding these trials?",
        "What are the primary outcomes?",
        "Summarize the recruiting studies",
      ];

      const defaultStudyChatQuestions = [
        "What is the primary objective of this study?",
        "What are the inclusion and exclusion criteria?",
        "What is the study design and methodology?",
        "What are the primary and secondary endpoints?",
        "What are the potential risks and benefits?",
      ];

      // Default visible models for new users
      const defaultVisibleModels = [
        "gemini-3-pro-preview",
        "gemini-2.5-flash",
        "gemini-2.5-flash-lite",
        "gpt-5",
        "gpt-4o-mini",
        "gpt-5-mini",
      ];

      return {
        default_chat_questions: preferences.default_chat_questions && preferences.default_chat_questions.length > 0 
          ? preferences.default_chat_questions 
          : defaultChatQuestions,
        default_study_chat_questions: preferences.default_study_chat_questions && preferences.default_study_chat_questions.length > 0
          ? preferences.default_study_chat_questions
          : defaultStudyChatQuestions,
        ai_provider: preferences.ai_provider || "openai",
        ai_model: preferences.ai_model || "gpt-4o-mini",
        last_used_provider: preferences.last_used_provider || "openai",
        theme: preferences.theme || "system",
        visible_models: preferences.visible_models && preferences.visible_models.length > 0
          ? preferences.visible_models
          : defaultVisibleModels,
      };
    } catch (err) {
      console.error("Error getting user preferences:", err);
      throw err;
    }
  },

  /**
   * Update user preferences
   * @param {string} userId - User ID
   * @param {Object} updates - Updates object
   * @returns {Object} Updated preferences
   */
  async updatePreferences(userId, updates) {
    try {
      const preferences = await UserPreferences.findOneAndUpdate(
        { user_id: new mongoose.Types.ObjectId(userId) },
        { $set: updates },
        { new: true, upsert: true }
      ).lean();

      // Ensure we always return default questions if empty
      const defaultChatQuestions = [
        "What are the most common interventions?",
        "How many studies are in Phase 3?",
        "Which sponsors are funding these trials?",
        "What are the primary outcomes?",
        "Summarize the recruiting studies",
      ];

      const defaultStudyChatQuestions = [
        "What is the primary objective of this study?",
        "What are the inclusion and exclusion criteria?",
        "What is the study design and methodology?",
        "What are the primary and secondary endpoints?",
        "What are the potential risks and benefits?",
      ];

      // Default visible models for new users
      const defaultVisibleModels = [
        "gemini-3-pro-preview",
        "gemini-2.5-flash",
        "gemini-2.5-flash-lite",
        "gpt-5",
        "gpt-4o-mini",
        "gpt-5-mini",
      ];

      return {
        default_chat_questions: preferences.default_chat_questions && preferences.default_chat_questions.length > 0 
          ? preferences.default_chat_questions 
          : defaultChatQuestions,
        default_study_chat_questions: preferences.default_study_chat_questions && preferences.default_study_chat_questions.length > 0
          ? preferences.default_study_chat_questions
          : defaultStudyChatQuestions,
        ai_provider: preferences.ai_provider || "openai",
        ai_model: preferences.ai_model || "gpt-4o-mini",
        last_used_provider: preferences.last_used_provider || "openai",
        theme: preferences.theme || "system",
        visible_models: preferences.visible_models && preferences.visible_models.length > 0
          ? preferences.visible_models
          : defaultVisibleModels,
      };
    } catch (err) {
      console.error("Error updating user preferences:", err);
      throw err;
    }
  },

  /**
   * Update default chat questions
   * @param {string} userId - User ID
   * @param {Array<string>} questions - Array of questions
   * @returns {Object} Updated preferences
   */
  async updateDefaultQuestions(userId, questions) {
    try {
      return await this.updatePreferences(userId, {
        default_chat_questions: questions,
      });
    } catch (err) {
      console.error("Error updating default questions:", err);
      throw err;
    }
  },

  /**
   * Update default study chat questions
   * @param {string} userId - User ID
   * @param {Array<string>} questions - Array of questions
   * @returns {Object} Updated preferences
   */
  async updateDefaultStudyChatQuestions(userId, questions) {
    try {
      return await this.updatePreferences(userId, {
        default_study_chat_questions: questions,
      });
    } catch (err) {
      console.error("Error updating default study chat questions:", err);
      throw err;
    }
  },

  /**
   * Update last used provider
   * @param {string} userId - User ID
   * @param {string} provider - Provider name: 'openai', 'gemini', or 'grok'
   * @returns {Object} Updated preferences
   */
  async updateLastUsedProvider(userId, provider) {
    try {
      if (!["openai", "gemini", "grok"].includes(provider)) {
        throw new Error(`Invalid provider: ${provider}. Must be one of: openai, gemini, grok`);
      }

      const preferences = await UserPreferences.findOneAndUpdate(
        { user_id: new mongoose.Types.ObjectId(userId) },
        { $set: { last_used_provider: provider } },
        { new: true, upsert: true }
      ).lean();

      return {
        last_used_provider: preferences.last_used_provider || "openai",
      };
    } catch (err) {
      console.error("Error updating last used provider:", err);
      throw err;
    }
  },

  /**
   * Get user settings (theme, visible_models, etc.)
   * @param {string} userId - User ID
   * @returns {Object} User settings
   */
  async getSettings(userId) {
    try {
      let preferences = await UserPreferences.findOne({
        user_id: new mongoose.Types.ObjectId(userId),
      }).lean();

      if (!preferences) {
        // Create default preferences
        preferences = await UserPreferences.create({
          user_id: new mongoose.Types.ObjectId(userId),
        });
        preferences = preferences.toObject();
      }

      // Default visible models for new users
      const defaultVisibleModels = [
        "gemini-3-pro-preview",
        "gemini-2.5-flash",
        "gemini-2.5-flash-lite",
        "gpt-5",
        "gpt-4o-mini",
        "gpt-5-mini",
      ];

      return {
        theme: preferences.theme || "system",
        visible_models: preferences.visible_models && preferences.visible_models.length > 0
          ? preferences.visible_models
          : defaultVisibleModels,
        report_format: preferences.report_format || "styled",
      };
    } catch (err) {
      console.error("Error getting user settings:", err);
      throw err;
    }
  },

  /**
   * Update user settings
   * @param {string} userId - User ID
   * @param {Object} settings - Settings object (theme, visible_models, etc.)
   * @returns {Object} Updated settings
   */
  async updateSettings(userId, settings) {
    try {
      const updates = {};
      
      if (settings.theme !== undefined) {
        if (!["light", "dark", "system"].includes(settings.theme)) {
          throw new Error("Invalid theme. Must be one of: light, dark, system");
        }
        updates.theme = settings.theme;
      }

      if (settings.visible_models !== undefined) {
        if (!Array.isArray(settings.visible_models)) {
          throw new Error("visible_models must be an array");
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
        
        const invalidModels = settings.visible_models.filter(
          (model) => !validModels.includes(model)
        );
        
        if (invalidModels.length > 0) {
          throw new Error(`Invalid model(s): ${invalidModels.join(", ")}`);
        }
        
        updates.visible_models = settings.visible_models;
      }

      if (settings.report_format !== undefined) {
        if (!["standard", "styled", "professional"].includes(settings.report_format)) {
          throw new Error("report_format must be one of: standard, styled, professional");
        }
        updates.report_format = settings.report_format;
      }

      if (Object.keys(updates).length === 0) {
        throw new Error("No valid settings to update");
      }

      const preferences = await UserPreferences.findOneAndUpdate(
        { user_id: new mongoose.Types.ObjectId(userId) },
        { $set: updates },
        { new: true, upsert: true }
      ).lean();

      // Default visible models for new users
      const defaultVisibleModels = [
        "gemini-3-pro-preview",
        "gemini-2.5-flash",
        "gemini-2.5-flash-lite",
        "gpt-5",
        "gpt-4o-mini",
        "gpt-5-mini",
      ];

      return {
        theme: preferences.theme || "system",
        visible_models: preferences.visible_models && preferences.visible_models.length > 0
          ? preferences.visible_models
          : defaultVisibleModels,
        report_format: preferences.report_format || "styled",
      };
    } catch (err) {
      console.error("Error updating user settings:", err);
      throw err;
    }
  },
};

module.exports = userPreferencesService;

