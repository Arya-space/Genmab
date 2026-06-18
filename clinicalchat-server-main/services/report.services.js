/**
 * Report generation service for clinical trial protocol reports
 * Generates comprehensive protocol research reports based on similar trials
 */

const Study = require("../model/study.model");
const StudyQueryBuilder = require("../helper/studyQueryBuilder");
const { OpenAI } = require("openai");
const { marked } = require("marked");
const { OPENAI_API_KEY, OPENAI_MODEL_ADVANCED, OPENAI_MAX_TOKENS_ADVANCED, OPENAI_TEMPERATURE } = require("../constants/env.constant");

if (!OPENAI_API_KEY) {
  console.warn("⚠️  Warning: OPENAI_API_KEY not set. Report generation will not work.");
}

const openai = OPENAI_API_KEY ? new OpenAI({ apiKey: OPENAI_API_KEY }) : null;

/**
 * Helper function to convert messages format to Responses API format
 * @param {Array} messages - Array of message objects with role and content
 * @returns {Object} Object with instructions and input for Responses API
 */
function convertMessagesToResponsesFormat(messages) {
  // Validate messages
  if (!messages || !Array.isArray(messages) || messages.length === 0) {
    throw new Error("Messages array is required and cannot be empty");
  }

  let instructions = "";
  let input = "";
  const inputItems = [];

  for (const msg of messages) {
    if (msg.role === "system") {
      instructions = msg.content || "";
    } else if (msg.role === "user") {
      const userContent = msg.content || "";
      if (userContent) {
        if (inputItems.length === 0 && !input) {
          // First user message - can use simple string input
          input = userContent;
        } else {
          // Multiple user messages - use inputItems array
          inputItems.push({ type: "text", text: userContent });
        }
      }
    }
  }

  // Validate that we have input
  if (!input && inputItems.length === 0) {
    throw new Error("No user input found in messages");
  }

  const requestParams = {};
  
  // Add instructions if present
  if (instructions) {
    requestParams.instructions = instructions;
  }

  // Add input - prefer inputItems if we have multiple messages, otherwise use simple input
  if (inputItems.length > 0) {
    requestParams.input = inputItems;
  } else if (input) {
    requestParams.input = input;
  }

  return requestParams;
}

/**
 * Format report based on format type
 * @param {string} reportMarkdown - Report content in markdown
 * @param {string} format - Format type: 'standard', 'styled', 'professional'
 * @param {Object} metadata - Report metadata
 * @param {string} reportType - Type of report: 'protocol', 'chat', 'study_chat'
 * @returns {string} Formatted report
 */
function formatReport(reportMarkdown, format, metadata, reportType = 'protocol') {
  const now = new Date();
  const formattedDate = now.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric'
  });

  // Standard format - plain text with minimal styling
  if (format === 'standard') {
    // Report is markdown, convert to plain text by stripping markdown syntax
    // Remove markdown headers, bold, italic, links, etc.
    let reportText = reportMarkdown
      .replace(/^#+\s+/gm, '') // Remove markdown headers
      .replace(/\*\*(.*?)\*\*/g, '$1') // Remove bold
      .replace(/\*(.*?)\*/g, '$1') // Remove italic
      .replace(/\[([^\]]+)\]\([^\)]+\)/g, '$1') // Remove links, keep text
      .replace(/`([^`]+)`/g, '$1') // Remove inline code
      .replace(/```[\s\S]*?```/g, '') // Remove code blocks
      .replace(/^\s*[-*+]\s+/gm, '• ') // Convert list items to bullet points
      .replace(/^\s*\d+\.\s+/gm, '') // Remove numbered list markers
      .trim();
    
    // Determine report title based on type
    let reportTitle = '';
    if (reportType === 'protocol') {
      reportTitle = 'CLINICAL TRIAL PROTOCOL DESIGNER REPORT';
    } else if (reportType === 'chat') {
      // Check if it's a single question (chat-report) or conversation
      if (metadata.question) {
        reportTitle = 'CLINICAL TRIAL QUESTION RESPONSE REPORT';
      } else {
        reportTitle = 'CLINICAL TRIAL CONVERSATION SUMMARY REPORT';
      }
    } else if (reportType === 'study_chat') {
      reportTitle = 'INDIVIDUAL STUDY CONVERSATION REPORT';
    }
    
    let header = `${reportTitle}\n`;
    header += `${'='.repeat(60)}\n\n`;
    
    if (reportType === 'protocol') {
      header += `Indication: ${metadata.condition}\n`;
      if (metadata.intervention) {
        header += `Intervention: ${metadata.intervention}\n`;
      }
      // Removed "Analysis Based On"
    } else if (reportType === 'chat') {
      // Chat-report (single question)
      if (metadata.question) {
        header += `Question: ${metadata.question}\n`;
      } 
      // Chat conversation (multiple questions)
      else if (metadata.questions && metadata.questions.length > 0) {
        header += `Questions:\n`;
        metadata.questions.forEach((q, idx) => {
          header += `  ${idx + 1}. ${q}\n`;
        });
      }
      // Removed "Based on", "Primary Focus", "Studies Analyzed"
    } else if (reportType === 'study_chat') {
      header += `Study: ${metadata.study_id}\n`;
      header += `Title: ${metadata.study_title}\n`;
      if (metadata.treatment) {
        header += `Treatment: ${metadata.treatment}\n`;
      }
      // Show questions instead of "Based on"
      if (metadata.questions && metadata.questions.length > 0) {
        header += `Questions:\n`;
        metadata.questions.forEach((q, idx) => {
          header += `  ${idx + 1}. ${q}\n`;
        });
      }
    }
    
    header += `Generated: ${formattedDate}\n`;
    header += `${'='.repeat(60)}\n\n`;
    
    return `<pre style="font-family: 'Courier New', monospace; font-size: 12px; line-height: 1.6; white-space: pre-wrap; word-wrap: break-word; padding: 20px; background: #f9f9f9; border: 1px solid #ddd; border-radius: 4px;">${header}${reportText}</pre>`;
  }

  // Styled format - improved colors and styling
  if (format === 'styled') {
    let reportHtml = marked(reportMarkdown);

    // Convert NCT IDs to clickable links
    const nctPattern = /(NCT\d{8})/g;
    reportHtml = reportHtml.replace(
      nctPattern,
      '<a href="https://clinicaltrials.gov/study/$1" target="_blank" style="color: #4f46e5; text-decoration: underline;">$1</a>'
    );

    let header = '';
    if (reportType === 'protocol') {
      header = `
        <div style="background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%); color: white; padding: 24px; border-radius: 12px; margin-bottom: 24px; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);">
          <h2 style="margin: 0 0 16px 0; font-size: 24px; font-weight: 600;">📋 Clinical Trial Protocol Designer Report</h2>
          <p style="margin: 8px 0;"><strong>Indication:</strong> ${metadata.condition}</p>
          ${metadata.intervention ? `<p style="margin: 8px 0;"><strong>Intervention:</strong> ${metadata.intervention}</p>` : ""}
          <p style="margin: 8px 0; font-size: 13px; opacity: 0.95;">Generated: ${formattedDate}</p>
        </div>
      `;
    } else if (reportType === 'chat') {
      // Chat-report (single question)
      if (metadata.question) {
        header = `
          <div style="background: linear-gradient(135deg, #059669 0%, #0d9488 100%); color: white; padding: 24px; border-radius: 12px; margin-bottom: 24px; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);">
            <h2 style="margin: 0 0 16px 0; font-size: 24px; font-weight: 600;">📄 Clinical Trial Question Response Report</h2>
            <p style="margin: 8px 0;"><strong>Question:</strong> ${metadata.question}</p>
            <p style="margin: 8px 0; font-size: 13px; opacity: 0.95;">Generated: ${formattedDate}</p>
          </div>
        `;
      } 
      // Chat conversation (multiple questions)
      else {
        const questionsList = metadata.questions && metadata.questions.length > 0
          ? metadata.questions.map((q, idx) => `<li style="margin: 6px 0;">${q}</li>`).join('')
          : '<li>No questions found</li>';
        header = `
          <div style="background: linear-gradient(135deg, #059669 0%, #0d9488 100%); color: white; padding: 24px; border-radius: 12px; margin-bottom: 24px; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);">
            <h2 style="margin: 0 0 16px 0; font-size: 24px; font-weight: 600;">💬 Clinical Trial Conversation Summary Report</h2>
            <p style="margin: 8px 0;"><strong>Questions:</strong></p>
            <ul style="margin: 8px 0; padding-left: 20px; list-style-type: decimal;">
              ${questionsList}
            </ul>
            <p style="margin: 8px 0; font-size: 13px; opacity: 0.95;">Generated: ${formattedDate}</p>
          </div>
        `;
      }
    } else if (reportType === 'study_chat') {
      const questionsList = metadata.questions && metadata.questions.length > 0
        ? metadata.questions.map((q, idx) => `<li style="margin: 6px 0;">${q}</li>`).join('')
        : '<li>No questions found</li>';
      header = `
        <div style="background: linear-gradient(135deg, #dc2626 0%, #ea580c 100%); color: white; padding: 24px; border-radius: 12px; margin-bottom: 24px; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);">
          <h2 style="margin: 0 0 16px 0; font-size: 24px; font-weight: 600;">🔬 Individual Study Conversation Report</h2>
          <p style="margin: 8px 0;"><strong>Study:</strong> ${metadata.study_id}</p>
          <p style="margin: 8px 0;"><strong>Title:</strong> ${metadata.study_title}</p>
          ${metadata.treatment ? `<p style="margin: 8px 0;"><strong>Treatment:</strong> ${metadata.treatment}</p>` : ""}
          <p style="margin: 8px 0;"><strong>Questions:</strong></p>
          <ul style="margin: 8px 0; padding-left: 20px; list-style-type: decimal;">
            ${questionsList}
          </ul>
          <p style="margin: 8px 0; font-size: 13px; opacity: 0.95;">Generated: ${formattedDate}</p>
        </div>
      `;
    }
    
    return header + reportHtml;
  }

  // Professional format - clean, academic-style formatting (black and white only)
  if (format === 'professional') {
    const reportHtml = marked(reportMarkdown);
    
    let header = '';
    if (reportType === 'protocol') {
      header = `
        <div style="border-bottom: 2px solid #000000; padding-bottom: 20px; margin-bottom: 30px;">
          <h1 style="margin: 0 0 15px 0; color: #000000; font-size: 28px; font-weight: 700; letter-spacing: -0.5px; font-family: 'Times New Roman', 'Georgia', serif;">CLINICAL TRIAL PROTOCOL DESIGNER REPORT</h1>
          <div style="color: #000000; font-size: 13px; line-height: 1.8; font-family: 'Times New Roman', 'Georgia', serif;">
            <p style="margin: 8px 0; padding: 0;"><strong style="font-weight: 700;">Indication:</strong> ${metadata.condition}</p>
            ${metadata.intervention ? `<p style="margin: 8px 0; padding: 0;"><strong style="font-weight: 700;">Intervention:</strong> ${metadata.intervention}</p>` : ""}
            <p style="margin: 8px 0; padding: 0; font-size: 11px; color: #000000;">Generated: ${formattedDate}</p>
          </div>
        </div>
      `;
    } else if (reportType === 'chat') {
      // Chat-report (single question)
      if (metadata.question) {
        header = `
          <div style="border-bottom: 2px solid #000000; padding-bottom: 20px; margin-bottom: 30px;">
            <h1 style="margin: 0 0 15px 0; color: #000000; font-size: 28px; font-weight: 700; letter-spacing: -0.5px; font-family: 'Times New Roman', 'Georgia', serif;">CLINICAL TRIAL QUESTION RESPONSE REPORT</h1>
            <div style="color: #000000; font-size: 13px; line-height: 1.8; font-family: 'Times New Roman', 'Georgia', serif;">
              <p style="margin: 8px 0; padding: 0;"><strong style="font-weight: 700;">Question:</strong> ${metadata.question}</p>
              <p style="margin: 8px 0; padding: 0; font-size: 11px; color: #000000;">Generated: ${formattedDate}</p>
            </div>
          </div>
        `;
      } 
      // Chat conversation (multiple questions)
      else {
        const questionsList = metadata.questions && metadata.questions.length > 0
          ? metadata.questions.map((q, idx) => `<li style="margin: 6px 0;">${idx + 1}. ${q}</li>`).join('')
          : '<li>No questions found</li>';
        header = `
          <div style="border-bottom: 2px solid #000000; padding-bottom: 20px; margin-bottom: 30px;">
            <h1 style="margin: 0 0 15px 0; color: #000000; font-size: 28px; font-weight: 700; letter-spacing: -0.5px; font-family: 'Times New Roman', 'Georgia', serif;">CLINICAL TRIAL CONVERSATION SUMMARY REPORT</h1>
            <div style="color: #000000; font-size: 13px; line-height: 1.8; font-family: 'Times New Roman', 'Georgia', serif;">
              <p style="margin: 8px 0; padding: 0;"><strong style="font-weight: 700;">Questions:</strong></p>
              <ol style="margin: 8px 0; padding-left: 25px;">
                ${questionsList}
              </ol>
              <p style="margin: 8px 0; padding: 0; font-size: 11px; color: #000000;">Generated: ${formattedDate}</p>
            </div>
          </div>
        `;
      }
    } else if (reportType === 'study_chat') {
      const questionsList = metadata.questions && metadata.questions.length > 0
        ? metadata.questions.map((q, idx) => `<li style="margin: 6px 0;">${idx + 1}. ${q}</li>`).join('')
        : '<li>No questions found</li>';
      header = `
        <div style="border-bottom: 2px solid #000000; padding-bottom: 20px; margin-bottom: 30px;">
          <h1 style="margin: 0 0 15px 0; color: #000000; font-size: 28px; font-weight: 700; letter-spacing: -0.5px; font-family: 'Times New Roman', 'Georgia', serif;">INDIVIDUAL STUDY CONVERSATION REPORT</h1>
          <div style="color: #000000; font-size: 13px; line-height: 1.8; font-family: 'Times New Roman', 'Georgia', serif;">
            <p style="margin: 8px 0; padding: 0;"><strong style="font-weight: 700;">Study:</strong> ${metadata.study_id}</p>
            <p style="margin: 8px 0; padding: 0;"><strong style="font-weight: 700;">Title:</strong> ${metadata.study_title}</p>
            ${metadata.treatment ? `<p style="margin: 8px 0; padding: 0;"><strong style="font-weight: 700;">Treatment:</strong> ${metadata.treatment}</p>` : ""}
            <p style="margin: 8px 0; padding: 0;"><strong style="font-weight: 700;">Questions:</strong></p>
            <ol style="margin: 8px 0; padding-left: 25px;">
              ${questionsList}
            </ol>
            <p style="margin: 8px 0; padding: 0; font-size: 11px; color: #000000;">Generated: ${formattedDate}</p>
          </div>
        </div>
      `;
    }
    
    // Professional styling with black and white only, proper typography
    const styledContent = `
      <div style="font-family: 'Times New Roman', 'Georgia', serif; font-size: 12pt; line-height: 1.6; color: #000000; max-width: 8.5in; margin: 0 auto; padding: 0;">
        <style>
          /* Professional black and white styling */
          .professional-report h1, .professional-report h2, .professional-report h3, .professional-report h4 {
            color: #000000;
            font-weight: 700;
            margin-top: 24px;
            margin-bottom: 12px;
            page-break-after: avoid;
          }
          .professional-report h1 {
            font-size: 18pt;
            border-bottom: 1px solid #000000;
            padding-bottom: 6px;
          }
          .professional-report h2 {
            font-size: 16pt;
            border-bottom: 1px solid #000000;
            padding-bottom: 4px;
          }
          .professional-report h3 {
            font-size: 14pt;
            font-weight: 700;
          }
          .professional-report h4 {
            font-size: 12pt;
            font-weight: 700;
          }
          .professional-report p {
            color: #000000;
            margin: 12px 0;
            text-align: justify;
            line-height: 1.6;
          }
          .professional-report strong, .professional-report b {
            font-weight: 700;
            color: #000000;
          }
          .professional-report ul, .professional-report ol {
            margin: 12px 0;
            padding-left: 30px;
            color: #000000;
          }
          .professional-report li {
            margin: 6px 0;
            line-height: 1.6;
            color: #000000;
          }
          .professional-report blockquote {
            border-left: 3px solid #000000;
            padding-left: 15px;
            margin: 12px 0;
            font-style: italic;
            color: #000000;
          }
          .professional-report table {
            border-collapse: collapse;
            width: 100%;
            margin: 12px 0;
            border: 1px solid #000000;
          }
          .professional-report th, .professional-report td {
            border: 1px solid #000000;
            padding: 8px;
            text-align: left;
            color: #000000;
          }
          .professional-report th {
            font-weight: 700;
            background-color: #f5f5f5;
          }
          .professional-report code {
            background-color: #f5f5f5;
            padding: 2px 4px;
            font-family: 'Courier New', monospace;
            font-size: 11pt;
            color: #000000;
            border: 1px solid #000000;
          }
          .professional-report pre {
            background-color: #f5f5f5;
            border: 1px solid #000000;
            padding: 12px;
            overflow-x: auto;
            color: #000000;
          }
          .professional-report hr {
            border: none;
            border-top: 1px solid #000000;
            margin: 24px 0;
          }
        </style>
        <div class="professional-report">
          ${reportHtml}
        </div>
      </div>
    `;
    
    return header + styledContent;
  }

  // Default to styled format if format is not recognized
  return formatReport(reportMarkdown, 'styled', metadata, reportType);
}

/**
 * Helper function to extract text from Responses API response
 * @param {Object} response - Response object from Responses API
 * @returns {string} Extracted text content
 */
function extractTextFromResponse(response) {
  // Log response structure for debugging if needed
  if (!response || typeof response !== "object") {
    console.warn("[Report] Invalid response:", response);
    return "";
  }
  
  // Safety check: if response itself is a string, return it
  if (typeof response === "string") {
    return response;
  }

  // Check for output_text first (this is the main field in Responses API)
  if (response.output_text) {
    if (typeof response.output_text === "string") {
      return response.output_text;
    } else if (typeof response.output_text === "object" && response.output_text !== null) {
      // output_text is an object - try to extract text from it
      if (response.output_text.text && typeof response.output_text.text === "string") {
        return response.output_text.text;
      }
      // Check if it has content array
      if (response.output_text.content && Array.isArray(response.output_text.content)) {
        const extracted = response.output_text.content.map(item => {
          if (typeof item === "string") return item;
          if (item?.text) return String(item.text);
          if (item?.type === "output_text" && item.text) return String(item.text);
          return "";
        }).filter(Boolean).join(" ");
        if (extracted) {
          return extracted;
        }
      }
      // Try to find any string property in output_text object
      for (const key in response.output_text) {
        const value = response.output_text[key];
        if (typeof value === "string" && value.length > 10) {
          return value;
        }
        // Recursively check nested objects
        if (typeof value === "object" && value !== null) {
          if (value.text && typeof value.text === "string") {
            return value.text;
          }
          // Check for content array in nested object
          if (Array.isArray(value)) {
            const extracted = value.map(item => {
              if (typeof item === "string") return item;
              if (item?.text) return String(item.text);
              return "";
            }).filter(Boolean).join(" ");
            if (extracted && extracted.length > 10) {
              return extracted;
            }
          }
        }
      }
    } else if (Array.isArray(response.output_text)) {
      const extracted = response.output_text.map(item => {
        if (typeof item === "string") return item;
        if (item?.text) return String(item.text);
        return "";
      }).filter(Boolean).join(" ");
      if (extracted) {
        return extracted;
      }
    }
  }
  
  // Check for text field (direct)
  if (response.text && typeof response.text === "string") {
    return response.text;
  }

  // Responses API response format - check multiple possible structures
  let text = "";

  // Format 1: response.output_items array (most common in Responses API)
  if (response.output_items && Array.isArray(response.output_items)) {
    for (const item of response.output_items) {
      if (item.type === "message" && item.content && Array.isArray(item.content)) {
        // Extract text from content array
        for (const contentPart of item.content) {
          if (contentPart.type === "output_text" && contentPart.text) {
            text += contentPart.text;
          } else if (contentPart.text) {
            text += contentPart.text;
          } else if (contentPart.type === "output_text") {
            // Sometimes text might be in a different property
            const partText = contentPart.text || contentPart.content || "";
            if (partText) {
              text += partText;
            }
          }
        }
      } else if (item.type === "text" && item.text) {
        text += item.text;
      } else if (item.text) {
        text += item.text;
      } else if (item.content) {
        // Handle nested content
        if (Array.isArray(item.content)) {
          for (const contentPart of item.content) {
            if (contentPart.text) {
              text += contentPart.text;
            } else if (typeof contentPart === "string") {
              text += contentPart;
            }
          }
        } else if (typeof item.content === "string") {
          text += item.content;
        }
      }
    }
    if (text) {
      return text;
    }
  }

  // Format 2: response.output - check this early as it's common
  if (response.output) {
    if (typeof response.output === "string") {
      return response.output;
    }
    
    // response.output is an object - check its structure
    if (typeof response.output === "object" && response.output !== null && !Array.isArray(response.output)) {
      // Check for text property
      if (response.output.text && typeof response.output.text === "string") {
        return response.output.text;
      }
      
      // Check for output_text in output object
      if (response.output.output_text) {
        if (typeof response.output.output_text === "string") {
          return response.output.output_text;
        } else if (response.output.output_text.text) {
          const outputText = String(response.output.output_text.text);
          return outputText;
        }
      }
      
      // Try to find any string property in output object
      for (const key in response.output) {
        if (typeof response.output[key] === "string" && response.output[key].length > 10) {
          return response.output[key];
        }
      }
    }
  }

  // Format 4: response.output (array)
  if (response.output && Array.isArray(response.output)) {
    text = response.output.map(item => {
      if (typeof item === "string") return item;
      if (item?.text) return String(item.text);
      if (item?.content) return String(item.content);
      if (item?.type === "output_text" && item.text) return String(item.text);
      return "";
    }).filter(Boolean).join(" ");
    if (text) {
      return text;
    }
  }


  // Format 6: Check for nested response structure
  if (response.response) {
    // Recursively check nested response
    const nestedText = extractTextFromResponse(response.response);
    if (nestedText) return nestedText;
  }

  // Format 7: Try to find any text field in the response
  const responseStr = JSON.stringify(response);
  if (responseStr.includes('"text"') || responseStr.includes('"output"')) {
    // Try to extract from common patterns
    try {
      // Look for text in various nested structures
      if (response.output_items?.[0]?.content?.[0]?.text) {
        return response.output_items[0].content[0].text;
      }
      if (response.output_items?.[0]?.text) {
        return response.output_items[0].text;
      }
    } catch (e) {
      // Ignore errors
    }
  }

  // Fallback - log warning and return empty or stringified version
  console.warn("[Report] Could not extract text from response. Structure:", JSON.stringify(response).substring(0, 500));
  
  // Last resort - try to stringify and extract any text-like content
  const fallback = response.output || response.text || response.content || "";
  if (typeof fallback === "string") {
    return fallback;
  }
  
  // If fallback is an object, try to extract text from it
  if (typeof fallback === "object" && fallback !== null) {
    // Try to find text in the object
    if (fallback.text) return String(fallback.text);
    if (fallback.content) return String(fallback.content);
    // If it's an array, try to extract text from items
    if (Array.isArray(fallback)) {
      const extracted = fallback.map(item => {
        if (typeof item === "string") return item;
        if (item?.text) return String(item.text);
        if (item?.content) return String(item.content);
        return "";
      }).filter(Boolean).join(" ");
      if (extracted) return extracted;
    }
  }
  
  // If all else fails, return empty string (better than [object Object])
  // NEVER return the object itself or stringify it - that causes [object Object]
  console.error("[Report] Failed to extract text. Full response structure:", JSON.stringify(response, null, 2).substring(0, 2000));
  console.error("[Report] Returning empty string to avoid [object Object]");
  
  // Final safety check - ensure we ALWAYS return a string
  return "";
}

/**
 * Generate a protocol research report based on similar trials
 * @param {Object} params - Report generation parameters
 * @param {string} params.condition - Condition/disease to analyze
 * @param {string} params.intervention - Optional intervention/treatment
 * @param {string} params.format - Report format: 'standard', 'styled', 'professional' (default: 'styled')
 * @returns {Promise<Object>} Report with HTML content and metadata
 */
async function generateProtocolReport({ condition, intervention = "", format = 'styled', checkAborted = null }) {
  if (!openai) {
    throw new Error("OpenAI API key not configured. Report generation is not available.");
  }

  if (!condition) {
    throw new Error("Condition is required for report generation");
  }

  try {
    // Build query to find similar trials
    const query = {};
    
    if (condition) {
      query["conditions"] = {
        $regex: condition,
        $options: "i"
      };
    }

    if (intervention) {
      query["interventions"] = {
        $regex: intervention,
        $options: "i"
      };
    }

    // Check if aborted before database queries
    if (checkAborted && checkAborted()) {
      throw new Error("Request cancelled by user");
    }

    // Find similar trials
    const totalCount = await Study.countDocuments(query);
    if (totalCount === 0) {
      throw new Error(`No trials found for ${condition}`);
    }

    // Check if aborted after database query
    if (checkAborted && checkAborted()) {
      throw new Error("Request cancelled by user");
    }

    // Limit to 100 trials for analysis
    const limit = Math.min(totalCount, 100);
    const similarTrials = await Study.find(query).limit(limit).lean();
    
    // Check if aborted after fetching trials
    if (checkAborted && checkAborted()) {
      throw new Error("Request cancelled by user");
    }

    // Prepare data for AI
    const trialsSummary = similarTrials.map((trial) => {
      return {
        nct_id: trial.nct_id || "N/A",
        title: trial.title || "N/A",
        status: trial.status || "UNKNOWN",
        conditions: trial.conditions || [],
        interventions: trial.interventions || [],
        summary: (trial.summary || "").substring(0, 500) // Limit summary length
      };
    });

    const trialsJson = JSON.stringify(trialsSummary, null, 1);

    // AI prompt for protocol report generation
    const systemMessage = `You are a clinical trial protocol design expert. Generate a comprehensive protocol research report with detailed statistics.

DATASET: ${trialsSummary.length} similar clinical trials
Condition: ${condition}
${intervention ? `Intervention: ${intervention}` : ""}

TRIALS DATA:
${trialsJson}

Generate a detailed protocol research report with these sections. Include QUANTITATIVE STATISTICS in every section:

1. ELIGIBILITY CRITERIA RECOMMENDATIONS
   - Analyze the most common inclusion criteria across trials with percentages (e.g., "Age ≥18: 85% of trials")
   - Analyze the most common exclusion criteria with frequencies
   - Provide specific recommendations with statistical support
   - Include: prevalence (%), counts, and ranges where applicable

2. STUDY DESIGN PATTERNS
   - Identify common study designs with distribution (e.g., "Randomized: 60%, Single-arm: 25%")
   - Typical duration ranges with median and mean values
   - Common sample sizes: provide min, max, median, and quartiles
   - Phase distribution with percentages
   - Include specific counts and statistical breakdowns

3. KEY INTERVENTIONS ANALYSIS
   - Most common interventions with usage percentages
   - Typical dosing/treatment approaches with frequency data
   - Combination vs monotherapy statistics
   - Include prevalence data for each intervention type

4. SIMILAR TRIALS REFERENCE
   - List top 5-8 most relevant trial NCT IDs with brief descriptions
   - Include trial phase, status, and key characteristics
   - Format NCT IDs exactly as: NCT00000000 (they will be converted to links)

5. STUDY LIMITATIONS
   - Discuss data completeness and quality issues
   - Scope of analysis: date ranges, trial selection criteria
   - Potential biases in the dataset
   - Recommendations for interpreting these results
   - Statistical limitations and confidence considerations

IMPORTANT:
- Include specific numbers, percentages, and statistical measures in EVERY section
- Use quantitative evidence to support all recommendations
- Provide counts alongside percentages (e.g., "45% (18/40 trials)")
- Format the report professionally with clear sections and bullet points`;

    const userMessage = `Generate a protocol research report for designing a new ${condition} trial${intervention ? ` using ${intervention}` : ""}.`;

    // Check if aborted before AI generation
    if (checkAborted && checkAborted()) {
      throw new Error("Request cancelled by user");
    }

    // Generate report using OpenAI Responses API
    const requestParams = convertMessagesToResponsesFormat([
      { role: "system", content: systemMessage },
      { role: "user", content: userMessage }
    ]);

    let report;
    try {
      // Responses API uses max_output_tokens (not max_tokens or max_completion_tokens)
      const response = await openai.responses.create({
        ...requestParams,
        model: OPENAI_MODEL_ADVANCED,
        temperature: OPENAI_TEMPERATURE,
        max_output_tokens: OPENAI_MAX_TOKENS_ADVANCED,
      });
      
      // Check if aborted after AI generation
      if (checkAborted && checkAborted()) {
        throw new Error("Request cancelled by user");
      }

      report = extractTextFromResponse(response);
      
      // If extraction failed, log the response structure for debugging
      if (!report || report.length === 0) {
        console.warn("[Report] Empty report extracted. Full response structure:", JSON.stringify(response, null, 2));
        // Try fallback to chat.completions
        throw new Error("Responses API returned empty content. Falling back to chat.completions.");
      }
    } catch (error) {
      // Check if aborted before fallback
      if (checkAborted && checkAborted()) {
        throw new Error("Request cancelled by user");
      }
      
      console.warn("Responses API failed, falling back to chat.completions:", error.message);
      
      try {
        // Fallback to old chat.completions API
        const completion = await openai.chat.completions.create({
          model: OPENAI_MODEL_ADVANCED,
          messages: [
            { role: "system", content: systemMessage },
            { role: "user", content: userMessage }
          ],
          temperature: OPENAI_TEMPERATURE,
          max_tokens: OPENAI_MAX_TOKENS_ADVANCED,
        });
        
        // Check if aborted after fallback generation
        if (checkAborted && checkAborted()) {
          throw new Error("Request cancelled by user");
        }

        report = completion.choices[0].message.content;
      } catch (fallbackError) {
        console.error("Both Responses API and chat.completions failed:", fallbackError.message);
        throw new Error(`OpenAI API error: ${fallbackError.message}. Please check your API configuration.`);
      }
    }
    
    // Ensure report is a string (never an object)
    if (typeof report !== "string") {
      console.error("[Report] Report is not a string! Type:", typeof report, "Value:", report);
      report = String(report || ""); // Convert to string, default to empty if null/undefined
      if (report === "[object Object]") {
        console.error("[Report] Report converted to [object Object], using empty string instead");
        report = ""; // Use empty string instead of [object Object]
      }
    }
    
    // Check if aborted before formatting
    if (checkAborted && checkAborted()) {
      throw new Error("Request cancelled by user");
    }
    
    // Format the report based on format type
    const metadata = {
      trials_analyzed: trialsSummary.length,
      total_matching: totalCount,
      condition: condition,
      intervention: intervention || null
    };
    
    const fullReport = formatReport(report, format, metadata, 'protocol');
    
    // Check if aborted after formatting (before returning)
    if (checkAborted && checkAborted()) {
      throw new Error("Request cancelled by user");
    }

    return {
      success: true,
      report: fullReport,
      metadata: metadata
    };
  } catch (error) {
    console.error("Error generating protocol report:", error);
    throw error;
  }
}

/**
 * Generate a chat report based on session messages and filters
 * @param {Object} params - Report generation parameters
 * @param {Array} params.messages - Chat session messages
 * @param {Object} params.filters - Search filters used in the session
 * @param {Array} params.studies - Studies that were analyzed in the chat
 * @param {number} params.totalCount - Total count of matching studies
 * @param {string} params.format - Report format: 'standard', 'styled', 'professional' (default: 'styled')
 * @returns {Promise<Object>} Report with HTML content and metadata
 */
async function generateChatReport({ messages, filters, studies, totalCount, format = 'styled', checkAborted = null }) {
  if (!openai) {
    throw new Error("OpenAI API key not configured. Report generation is not available.");
  }

  if (!messages || messages.length === 0) {
    throw new Error("No chat messages found. Cannot generate report from empty conversation.");
  }

  try {
    // Extract conversation summary
    const conversationSummary = messages
      .map((msg, idx) => {
        const role = msg.role === "user" ? "User" : "Assistant";
        // Strip HTML tags from content for summary
        const content = msg.content.replace(/<[^>]*>/g, "").substring(0, 500);
        return `${role}: ${content}`;
      })
      .join("\n\n");

    // Prepare studies summary (limit to 50 for report)
    const studiesForReport = studies ? studies.slice(0, 50) : [];
    const studiesSummary = studiesForReport.map((trial) => {
      const ps = trial.protocolSection || {};
      const ident = ps.identificationModule || {};
      const statusMod = ps.statusModule || {};
      const conditionsMod = ps.conditionsModule || {};
      const interventionsMod = ps.armsInterventionsModule || {};

      return {
        nct_id: ident.nctId || "N/A",
        title: ident.briefTitle || ident.officialTitle || "N/A",
        status: statusMod.overallStatus || "UNKNOWN",
        conditions: conditionsMod.conditions || [],
        interventions: (interventionsMod.interventions || []).map(i => i.name || "").filter(Boolean),
      };
    });

    const studiesJson = JSON.stringify(studiesSummary, null, 1);

    // Extract key information from filters
    const condition = filters?.condition || "Multiple Conditions";
    const intervention = filters?.intervention || null;
    const filterSummary = filters ? JSON.stringify(filters, null, 1) : "No filters applied";

    // AI prompt for chat report generation
    const systemMessage = `You are a clinical trial research analyst. Generate a comprehensive research report based on a chat conversation about clinical trials.

CONVERSATION HISTORY:
${conversationSummary}

SEARCH FILTERS APPLIED:
${filterSummary}

STUDIES ANALYZED:
- Total studies matching filters: ${totalCount || 0}
- Studies included in analysis: ${studiesForReport.length}
- Studies data provided: ${studiesJson}

Generate a detailed research report with these sections:

1. CONVERSATION SUMMARY
   - Key topics discussed
   - Main questions asked
   - Important insights discovered

2. KEY FINDINGS
   - Statistical insights from the conversation
   - Patterns identified in the studies
   - Notable trends or observations

3. STUDY ANALYSIS
   - Overview of the studies analyzed
   - Common characteristics
   - Distribution of phases, statuses, interventions

4. RECOMMENDATIONS
   - Based on the conversation and findings
   - Suggestions for further research
   - Important considerations

Format the report professionally with clear sections, bullet points, and markdown formatting.
Use specific data from the conversation and studies provided.`;

    const userMessage = `Generate a comprehensive research report summarizing the conversation about clinical trials. Focus on the key insights, findings, and recommendations based on the chat history and study data.`;

    // Check if aborted before AI generation
    if (checkAborted && checkAborted()) {
      throw new Error("Request cancelled by user");
    }

    // Generate report using OpenAI Responses API
    const requestParams = convertMessagesToResponsesFormat([
      { role: "system", content: systemMessage },
      { role: "user", content: userMessage }
    ]);

    let report;
    try {
      // Responses API uses max_output_tokens (not max_tokens or max_completion_tokens)
      const response = await openai.responses.create({
        ...requestParams,
        model: OPENAI_MODEL_ADVANCED,
        temperature: OPENAI_TEMPERATURE,
        max_output_tokens: OPENAI_MAX_TOKENS_ADVANCED,
      });
      
      // Check if aborted after AI generation
      if (checkAborted && checkAborted()) {
        throw new Error("Request cancelled by user");
      }

      report = extractTextFromResponse(response);
      
      // If extraction failed, log the response structure for debugging
      if (!report || report.length === 0) {
        console.warn("[Report] Empty report extracted. Full response structure:", JSON.stringify(response, null, 2));
        // Try fallback to chat.completions
        throw new Error("Responses API returned empty content. Falling back to chat.completions.");
      }
    } catch (error) {
      // Check if aborted before fallback
      if (checkAborted && checkAborted()) {
        throw new Error("Request cancelled by user");
      }
      
      console.warn("Responses API failed, falling back to chat.completions:", error.message);
      
      try {
        // Fallback to old chat.completions API
        const completion = await openai.chat.completions.create({
          model: OPENAI_MODEL_ADVANCED,
          messages: [
            { role: "system", content: systemMessage },
            { role: "user", content: userMessage }
          ],
          temperature: OPENAI_TEMPERATURE,
          max_tokens: OPENAI_MAX_TOKENS_ADVANCED,
        });
        
        // Check if aborted after fallback generation
        if (checkAborted && checkAborted()) {
          throw new Error("Request cancelled by user");
        }

        report = completion.choices[0].message.content;
      } catch (fallbackError) {
        console.error("Both Responses API and chat.completions failed:", fallbackError.message);
        throw new Error(`OpenAI API error: ${fallbackError.message}. Please check your API configuration.`);
      }
    }
    
    // Ensure report is a string (never an object)
    if (typeof report !== "string") {
      console.error("[Report] Report is not a string! Type:", typeof report, "Value:", report);
      report = String(report || ""); // Convert to string, default to empty if null/undefined
      if (report === "[object Object]") {
        console.error("[Report] Report converted to [object Object], using empty string instead");
        report = ""; // Use empty string instead of [object Object]
      }
    }
    
    // Extract questions from messages for display
    const questions = messages
      .filter(msg => msg.role === 'user')
      .map(msg => {
        // Strip HTML tags from content
        const content = msg.content.replace(/<[^>]*>/g, '').trim();
        return content;
      })
      .filter(q => q.length > 0);
    
    // Format the report based on format type
    const metadata = {
      messages_count: messages.length,
      questions: questions, // List of all questions from conversation
      studies_analyzed: studiesForReport.length,
      total_matching: totalCount || 0,
      condition: condition,
      intervention: intervention || null
    };
    
    const fullReport = formatReport(report, format, metadata, 'chat');

    return {
      success: true,
      report: fullReport,
      metadata: metadata
    };
  } catch (error) {
    console.error("Error generating chat report:", error);
    throw error;
  }
}

/**
 * Generate a study chat report based on study chat messages
 * @param {Object} params - Report generation parameters
 * @param {Array} params.messages - Study chat session messages
 * @param {Object} params.study - Study document
 * @param {string} params.studyId - Study NCT ID
 * @param {string} params.format - Report format: 'standard', 'styled', 'professional' (default: 'styled')
 * @returns {Promise<Object>} Report with HTML content and metadata
 */
async function generateStudyChatReport({ messages, study, studyId, format = 'styled', checkAborted = null }) {
  if (!openai) {
    throw new Error("OpenAI API key not configured. Report generation is not available.");
  }

  if (!messages || messages.length === 0) {
    throw new Error("No chat messages found. Cannot generate report from empty conversation.");
  }

  if (!study) {
    throw new Error("Study information is required for report generation.");
  }

  try {
    // Extract conversation summary
    const conversationSummary = messages
      .map((msg, idx) => {
        const role = msg.role === "user" ? "User" : "Assistant";
        // Strip HTML tags from content for summary
        const content = msg.content.replace(/<[^>]*>/g, "").substring(0, 500);
        return `${role}: ${content}`;
      })
      .join("\n\n");

    // Extract study information
    const ps = study.protocolSection || {};
    const ident = ps.identificationModule || {};
    const statusMod = ps.statusModule || {};
    const conditionsMod = ps.conditionsModule || {};
    const interventionsMod = ps.armsInterventionsModule || {};
    const descriptionMod = ps.descriptionModule || {};

    const studyInfo = {
      nct_id: ident.nctId || studyId || "N/A",
      title: ident.briefTitle || ident.officialTitle || "N/A",
      status: statusMod.overallStatus || "UNKNOWN",
      conditions: conditionsMod.conditions || [],
      interventions: (interventionsMod.interventions || []).map(i => i.name || "").filter(Boolean),
      summary: (descriptionMod.briefSummary || "").substring(0, 1000),
    };

    const studyJson = JSON.stringify(studyInfo, null, 1);

    // AI prompt for study chat report generation
    const systemMessage = `You are a clinical trial research analyst. Generate a comprehensive research report based on a chat conversation about a specific clinical trial study.

STUDY INFORMATION:
${studyJson}

CONVERSATION HISTORY:
${conversationSummary}

Generate a detailed research report with these sections:

1. CONVERSATION SUMMARY
   - Key topics discussed about this study
   - Main questions asked
   - Important insights discovered

2. STUDY OVERVIEW
   - Brief summary of the study based on the conversation
   - Key characteristics mentioned
   - Current status and phase

3. KEY FINDINGS FROM CONVERSATION
   - Important details about the study discussed
   - Specific information extracted from the conversation
   - Notable aspects of the study

4. RECOMMENDATIONS AND INSIGHTS
   - Based on the conversation and study information
   - Suggestions for further investigation
   - Important considerations

Format the report professionally with clear sections, bullet points, and markdown formatting.
Use specific data from the conversation and study information provided.`;

    const userMessage = `Generate a comprehensive research report summarizing the conversation about clinical trial ${studyId}. Focus on the key insights, findings, and recommendations based on the chat history and study data.`;

    // Check if aborted before AI generation
    if (checkAborted && checkAborted()) {
      throw new Error("Request cancelled by user");
    }

    // Generate report using OpenAI Responses API
    const requestParams = convertMessagesToResponsesFormat([
      { role: "system", content: systemMessage },
      { role: "user", content: userMessage }
    ]);

    let report;
    try {
      // Responses API uses max_output_tokens (not max_tokens or max_completion_tokens)
      const response = await openai.responses.create({
        ...requestParams,
        model: OPENAI_MODEL_ADVANCED,
        temperature: OPENAI_TEMPERATURE,
        max_output_tokens: OPENAI_MAX_TOKENS_ADVANCED,
      });
      
      // Check if aborted after AI generation
      if (checkAborted && checkAborted()) {
        throw new Error("Request cancelled by user");
      }

      report = extractTextFromResponse(response);
      
      // If extraction failed, log the response structure for debugging
      if (!report || report.length === 0) {
        console.warn("[Report] Empty report extracted. Full response structure:", JSON.stringify(response, null, 2));
        // Try fallback to chat.completions
        throw new Error("Responses API returned empty content. Falling back to chat.completions.");
      }
    } catch (error) {
      // Check if aborted before fallback
      if (checkAborted && checkAborted()) {
        throw new Error("Request cancelled by user");
      }
      
      console.warn("Responses API failed, falling back to chat.completions:", error.message);
      
      try {
        // Fallback to old chat.completions API
        const completion = await openai.chat.completions.create({
          model: OPENAI_MODEL_ADVANCED,
          messages: [
            { role: "system", content: systemMessage },
            { role: "user", content: userMessage }
          ],
          temperature: OPENAI_TEMPERATURE,
          max_tokens: OPENAI_MAX_TOKENS_ADVANCED,
        });
        
        // Check if aborted after fallback generation
        if (checkAborted && checkAborted()) {
          throw new Error("Request cancelled by user");
        }

        report = completion.choices[0].message.content;
      } catch (fallbackError) {
        console.error("Both Responses API and chat.completions failed:", fallbackError.message);
        throw new Error(`OpenAI API error: ${fallbackError.message}. Please check your API configuration.`);
      }
    }
    
    // Ensure report is a string (never an object)
    if (typeof report !== "string") {
      console.error("[Report] Report is not a string! Type:", typeof report, "Value:", report);
      report = String(report || ""); // Convert to string, default to empty if null/undefined
      if (report === "[object Object]") {
        console.error("[Report] Report converted to [object Object], using empty string instead");
        report = ""; // Use empty string instead of [object Object]
      }
    }
    
    // Extract questions from messages for display
    const questions = messages
      .filter(msg => msg.role === 'user')
      .map(msg => {
        // Strip HTML tags from content
        const content = msg.content.replace(/<[^>]*>/g, '').trim();
        return content;
      })
      .filter(q => q.length > 0);
    
    // Extract treatment/intervention from study
    const treatment = studyInfo.interventions && studyInfo.interventions.length > 0 
      ? studyInfo.interventions.join(', ') 
      : 'N/A';
    
    // Format the report based on format type
    const metadata = {
      messages_count: messages.length,
      questions: questions, // List of all questions from conversation
      study_id: studyId,
      study_title: studyInfo.title,
      treatment: treatment,
      report_type: "study_chat_report"
    };
    
    const fullReport = formatReport(report, format, metadata, 'study_chat');

    return {
      success: true,
      report: fullReport,
      metadata: metadata
    };
  } catch (error) {
    console.error("Error generating study chat report:", error);
    throw error;
  }
}

module.exports = {
  generateProtocolReport,
  generateChatReport,
  generateStudyChatReport,
  formatReport,
};

