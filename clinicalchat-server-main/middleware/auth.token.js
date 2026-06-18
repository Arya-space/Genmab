const jwt = require("jsonwebtoken");
const userServices = require("../services/user.services");
const { JWT_SECRET_KEY } = require("../constants/env.constant");

module.exports = {
  signAccessToken: async (payload, time) => {
    return new Promise((resolve, reject) => {
      const options = {
        issuer: "ClinicalTrials",
        audience: [payload.userId],
      };
      if (time) {
        options.expiresIn = time;
      }
      jwt.sign(payload, JWT_SECRET_KEY, options, async (err, token) => {
        if (err) {
          return reject(err);
        }
        return resolve(token);
      });
    });
  },

  isUserAuthenticated: async (req, res, next) => {
    try {
      const authToken = req.headers["authorization"];
      if (!authToken) {
        return res.status(401).json({
          success: false,
          isAuth: false,
          message: "Invalid Token Or Expired!",
        });
      }
      const [bearer, token] = authToken.split(" ");

      if (!token || bearer !== "Bearer") {
        return res.status(401).json({
          success: false,
          isAuth: false,
          message: "Invalid Token Or Expired!",
        });
      }

      jwt.verify(token, JWT_SECRET_KEY, async (error, payload) => {
        if (error) {
          return res.status(401).json({
            success: false,
            isAuth: false,
            message: "Invalid Token Or Expired!",
          });
        }
        let { userId, recordId } = payload;

        if (!userId || !recordId) {
          return res.status(401).json({
            success: false,
            isAuth: false,
            message: "Invalid Token Or Expired!",
          });
        }

        const userData = await userServices.findUserById(recordId);

        if (!userData || userData.status !== "active") {
          return res.status(401).json({
            success: false,
            isAuth: false,
            message: "Invalid Token Or Expired!",
          });
        }

        req.payload = payload;
        req.user = userData;
        next();
      });
    } catch (err) {
      return res.status(401).json({
        success: false,
        isAuth: false,
        message: "Invalid Token Or Expired!",
      });
    }
  },

  /**
   * Optional authentication middleware - sets req.user if token is valid, but doesn't require it
   * Useful for endpoints that work for both authenticated and guest users
   */
  optionalUserAuth: async (req, res, next) => {
    try {
      const authToken = req.headers["authorization"];
      
      if (!authToken) {
        // No token provided, continue as guest
        req.user = null;
        return next();
      }

      const [bearer, token] = authToken.split(" ");

      if (!token || bearer !== "Bearer") {
        // Invalid token format, continue as guest
        req.user = null;
        return next();
      }

      jwt.verify(token, JWT_SECRET_KEY, async (error, payload) => {
        if (error) {
          // Invalid token, continue as guest
          req.user = null;
          return next();
        }
        
        let { userId, recordId } = payload;

        if (!userId || !recordId) {
          // Invalid payload, continue as guest
          req.user = null;
          return next();
        }

        const userData = await userServices.findUserById(recordId);

        if (!userData || userData.status !== "active") {
          // User not found or inactive, continue as guest
          req.user = null;
          return next();
        }

        // Valid authenticated user
        req.payload = payload;
        req.user = userData;
        next();
      });
    } catch (err) {
      // Error in auth check, continue as guest
      req.user = null;
      next();
    }
  },
};


