/**
 * Build MongoDB query from search filters
 * Converts Python StudyModel.build_query_from_filters logic to JavaScript
 */
class StudyQueryBuilder {
  /**
   * Build MongoDB query from filters
   * @param {Object} filters - Filter object
   * @returns {Object} MongoDB query
   */
  static buildQueryFromFilters(filters) {
    const query = {};

    // Condition or Disease - works with simplified flat structure
    if (filters.condition) {
      query["conditions"] = {
        $regex: filters.condition,
        $options: "i",
      };
    }

    // Intervention/Treatment - works with simplified flat structure
    if (filters.intervention) {
      query["interventions"] = {
        $in: Array.isArray(filters.intervention) ? filters.intervention : [filters.intervention]
      };
    }

    // Study Status - works with simplified flat structure
    if (filters.status && Array.isArray(filters.status) && filters.status.length > 0) {
      query["status"] = {
        $in: filters.status,
      };
    }

    // Study Type
    if (filters.studyType && Array.isArray(filters.studyType) && filters.studyType.length > 0) {
      query["protocolSection.designModule.studyType"] = {
        $in: filters.studyType,
      };
    }

    // Study Phase
    if (filters.phase && Array.isArray(filters.phase) && filters.phase.length > 0) {
      query["protocolSection.designModule.phases"] = {
        $elemMatch: { $in: filters.phase },
      };
    }

    // Sex
    if (filters.sex && filters.sex !== "ALL" && filters.sex !== "") {
      query["protocolSection.eligibilityModule.sex"] = filters.sex;
    }

    // Age Groups
    if (filters.ageGroups && Array.isArray(filters.ageGroups) && filters.ageGroups.length > 0) {
      query["protocolSection.eligibilityModule.stdAges"] = {
        $elemMatch: { $in: filters.ageGroups },
      };
    }

    // Healthy Volunteers
    if (filters.healthyVolunteers) {
      query["protocolSection.eligibilityModule.healthyVolunteers"] = true;
    }

    // Study Results
    if (filters.hasResults === "true") {
      query.hasResults = true;
    } else if (filters.hasResults === "false") {
      query.hasResults = false;
    }

    // Study Documents
    if (filters.hasProtocol) {
      query["documentSection.largeDocumentModule.largeDocs.hasProtocol"] = true;
    }
    if (filters.hasSAP) {
      query["documentSection.largeDocumentModule.largeDocs.hasSap"] = true;
    }
    if (filters.hasICF) {
      query["documentSection.largeDocumentModule.largeDocs.hasIcf"] = true;
    }

    // Funder Type
    if (filters.funderType && Array.isArray(filters.funderType) && filters.funderType.length > 0) {
      query["protocolSection.sponsorCollaboratorsModule.leadSponsor.class"] = {
        $in: filters.funderType,
      };
    }

    // Location
    if (filters.location) {
      const locationRegex = { $regex: filters.location, $options: "i" };
      if (!query.$or) {
        query.$or = [];
      }
      query.$or.push(
        { "protocolSection.contactsLocationsModule.locations.country": locationRegex },
        { "protocolSection.contactsLocationsModule.locations.city": locationRegex },
        { "protocolSection.contactsLocationsModule.locations.state": locationRegex }
      );
    }

    // Date Ranges
    const dateFields = {
      studyStart: "protocolSection.statusModule.startDateStruct.date",
      primaryCompletion: "protocolSection.statusModule.primaryCompletionDateStruct.date",
    };

    for (const [filterKey, fieldPath] of Object.entries(dateFields)) {
      const fromDate = filters[`${filterKey}From`];
      const toDate = filters[`${filterKey}To`];

      // Only add date filter if at least one date is provided and not null/empty
      const hasFromDate = fromDate && (typeof fromDate === 'string' ? fromDate.trim() !== '' : fromDate !== null);
      const hasToDate = toDate && (typeof toDate === 'string' ? toDate.trim() !== '' : toDate !== null);
      
      if (hasFromDate || hasToDate) {
        query[fieldPath] = {};
        if (hasFromDate) {
          query[fieldPath].$gte = fromDate;
        }
        if (hasToDate) {
          query[fieldPath].$lte = toDate;
        }
      }
    }

    // Title - works with simplified flat structure
    if (filters.title) {
      query["title"] = {
        $regex: filters.title,
        $options: "i"
      };
    }

    // Lead Sponsor
    if (filters.sponsor) {
      query["protocolSection.sponsorCollaboratorsModule.leadSponsor.name"] = {
        $regex: filters.sponsor,
        $options: "i",
      };
    }

    // Outcome Measure
    if (filters.outcome) {
      const outcomeRegex = { $regex: filters.outcome, $options: "i" };
      if (!query.$or) {
        query.$or = [];
      }
      query.$or.push(
        { "protocolSection.outcomesModule.primaryOutcomes.measure": outcomeRegex },
        { "protocolSection.outcomesModule.secondaryOutcomes.measure": outcomeRegex }
      );
    }

    // NCT Number - works with simplified flat structure
    if (filters.nctId) {
      query["nct_id"] = filters.nctId.toUpperCase();
    }

    // FDAAA 801 Violation
    if (filters.fdaaa801Violation) {
      query["protocolSection.oversightModule.fdaaa801Violation"] = true;
    }

    return query;
  }

  /**
   * Extract essential fields from a study to reduce token usage
   * @param {Object} study - Study document
   * @returns {Object} Essential fields only
   */
  static extractEssentialFields(study) {
    const ps = study.protocolSection || {};

    // Identification
    const ident = ps.identificationModule || {};
    const nctId = ident.nctId || "N/A";
    const title = ident.briefTitle || "N/A";

    // Status
    const statusMod = ps.statusModule || {};
    const status = statusMod.overallStatus || "N/A";

    // Design
    const design = ps.designModule || {};
    const studyType = design.studyType || "N/A";
    const phases = design.phases || [];

    // Conditions
    const conditions = (ps.conditionsModule || {}).conditions || [];

    // Interventions
    const interventionsList = (ps.armsInterventionsModule || {}).interventions || [];
    const interventions = interventionsList
      .slice(0, 3)
      .map((i) => i.name || "")
      .filter(Boolean);

    // Outcomes - just the first primary outcome
    const outcomes = ps.outcomesModule || {};
    const primaryOutcomes = outcomes.primaryOutcomes || [];
    const primaryOutcome =
      primaryOutcomes.length > 0 ? primaryOutcomes[0].measure || "N/A" : "N/A";

    // Sponsor
    const sponsorMod = ps.sponsorCollaboratorsModule || {};
    const sponsor = (sponsorMod.leadSponsor || {}).name || "N/A";

    // Enrollment
    const enrollment = (design.enrollmentInfo || {}).count || "N/A";

    // Eligibility
    const eligibility = ps.eligibilityModule || {};
    const sex = eligibility.sex || "N/A";
    const minAge = eligibility.minimumAge || "N/A";
    const maxAge = eligibility.maximumAge || "N/A";

    // Locations - just countries
    const locations = (ps.contactsLocationsModule || {}).locations || [];
    const countries = [
      ...new Set(locations.map((loc) => loc.country).filter(Boolean)),
    ].slice(0, 5);

    return {
      nctId,
      title,
      status,
      studyType,
      phases,
      conditions: conditions.slice(0, 5),
      interventions,
      primaryOutcome,
      sponsor,
      enrollment,
      eligibility: {
        sex,
        ageRange: `${minAge} to ${maxAge}`,
      },
      countries,
    };
  }

  /**
   * Prepare study data for JSON serialization
   * @param {Object} study - Study document
   * @returns {Object} Prepared study
   */
  static prepareForJson(study) {
    if (study._id) {
      study._id = study._id.toString();
    }
    return study;
  }
}

module.exports = StudyQueryBuilder;


