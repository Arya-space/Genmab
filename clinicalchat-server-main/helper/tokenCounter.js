const { encoding_for_model, get_encoding } = require("tiktoken");

class TokenCounter {
  /**
   * Count tokens in a message list
   * @param {Array} messages - Array of message objects
   * @param {string} model - Model name (default: "gpt-4o-mini")
   * @returns {number} Total token count
   */
  countTokens(messages, model = "gpt-4o-mini") {
    try {
      let encoding;
      try {
        encoding = encoding_for_model(model);
      } catch (err) {
        // Fallback for unknown models
        encoding = get_encoding("cl100k_base");
      }

      let totalTokens = 0;

      for (const message of messages) {
        // Count tokens for role
        totalTokens += 4; // every message has role overhead

        if (typeof message.content === "string") {
          // Simple text content
          totalTokens += encoding.encode(message.content).length;
        } else if (Array.isArray(message.content)) {
          // Complex content (text + images)
          for (const contentPart of message.content) {
            if (contentPart.type === "text") {
              totalTokens += encoding.encode(contentPart.text).length;
            } else if (contentPart.type === "image_url") {
              // Image token estimation
              totalTokens += this.estimateImageTokens(contentPart);
            }
          }
        }
      }

      totalTokens += 2; // every reply is primed with assistant message

      return totalTokens;
    } catch (err) {
      console.error("Token counting error:", err);
      // Fallback: estimate 1 token per 4 characters
      return this.estimateTokens(messages);
    }
  }

  /**
   * Estimate tokens for an image
   * @param {Object} imageContent - Image content object
   * @returns {number} Estimated token count
   */
  estimateImageTokens(imageContent) {
    const detail = imageContent?.image_url?.detail || "auto";

    if (detail === "low") {
      return 85;
    } else {
      // High detail: 85 base + 170 per 512x512 tile
      // For safety, estimate 255 tokens (assumes ~1 tile)
      return 255;
    }
  }

  /**
   * Fallback token estimation
   * @param {Array} messages - Array of message objects
   * @returns {number} Estimated token count
   */
  estimateTokens(messages) {
    let totalChars = 0;
    for (const message of messages) {
      if (typeof message.content === "string") {
        totalChars += message.content.length;
      }
    }
    return Math.ceil(totalChars / 4);
  }
}

module.exports = new TokenCounter();

