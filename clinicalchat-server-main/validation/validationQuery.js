const joi = require("joi");

module.exports = {
  // String validations
  reqString: joi.string().required().trim(),
  string: joi.string().allow("").trim(),

  // Email validation
  email: joi.string().email().required().trim().lowercase(),

  // Password validation
  reqPassword: joi.string().min(6).required(),

  // Phone validation
  reqPhone: joi.string().required().trim(),

  // Unique ID validation
  uniqueId: joi.string().required().trim(),

  // Boolean validation
  reqBoolean: joi.boolean().required(),

  // Integer validation
  reqInteger: joi.number().integer().required(),

  // Date validation - accepts ISO date, empty string, or null
  date: joi.alternatives().try(
    joi.date().iso(),
    joi.string().allow("", null),
    joi.valid("", null)
  ),

  // Array validation
  reqArray: joi.array().required().min(1),

  // Object validation
  reqObject: joi.object().required(),

  // Optional fields
  optionalString: joi.string().allow("", null).trim(),
  optionalInteger: joi.number().integer().allow(null),
  optionalBoolean: joi.boolean().allow(null),
  optionalArray: joi.array().allow(null),
  optionalObject: joi.object().allow(null),
};


