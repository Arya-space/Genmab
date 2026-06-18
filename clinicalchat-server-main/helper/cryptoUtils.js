const crypto = require("crypto-js");
const { NODE_APP_ENCRYPT_DECRYPT_SECRET_KEY } = require("../constants/env.constant");

const CRYPTO_SECRET_KEY = NODE_APP_ENCRYPT_DECRYPT_SECRET_KEY;

module.exports = {
  encodeData: (data) => {
    return new Promise((resolve) => {
      try {
        const stringifyData = JSON.stringify(data);
        const encryptedData = crypto.AES.encrypt(
          stringifyData,
          CRYPTO_SECRET_KEY
        ).toString();

        return resolve({
          success: true,
          data: encryptedData,
        });
      } catch (err) {
        console.error("Encryption Error :- ", err);
        return resolve({
          success: false,
          data: null,
        });
      }
    });
  },
  decodeData: (encodedData) => {
    return new Promise((resolve) => {
      try {
        const decryptedBytes = crypto.AES.decrypt(
          encodedData,
          CRYPTO_SECRET_KEY
        );
        const decryptedString = decryptedBytes.toString(crypto.enc.Utf8);
        if (!decryptedString) {
          console.error("Error To Get Decrypted String...");
          return resolve({
            success: false,
            data: null,
          });
        }
        const decodedData = JSON.parse(decryptedString);
        return resolve({
          success: true,
          data: decodedData,
        });
      } catch (err) {
        console.error("Decryption Error :- ", err);
        return resolve({
          success: false,
          data: null,
        });
      }
    });
  },
};


