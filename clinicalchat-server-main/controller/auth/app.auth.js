const createError = require("http-errors");
const bcrypt = require("bcrypt");
const userServices = require("../../services/user.services");
const emailService = require("../../services/email.service");
const userPreferencesServices = require("../../services/userPreferences.services");
const { signAccessToken } = require("../../middleware/auth.token");

module.exports = {
  signup: async (req, res, next) => {
    try {
      const { username, email, password, confirmPassword } = req.body;

      if (password !== confirmPassword) {
        throw createError.BadRequest("Passwords do not match");
      }

      // Check if username already exists
      const existingUserByUsername = await userServices.findUserByUsername(username);
      if (existingUserByUsername) {
        throw createError.Conflict("Username is already taken");
      }

      // Hash password
      const passwordHash = await bcrypt.hash(password, 10);

      // Create user without email (email is optional now)
      const user = await userServices.createUser(username, passwordHash, email || null);

      if (!user) {
        throw createError.BadRequest("Failed to create user");
      }

      // Skip email verification - auto-login user
      // Generate JWT token for immediate login
      const payload = {
        userId: user._id.toString(),
        username: user.username,
        recordId: user._id,
      };
      const token = await signAccessToken(payload);

      // Sanitize user data
      const userData = userServices.sanitizeUser(user);

      res.status(200).json({
        success: true,
        message: "Account created successfully!",
        data: userData,
        token: token,
      });
    } catch (err) {
      next(err);
    }
  },

  login: async (req, res, next) => {
    try {
      const { username, password } = req.body;

      // Find user by username or email
      const user = await userServices.findUserByUsernameOrEmail(username);
      if (!user) {
        throw createError.Unauthorized("Invalid username/email or password");
      }

      // Check password
      const isPasswordValid = await bcrypt.compare(password, user.password_hash);
      if (!isPasswordValid) {
        throw createError.Unauthorized("Invalid username/email or password");
      }

      // Check if user is active
      if (user.status !== "active") {
        throw createError.Unauthorized("User account is not active");
      }

      // Skip email verification - auto-login
      // Generate token
      const payload = {
        userId: user._id.toString(),
        username: user.username,
        recordId: user._id,
      };
      const token = await signAccessToken(payload);

      // Sanitize user data
      const userData = userServices.sanitizeUser(user);

      // Get user preferences (default questions, theme, visible models, report format)
      const preferences = await userPreferencesServices.getPreferences(user._id.toString());
      const settings = await userPreferencesServices.getSettings(user._id.toString());

      res.status(200).json({
        success: true,
        message: "Successfully logged in",
        data: userData,
        token: token,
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

  verifyEmail: async (req, res, next) => {
    try {
      const { token } = req.body;

      if (!token) {
        throw createError.BadRequest("Verification token is required");
      }

      // Verify email using token
      const user = await userServices.verifyEmail(token);

      if (!user) {
        throw createError.BadRequest("Invalid or expired verification token");
      }

      // Generate token for automatic login after verification
      // const payload = {
      //   userId: user._id.toString(),
      //   username: user.username,
      //   recordId: user._id,
      // };
      // const authToken = await signAccessToken(payload);

      // Sanitize user data
      // const userData = userServices.sanitizeUser(user);

      // Get user preferences (default questions, theme, visible models, report format)
      // const preferences = await userPreferencesServices.getPreferences(user._id.toString());
      // const settings = await userPreferencesServices.getSettings(user._id.toString());

      res.status(200).json({
        success: true,
        message: "Email verified successfully",
        // data: userData,
        // token: authToken,
        // preferences: {
        //   default_chat_questions: preferences.default_chat_questions,
        //   default_study_chat_questions: preferences.default_study_chat_questions,
        //   theme: settings.theme,
        //   visible_models: settings.visible_models,
        //   report_format: settings.report_format,
        // },
      });
    } catch (err) {
      next(err);
    }
  },

  resendVerificationEmail: async (req, res, next) => {
    try {
      const { email } = req.body;

      if (!email) {
        throw createError.BadRequest("Email is required");
      }

      // Find user by email (checks both email and pending_email)
      const user = await userServices.findUserByEmail(email);

      if (!user) {
        // Don't reveal if email exists or not for security
        return res.status(200).json({
          success: true,
          message: "If the email exists and is not verified, a verification email has been sent",
        });
      }

      // Determine which email to verify
      const emailToVerify = user.pending_email || user.email;

      // If current email is already verified and no pending email, don't send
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

      // Send verification email (use appropriate template based on pending_email)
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

  changeEmailBeforeVerification: async (req, res, next) => {
    try {
      const { username, password, newEmail } = req.body;

      if (!username || !password || !newEmail) {
        throw createError.BadRequest("Username, password, and new email are required");
      }

      // Find user by username or email
      const user = await userServices.findUserByUsernameOrEmail(username);
      if (!user) {
        throw createError.Unauthorized("Invalid username/email or password");
      }

      // Verify password
      const isPasswordValid = await bcrypt.compare(password, user.password_hash);
      if (!isPasswordValid) {
        throw createError.Unauthorized("Invalid username/email or password");
      }

      // Check if user is active
      if (user.status !== "active") {
        throw createError.Unauthorized("User account is not active");
      }

      // Only allow email change if current email is not verified
      if (user.email_verified) {
        throw createError.BadRequest("Email is already verified. Please use the settings page to change your email.");
      }

      // Check if new email is already registered by another user
      const existingUser = await userServices.findUserByEmail(newEmail);
      if (existingUser && existingUser._id.toString() !== user._id.toString()) {
        if (existingUser.email_verified) {
          throw createError.Conflict("Email is already registered and verified by another user");
        } else {
          // If email exists but not verified, we can allow the change
          // The old unverified account will be overwritten
        }
      }

      // Generate verification token for new email
      const token = userServices.generateVerificationToken();
      
      // Update user email (unverified) and set verification token
      const updatedUser = await userServices.updateUser(user._id, {
        email: newEmail.trim().toLowerCase(),
        email_verified: false,
        email_verification_token: token,
        email_verification_token_expires: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
      });

      // Send verification email
      try {
        await emailService.sendEmailChangeVerification(
          updatedUser.email,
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
        message: "Email changed successfully. Please check your email to verify the new address.",
        data: userData,
        requiresEmailVerification: true,
      });
    } catch (err) {
      next(err);
    }
  },

  forgotPassword: async (req, res, next) => {
    try {
      const { username } = req.body;

      if (!username) {
        throw createError.BadRequest("Email or username is required");
      }

      // Helper function to mask email
      const maskEmail = (emailAddress) => {
        if (!emailAddress) return null;
        const [localPart, domain] = emailAddress.split("@");
        if (!domain) return emailAddress;
        
        // Mask local part: show first 3 chars, mask middle, show last 2 chars
        let maskedLocal = "";
        if (localPart.length <= 5) {
          maskedLocal = localPart.substring(0, 2) + "***";
        } else {
          maskedLocal = localPart.substring(0, 3) + "***" + localPart.substring(localPart.length - 2);
        }
        
        // Mask domain: show first part, mask middle, show last part
        const domainParts = domain.split(".");
        if (domainParts.length < 2) return maskedLocal + "@" + domain;
        
        const mainDomain = domainParts[0];
        const tld = domainParts[domainParts.length - 1];
        const maskedDomain = mainDomain.substring(0, 1) + "***." + tld;
        
        return maskedLocal + "@" + maskedDomain;
      };

      // Check if identifier is email format or username
      const trimmedIdentifier = username.trim();
      const isEmailFormat = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedIdentifier);
      
      // Find user by email or username (same logic as login)
      const user = await userServices.findUserByUsernameOrEmail(trimmedIdentifier);
      const usedUsername = !isEmailFormat;

      if (!user) {
        // Don't reveal if user exists or not for security
        return res.status(200).json({
          success: true,
          message: "If the account exists, a password reset link has been sent",
        });
      }

      // Only send reset email to verified email addresses
      // Use the actual email (not pending_email) for password reset
      if (!user.email || !user.email_verified) {
        // Don't reveal if email is not verified for security
        return res.status(200).json({
          success: true,
          message: "If the account exists, a password reset link has been sent",
        });
      }

      // Generate password reset token
      const token = userServices.generatePasswordResetToken();
      await userServices.setPasswordResetToken(user._id, token);

      // Send password reset email
      try {
        await emailService.sendPasswordResetEmail(
          user.email,
          token,
          user.username
        );
      } catch (emailError) {
        console.error("Failed to send password reset email:", emailError);
        throw createError.InternalServerError("Failed to send password reset email");
      }

      // If username was used, return masked email
      if (usedUsername) {
        const maskedEmail = maskEmail(user.email);
        return res.status(200).json({
          success: true,
          message: `Password reset link has been sent to email: ${maskedEmail}`,
          maskedEmail: maskedEmail,
        });
      }

      // If email was used, return generic message for security
      res.status(200).json({
        success: true,
        message: "If the email exists, a password reset link has been sent",
      });
    } catch (err) {
      next(err);
    }
  },

  resetPassword: async (req, res, next) => {
    try {
      const { token, password, confirmPassword } = req.body;

      if (!token) {
        throw createError.BadRequest("Reset token is required");
      }

      if (password !== confirmPassword) {
        throw createError.BadRequest("Passwords do not match");
      }

      // Find user by reset token
      const user = await userServices.findUserByPasswordResetToken(token);

      if (!user) {
        throw createError.BadRequest("Invalid or expired reset token");
      }

      // Hash new password
      const passwordHash = await bcrypt.hash(password, 10);

      // Reset password
      const updatedUser = await userServices.resetPassword(token, passwordHash);

      if (!updatedUser) {
        throw createError.BadRequest("Failed to reset password");
      }

      // Generate token for automatic login after password reset
      const payload = {
        userId: updatedUser._id.toString(),
        username: updatedUser.username,
        recordId: updatedUser._id,
      };
      const authToken = await signAccessToken(payload);

      // Sanitize user data
      const userData = userServices.sanitizeUser(updatedUser);

      res.status(200).json({
        success: true,
        message: "Password reset successfully",
        data: userData,
        token: authToken,
      });
    } catch (err) {
      next(err);
    }
  },

  guest: async (req, res, next) => {
    try {
      // Guest mode - no authentication required
      // Return a guest token or session identifier
      res.status(200).json({
        success: true,
        message: "Continuing as Guest",
        data: {
          id: null,
          username: "Guest",
          is_guest: true,
        },
      });
    } catch (err) {
      next(err);
    }
  },
};


