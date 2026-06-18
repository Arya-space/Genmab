const { decodeData } = require("../helper/cryptoUtils");
const { NODE_ENV } = require("../constants/env.constant");

module.exports = {
  validateBody: (schema) => {
    return async (req, res, next) => {
      let reqBody = req.body;
      if (NODE_ENV === "production") {
        const { success, data } = await decodeData(reqBody.data);
        if (!success) {
          return res.status(400).json({
            success: false,
            message: "Invalid Or Corrupted Data",
          });
        }
        reqBody = data;
      }
      
      // Normalize empty date strings to null for better validation
      const dateFields = ['studyStartFrom', 'studyStartTo', 'primaryCompletionFrom', 'primaryCompletionTo'];
      dateFields.forEach(field => {
        if (reqBody[field] === '') {
          reqBody[field] = null;
        }
      });
      
      const { error } = schema.validate(reqBody);

      if (error) {
        return res.status(400).json({
          success: false,
          message: error.details[0].message,
        });
      }
      req.body = reqBody;
      next();
    };
  },
  validateParams: (schema) => {
    return (req, res, next) => {
      const { error } = schema.validate(req.params);

      if (error) {
        return res.status(400).json({
          success: false,
          message: error.details[0].message,
        });
      }
      next();
    };
  },
};


