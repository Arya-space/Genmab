const express = require("express");
const http = require("http");
const morgan = require("morgan");
const cors = require("cors");
const bodyParser = require("body-parser");
const { rateLimit } = require("express-rate-limit");

// Custom Middlewares
const { response } = require("./middleware/response.manage");

// Processing ENV
const { PORT, NODE_ENV } = require("./constants/env.constant");

// Creating Express App
const app = express();

// Connect To Database
require("./config/mongodb");

// Rate Limit Config For Handle Too Many Request Related Errors
const rateLimitConfig = {
  windowMs: 1000 * 60 * 5, // 5 minutes
  limit: 300, // 300 requests per window
  statusCode: 429,
  message: "Too Many Request",
  handler: (req, res, next, options) => {
    res.status(options.statusCode).json({
      success: false,
      message: options.message,
    });
  },
  standardHeaders: true,
  legacyHeaders: false,
};

// Setting Up Middlewares For Express App
app.use(morgan("dev")); // Logger For Every Route
app.use(cors({ origin: "*" })); // Establish CORS For Communicate With Client Side
app.use(bodyParser.json({ limit: "15mb" })); // Body Parser For Req Body
app.use(
  bodyParser.urlencoded({ limit: "15mb", extended: true })
); // Extended true use for parsing nested object and array
app.use(rateLimit(rateLimitConfig)); // Add Limit For Http Request On Same Ip Address
app.use(response); // Central Response Handler According To NODE_ENV

// Define All The Routes, After Central Response Handler
const route = require("./routes/index");
route.authRoutes(app);
route.applicationRoutes(app);
route.commonRoutes(app);

app.get('/health', async (req, res) => {
  try {
    // Check MongoDB connection
    const mongoose = require('mongoose');
    const mongoStatus = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
    res.status(200).json({
      status: 'healthy',
      uptime: process.uptime(),
      timestamp: Date.now(),
      environment: NODE_ENV,
      mongodb: mongoStatus,
      memory: process.memoryUsage(),
    });
  } catch (error) {
    res.status(503).json({
      status: 'unhealthy',
      error: error.message
    });
  }
});

// Base Route
app.all("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Clinical Trials Server Running Well ⚡",
  });
});

// Invalid Route
app.all("*", (req, res) => {
  res.status(404).json({
    success: false,
    message: "URL Not Found",
  });
});

// Set Headers For All The APIs
app.all("/*", (req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header(
    "Access-Control-Allow-Headers",
    "Content-Type,accept,authorization,X-Requested-With"
  );
  next();
});

// Central Error Handling
app.use((err, req, res, next) => {
  if (err.code === 11000) {
    console.error("MongoDB Duplication Error", err);
    return res.status(err.status || 500).json({
      success: false,
      message: "Data Is Already Exists",
    });
  } else {
    console.error("Server Error", err);
    return res.status(err.status || 500).json({
      success: false,
      message: err.message || "Something Went Wrong!",
    });
  }
});

// Server Side Events Error Handling
function gracefulShutDown(callback) {
  console.error("Performing Graceful Shutdown...");
  setTimeout(() => {
    callback();
  }, 3000);
}

process.on("uncaughtException", (err) => {
  console.error("Unhandled Thrown Error :- ", err);
  gracefulShutDown(() => {
    process.exit(1);
  });
}); // Handle Thrown Error In Code Which Is Not Caught In Catch Block

process.on("unhandledRejection", (reason, promise) => {
  console.error("Unhandled Rejection At :-", promise, "Reason :-", reason);
  gracefulShutDown(() => {
    process.exit(1);
  });
}); // Handle Unhandled Promise Rejections

// Creating Server Using Express App
const server = http.createServer(app);

server.listen(PORT, (err) => {
  if (err) {
    console.error("Failed to start server:", err);
    process.exit(1);
  } else {
    if (!process.env.OPENAI_API_KEY) {
      console.warn(
        "⚠️  Warning: OPENAI_API_KEY not set. Chat features will not work."
      );
    }
  }
});


