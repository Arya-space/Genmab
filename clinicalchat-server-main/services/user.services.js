const User = require("../model/user.model");
const bcrypt = require("bcrypt");
const crypto = require("crypto");

module.exports = {
  // ---------------- Find One Data -------------------------------------------
  findUserById: async (userId) => {
    try {
      return await User.findById(userId);
    } catch (err) {
      throw err;
    }
  },

  findUserByUsername: async (username) => {
    try {
      return await User.findOne({ username: username.trim().toLowerCase() });
    } catch (err) {
      throw err;
    }
  },

  findUserByEmail: async (email) => {
    try {
      const trimmedEmail = email.trim().toLowerCase();
      // Check both email and pending_email fields
      return await User.findOne({
        $or: [
          { email: trimmedEmail },
          { pending_email: trimmedEmail }
        ]
      });
    } catch (err) {
      throw err;
    }
  },

  findUserByUsernameOrEmail: async (identifier) => {
    try {
      const trimmedIdentifier = identifier.trim().toLowerCase();
      // Check if it's an email format
      const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedIdentifier);
      
      if (isEmail) {
        return await User.findOne({ email: trimmedIdentifier });
      } else {
        return await User.findOne({ username: trimmedIdentifier });
      }
    } catch (err) {
      throw err;
    }
  },

  findUserByVerificationToken: async (token) => {
    try {
      return await User.findOne({
        email_verification_token: token,
        email_verification_token_expires: { $gt: new Date() },
      });
    } catch (err) {
      throw err;
    }
  },

  // ---------------- Create One Data -------------------------------------------
  createUser: async (username, passwordHash, email = null) => {
    try {
      const userData = {
        username: username.trim().toLowerCase(),
        password_hash: passwordHash,
      };

      if (email) {
        userData.email = email.trim().toLowerCase();
        userData.email_verified = false;
        // Generate verification token
        const token = crypto.randomBytes(32).toString("hex");
        userData.email_verification_token = token;
        // Token expires in 24 hours
        userData.email_verification_token_expires = new Date(Date.now() + 24 * 60 * 60 * 1000);
      } else {
        // Legacy user (created before email verification)
        userData.is_legacy_user = true;
      }

      const user = await User.create(userData);
      return user;
    } catch (err) {
      if (err.code === 11000) {
        if (err.keyPattern?.email) {
          throw new Error("Email is already registered");
        }
        throw new Error("Username is already taken");
      }
      throw err;
    }
  },

  // ---------------- Update One Data -------------------------------------------
  updateUser: async (userId, updateData) => {
    try {
      return await User.findByIdAndUpdate(userId, updateData, { new: true });
    } catch (err) {
      if (err.code === 11000) {
        if (err.keyPattern?.email) {
          throw new Error("Email is already registered");
        }
        throw new Error("Update failed due to duplicate data");
      }
      throw err;
    }
  },

  // ---------------- Email Verification Methods -------------------------------------------
  generateVerificationToken: () => {
    return crypto.randomBytes(32).toString("hex");
  },

  setVerificationToken: async (userId, token) => {
    try {
      return await User.findByIdAndUpdate(
        userId,
        {
          email_verification_token: token,
          email_verification_token_expires: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
        },
        { new: true }
      );
    } catch (err) {
      throw err;
    }
  },

  verifyEmail: async (token) => {
    try {
      const user = await User.findOne({
        email_verification_token: token,
        email_verification_token_expires: { $gt: new Date() },
      });

      if (!user) {
        return null;
      }

      // If there's a pending_email, it means user is changing their email
      // Move pending_email to email and verify it
      if (user.pending_email) {
        user.email = user.pending_email;
        user.pending_email = null;
        user.email_verified = true;
      } else {
        // Regular email verification (signup)
        user.email_verified = true;
      }

      // Clear verification token
      user.email_verification_token = null;
      user.email_verification_token_expires = null;
      await user.save();

      return user;
    } catch (err) {
      throw err;
    }
  },

  // ---------------- Password Reset Methods -------------------------------------------
  generatePasswordResetToken: () => {
    return crypto.randomBytes(32).toString("hex");
  },

  setPasswordResetToken: async (userId, token) => {
    try {
      return await User.findByIdAndUpdate(
        userId,
        {
          password_reset_token: token,
          password_reset_token_expires: new Date(Date.now() + 60 * 60 * 1000), // 1 hour
        },
        { new: true }
      );
    } catch (err) {
      throw err;
    }
  },

  findUserByPasswordResetToken: async (token) => {
    try {
      return await User.findOne({
        password_reset_token: token,
        password_reset_token_expires: { $gt: new Date() },
      });
    } catch (err) {
      throw err;
    }
  },

  resetPassword: async (token, newPasswordHash) => {
    try {
      const user = await User.findOne({
        password_reset_token: token,
        password_reset_token_expires: { $gt: new Date() },
      });

      if (!user) {
        return null;
      }

      // Update password and clear reset token
      user.password_hash = newPasswordHash;
      user.password_reset_token = null;
      user.password_reset_token_expires = null;
      await user.save();

      return user;
    } catch (err) {
      throw err;
    }
  },

  // ---------------- Sanitize User Data -------------------------------------------
  sanitizeUser: (user) => {
    if (!user) {
      return null;
    }
    return {
      id: user._id.toString(),
      username: user.username,
      email: user.email || null,
      email_verified: user.email_verified || false,
      pending_email: user.pending_email || null, // Include pending email if exists
      is_legacy_user: user.is_legacy_user || false,
    };
  },
};


