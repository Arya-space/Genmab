const express = require("express");
const router = express.Router();

// -------------------------- Common Routes --------------------------
router.get("/health", async (req, res) => {
    try {
      const mongoose = require("mongoose");
      const dbHealth = mongoose.connection.readyState === 1;
  
      res.status(200).json({
        success: true,
        status: dbHealth ? "healthy" : "unhealthy",
        database: dbHealth ? "connected" : "disconnected",
      });
    } catch (err) {
      res.status(500).json({
        success: false,
        status: "unhealthy",
        error: err.message,
      });
    }
  });

module.exports = router;


