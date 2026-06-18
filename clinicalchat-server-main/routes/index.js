module.exports = {
  authRoutes: (app) => {
    app.use("/api/auth", require("./auth.routes"));
  },
  applicationRoutes: (app) => {
    app.use("/api", require("./app.routes"));
  },
  commonRoutes: (app) => {
    app.use("/api/common", require("./common.routes"));
  },
};


