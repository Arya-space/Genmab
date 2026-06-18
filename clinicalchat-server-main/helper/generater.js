const crypto = require("crypto");

module.exports = {
  generateUniqueID: () => {
    return crypto.randomBytes(16).toString("hex");
  },
  generateGuestSessionId: () => {
    const prefix = "guest_"; // 6 chars
    const randomPart = crypto.randomBytes((24 - prefix.length) / 2).toString("hex");
    return prefix + randomPart;
  },
  // Helper function to extract first 4 words (up to 64 characters) for title
  extractTitleFromPrompt(prompt) {
    if (!prompt || typeof prompt !== "string") {
      return "New Chat";
    }

    const trimmed = prompt.trim();
    const words = trimmed.split(/\s+/);
    const firstFourWords = words.slice(0, 4).join(" ");

    // Limit to 64 characters
    if (firstFourWords.length > 64) {
      return firstFourWords.substring(0, 61) + "...";
    }

    return firstFourWords || "New Chat";
  }
};


