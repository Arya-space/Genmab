const nodemailer = require("nodemailer");
const fs = require("fs");
const path = require("path");
const {
  CLIENT_HOST,
  SMTP_HOST,
  SMTP_PORT,
  SMTP_SECURE,
  SMTP_USER,
  SMTP_PASS,
  SMTP_FROM,
  NODE_ENV,
} = require("../constants/env.constant");

// Helper function to read and render email templates
const renderTemplate = (templateName, variables) => {
  try {
    const templatePath = path.join(__dirname, "../views/emails", `${templateName}.html`);
    let htmlTemplate = fs.readFileSync(templatePath, "utf8");
    
    // Replace template variables
    Object.keys(variables).forEach((key) => {
      const regex = new RegExp(`{{${key}}}`, "g");
      htmlTemplate = htmlTemplate.replace(regex, variables[key] || "");
    });

    return htmlTemplate;
  } catch (error) {
    console.error(`Error reading template ${templateName}:`, error);
    throw error;
  }
};

// Helper function to read and render text email templates
const renderTextTemplate = (templateName, variables) => {
  try {
    const templatePath = path.join(__dirname, "../views/emails", `${templateName}.txt`);
    let textTemplate = fs.readFileSync(templatePath, "utf8");
    
    // Replace template variables
    Object.keys(variables).forEach((key) => {
      const regex = new RegExp(`{{${key}}}`, "g");
      textTemplate = textTemplate.replace(regex, variables[key] || "");
    });

    return textTemplate;
  } catch (error) {
    console.error(`Error reading text template ${templateName}:`, error);
    throw error;
  }
};

// Create reusable transporter object using SMTP transport
// For development, we'll use a simple console logger
// In production, configure with actual SMTP settings
const createTransporter = () => {
  // If SMTP config is provided in env, use it
  if (SMTP_HOST && SMTP_PORT) {
    return nodemailer.createTransport({
      host: SMTP_HOST,
      port: SMTP_PORT,
      secure: SMTP_SECURE, // true for 465, false for other ports
      auth: SMTP_USER && SMTP_PASS ? {
        user: SMTP_USER,
        pass: SMTP_PASS,
      } : undefined,
    });
  }

  // For development, use console transport (logs email to console)
  return nodemailer.createTransport({
    jsonTransport: true, // This will log emails to console in development
  });
};

const transporter = createTransporter();

module.exports = {
  /**
   * Send email verification email
   * @param {String} email - Recipient email address
   * @param {String} token - Verification token
   * @param {String} username - Username for personalization
   */
  sendVerificationEmail: async (email, token, username) => {
    try {
      const verificationUrl = `${CLIENT_HOST}/auth/verify-email?token=${token}`;

      // Render templates with variables
      const htmlContent = renderTemplate("email-verification", {
        username: username || "User",
        verificationUrl: verificationUrl,
      });

      const textContent = renderTextTemplate("email-verification", {
        username: username || "User",
        verificationUrl: verificationUrl,
      });

      const mailOptions = {
        from: SMTP_FROM,
        to: email,
        subject: "Verify Your Email Address - Clinical Trials",
        html: htmlContent,
        text: textContent,
      };

      const info = await transporter.sendMail(mailOptions);
      
      // In development with jsonTransport, info will be a JSON string
      if (NODE_ENV === "development" && !SMTP_HOST) {

        try {
          const emailData = typeof info.message === 'string' ? JSON.parse(info.message) : info.message;
        } catch (e) {
          console.error("Error parsing email data:", e);
        }
      }

      return { success: true, messageId: info.messageId || info.message || 'sent' };
    } catch (error) {
      console.error("Error sending verification email:", error);
      throw error;
    }
  },

  /**
   * Send email change verification email
   * @param {String} email - New email address
   * @param {String} token - Verification token
   * @param {String} username - Username for personalization
   */
  sendEmailChangeVerification: async (email, token, username) => {
    try {
      const verificationUrl = `${CLIENT_HOST}/auth/verify-email?token=${token}`;

      // Render templates with variables
      const htmlContent = renderTemplate("email-change-verification", {
        username: username || "User",
        verificationUrl: verificationUrl,
      });

      const textContent = renderTextTemplate("email-change-verification", {
        username: username || "User",
        verificationUrl: verificationUrl,
      });

      const mailOptions = {
        from: SMTP_FROM,
        to: email,
        subject: "Verify Your New Email Address - Clinical Trials",
        html: htmlContent,
        text: textContent,
      };

      const info = await transporter.sendMail(mailOptions);
      
      // In development with jsonTransport, info will be a JSON string
      if (NODE_ENV === "development" && !SMTP_HOST) {
        try {
          const emailData = typeof info.message === 'string' ? JSON.parse(info.message) : info.message;
        } catch (e) {
          console.error("Error parsing email data:", e);
        }
      }

      return { success: true, messageId: info.messageId || info.message || 'sent' };
    } catch (error) {
      console.error("Error sending email change verification:", error);
      throw error;
    }
  },

  /**
   * Send password reset email
   * @param {String} email - Recipient email address
   * @param {String} token - Password reset token
   * @param {String} username - Username for personalization
   */
  sendPasswordResetEmail: async (email, token, username) => {
    try {
      const resetUrl = `${CLIENT_HOST}/auth/reset-password?token=${token}`;

      // Render templates with variables
      const htmlContent = renderTemplate("password-reset", {
        username: username || "User",
        resetUrl: resetUrl,
      });

      const textContent = renderTextTemplate("password-reset", {
        username: username || "User",
        resetUrl: resetUrl,
      });

      const mailOptions = {
        from: SMTP_FROM,
        to: email,
        subject: "Reset Your Password - Clinical Trials",
        html: htmlContent,
        text: textContent,
      };

      const info = await transporter.sendMail(mailOptions);
      
      // In development with jsonTransport, info will be a JSON string
      if (NODE_ENV === "development" && !SMTP_HOST) {
        try {
          const emailData = typeof info.message === 'string' ? JSON.parse(info.message) : info.message;
        } catch (e) {
          console.error("Error parsing email data:", e);
        }
      }

      return { success: true, messageId: info.messageId || info.message || 'sent' };
    } catch (error) {
      console.error("Error sending password reset email:", error);
      throw error;
    }
  },
};
