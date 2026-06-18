const express = require("express");
const router = express.Router();
const { validateBody, validateParams } = require("../validation/validate");
const validationSchema = require("../validation/validationSchema");
const { isUserAuthenticated, optionalUserAuth } = require("../middleware/auth.token");

// ----------------- Search -----------------------------------
const searchController = require("../controller/app/search");

router.post(
  "/search",
  optionalUserAuth, // Optional auth - works for both logged-in and guest users
  validateBody(validationSchema.searchSchema),
  searchController.searchStudies
);

router.post(
  "/semantic-search",
  optionalUserAuth, // Optional auth - works for both logged-in and guest users
  validateBody(validationSchema.semanticSearchSchema),
  searchController.semanticSearchByText
);

router.get(
  "/study/:nctId",
  validateParams(validationSchema.nctIdParams),
  searchController.getStudyByNctId
);

router.post(
  "/statistics",
  validateBody(validationSchema.searchSchema),
  searchController.getStatistics
);

router.post(
  "/generate-protocol-report",
  optionalUserAuth, // Optional auth - works for both logged-in and guest users
  validateBody(validationSchema.generateProtocolReportSchema),
  searchController.generateProtocolReport
);

router.post(
  "/generate-chat-report",
  optionalUserAuth, // Optional auth - works for both logged-in and guest users
  validateBody(validationSchema.generateChatReportSchema),
  searchController.generateChatReport
);

// ----------------- Chat --------------------------------------
const chatController = require("../controller/app/chat");

router.post(
  "/chat",
  optionalUserAuth, // Optional auth - works for both logged-in and guest users
  validateBody(validationSchema.chatSingleStudySchema),
  chatController.chatSingleStudy
);

router.post(
  "/chat-stream",
  optionalUserAuth, // Optional auth - works for both logged-in and guest users
  validateBody(validationSchema.chatSingleStudySchema),
  chatController.chatSingleStudyStream
);

router.post(
  "/chat-all",
  optionalUserAuth, // Optional auth - works for both logged-in and guest users
  validateBody(validationSchema.chatAllStudiesSchema),
  chatController.chatAllStudies
);

router.post(
  "/chat-all-stream",
  optionalUserAuth, // Optional auth - works for both logged-in and guest users
  validateBody(validationSchema.chatAllStudiesSchema),
  chatController.chatAllStudiesStream
);

router.post(
  "/chat-report",
  optionalUserAuth, // Optional auth - works for both logged-in and guest users
  validateBody(validationSchema.chatReportSchema),
  chatController.chatReport
);

// ----------------- Chat Sessions --------------------------------------
const chatSessionController = require("../controller/app/chatSession");

router.get(
  "/chat-sessions",
  isUserAuthenticated,
  chatSessionController.listSessions
);

router.post(
  "/chat-sessions",
  isUserAuthenticated,
  validateBody(validationSchema.createSessionSchema),
  chatSessionController.createSession
);

router.get(
  "/chat-sessions/:sessionId",
  isUserAuthenticated,
  validateParams(validationSchema.sessionIdParams),
  chatSessionController.getSession
);

router.patch(
  "/chat-sessions/:sessionId",
  isUserAuthenticated,
  validateParams(validationSchema.sessionIdParams),
  validateBody(validationSchema.updateSessionSchema),
  chatSessionController.updateSession
);

router.delete(
  "/chat-sessions/:sessionId",
  isUserAuthenticated,
  validateParams(validationSchema.sessionIdParams),
  chatSessionController.deleteSession
);

router.patch(
  "/chat-sessions/:sessionId/questions",
  isUserAuthenticated,
  validateParams(validationSchema.sessionIdParams),
  validateBody(validationSchema.updateSessionQuestionsSchema),
  chatSessionController.updateSessionQuestions
);

// ----------------- User Preferences --------------------------------------
const userPreferencesController = require("../controller/app/userPreferences");

router.get(
  "/user-details",
  isUserAuthenticated,
  userPreferencesController.getUserDetails
);

router.get(
  "/user-preferences",
  isUserAuthenticated,
  userPreferencesController.getPreferences
);

router.patch(
  "/user-preferences",
  isUserAuthenticated,
  validateBody(validationSchema.updatePreferencesSchema),
  userPreferencesController.updatePreferences
);

router.get(
  "/user-settings",
  isUserAuthenticated,
  userPreferencesController.getSettings
);

router.patch(
  "/user-settings",
  isUserAuthenticated,
  validateBody(validationSchema.updateUserSettingsSchema),
  userPreferencesController.updateSettings
);

router.patch(
  "/user-email",
  isUserAuthenticated,
  validateBody(validationSchema.updateEmailSchema),
  userPreferencesController.updateEmail
);

router.post(
  "/user-email/resend-verification",
  isUserAuthenticated,
  userPreferencesController.resendEmailVerification
);

router.patch(
  "/user-username",
  isUserAuthenticated,
  validateBody(validationSchema.updateUsernameSchema),
  userPreferencesController.updateUsername
);

router.patch(
  "/user-password",
  isUserAuthenticated,
  validateBody(validationSchema.updatePasswordSchema),
  userPreferencesController.updatePassword
);

// Get chat questions (session-specific or user preferences)
router.get(
  "/chat-questions",
  optionalUserAuth, // Optional auth - works for both logged-in and guest users
  userPreferencesController.getChatQuestions
);

// Update chat questions (requires sessionId and optional saveAsDefault flag)
router.patch(
  "/chat-questions",
  isUserAuthenticated, // Requires authentication
  validateBody(validationSchema.updateChatQuestionsSchema),
  userPreferencesController.updateChatQuestions
);

// Get study chat questions (study-specific or user preferences)
router.get(
  "/study-chat-questions",
  optionalUserAuth, // Optional auth - works for both logged-in and guest users
  userPreferencesController.getStudyChatQuestions
);

// Update study chat questions (optional saveAsDefault flag)
router.patch(
  "/study-chat-questions",
  isUserAuthenticated, // Requires authentication
  validateBody(validationSchema.updateStudyChatQuestionsSchema),
  userPreferencesController.updateStudyChatQuestions
);

// ----------------- Study Chats --------------------------------------
const studyChatController = require("../controller/app/studyChat");

router.get(
  "/study-chats",
  isUserAuthenticated,
  studyChatController.listStudyChats
);

// Get study chat - chatSessionId is optional (from query)
router.get(
  "/study-chats/:studyId",
  isUserAuthenticated,
  validateParams(validationSchema.studyIdParams),
  studyChatController.getStudyChat
);

// Delete study chat - requires both studyId and chatSessionId
router.delete(
  "/study-chats/:studyId/:chatSessionId",
  isUserAuthenticated,
  validateParams(validationSchema.studyChatParams),
  studyChatController.deleteStudyChat
);

// Generate study chat report
router.post(
  "/generate-study-chat-report",
  isUserAuthenticated, // Requires authentication
  validateBody(validationSchema.generateStudyChatReportSchema),
  studyChatController.generateStudyChatReport
);

module.exports = router;


