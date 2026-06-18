const { encodeData } = require("../helper/cryptoUtils");
const { NODE_ENV } = require("../constants/env.constant");

module.exports = {
  response: async (req, res, next) => {
    try {
      // Central response handler - encrypts responses in production
      const originalResponse = res.json;

      res.json = async function (responseBody) {
        if (NODE_ENV === "production") {
          const encryptedResponse = await encodeData(responseBody);
          if (!encryptedResponse.success) {
            throw new Error(
              "Something Went Wrong!, Failed To Encrypt Response"
            );
          }
          originalResponse.call(res, encryptedResponse.data);
        } else {
          originalResponse.call(res, responseBody);
        }
      };

      next();
    } catch (err) {
      next(err);
    }
  },
};


