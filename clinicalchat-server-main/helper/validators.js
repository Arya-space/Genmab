/**
 * Input validation utilities for the Clinical Trials Application
 * Converts Python validators.py logic to JavaScript
 */

class Validators {
  /**
   * Validate NCT ID format
   * @param {string} nctId - NCT identifier to validate
   * @returns {boolean} True if valid
   */
  static validateNctId(nctId) {
    if (!nctId) {
      return false;
    }
    // NCT IDs should match pattern: NCT followed by 8 digits
    const pattern = /^NCT\d{8}$/;
    return pattern.test(nctId.toUpperCase());
  }

  /**
   * Validate date range
   * @param {string} fromDate - Start date in ISO format
   * @param {string} toDate - End date in ISO format
   * @returns {Object} {isValid: boolean, error: string|null}
   */
  static validateDateRange(fromDate, toDate) {
    // Treat empty strings as null/undefined
    const from = fromDate && fromDate.trim() !== "" ? fromDate : null;
    const to = toDate && toDate.trim() !== "" ? toDate : null;
    
    if (!from && !to) {
      return { isValid: true, error: null };
    }

    try {
      let fromDt = null;
      let toDt = null;

      if (from) {
        fromDt = new Date(from);
        if (isNaN(fromDt.getTime())) {
          return { isValid: false, error: `Invalid date format: ${from}` };
        }
      }

      if (to) {
        toDt = new Date(to);
        if (isNaN(toDt.getTime())) {
          return { isValid: false, error: `Invalid date format: ${to}` };
        }
      }

      if (fromDt && toDt && fromDt > toDt) {
        return { isValid: false, error: "From date must be before to date" };
      }

      return { isValid: true, error: null };
    } catch (err) {
      return { isValid: false, error: `Invalid date format: ${err.message}` };
    }
  }

  /**
   * Validate and sanitize pagination parameters
   * @param {any} page - Page number
   * @param {any} perPage - Items per page
   * @returns {Object} {page: number, per_page: number}
   */
  static validatePagination(page, perPage) {
    let pageNum = parseInt(page, 10) || 1;
    let perPageNum = parseInt(perPage, 10) || 20;

    // Ensure reasonable limits
    pageNum = Math.max(1, pageNum);
    perPageNum = Math.max(1, Math.min(100, perPageNum));

    return { page: pageNum, per_page: perPageNum };
  }

  /**
   * Validate study status values
   * @param {string|Array} status - Single status or list of statuses
   * @returns {Array} List of valid status values
   */
  static validateStudyStatus(status) {
    const validStatuses = [
      "RECRUITING",
      "NOT_YET_RECRUITING",
      "ACTIVE_NOT_RECRUITING",
      "COMPLETED",
      "ENROLLING_BY_INVITATION",
      "SUSPENDED",
      "TERMINATED",
      "WITHDRAWN",
    ];

    if (typeof status === "string") {
      status = [status];
    } else if (!Array.isArray(status)) {
      return [];
    }

    return status.filter((s) => validStatuses.includes(s));
  }

  /**
   * Validate study phase values
   * @param {string|Array} phase - Single phase or list of phases
   * @returns {Array} List of valid phase values
   */
  static validateStudyPhase(phase) {
    const validPhases = ["EARLY_PHASE1", "PHASE1", "PHASE2", "PHASE3", "PHASE4", "NA"];

    if (typeof phase === "string") {
      phase = [phase];
    } else if (!Array.isArray(phase)) {
      return [];
    }

    return phase.filter((p) => validPhases.includes(p));
  }

  /**
   * Validate study type values
   * @param {string|Array} studyType - Single type or list of types
   * @returns {Array} List of valid type values
   */
  static validateStudyType(studyType) {
    const validTypes = ["INTERVENTIONAL", "OBSERVATIONAL", "EXPANDED_ACCESS"];

    if (typeof studyType === "string") {
      studyType = [studyType];
    } else if (!Array.isArray(studyType)) {
      return [];
    }

    return studyType.filter((t) => validTypes.includes(t));
  }

  /**
   * Validate sex value
   * @param {string} sex - Sex value to validate
   * @returns {string|null} Valid sex value or null
   */
  static validateSex(sex) {
    const validValues = ["FEMALE", "MALE", "ALL", ""];
    return validValues.includes(sex) ? sex : null;
  }

  /**
   * Validate age group values
   * @param {string|Array} ageGroups - Single group or list of age groups
   * @returns {Array} List of valid age group values
   */
  static validateAgeGroups(ageGroups) {
    const validGroups = ["CHILD", "ADULT", "OLDER_ADULT"];

    if (typeof ageGroups === "string") {
      ageGroups = [ageGroups];
    } else if (!Array.isArray(ageGroups)) {
      return [];
    }

    return ageGroups.filter((g) => validGroups.includes(g));
  }

  /**
   * Validate funder type values
   * @param {string|Array} funderType - Single type or list of funder types
   * @returns {Array} List of valid funder type values
   */
  static validateFunderType(funderType) {
    const validTypes = ["NIH", "FED", "INDUSTRY", "OTHER"];

    if (typeof funderType === "string") {
      funderType = [funderType];
    } else if (!Array.isArray(funderType)) {
      return [];
    }

    return funderType.filter((f) => validTypes.includes(f));
  }

  /**
   * Sanitize search text input
   * @param {string} text - Text to sanitize
   * @param {number} maxLength - Maximum allowed length
   * @returns {string} Sanitized text
   */
  static sanitizeSearchText(text, maxLength = 500) {
    if (!text) {
      return "";
    }

    // Remove any potential MongoDB operators
    text = text.replace(/[${}]/g, "");

    // Trim whitespace
    text = text.trim();

    // Limit length
    if (text.length > maxLength) {
      text = text.substring(0, maxLength);
    }

    return text;
  }

  /**
   * Convert various inputs to boolean
   * @param {any} value - Value to convert
   * @returns {boolean} Boolean value
   */
  static validateBoolean(value) {
    if (typeof value === "boolean") {
      return value;
    }
    if (typeof value === "string") {
      return ["true", "1", "yes", "on"].includes(value.toLowerCase());
    }
    return Boolean(value);
  }

  /**
   * Validate hasResults filter value
   * @param {string} value - Value to validate
   * @returns {string|null} 'true', 'false', or null
   */
  static validateHasResults(value) {
    if (value === "true" || value === "false" || value === "") {
      return value || null;
    }
    return null;
  }

  /**
   * Validate complete filter dictionary
   * @param {Object} filters - Raw filters from request
   * @returns {Object} Validated filters dictionary
   */
  static validateFiltersComplete(filters) {
    const validated = {};

    // Text fields
    const textFields = {
      query: 2000, // Natural language query for semantic search (max 2000 chars)
      condition: 500,
      intervention: 500,
      location: 200,
      title: 500,
      outcome: 500,
      sponsor: 200,
      nctId: 11,
    };

    for (const [field, maxLen] of Object.entries(textFields)) {
      if (filters[field]) {
        const value = this.sanitizeSearchText(String(filters[field]), maxLen);
        if (value) {
          validated[field] = value;
        }
      }
    }

    // Array fields with validation
    if (filters.status) {
      const validatedStatus = this.validateStudyStatus(filters.status);
      if (validatedStatus.length > 0) {
        validated.status = validatedStatus;
      }
    }

    if (filters.studyType) {
      const validatedType = this.validateStudyType(filters.studyType);
      if (validatedType.length > 0) {
        validated.studyType = validatedType;
      }
    }

    if (filters.phase) {
      const validatedPhase = this.validateStudyPhase(filters.phase);
      if (validatedPhase.length > 0) {
        validated.phase = validatedPhase;
      }
    }

    if (filters.ageGroups) {
      const validatedAgeGroups = this.validateAgeGroups(filters.ageGroups);
      if (validatedAgeGroups.length > 0) {
        validated.ageGroups = validatedAgeGroups;
      }
    }

    if (filters.funderType) {
      const validatedFunderType = this.validateFunderType(filters.funderType);
      if (validatedFunderType.length > 0) {
        validated.funderType = validatedFunderType;
      }
    }

    // Sex validation
    if (filters.sex !== undefined && filters.sex !== null) {
      const sexValue = this.validateSex(filters.sex);
      if (sexValue !== null) {
        validated.sex = sexValue;
      }
    }

    // Boolean fields
    const boolFields = [
      "healthyVolunteers",
      "hasProtocol",
      "hasSAP",
      "hasICF",
      "fdaaa801Violation",
    ];

    for (const field of boolFields) {
      if (filters[field] !== undefined && filters[field] !== null) {
        validated[field] = this.validateBoolean(filters[field]);
      }
    }

    // Has Results special field
    if (filters.hasResults !== undefined && filters.hasResults !== null) {
      const result = this.validateHasResults(String(filters.hasResults));
      if (result !== null) {
        validated.hasResults = result;
      }
    }

    // Date validations
    const datePairs = [
      ["studyStartFrom", "studyStartTo"],
      ["primaryCompletionFrom", "primaryCompletionTo"],
    ];

    for (const [fromField, toField] of datePairs) {
      // Normalize empty strings to null
      const fromDate = filters[fromField] && filters[fromField].trim() !== "" ? filters[fromField] : null;
      const toDate = filters[toField] && filters[toField].trim() !== "" ? filters[toField] : null;

      const { isValid, error } = this.validateDateRange(fromDate, toDate);

      if (isValid) {
        if (fromDate) {
          validated[fromField] = fromDate;
        }
        if (toDate) {
          validated[toField] = toDate;
        }
      } else {
        console.warn(`Date validation error: ${error}`);
      }
    }

    // Pagination
    const { page, per_page } = this.validatePagination(
      filters.page,
      filters.per_page
    );
    validated.page = page;
    validated.per_page = per_page;

    // Semantic search flag
    if (filters.useSemanticSearch !== undefined) {
      validated.useSemanticSearch = Boolean(filters.useSemanticSearch);
    }

    // Max semantic results
    if (filters.maxSemanticResults !== undefined && filters.maxSemanticResults !== null) {
      const maxResults = parseInt(filters.maxSemanticResults, 10);
      if (!isNaN(maxResults) && maxResults >= 1 && maxResults <= 30000) {
        validated.maxSemanticResults = maxResults;
      }
    }

    return validated;
  }
}

module.exports = Validators;


