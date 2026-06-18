const createError = require("http-errors");
const chatSessionServices = require("../../services/chatSession.services");

module.exports = {
  listSessions: async (req, res, next) => {
    try {
      const userId = req.user._id.toString();
      const sessions = await chatSessionServices.listSessions(userId);

      res.status(200).json({
        success: true,
        message: "Sessions fetched successfully",
        sessions: sessions,
      });
    } catch (err) {
      next(err);
    }
  },

  createSession: async (req, res, next) => {
    try {
      const userId = req.user._id.toString();
      const { title, description } = req.body;

      const session = await chatSessionServices.createSession(
        userId,
        title,
        description
      );

      if (!session) {
        throw createError.InternalServerError("Unable to create chat session");
      }

      res.status(200).json({
        success: true,
        message: "Session created successfully",
        session: session,
      });
    } catch (err) {
      next(err);
    }
  },

  getSession: async (req, res, next) => {
    try {
      const { sessionId } = req.params;
      const userId = req.user._id.toString();

      const session = await chatSessionServices.getSession(sessionId, userId);

      if (!session) {
        throw createError.NotFound("Chat session not found");
      }

      res.status(200).json({
        success: true,
        message: "Session fetched successfully",
        session: session,
      });
    } catch (err) {
      next(err);
    }
  },

  updateSession: async (req, res, next) => {
    try {
      const { sessionId } = req.params;
      const userId = req.user._id.toString();
      const { title, description, last_filters, custom_questions } = req.body;

      const session = await chatSessionServices.updateSession(sessionId, userId, {
        title,
        description,
        last_filters,
        custom_questions,
      });

      if (!session) {
        throw createError.NotFound("Chat session not found");
      }

      res.status(200).json({
        success: true,
        message: "Session updated successfully",
        session: session,
      });
    } catch (err) {
      next(err);
    }
  },

  updateSessionQuestions: async (req, res, next) => {
    try {
      const { sessionId } = req.params;
      const userId = req.user._id.toString();
      const { questions } = req.body;

      if (!Array.isArray(questions)) {
        throw createError.BadRequest("questions must be an array");
      }

      const session = await chatSessionServices.updateSessionQuestions(
        sessionId,
        userId,
        questions
      );

      if (!session) {
        throw createError.NotFound("Chat session not found");
      }

      res.status(200).json({
        success: true,
        message: "Session questions updated successfully",
        session: session,
      });
    } catch (err) {
      next(err);
    }
  },

  deleteSession: async (req, res, next) => {
    try {
      const { sessionId } = req.params;
      const userId = req.user._id.toString();

      const success = await chatSessionServices.deleteSession(sessionId, userId);

      if (!success) {
        throw createError.NotFound("Chat session not found");
      }

      res.status(200).json({
        success: true,
        message: "Session deleted successfully",
      });
    } catch (err) {
      next(err);
    }
  },
};


