const mongoose = require("mongoose");

// Study schema - stores clinical trial data from ClinicalTrials.gov format
// This is a dynamic schema that can store any JSON structure
const studySchema = new mongoose.Schema(
  {},
  {
    versionKey: false,
    strict: false, // Allow dynamic fields
    collection: "studies", // Use the studies collection
  }
);

// Indexes for common search fields
studySchema.index({ "protocolSection.identificationModule.nctId": 1 });
studySchema.index({ "protocolSection.statusModule.overallStatus": 1 });
studySchema.index({ "protocolSection.designModule.studyType": 1 });
studySchema.index({ "protocolSection.designModule.phases": 1 });
studySchema.index({ hasResults: 1 });

const Study = mongoose.model("Study", studySchema);

module.exports = Study;


