const Study = require("../model/study.model");
const StudyQueryBuilder = require("../helper/studyQueryBuilder");
const Validators = require("../helper/validators");
const chromadbService = require("./chromadb.service");
const {
  DEFAULT_PER_PAGE,
  MAX_STUDIES_ESSENTIAL,
  MAX_STUDIES_ADVANCED,
} = require("../constants/env.constant");

/**
 * Parse query text to extract structured filters and clean the query for semantic search
 * Handles natural language variations like:
 * - "Search me all the clinical trials about lung cancer for only phase1 that comes after the may 5 2024"
 * - "lung cancer PHASE3 older than 05 may 2024"
 * - "diabetes treatment phase 2 after 2024-05-05"
 * 
 * @param {string} queryText - Raw query text from user
 * @returns {Object} { cleanedQuery: string, extractedFilters: Object }
 */
function parseQueryText(queryText) {
  if (!queryText || typeof queryText !== 'string') {
    return { cleanedQuery: '', extractedFilters: {} };
  }

  let cleanedQuery = queryText.trim();
  const extractedFilters = {};

  // Extract phase information (PHASE1, PHASE2, PHASE3, PHASE4, EARLY_PHASE1, NA)
  const validPhases = ['PHASE1', 'PHASE2', 'PHASE3', 'PHASE4', 'EARLY_PHASE1', 'NA'];
  const foundPhases = [];

  // Check for explicit phase mentions (PHASE1, PHASE2, etc.) - case insensitive
  const explicitPhasePattern = /\b(PHASE[1234]|EARLY_PHASE1|NA)\b/gi;
  let match;
  while ((match = explicitPhasePattern.exec(queryText)) !== null) {
    const phase = match[1].toUpperCase();
    if (validPhases.includes(phase) && !foundPhases.includes(phase)) {
      foundPhases.push(phase);
    }
  }

  // Enhanced phase patterns - handles variations like:
  // "phase1", "phase 1", "phase one", "only phase1", "for phase1", "phase I", "phase II", etc.
  const phasePatterns = [
    // Phase 1 variations
    { pattern: /\b(?:only\s+)?(?:for\s+)?(?:phase\s*)?(?:1|one|i|I)\b/gi, phase: 'PHASE1', removePattern: /\b(?:only\s+)?(?:for\s+)?(?:phase\s*)?(?:1|one|i|I)\b/gi },
    // Phase 2 variations
    { pattern: /\b(?:only\s+)?(?:for\s+)?(?:phase\s*)?(?:2|two|ii|II)\b/gi, phase: 'PHASE2', removePattern: /\b(?:only\s+)?(?:for\s+)?(?:phase\s*)?(?:2|two|ii|II)\b/gi },
    // Phase 3 variations
    { pattern: /\b(?:only\s+)?(?:for\s+)?(?:phase\s*)?(?:3|three|iii|III)\b/gi, phase: 'PHASE3', removePattern: /\b(?:only\s+)?(?:for\s+)?(?:phase\s*)?(?:3|three|iii|III)\b/gi },
    // Phase 4 variations
    { pattern: /\b(?:only\s+)?(?:for\s+)?(?:phase\s*)?(?:4|four|iv|IV)\b/gi, phase: 'PHASE4', removePattern: /\b(?:only\s+)?(?:for\s+)?(?:phase\s*)?(?:4|four|iv|IV)\b/gi },
    // Early Phase 1
    { pattern: /\bearly\s*phase\s*1\b/gi, phase: 'EARLY_PHASE1', removePattern: /\bearly\s*phase\s*1\b/gi },
    // Phase NA
    { pattern: /\bphase\s*na\b/gi, phase: 'NA', removePattern: /\bphase\s*na\b/gi },
  ];

  phasePatterns.forEach(({ pattern, phase, removePattern }) => {
    // Reset regex lastIndex to avoid state issues
    pattern.lastIndex = 0;
    if (pattern.test(queryText) && !foundPhases.includes(phase)) {
      foundPhases.push(phase);
      // Remove phase mentions from query for cleaner semantic search
      cleanedQuery = cleanedQuery.replace(removePattern, '');
    }
  });

  // Also remove explicit phase mentions
  cleanedQuery = cleanedQuery
    .replace(/\b(PHASE[1234]|EARLY_PHASE1|NA)\b/gi, '');

  if (foundPhases.length > 0) {
    extractedFilters.phase = foundPhases;
  }

  // Extract date information with enhanced patterns
  // Handles variations like:
  // - "after the may 5 2024", "comes after the may 5 2024", "that comes after may 5 2024"
  // - "older than 05 may 2024", "after 2024-05-05", "from 05/05/2024"
  // - "before", "newer than", "to", etc.
  
  const monthMap = {
    jan: '01', january: '01',
    feb: '02', february: '02',
    mar: '03', march: '03',
    apr: '04', april: '04',
    may: '05',
    jun: '06', june: '06',
    jul: '07', july: '07',
    aug: '08', august: '08',
    sep: '09', september: '09',
    oct: '10', october: '10',
    nov: '11', november: '11',
    dec: '12', december: '12',
  };

  function parseDate(dateStr) {
    if (!dateStr) return null;

    // Clean the date string - remove "the" article
    dateStr = dateStr.trim().replace(/^\s*the\s+/i, '').trim();

    // Try ISO format first (YYYY-MM-DD)
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      return dateStr;
    }

    // Try DD Month YYYY or DD MonthName YYYY (e.g., "05 may 2024", "5 may 2024", "may 5 2024")
    // Handle both "5 may 2024" and "may 5 2024" formats
    const dateWithMonthMatch1 = dateStr.match(/^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/i);
    if (dateWithMonthMatch1) {
      const [, day, monthName, year] = dateWithMonthMatch1;
      const month = monthMap[monthName.toLowerCase()];
      if (month) {
        return `${year}-${month}-${day.padStart(2, '0')}`;
      }
    }

    // Try Month DD YYYY format (e.g., "may 5 2024", "may 05 2024")
    const dateWithMonthMatch2 = dateStr.match(/^([a-z]+)\s+(\d{1,2})\s+(\d{4})$/i);
    if (dateWithMonthMatch2) {
      const [, monthName, day, year] = dateWithMonthMatch2;
      const month = monthMap[monthName.toLowerCase()];
      if (month) {
        return `${year}-${month}-${day.padStart(2, '0')}`;
      }
    }

    // Try DD-MM-YYYY or DD/MM/YYYY
    const dmyMatch = dateStr.match(/^(\d{1,2})[\s\/-](\d{1,2})[\s\/-](\d{4})$/);
    if (dmyMatch) {
      const [, day, month, year] = dmyMatch;
      return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
    }

    // Try YYYY-MM-DD format
    const ymdMatch = dateStr.match(/^(\d{4})[\s\/-](\d{1,2})[\s\/-](\d{1,2})$/);
    if (ymdMatch) {
      const [, year, month, day] = ymdMatch;
      return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
    }

    return null;
  }

  // Enhanced date patterns - handles more natural language variations
  // Patterns for "after", "comes after", "that comes after", "after the", etc.
  const dateAfterPatterns = [
    // "comes after the may 5 2024", "that comes after may 5 2024"
    /\b(?:that\s+)?(?:comes\s+)?after\s+(?:the\s+)?(\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{4}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}\s+\d{4}|\d{4}[\s\/-]\d{1,2}[\s\/-]\d{1,2}|\d{1,2}[\s\/-]\d{1,2}[\s\/-]\d{4})\b/gi,
    // "after the may 5 2024", "after may 5 2024"
    /\bafter\s+(?:the\s+)?(\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{4}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}\s+\d{4}|\d{4}[\s\/-]\d{1,2}[\s\/-]\d{1,2}|\d{1,2}[\s\/-]\d{1,2}[\s\/-]\d{4})\b/gi,
    // "older than", "from"
    /\b(?:older\s+than|from)\s+(?:the\s+)?(\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{4}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}\s+\d{4}|\d{4}[\s\/-]\d{1,2}[\s\/-]\d{1,2}|\d{1,2}[\s\/-]\d{1,2}[\s\/-]\d{4})\b/gi,
  ];

  // Check for "after" patterns (studyStartFrom)
  for (const pattern of dateAfterPatterns) {
    const match = cleanedQuery.match(pattern);
    if (match) {
      const fullMatch = match[0];
      // Extract date string - remove keywords and "the"
      let dateStr = fullMatch
        .replace(/\b(?:that\s+)?(?:comes\s+)?after\s+(?:the\s+)?/gi, '')
        .replace(/\bafter\s+(?:the\s+)?/gi, '')
        .replace(/\b(?:older\s+than|from)\s+(?:the\s+)?/gi, '')
        .trim();
      
      const parsedDate = parseDate(dateStr);
      if (parsedDate) {
        extractedFilters.studyStartFrom = parsedDate;
        // Remove the matched date phrase from cleaned query
        cleanedQuery = cleanedQuery.replace(pattern, '').trim();
        break; // Only match the first occurrence
      }
    }
  }

  // Patterns for "before", "newer than", "to", "comes before", etc.
  const dateBeforePatterns = [
    // "comes before", "that comes before"
    /\b(?:that\s+)?(?:comes\s+)?before\s+(?:the\s+)?(\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{4}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}\s+\d{4}|\d{4}[\s\/-]\d{1,2}[\s\/-]\d{1,2}|\d{1,2}[\s\/-]\d{1,2}[\s\/-]\d{4})\b/gi,
    // "before", "before the"
    /\bbefore\s+(?:the\s+)?(\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{4}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}\s+\d{4}|\d{4}[\s\/-]\d{1,2}[\s\/-]\d{1,2}|\d{1,2}[\s\/-]\d{1,2}[\s\/-]\d{4})\b/gi,
    // "newer than", "to"
    /\b(?:newer\s+than|to)\s+(?:the\s+)?(\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{4}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}\s+\d{4}|\d{4}[\s\/-]\d{1,2}[\s\/-]\d{1,2}|\d{1,2}[\s\/-]\d{1,2}[\s\/-]\d{4})\b/gi,
  ];

  // Check for "before" patterns (studyStartTo)
  for (const pattern of dateBeforePatterns) {
    const match = cleanedQuery.match(pattern);
    if (match) {
      const fullMatch = match[0];
      // Extract date string - remove keywords and "the"
      let dateStr = fullMatch
        .replace(/\b(?:that\s+)?(?:comes\s+)?before\s+(?:the\s+)?/gi, '')
        .replace(/\bbefore\s+(?:the\s+)?/gi, '')
        .replace(/\b(?:newer\s+than|to)\s+(?:the\s+)?/gi, '')
        .trim();
      
      const parsedDate = parseDate(dateStr);
      if (parsedDate) {
        extractedFilters.studyStartTo = parsedDate;
        // Remove the matched date phrase from cleaned query
        cleanedQuery = cleanedQuery.replace(pattern, '').trim();
        break; // Only match the first occurrence
      }
    }
  }

  // Remove common stop words and phrases that don't add semantic meaning
  // These are removed to improve semantic search quality
  const stopPhrases = [
    /\bsearch\s+me\s+all\s+the\b/gi,
    /\bsearch\s+for\s+all\s+the\b/gi,
    /\bsearch\s+all\s+the\b/gi,
    /\bsearch\s+me\b/gi,
    /\bsearch\s+for\b/gi,
    /\b(?:find|show|get|list|give)\s+me\s+(?:all\s+)?(?:the\s+)?/gi,
    /\b(?:find|show|get|list|give)\s+(?:all\s+)?(?:the\s+)?/gi,
    /\b(?:all\s+)?(?:the\s+)?clinical\s+trials\s+(?:about|for|on|regarding)\b/gi,
    /\bclinical\s+trials\s+(?:about|for|on|regarding)\b/gi,
    /\b(?:about|for|on|regarding)\s+the\b/gi,
    /\bthat\s+(?:comes|are|is|was)\b/gi,
    /\b(?:only|just)\s+(?:for|about|on)\b/gi,
  ];

  stopPhrases.forEach(pattern => {
    cleanedQuery = cleanedQuery.replace(pattern, ' ').trim();
  });

  // Clean up extra whitespace and remove leading/trailing words that don't add value
  cleanedQuery = cleanedQuery
    .replace(/\s+/g, ' ')
    .replace(/^(?:the|a|an)\s+/i, '')
    .replace(/\s+(?:the|a|an)$/i, '')
    .trim();

  return { cleanedQuery, extractedFilters };
}

// Projection for search results - only fetch fields needed for display
// This significantly improves query performance and reduces data transfer
const SEARCH_RESULTS_PROJECTION = {
  "protocolSection.identificationModule.nctId": 1,
  "protocolSection.identificationModule.briefTitle": 1,
  "protocolSection.statusModule.overallStatus": 1,
  "protocolSection.designModule.studyType": 1,
  "protocolSection.designModule.phases": 1,
  "protocolSection.sponsorCollaboratorsModule.leadSponsor.name": 1,
  "hasResults": 1,
  "_id": 0, // Exclude _id to reduce size
};

/**
 * Semantic search by text description
 * @param {string} query - Search query/description text
 * @param {Object} filters - Optional filters to refine results
 * @returns {Object} Search results with pagination
 */
async function semanticSearchByText(query, filters = {}) {
  try {
    // Validate that ChromaDB is available
    if (!chromadbService.isAvailable()) {
      throw new Error('Semantic search is not available. ChromaDB service is not initialized.');
    }

    // Validate query text
    if (!query || typeof query !== 'string' || query.trim().length === 0) {
      throw new Error('Search query is required and must be a non-empty string');
    }

    // Parse query text to extract structured filters (phase, dates, etc.)
    const { cleanedQuery, extractedFilters } = parseQueryText(query);
    
    // Debug logging to see what was extracted
    if (Object.keys(extractedFilters).length > 0) {
    }

    // Use cleaned query for semantic search (without extracted filters)
    // This ensures semantic search focuses on the actual condition/topic
    const semanticQuery = cleanedQuery.trim() || query.trim(); // Fallback to original if cleaned is empty

    // Merge extracted filters with explicitly provided filters
    // Strategy:
    // 1. For arrays (phase, status, etc.): Combine both (OR logic) - include values from both query and body
    // 2. For strings: Body value overrides if non-empty, otherwise use extracted
    // 3. For dates/other: Body value overrides if provided, otherwise use extracted
    const mergedFilters = { ...extractedFilters };
    
    // Merge request filters with extracted filters
    for (const key in filters) {
      const requestValue = filters[key];
      const extractedValue = extractedFilters[key];
      
      // For arrays: combine both extracted and request values (OR logic)
      // This allows query text and body filters to work together
      if (Array.isArray(requestValue)) {
        if (requestValue.length > 0 && extractedValue && Array.isArray(extractedValue) && extractedValue.length > 0) {
          // Combine both arrays, remove duplicates
          const combined = [...new Set([...extractedValue, ...requestValue])];
          mergedFilters[key] = combined;
        } else if (requestValue.length > 0) {
          // Only request has values
          mergedFilters[key] = requestValue;
        } else if (extractedValue && Array.isArray(extractedValue) && extractedValue.length > 0) {
          // Only extracted has values
          mergedFilters[key] = extractedValue;
        }
      }
      // For strings: body value overrides if non-empty, otherwise use extracted
      else if (typeof requestValue === 'string') {
        if (requestValue.trim() !== '') {
          mergedFilters[key] = requestValue;
        } else if (extractedValue !== null && extractedValue !== undefined) {
          // Keep extracted value if request is empty string
          if (typeof extractedValue === 'string' && extractedValue.trim() !== '') {
            mergedFilters[key] = extractedValue;
          } else if (typeof extractedValue !== 'string') {
            // For non-string extracted values (like dates), keep them
            mergedFilters[key] = extractedValue;
          }
        }
      }
      // For other types (dates, booleans, numbers, etc.): body value overrides if provided
      else if (requestValue !== null && requestValue !== undefined && requestValue !== '') {
        mergedFilters[key] = requestValue;
      } else if (extractedValue !== null && extractedValue !== undefined && extractedValue !== '') {
        // Keep extracted value if request is null/undefined/empty
        mergedFilters[key] = extractedValue;
      }
    }
    
    // Also include any request filters that weren't in extracted filters
    for (const key in filters) {
      if (!(key in mergedFilters)) {
        const requestValue = filters[key];
        // Only add non-empty values
        if (Array.isArray(requestValue) && requestValue.length > 0) {
          mergedFilters[key] = requestValue;
        } else if (typeof requestValue === 'string' && requestValue.trim() !== '') {
          mergedFilters[key] = requestValue;
        } else if (requestValue !== null && requestValue !== undefined && requestValue !== '') {
          mergedFilters[key] = requestValue;
        }
      }
    }
    
    // Build filters object with the cleaned query as condition for semantic search
    const searchFilters = {
      condition: semanticQuery, // Use cleaned query for semantic search
      useSemanticSearch: true, // Force semantic search
      ...mergedFilters, // Include extracted and explicit filters
    };

    // Validate filters
    const validatedFilters = Validators.validateFiltersComplete(searchFilters);

    // Perform semantic search
    return await semanticSearchStudies(validatedFilters);
  } catch (err) {
    console.error("Semantic search by text error:", err);
    throw err;
  }
}

module.exports = {
  /**
   * Search studies based on filters
   * @param {Object} filters - Search filters
   * @returns {Object} Search results with pagination
   */
  searchStudies: async (filters) => {
    try {
      // Validate filters
      const validatedFilters = Validators.validateFiltersComplete(filters);
      
      // Check if query text is provided - if so, use semantic search
      const hasQueryText = validatedFilters.query && 
                          typeof validatedFilters.query === 'string' && 
                          validatedFilters.query.trim().length > 0;
      
      // Check if semantic search is explicitly requested or query text is provided
      const useSemantic = validatedFilters.useSemanticSearch === true || hasQueryText;
      
      // If query text is provided, use semantic search by text
      if (hasQueryText && chromadbService.isAvailable()) {
        // Extract query and exclude it from filters to avoid duplication
        const { query, ...filtersWithoutQuery } = validatedFilters;
        return await semanticSearchByText(query.trim(), filtersWithoutQuery);
      }
      
      // If semantic search is explicitly enabled (without query text), use condition-based semantic search
      if (useSemantic && chromadbService.isAvailable() && validatedFilters.condition) {
        return await semanticSearchStudies(validatedFilters);
      }

      // Otherwise use traditional keyword search
      // Build MongoDB query
      const query = StudyQueryBuilder.buildQueryFromFilters(validatedFilters);

      // Get pagination parameters
      const page = validatedFilters.page || 1;
      const perPage = validatedFilters.per_page || DEFAULT_PER_PAGE;
      const skip = (page - 1) * perPage;

      // Execute query with projection to fetch only necessary fields
      // This significantly improves performance by reducing data transfer
      const total = await Study.countDocuments(query);
      const results = await Study.find(query, SEARCH_RESULTS_PROJECTION)
        .skip(skip)
        .limit(perPage)
        .lean();

      // Transform simplified flat structure to expected nested format for frontend compatibility
      const preparedResults = results.map((result) => {
        return {
          protocolSection: {
            identificationModule: {
              nctId: result.nct_id || null,
              briefTitle: result.title || null,
            },
            statusModule: {
              overallStatus: result.status || null,
            },
            designModule: {
              studyType: 'INTERVENTIONAL',
              phases: [],
            },
            sponsorCollaboratorsModule: {
              leadSponsor: {
                name: 'N/A',
              },
            },
          },
          hasResults: false,
          _original: result  // Keep original flat data for internal use
        };
      });

      return {
        total,
        page,
        per_page: perPage,
        total_pages: Math.ceil(total / perPage),
        results: preparedResults,
        searchType: 'keyword',
      };
    } catch (err) {
      console.error("Search error:", err);
      throw err;
    }
  },

  /**
   * Get a single study by NCT ID
   * @param {string} nctId - NCT identifier
   * @returns {Object|null} Study document or null
   */
  getStudyByNctId: async (nctId) => {
    try {
      const study = await Study.findOne({
        "nct_id": nctId.toUpperCase(),
      }).lean();

      if (study) {
        return StudyQueryBuilder.prepareForJson(study);
      }

      return null;
    } catch (err) {
      console.error(`Error fetching study ${nctId}:`, err);
      throw err;
    }
  },

  /**
   * Get filtered studies for chat analysis
   * @param {Object} filters - Search filters
   * @param {boolean} advancedMode - Whether to use full data or essential fields
   * @returns {Array} Tuple of [processed_studies, total_count]
   */
  getFilteredStudiesForChat: async (filters, advancedMode = false) => {
    try {
      // Validate filters
      const validatedFilters = Validators.validateFiltersComplete(filters);
      
      // Build query from filters
      const query = StudyQueryBuilder.buildQueryFromFilters(validatedFilters);

      // Get total count
      const totalCount = await Study.countDocuments(query);

      // Determine limit based on mode
      const maxStudies = advancedMode
        ? MAX_STUDIES_ADVANCED
        : MAX_STUDIES_ESSENTIAL;
      const limit = Math.min(totalCount, maxStudies);

      // Fetch studies
      const studies = await Study.find(query).limit(limit).lean();

      // Process based on mode
      let processedStudies;
      if (advancedMode) {
        // Use complete data - just remove _id
        processedStudies = studies.map((study) => {
          const { _id, ...studyData } = study;
          return studyData;
        });
      } else {
        // Use essential fields only
        processedStudies = studies.map((study) =>
          StudyQueryBuilder.extractEssentialFields(study)
        );
      }

      return [processedStudies, totalCount];
    } catch (err) {
      console.error("Error getting filtered studies:", err);
      throw err;
    }
  },

  /**
   * Semantic search by text description
   * @param {string} query - Search query/description text
   * @param {Object} filters - Optional filters to refine results
   * @returns {Object} Search results with pagination
   */
  semanticSearchByText,

  /**
   * Get statistics about the studies
   * @param {Object} filters - Optional filters to apply
   * @returns {Object} Statistics object
   */
  getStatistics: async (filters = {}) => {
    try {
      // Validate filters if provided
      const validatedFilters = filters && Object.keys(filters).length > 0
        ? Validators.validateFiltersComplete(filters)
        : {};
      
      const query = Object.keys(validatedFilters).length > 0
        ? StudyQueryBuilder.buildQueryFromFilters(validatedFilters)
        : {};

      // Basic counts
      const total = await Study.countDocuments(query);

      // Status distribution
      const statusDist = await Study.aggregate([
        { $match: query },
        {
          $group: {
            _id: "$protocolSection.statusModule.overallStatus",
            count: { $sum: 1 },
          },
        },
      ]);

      // Phase distribution
      const phaseDist = await Study.aggregate([
        { $match: query },
        { $unwind: "$protocolSection.designModule.phases" },
        {
          $group: {
            _id: "$protocolSection.designModule.phases",
            count: { $sum: 1 },
          },
        },
      ]);

      return {
        total,
        status_distribution: statusDist,
        phase_distribution: phaseDist,
      };
    } catch (err) {
      console.error("Error getting statistics:", err);
      throw err;
    }
  },
};

/**
 * Semantic search using RAG/embeddings
 * 
 * This function matches the Python script's search approach (script.py lines 298-322):
 * 1. Generates embedding for query text using all-MiniLM-L6-v2 with normalization
 * 2. Queries ChromaDB with semantic similarity search
 * 3. Applies filters in ChromaDB (where supported) and MongoDB (for complex filters)
 * 
 * Key differences from Python script:
 * - Phase filtering: Python script includes phase in ChromaDB filters, but since phase is stored
 *   as comma-separated string (e.g., "PHASE1, PHASE3"), exact matching won't work correctly.
 *   We filter phase in MongoDB instead, which correctly matches against the phases array.
 * - Additional filters: We support more filters (city, state) and handle multiple statuses/phases
 *   by filtering in MongoDB after getting semantic results.
 * 
 * @param {Object} filters - Search filters
 * @returns {Object} Search results with pagination
 */
async function semanticSearchStudies(filters) {
  try {
    // Similarity threshold: filter out results with distance > threshold
    // Distance is cosine distance (0 = identical, 1 = completely different)
    // Lower distance = higher similarity
    // Default: 0.45 (allows results with similarity >= 0.55, i.e., distance <= 0.45)
    // This provides better precision by filtering out less relevant results
    // Can be overridden via filters.similarityThreshold
    const defaultSimilarityThreshold = 0.45;
    const similarityThreshold = (filters.similarityThreshold !== undefined && filters.similarityThreshold !== null)
      ? parseFloat(filters.similarityThreshold)
      : defaultSimilarityThreshold;
    
    // Ensure threshold is in valid range [0, 1]
    const validThreshold = Math.max(0, Math.min(1, similarityThreshold));
    
    // Get the condition search query for semantic search
    const condition = filters.condition || '';
    if (!condition) {
      throw new Error('Please enter a condition for semantic search');
    }

    // Get pagination settings
    const page = filters.page || 1;
    const perPage = filters.per_page || DEFAULT_PER_PAGE;

    // Get user-specified maximum results (default: 500, reduced from 1000 for better precision)
    // Lower values = more precise results, higher values = more comprehensive but may include less relevant results
    // Check for undefined/null explicitly to allow 0 values if needed
    const rawMaxResults = filters.maxSemanticResults;
    const maxResults = (rawMaxResults !== undefined && rawMaxResults !== null) 
      ? parseInt(rawMaxResults, 10) || 500
      : 500;
    
    // Ensure it's within valid range
    const validMaxResults = Math.max(1, Math.min(maxResults, 30000));
    
    // Build ChromaDB filters from available metadata filters
    // Note: ChromaDB stores phase as comma-separated string (e.g., "PHASE1, PHASE3")
    // So we can't do exact phase filtering in ChromaDB - we'll filter in MongoDB instead
    // ChromaDB can filter on: country, status, study_type, sex, city, state
    const chromaFilters = {};
    
    // Status filter - ChromaDB stores exact status value
    if (filters.status && Array.isArray(filters.status) && filters.status.length > 0) {
      // ChromaDB status filter - use first status if multiple (ChromaDB doesn't support $in)
      chromaFilters.status = filters.status[0];
    }
    
    // Phase filter - NOT applied in ChromaDB because phase is stored as comma-separated string
    // We'll filter by phase in MongoDB after getting results from ChromaDB
    // This ensures we match studies that have the phase in their comma-separated phase string
    
    // Study Type filter - ChromaDB stores exact study_type value
    if (filters.studyType && Array.isArray(filters.studyType) && filters.studyType.length > 0) {
      chromaFilters.study_type = filters.studyType[0];
    }
    
    // Sex filter - ChromaDB stores exact sex value
    if (filters.sex && filters.sex !== "ALL" && filters.sex !== "") {
      chromaFilters.sex = filters.sex;
    }
    
    // Location filter - Try to extract city or state from location string
    if (filters.location) {
      const locationLower = filters.location.toLowerCase();
      if (locationLower.includes(',')) {
        const parts = locationLower.split(',');
        if (parts.length >= 2) {
          chromaFilters.city = parts[0].trim();
          chromaFilters.state = parts[1].trim();
        } else {
          chromaFilters.city = locationLower.trim();
        }
      } else {
        chromaFilters.city = locationLower.trim();
      }
    }

    // Use user-specified maximum results
    // If the requested size is too large, we'll retry with smaller sizes
    let currentBatchSize = validMaxResults;
    let searchResult;
    let retryCount = 0;
    const maxRetries = 5;
    const MIN_BATCH_SIZE = 1000;
    
    while (retryCount <= maxRetries) {
      try {
        searchResult = await chromadbService.semanticSearch(condition, {
          nResults: currentBatchSize,
          filters: chromaFilters
        });
        
        // If successful, break out of retry loop
        if (searchResult.success) {
          break;
        }
        
        // Check if error is due to too many results
        const errorMessage = searchResult.message || '';
        const isTooManyError = errorMessage.includes('too many') || 
                               errorMessage.includes('server encountered an error') ||
                               errorMessage.includes('Requested too many');
        
        // If failed but not due to size, break
        if (!isTooManyError) {
          break;
        }
        
        // If failed due to too many results and we can retry
        if (isTooManyError && currentBatchSize > MIN_BATCH_SIZE && retryCount < maxRetries) {
          retryCount++;
          // Reduce by half, but not below minimum
          currentBatchSize = Math.max(Math.floor(currentBatchSize / 2), MIN_BATCH_SIZE);
          console.warn(`Requested ${validMaxResults} results but ChromaDB failed, retrying with ${currentBatchSize} (attempt ${retryCount}/${maxRetries})`);
          continue;
        }
        
        // Can't retry anymore
        break;
      } catch (err) {
        // If error suggests too many results, retry with smaller batch
        const errorMessage = err.message || '';
        const isTooManyError = errorMessage.includes('too many') || 
                               errorMessage.includes('server encountered an error') ||
                               errorMessage.includes('Requested too many');
        
        if (isTooManyError && currentBatchSize > MIN_BATCH_SIZE && retryCount < maxRetries) {
          retryCount++;
          currentBatchSize = Math.max(Math.floor(currentBatchSize / 2), MIN_BATCH_SIZE);
          console.warn(`ChromaDB query error, retrying with ${currentBatchSize} results (attempt ${retryCount}/${maxRetries}):`, errorMessage);
          continue;
        }
        // Otherwise, rethrow the error
        throw err;
      }
    }
    
    if (!searchResult || !searchResult.success) {
      console.error('Semantic search failed:', searchResult?.message || 'Unknown error');
      return {
        total: 0,
        page: page,
        per_page: perPage,
        total_pages: 0,
        results: [],
        searchType: 'semantic',
      };
    }
    
    // Extract NCT IDs from results, filtering by similarity threshold
    // Distance: 0 = identical, 1 = completely different
    // We keep results where distance <= threshold (i.e., similarity >= 1 - threshold)
    const allResults = searchResult.results && Array.isArray(searchResult.results) 
      ? searchResult.results 
      : [];
    
    // Filter by similarity threshold and preserve order (ChromaDB returns best matches first)
    const filteredResults = allResults
      .filter(result => {
        // Keep results with valid distance that meets threshold
        if (result.distance === null || result.distance === undefined) {
          // If distance is missing, include it (shouldn't happen, but be safe)
          return true;
        }
        // Distance should be <= threshold (lower distance = higher similarity)
        return result.distance <= validThreshold;
      })
      // Sort by distance (ascending) to ensure best matches first
      .sort((a, b) => {
        const distA = a.distance !== null && a.distance !== undefined ? a.distance : 1;
        const distB = b.distance !== null && b.distance !== undefined ? b.distance : 1;
        return distA - distB;
      });
    
    // Create a map of NCT ID to relevance order for sorting MongoDB results
    const nctIdToOrder = new Map();
    filteredResults.forEach((result, index) => {
      if (result.nctId) {
        nctIdToOrder.set(result.nctId.toUpperCase(), index);
      }
    });
    
    // Extract NCT IDs from filtered results (preserving relevance order)
    const nctIds = filteredResults
      .map(result => result.nctId)
      .filter(nctId => nctId != null && nctId !== '');
    
    const totalFetched = allResults.length;
    const afterThresholdFilter = filteredResults.length;
    const finalCount = nctIds.length;
    
    if (totalFetched > afterThresholdFilter) {
      console.log(`Semantic search: fetched ${totalFetched} results, ${afterThresholdFilter} passed similarity threshold (${validThreshold}), ${finalCount} valid NCT IDs`);
    } else {
      console.log(`Semantic search: fetched ${totalFetched} results, ${finalCount} valid NCT IDs`);
    }
    
    const actualResultsCount = finalCount;
    const requestedCount = validMaxResults;
    
    if (actualResultsCount < requestedCount && currentBatchSize < validMaxResults) {
      console.log(`Fetched ${actualResultsCount} semantic search results (requested ${requestedCount}, but ChromaDB could only handle ${currentBatchSize})`);
    }

    if (!nctIds || nctIds.length === 0) {
      return {
        total: 0,
        page: page,
        per_page: perPage,
        total_pages: 0,
        results: [],
        searchType: 'semantic',
      };
    }

    // Build MongoDB query starting with semantic search results
    const query = {
      "protocolSection.identificationModule.nctId": { $in: nctIds }
    };

    // Collect all $or conditions to combine them properly
    const orConditions = [];

    // Apply ALL remaining filters using StudyQueryBuilder logic
    // This ensures all filters work exactly like normal search
    
    // Status (already filtered in ChromaDB, but apply again for multiple statuses)
    if (filters.status && Array.isArray(filters.status) && filters.status.length > 0) {
      query["protocolSection.statusModule.overallStatus"] = { $in: filters.status };
    }

    // Study Type
    if (filters.studyType && Array.isArray(filters.studyType) && filters.studyType.length > 0) {
      query["protocolSection.designModule.studyType"] = { $in: filters.studyType };
    }

    // Phase
    if (filters.phase && Array.isArray(filters.phase) && filters.phase.length > 0) {
      query["protocolSection.designModule.phases"] = {
        $elemMatch: { $in: filters.phase }
      };
    }

    // Sex
    if (filters.sex && filters.sex !== "ALL" && filters.sex !== "") {
      query["protocolSection.eligibilityModule.sex"] = filters.sex;
    }

    // Age Groups
    if (filters.ageGroups && Array.isArray(filters.ageGroups) && filters.ageGroups.length > 0) {
      query["protocolSection.eligibilityModule.stdAges"] = {
        $elemMatch: { $in: filters.ageGroups }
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
        $in: filters.funderType
      };
    }

    // Location (more comprehensive than ChromaDB filter)
    if (filters.location) {
      const locationRegex = { $regex: filters.location, $options: "i" };
      orConditions.push(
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

    // Title or Acronym
    if (filters.title) {
      const titleRegex = { $regex: filters.title, $options: "i" };
      orConditions.push(
        { "protocolSection.identificationModule.briefTitle": titleRegex },
        { "protocolSection.identificationModule.officialTitle": titleRegex },
        { "protocolSection.identificationModule.acronym": titleRegex }
      );
    }

    // Intervention
    if (filters.intervention) {
      query["protocolSection.armsInterventionsModule.interventions.name"] = {
        $regex: filters.intervention,
        $options: "i"
      };
    }

    // Lead Sponsor
    if (filters.sponsor) {
      query["protocolSection.sponsorCollaboratorsModule.leadSponsor.name"] = {
        $regex: filters.sponsor,
        $options: "i"
      };
    }

    // Outcome Measure
    if (filters.outcome) {
      const outcomeRegex = { $regex: filters.outcome, $options: "i" };
      orConditions.push(
        { "protocolSection.outcomesModule.primaryOutcomes.measure": outcomeRegex },
        { "protocolSection.outcomesModule.secondaryOutcomes.measure": outcomeRegex }
      );
    }

    // NCT Number
    if (filters.nctId) {
      query["protocolSection.identificationModule.nctId"] = filters.nctId.toUpperCase();
    }

    // FDAAA 801 Violation
    if (filters.fdaaa801Violation) {
      query["protocolSection.oversightModule.fdaaa801Violation"] = true;
    }

    // Combine all $or conditions into a single $or array if any exist
    if (orConditions.length > 0) {
      query.$or = orConditions;
    }

    // Get matching studies from MongoDB
    const total = await Study.countDocuments(query);

    // Fetch all matching results (we'll sort and paginate in memory to preserve relevance order)
    const allMatchingResults = await Study.find(query, SEARCH_RESULTS_PROJECTION)
      .lean();
    
    // Sort results by relevance order from ChromaDB (best matches first)
    const sortedResults = allMatchingResults.sort((a, b) => {
      const nctIdA = a.protocolSection?.identificationModule?.nctId?.toUpperCase();
      const nctIdB = b.protocolSection?.identificationModule?.nctId?.toUpperCase();
      
      const orderA = nctIdToOrder.has(nctIdA) ? nctIdToOrder.get(nctIdA) : Number.MAX_SAFE_INTEGER;
      const orderB = nctIdToOrder.has(nctIdB) ? nctIdToOrder.get(nctIdB) : Number.MAX_SAFE_INTEGER;
      
      return orderA - orderB;
    });
    
    // Apply pagination after sorting
    const skip = (page - 1) * perPage;
    const results = sortedResults.slice(skip, skip + perPage);

    // Convert to frontend format
    const preparedResults = results.map((result) => {
      const ps = result.protocolSection || {};
      return {
        protocolSection: {
          identificationModule: {
            nctId: ps.identificationModule?.nctId || null,
            briefTitle: ps.identificationModule?.briefTitle || null,
          },
          statusModule: {
            overallStatus: ps.statusModule?.overallStatus || null,
          },
          designModule: {
            studyType: ps.designModule?.studyType || null,
            phases: ps.designModule?.phases || [],
          },
          sponsorCollaboratorsModule: {
            leadSponsor: {
              name: ps.sponsorCollaboratorsModule?.leadSponsor?.name || null,
            },
          },
        },
        hasResults: result.hasResults || false,
      };
    });

    return {
      total,
      page,
      per_page: perPage,
      total_pages: Math.ceil(total / perPage),
      results: preparedResults,
      searchType: 'semantic',
    };
  } catch (err) {
    console.error("Semantic search error:", err);
    throw err;
  }
}

