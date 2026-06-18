const express = require("express");
const router = express.Router();
const { validateBody } = require("../validation/validate");
const validationSchema = require("../validation/validationSchema");
const appAuthController = require("../controller/auth/app.auth");

// -------------------------- App Side Authentication --------------------------
router.post(
  "/sign-up",
  validateBody(validationSchema.signupSchema),
  appAuthController.signup
);

router.post(
  "/login",
  validateBody(validationSchema.loginSchema),
  appAuthController.login
);

router.post(
  "/verify-email",
  validateBody(validationSchema.verifyEmailSchema),
  appAuthController.verifyEmail
);

router.post(
  "/resend-verification",
  validateBody(validationSchema.resendVerificationSchema),
  appAuthController.resendVerificationEmail
);

router.post(
  "/change-email-before-verification",
  validateBody(validationSchema.changeEmailBeforeVerificationSchema),
  appAuthController.changeEmailBeforeVerification
);

router.post(
  "/forgot-password",
  validateBody(validationSchema.forgotPasswordSchema),
  appAuthController.forgotPassword
);

router.post(
  "/reset-password",
  validateBody(validationSchema.resetPasswordSchema),
  appAuthController.resetPassword
);

router.post("/guest", appAuthController.guest);

module.exports = router;


