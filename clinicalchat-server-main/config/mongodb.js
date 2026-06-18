const mongoose = require("mongoose");
const {
  NODE_ENV,
  MONGODB_DEV_URL,
  MONGODB_STAGE_URL,
  MONGODB_PROD_URL,
  MONGO_DB_NAME,
} = require("../constants/env.constant");

let MONGODB_URL;

switch (NODE_ENV) {
  case "development":
    MONGODB_URL = MONGODB_DEV_URL;
    break;

  case "stage":
    MONGODB_URL = MONGODB_STAGE_URL;
    break;

  case "production":
    MONGODB_URL = MONGODB_PROD_URL;
    break;

  default:
    MONGODB_URL = MONGODB_DEV_URL;
    break;
}

const fullMongoUrl = MONGODB_URL.includes('?') 
  ? MONGODB_URL  // Already has database and authSource
  : MONGODB_URL.endsWith("/")
    ? `${MONGODB_URL}${MONGO_DB_NAME}?authSource=admin`
    : `${MONGODB_URL}/${MONGO_DB_NAME}?authSource=admin`;

mongoose.set("strictQuery", false);

const configOptions = {
  useNewUrlParser: true,
  useUnifiedTopology: true,
  serverSelectionTimeoutMS: 5000,
  socketTimeoutMS: 45000,
  maxPoolSize: 10,
};

const connectToMongoDB = async () => {
  mongoose
    .connect(fullMongoUrl, configOptions)
    .then(() => {
      console.log("MongoDB Is Connected...");
    })
    .catch((err) => {
      console.error("Failed To Connect With MongoDB", err);
    });

  mongoose.connection.on("connected", () => {
    console.log("Successfully Connected With MongoDB");
  });

  mongoose.connection.on("disconnected", () => {
    console.warn("Disconnected With MongoDB");
  });

  mongoose.connection.on("error", (error) => {
    console.error("Failed To Connecting MongoDB", error);
  });

  process.on("SIGINT", async () => {
    await mongoose.connection.close();
    process.exit(0);
  });
};

module.exports = connectToMongoDB();


