const OpenAI = require("openai");
const { GoogleGenAI } = require("@google/genai");
const { marked } = require("marked");
const tokenCounter = require("../helper/tokenCounter");
const {
  OPENAI_API_KEY,
  OPENAI_MODEL,
  OPENAI_MODEL_ADVANCED,
  OPENAI_MAX_TOKENS,
  OPENAI_MAX_TOKENS_ADVANCED,
  OPENAI_TEMPERATURE,
  GEMINI_API_KEY,
  GEMINI_MODEL,
  GEMINI_MODEL_ADVANCED,
  GEMINI_MAX_TOKENS,
  GEMINI_MAX_TOKENS_ADVANCED,
  GEMINI_TEMPERATURE,
  GROK_API_KEY,
  GROK_MODEL,
  GROK_MODEL_ADVANCED,
  GROK_MAX_TOKENS,
  GROK_MAX_TOKENS_ADVANCED,
  GROK_TEMPERATURE,
  MAX_CONTEXT_TOKENS_INDIVIDUAL,
  MAX_CONTEXT_TOKENS_ESSENTIAL,
  MAX_CONTEXT_TOKENS_ADVANCED,
} = require("../constants/env.constant");

/**
 * Determine provider from model name
 * @param {string} modelName - Model name (e.g., 'gpt-5.1', 'gemini-3-pro-preview')
 * @returns {string} Provider name: 'openai', 'gemini', or 'grok'
 */
function getProviderFromModel(modelName) {
  if (!modelName) return "openai";
  
  const normalizedModel = modelName.toLowerCase();
  
  // GPT models (OpenAI)
  if (normalizedModel.startsWith("gpt-")) {
    return "openai";
  }
  
  // Gemini models
  if (normalizedModel.startsWith("gemini-")) {
    return "gemini";
  }
  
  // Grok models (xAI)
  if (normalizedModel.startsWith("grok-")) {
    return "grok";
  }
  
  // Default fallback
  return "openai";
}

/**
 * Check if a model is a newer GPT-5 model that requires different API parameters
 * @param {string} modelName - Model name (e.g., 'gpt-5', 'gpt-5-mini', 'gpt-5-nano')
 * @returns {boolean} True if the model doesn't support temperature parameter
 * Note: Responses API always uses max_output_tokens, but chat.completions uses max_completion_tokens for GPT-5
 */
function isNewGPT5Model(modelName) {
  if (!modelName) return false;
  
  const normalizedModel = modelName.toLowerCase();
  
  // GPT-5 models that don't support temperature parameter
  // For Responses API: use max_output_tokens (same as older models)
  // For chat.completions API: use max_completion_tokens instead of max_tokens
  const newGPT5Models = [
    'gpt-5',
    'gpt-5-mini',
    'gpt-5-nano',
    'gpt-5.1',
    'gpt-5.1-mini',
    'gpt-5.1-nano'
  ];
  
  return newGPT5Models.includes(normalizedModel);
}

/**
 * Base AI Provider class
 */
class AIProvider {
  constructor(config) {
    this.config = config;
  }

  async generateStream(messages, options, onChunk) {
    throw new Error("generateStream must be implemented by subclass");
  }

  async generate(messages, options) {
    throw new Error("generate must be implemented by subclass");
  }
}

/**
 * OpenAI Provider
 */
class OpenAIProvider extends AIProvider {
  constructor() {
    super({ apiKey: OPENAI_API_KEY });
    this.client = null;
    if (OPENAI_API_KEY) {
      try {
        this.client = new OpenAI({
          apiKey: OPENAI_API_KEY,
        });
      } catch (err) {
        console.warn(`Could not initialize OpenAI client: ${err}`);
      }
    }
  }

  async generateStream(messages, options, onChunk, checkAborted = null) {
    console.log("Generating stream with OpenAI");

    if (!this.client) {
      throw new Error("OpenAI API key not configured. Please set OPENAI_API_KEY.");
    }

    // Validate messages
    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      throw new Error("Messages array is required and cannot be empty");
    }

    // Try Responses API first, fallback to chat.completions if it fails
    try {
      // Convert messages format to Responses API format
      // Extract system message and user messages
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

      // Build request parameters for Responses API
      const model = options.model || OPENAI_MODEL;
      const isNewModel = isNewGPT5Model(model);
      
      const requestParams = {
        model: model,
        stream: true,
      };
      
      // Responses API always uses max_output_tokens (not max_completion_tokens)
      // Newer GPT-5 models don't support temperature parameter
      if (isNewModel) {
        // GPT-5 models: use max_output_tokens but don't include temperature
        // Increase max_output_tokens for GPT-5 models to prevent incomplete responses
        const maxTokens = options.max_tokens || OPENAI_MAX_TOKENS || 4000;
        requestParams.max_output_tokens = Math.max(maxTokens, 8000); // Ensure at least 8000 for GPT-5
        // Don't include temperature for newer GPT-5 models
      } else {
        // Older models: support both temperature and max_output_tokens
        requestParams.temperature = options.temperature || OPENAI_TEMPERATURE;
        // Responses API uses max_output_tokens instead of max_tokens
        if (options.max_tokens || OPENAI_MAX_TOKENS) {
          requestParams.max_output_tokens = options.max_tokens || OPENAI_MAX_TOKENS;
        }
      }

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

      const stream = await this.client.responses.create(requestParams);

      let fullAnswer = "";
      let chunkCount = 0;
      let lastChunk = null;
      for await (const chunk of stream) {
        // Check if aborted
        if (checkAborted && checkAborted()) {
          break;
        }
        
        chunkCount++;
        lastChunk = chunk; // Store last chunk for error reporting
        // Responses API streaming format - check multiple possible structures
        let content = "";
        
        // Skip status chunks (response.done, response.incomplete, etc.) - they contain full output_text, not deltas
        // We only want to process actual content deltas, not the final complete output
        if (chunk.type && (chunk.type.startsWith("response.") && chunk.type !== "response.output_text.delta" && chunk.type !== "response.content_part.added")) {
          // This is a status chunk like response.done, response.incomplete, response.created
          // Skip it to avoid duplicating the full answer
          continue;
        }
        
        // Responses API uses event-based streaming with different types
        // Format 1: response.output_text.delta - this is the main text streaming format
        if (chunk.type === "response.output_text.delta" && chunk.delta) {
          content = typeof chunk.delta === "string" ? chunk.delta : "";
        }
        // Format 2: response.content_part.added - initial content part
        else if (chunk.type === "response.content_part.added" && chunk.part?.text) {
          content = typeof chunk.part.text === "string" ? chunk.part.text : "";
        }
        // Format 3: chunk.delta.output (string) - delta output
        else if (!content && chunk.delta?.output && typeof chunk.delta.output === "string") {
          content = chunk.delta.output;
        }
        // Format 4: chunk.delta.output.text
        else if (!content && chunk.delta?.output?.text && typeof chunk.delta.output.text === "string") {
          content = chunk.delta.output.text;
        }
        // Format 5: chunk.delta.output_items array
        else if (!content && chunk.delta?.output_items && Array.isArray(chunk.delta.output_items)) {
          for (const item of chunk.delta.output_items) {
            if (item.type === "text" && item.text) {
              content += item.text;
            } else if (item.text) {
              content += item.text;
            } else if (typeof item === "string") {
              content += item;
            }
          }
        }
        // Format 6: part.text in content_part
        else if (!content && chunk.part?.text && typeof chunk.part.text === "string") {
          content = chunk.part.text;
        }

        if (content) {
          fullAnswer += content;
          if (onChunk) {
            onChunk(content);
          }
        }
      }
      
      // If we have some content but it's incomplete, log a warning but still return what we have
      if (fullAnswer && lastChunk && lastChunk.type === "response.incomplete") {
        console.warn(`[Responses API] Response was incomplete (max_output_tokens limit reached). Returning partial content.`);
        // Return what we have - don't throw error
        return fullAnswer;
      }
      
      if (!fullAnswer && chunkCount > 0) {
        const lastChunkStr = lastChunk ? JSON.stringify(lastChunk).substring(0, 500) : "N/A";
        console.warn(`[Responses API] Received ${chunkCount} chunks but no content extracted. Last chunk:`, lastChunkStr);
        // If we got chunks but no content, the format might be different - try fallback
        // Don't throw here, let it fall through to fallback
        console.warn(`[Responses API] No content extracted, will fallback to chat.completions`);
        throw new Error(`Responses API returned ${chunkCount} chunks but no extractable content. Falling back to chat.completions.`);
      }
      
      if (!fullAnswer && chunkCount === 0) {
        // No chunks received at all
        throw new Error(`Responses API returned no chunks. Falling back to chat.completions.`);
      }
      
      
      return fullAnswer;
    } catch (error) {
      // If Responses API fails, fallback to chat.completions (old API)
      console.warn("Responses API failed, falling back to chat.completions:", error.message);
      console.warn("Error details:", error);
      
      try {
        // Fallback to old chat.completions API
        const model = options.model || OPENAI_MODEL;
        const isNewModel = isNewGPT5Model(model);
        
        const streamParams = {
          model: model,
          messages: messages,
          stream: true,
        };
        
        // Newer GPT-5 models use max_completion_tokens and don't support temperature
        if (isNewModel) {
          streamParams.max_completion_tokens = options.max_tokens || OPENAI_MAX_TOKENS;
          // Don't include temperature for newer GPT-5 models
        } else {
          streamParams.temperature = options.temperature || OPENAI_TEMPERATURE;
          streamParams.max_tokens = options.max_tokens || OPENAI_MAX_TOKENS;
        }
        
        const stream = await this.client.chat.completions.create(streamParams);

        let fullAnswer = "";
        for await (const chunk of stream) {
          // Check if aborted
          if (checkAborted && checkAborted()) {
            break;
          }
          const content = chunk.choices[0]?.delta?.content || "";
          if (content) {
            fullAnswer += content;
            if (onChunk) {
              onChunk(content);
            }
          }
        }
        return fullAnswer;
      } catch (fallbackError) {
        console.error("Both Responses API and chat.completions failed:", fallbackError.message);
        throw new Error(`OpenAI API error: ${fallbackError.message}`);
      }
    }
  }

  async generate(messages, options) {
    if (!this.client) {
      throw new Error("OpenAI API key not configured. Please set OPENAI_API_KEY.");
    }

    // Validate messages
    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      throw new Error("Messages array is required and cannot be empty");
    }

    // Try Responses API first, fallback to chat.completions if it fails
    try {
      // Convert messages format to Responses API format
      // Extract system message and user messages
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

      // Build request parameters for Responses API
      const model = options.model || OPENAI_MODEL;
      const isNewModel = isNewGPT5Model(model);
      
      const requestParams = {
        model: model,
      };
      
      // Responses API always uses max_output_tokens (not max_completion_tokens)
      // Newer GPT-5 models don't support temperature parameter
      if (isNewModel) {
        // GPT-5 models: use max_output_tokens but don't include temperature
        // Increase max_output_tokens for GPT-5 models to prevent incomplete responses
        const maxTokens = options.max_tokens || OPENAI_MAX_TOKENS || 4000;
        requestParams.max_output_tokens = Math.max(maxTokens, 8000); // Ensure at least 8000 for GPT-5
        // Don't include temperature for newer GPT-5 models
      } else {
        // Older models: support both temperature and max_output_tokens
        requestParams.temperature = options.temperature || OPENAI_TEMPERATURE;
        // Responses API uses max_output_tokens instead of max_tokens
        if (options.max_tokens || OPENAI_MAX_TOKENS) {
          requestParams.max_output_tokens = options.max_tokens || OPENAI_MAX_TOKENS;
        }
      }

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

      const response = await this.client.responses.create(requestParams);

      // Check for output_text first (this is the main field in Responses API for non-streaming responses)
      if (response.output_text) {
        if (typeof response.output_text === "string" && response.output_text.trim()) {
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
              if (item?.text && typeof item.text === "string") return item.text;
              if (item?.type === "output_text" && item.text && typeof item.text === "string") return item.text;
              return "";
            }).filter(Boolean).join(" ");
            if (extracted && extracted.trim()) {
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
                  if (item?.text && typeof item.text === "string") return item.text;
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
            if (item?.text && typeof item.text === "string") return item.text;
            return "";
          }).filter(Boolean).join(" ");
          if (extracted && extracted.trim()) {
            return extracted;
          }
        }
      }

      // Responses API response format: response.output or response.output_items
      if (response.output) {
        if (typeof response.output === "string") {
          return response.output;
        } else if (response.output.text && typeof response.output.text === "string") {
          return response.output.text;
        } else if (response.output.content && typeof response.output.content === "string") {
          return response.output.content;
        } else if (Array.isArray(response.output)) {
          // Handle array output
          const extracted = response.output.map(item => {
            if (typeof item === "string") return item;
            if (item?.text && typeof item.text === "string") return item.text;
            if (item?.content && typeof item.content === "string") return item.content;
            return "";
          }).filter(Boolean).join(" ");
          if (extracted) return extracted;
        } else if (typeof response.output === "object" && response.output !== null) {
          // response.output is an object - try to extract text from it
          // Check common properties
          if (response.output.text && typeof response.output.text === "string") {
            return response.output.text;
          }
          if (response.output.content && typeof response.output.content === "string") {
            return response.output.content;
          }
          if (response.output.message && response.output.message.content && typeof response.output.message.content === "string") {
            return response.output.message.content;
          }
          // If we can't extract text, log and trigger fallback
          console.warn("OpenAI Responses API: response.output is an object but no extractable text found. Structure:", JSON.stringify(response.output, null, 2).substring(0, 300));
        }
      }
      
      if (response.output_items && Array.isArray(response.output_items)) {
        // Extract text from output items
        let text = "";
        for (const item of response.output_items) {
          if (item.type === "text" && item.text && typeof item.text === "string") {
            text += item.text;
          } else if (item.text && typeof item.text === "string") {
            text += item.text;
          } else if (item.content && typeof item.content === "string") {
            text += item.content;
          }
        }
        if (text && text.trim()) return text;
      }

      // Check response.text as a fallback
      if (response.text && typeof response.text === "string" && response.text.trim()) {
        return response.text;
      }

      // Check for nested structures in output_items (based on report service logic)
      if (response.output_items && Array.isArray(response.output_items)) {
        let text = "";
        for (const item of response.output_items) {
          if (item.type === "message" && item.content && Array.isArray(item.content)) {
            // Extract text from content array
            for (const contentPart of item.content) {
              if (contentPart.type === "output_text" && contentPart.text && typeof contentPart.text === "string") {
                text += contentPart.text;
              } else if (contentPart.text && typeof contentPart.text === "string") {
                text += contentPart.text;
              } else if (contentPart.type === "output_text") {
                const partText = contentPart.text || contentPart.content || "";
                if (partText && typeof partText === "string") {
                  text += partText;
                }
              }
            }
          } else if (item.type === "text" && item.text && typeof item.text === "string") {
            text += item.text;
          } else if (item.text && typeof item.text === "string") {
            text += item.text;
          } else if (item.content) {
            // Handle nested content
            if (Array.isArray(item.content)) {
              for (const contentPart of item.content) {
                if (contentPart.text && typeof contentPart.text === "string") {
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
        if (text && text.trim()) return text;
      }

      // If we get here, we couldn't extract any text from the response
      console.warn("OpenAI Responses API: Could not extract text from response. Full response structure:", JSON.stringify(response, null, 2).substring(0, 1000));
      
      // Trigger fallback by throwing an error
      throw new Error("Responses API returned response but no extractable text content found. Falling back to chat.completions.");
    } catch (error) {
      // If Responses API fails, fallback to chat.completions (old API)
      console.warn("Responses API failed, falling back to chat.completions:", error.message);
      
      try {
        // Fallback to old chat.completions API
        const model = options.model || OPENAI_MODEL;
        const isNewModel = isNewGPT5Model(model);
        
        const completionParams = {
          model: model,
          messages: messages,
        };
        
        // Newer GPT-5 models use max_completion_tokens and don't support temperature
        if (isNewModel) {
          completionParams.max_completion_tokens = options.max_tokens || OPENAI_MAX_TOKENS;
          // Don't include temperature for newer GPT-5 models
        } else {
          completionParams.temperature = options.temperature || OPENAI_TEMPERATURE;
          completionParams.max_tokens = options.max_tokens || OPENAI_MAX_TOKENS;
        }
        
        const completion = await this.client.chat.completions.create(completionParams);

        const fallbackResult = completion.choices[0].message.content;
        
        // Final safety check - never return "[object Object]"
        if (!fallbackResult || typeof fallbackResult !== "string" || fallbackResult === "[object Object]" || fallbackResult.includes("[object Object]")) {
          console.error("Chat.completions fallback also returned invalid result:", fallbackResult);
          throw new Error("Chat.completions API returned invalid response format.");
        }
        
        return fallbackResult;
      } catch (fallbackError) {
        console.error("Both Responses API and chat.completions failed:", fallbackError.message);
        throw new Error(`OpenAI API error: ${fallbackError.message}`);
      }
    }
  }
}

/**
 * Gemini Provider
 */
class GeminiProvider extends AIProvider {
  constructor() {
    super({ apiKey: GEMINI_API_KEY });
    this.client = null;
    if (GEMINI_API_KEY) {
      try {
        this.client = new GoogleGenAI({ apiKey: GEMINI_API_KEY });
      } catch (err) {
        console.warn(`Could not initialize Gemini client: ${err}`);
      }
    }
  }

  async generateStream(messages, options, onChunk, checkAborted = null) {
    console.log("Generating stream with Gemini");

    if (!this.client) {
      throw new Error("Gemini API key not configured. Please set GEMINI_API_KEY.");
    }

    // Convert messages to Gemini format
    // Gemini uses a different message format - combine system and user messages
    let prompt = "";
    for (const msg of messages) {
      if (msg.role === "system") {
        prompt += `${msg.content}\n\n`;
      } else if (msg.role === "user") {
        prompt += `${msg.content}\n`;
      }
    }

    const model = options.model || GEMINI_MODEL;
    
    // Validate model name
    if (!model || typeof model !== "string" || model.trim().length === 0) {
      throw new Error(`Invalid Gemini model: ${model}. Please check GEMINI_MODEL configuration.`);
    }
    
    // Validate prompt
    if (!prompt || typeof prompt !== "string" || prompt.trim().length === 0) {
      throw new Error("Empty prompt provided to Gemini API");
    }
    
    try {
      // Use the correct API format for @google/genai SDK
      // Build request body with required fields - ensure no null/undefined values
      const promptText = String(prompt || "").trim();
      if (!promptText) {
        throw new Error("Prompt cannot be empty");
      }
      
      const requestBody = {
        contents: [{ 
          role: "user", 
          parts: [{ text: promptText }] 
        }],
      };
      
      // Add generation config only if we have valid values
      const temperature = (options.temperature != null && !isNaN(options.temperature)) 
        ? Number(options.temperature) 
        : (GEMINI_TEMPERATURE != null && !isNaN(GEMINI_TEMPERATURE) ? Number(GEMINI_TEMPERATURE) : 0.3);
      
      const maxTokens = (options.max_tokens != null && !isNaN(options.max_tokens)) 
        ? Number(options.max_tokens) 
        : (GEMINI_MAX_TOKENS != null && !isNaN(GEMINI_MAX_TOKENS) ? Number(GEMINI_MAX_TOKENS) : 1000);
      
      // Validate and add temperature (only if valid)
      if (typeof temperature === "number" && !isNaN(temperature) && temperature >= 0 && temperature <= 2) {
        requestBody.temperature = temperature;
      }
      
      // Validate and add maxOutputTokens (only if valid)
      if (typeof maxTokens === "number" && !isNaN(maxTokens) && maxTokens > 0 && maxTokens <= 8192) {
        requestBody.maxOutputTokens = maxTokens;
      }
      
      // Final validation - ensure no null/undefined in requestBody
      const cleanedBody = JSON.parse(JSON.stringify(requestBody)); // Remove any undefined values
      
      // Validate structure
      if (!cleanedBody.contents || !Array.isArray(cleanedBody.contents) || cleanedBody.contents.length === 0) {
        throw new Error("Invalid request body: contents array is required");
      }
      
      // Validate each content item
      for (const content of cleanedBody.contents) {
        if (!content || typeof content !== "object") {
          throw new Error("Invalid content: must be an object");
        }
        if (!content.role || typeof content.role !== "string") {
          throw new Error("Invalid content: role must be a string");
        }
        if (!content.parts || !Array.isArray(content.parts) || content.parts.length === 0) {
          throw new Error("Invalid content: parts array is required");
        }
        for (const part of content.parts) {
          if (!part || typeof part !== "object") {
            throw new Error("Invalid part: must be an object");
          }
          if (!part.text || typeof part.text !== "string") {
            throw new Error("Invalid part: text must be a string");
          }
        }
      }
      
      // Ensure model is a valid string
      const modelName = String(model || "").trim();
      if (!modelName) {
        throw new Error("Model name cannot be empty");
      }
      
      // SDK expects a single params object with model and other properties
      // Deep clone and validate contents array to ensure no null/undefined
      const validatedContents = cleanedBody.contents.map(content => {
        if (!content || typeof content !== "object") {
          throw new Error("Invalid content: must be an object");
        }
        return {
          role: String(content.role || "user"),
          parts: (content.parts || []).map(part => {
            if (!part || typeof part !== "object") {
              throw new Error("Invalid part: must be an object");
            }
            return {
              text: String(part.text || "")
            };
          }).filter(part => part.text.length > 0)
        };
      }).filter(content => content.parts.length > 0);
      
      if (validatedContents.length === 0) {
        throw new Error("No valid contents after validation");
      }
      
      // Build params object explicitly
      const params = {
        model: modelName,
        contents: validatedContents,
      };
      
      // Only add optional parameters if they exist and are valid
      if (cleanedBody.temperature != null && typeof cleanedBody.temperature === "number" && !isNaN(cleanedBody.temperature)) {
        params.temperature = cleanedBody.temperature;
      }
      if (cleanedBody.maxOutputTokens != null && typeof cleanedBody.maxOutputTokens === "number" && !isNaN(cleanedBody.maxOutputTokens)) {
        params.maxOutputTokens = cleanedBody.maxOutputTokens;
      }
      
      // Final validation - ensure all required fields are present and valid
      if (!params.model || typeof params.model !== "string" || params.model.trim().length === 0) {
        throw new Error("Invalid params: model must be a non-empty string");
      }
      if (!params.contents || !Array.isArray(params.contents) || params.contents.length === 0) {
        throw new Error("Invalid params: contents must be a non-empty array");
      }
      
      // Deep validation of contents structure
      for (const content of params.contents) {
        if (!content || typeof content !== "object" || !content.role || !content.parts) {
          throw new Error("Invalid content structure in final params");
        }
        if (!Array.isArray(content.parts) || content.parts.length === 0) {
          throw new Error("Invalid parts array in final params");
        }
        for (const part of content.parts) {
          if (!part || typeof part !== "object" || !part.text || typeof part.text !== "string") {
            throw new Error("Invalid part structure in final params");
          }
        }
      }
      
      // Remove any null/undefined values using JSON serialization
      const finalParams = JSON.parse(JSON.stringify(params));
      
      // Final check - ensure finalParams is valid
      if (!finalParams || typeof finalParams !== "object" || !finalParams.model || !finalParams.contents) {
        throw new Error("Final params validation failed");
      }
      
      // Pass single params object to SDK
      const stream = await this.client.models.generateContentStream(finalParams);

      let fullAnswer = "";
      for await (const chunk of stream) {
        // Check if aborted
        if (checkAborted && checkAborted()) {
          break;
        }
        // Gemini API response structure: chunk.text or chunk.candidates[0].content.parts[0].text
        const content = chunk.text || chunk.candidates?.[0]?.content?.parts?.[0]?.text || "";
        if (content) {
          fullAnswer += content;
          if (onChunk) {
            onChunk(content);
          }
        }
      }
      return fullAnswer;
    } catch (streamError) {
      console.error("Gemini stream error:", streamError);
      // Provide more specific error messages
      let errorMessage = streamError.message || "Unknown error";
      
      // Handle network/connection errors
      if (streamError.message?.includes("fetch failed") || streamError.message?.includes("network")) {
        errorMessage = "Gemini API network error. Please check your internet connection and try again.";
      } else if (streamError.status === 429 || streamError.message?.includes("quota") || streamError.message?.includes("rate limit")) {
        errorMessage = "Gemini API quota exceeded. Please try again later or switch to a different AI provider.";
      } else if (streamError.status === 401 || streamError.message?.includes("API key")) {
        errorMessage = "Gemini API authentication failed. Please check your GEMINI_API_KEY configuration.";
      }
      
      throw new Error(`Gemini API error: ${errorMessage}`);
    }
  }

  async generate(messages, options) {
    if (!this.client) {
      throw new Error("Gemini API key not configured. Please set GEMINI_API_KEY.");
    }

    // Convert messages to Gemini format
    let prompt = "";
    for (const msg of messages) {
      if (msg.role === "system") {
        prompt += `${msg.content}\n\n`;
      } else if (msg.role === "user") {
        prompt += `${msg.content}\n`;
      }
    }

    const model = options.model || GEMINI_MODEL;
    
    // Validate model name
    if (!model || typeof model !== "string" || model.trim().length === 0) {
      throw new Error(`Invalid Gemini model: ${model}. Please check GEMINI_MODEL configuration.`);
    }
    
    // Validate prompt
    if (!prompt || typeof prompt !== "string" || prompt.trim().length === 0) {
      throw new Error("Empty prompt provided to Gemini API");
    }
    
    try {
      // Use the correct API format for @google/genai SDK
      // Build request body with required fields - ensure no null/undefined values
      const promptText = String(prompt || "").trim();
      if (!promptText) {
        throw new Error("Prompt cannot be empty");
      }
      
      const requestBody = {
        contents: [{ 
          role: "user", 
          parts: [{ text: promptText }] 
        }],
      };
      
      // Add generation config only if we have valid values
      const temperature = (options.temperature != null && !isNaN(options.temperature)) 
        ? Number(options.temperature) 
        : (GEMINI_TEMPERATURE != null && !isNaN(GEMINI_TEMPERATURE) ? Number(GEMINI_TEMPERATURE) : 0.3);
      
      const maxTokens = (options.max_tokens != null && !isNaN(options.max_tokens)) 
        ? Number(options.max_tokens) 
        : (GEMINI_MAX_TOKENS != null && !isNaN(GEMINI_MAX_TOKENS) ? Number(GEMINI_MAX_TOKENS) : 1000);
      
      // Validate and add temperature (only if valid)
      if (typeof temperature === "number" && !isNaN(temperature) && temperature >= 0 && temperature <= 2) {
        requestBody.temperature = temperature;
      }
      
      // Validate and add maxOutputTokens (only if valid)
      if (typeof maxTokens === "number" && !isNaN(maxTokens) && maxTokens > 0 && maxTokens <= 8192) {
        requestBody.maxOutputTokens = maxTokens;
      }
      
      // Final validation - ensure no null/undefined in requestBody
      const cleanedBody = JSON.parse(JSON.stringify(requestBody)); // Remove any undefined values
      
      // Validate structure
      if (!cleanedBody.contents || !Array.isArray(cleanedBody.contents) || cleanedBody.contents.length === 0) {
        throw new Error("Invalid request body: contents array is required");
      }
      
      // Validate each content item
      for (const content of cleanedBody.contents) {
        if (!content || typeof content !== "object") {
          throw new Error("Invalid content: must be an object");
        }
        if (!content.role || typeof content.role !== "string") {
          throw new Error("Invalid content: role must be a string");
        }
        if (!content.parts || !Array.isArray(content.parts) || content.parts.length === 0) {
          throw new Error("Invalid content: parts array is required");
        }
        for (const part of content.parts) {
          if (!part || typeof part !== "object") {
            throw new Error("Invalid part: must be an object");
          }
          if (!part.text || typeof part.text !== "string") {
            throw new Error("Invalid part: text must be a string");
          }
        }
      }
      
      // Ensure model is a valid string
      const modelName = String(model || "").trim();
      if (!modelName) {
        throw new Error("Model name cannot be empty");
      }
      
      // SDK expects a single params object with model and other properties
      // Deep clone and validate contents array to ensure no null/undefined
      const validatedContents = cleanedBody.contents.map(content => {
        if (!content || typeof content !== "object") {
          throw new Error("Invalid content: must be an object");
        }
        return {
          role: String(content.role || "user"),
          parts: (content.parts || []).map(part => {
            if (!part || typeof part !== "object") {
              throw new Error("Invalid part: must be an object");
            }
            return {
              text: String(part.text || "")
            };
          }).filter(part => part.text.length > 0)
        };
      }).filter(content => content.parts.length > 0);
      
      if (validatedContents.length === 0) {
        throw new Error("No valid contents after validation");
      }
      
      // Build params object explicitly
      const params = {
        model: modelName,
        contents: validatedContents,
      };
      
      // Only add optional parameters if they exist and are valid
      if (cleanedBody.temperature != null && typeof cleanedBody.temperature === "number" && !isNaN(cleanedBody.temperature)) {
        params.temperature = cleanedBody.temperature;
      }
      if (cleanedBody.maxOutputTokens != null && typeof cleanedBody.maxOutputTokens === "number" && !isNaN(cleanedBody.maxOutputTokens)) {
        params.maxOutputTokens = cleanedBody.maxOutputTokens;
      }
      
      // Final validation - ensure all required fields are present and valid
      if (!params.model || typeof params.model !== "string" || params.model.trim().length === 0) {
        throw new Error("Invalid params: model must be a non-empty string");
      }
      if (!params.contents || !Array.isArray(params.contents) || params.contents.length === 0) {
        throw new Error("Invalid params: contents must be a non-empty array");
      }
      
      // Deep validation of contents structure
      for (const content of params.contents) {
        if (!content || typeof content !== "object" || !content.role || !content.parts) {
          throw new Error("Invalid content structure in final params");
        }
        if (!Array.isArray(content.parts) || content.parts.length === 0) {
          throw new Error("Invalid parts array in final params");
        }
        for (const part of content.parts) {
          if (!part || typeof part !== "object" || !part.text || typeof part.text !== "string") {
            throw new Error("Invalid part structure in final params");
          }
        }
      }
      
      // Remove any null/undefined values using JSON serialization
      const finalParams = JSON.parse(JSON.stringify(params));
      
      // Final check - ensure finalParams is valid
      if (!finalParams || typeof finalParams !== "object" || !finalParams.model || !finalParams.contents) {
        throw new Error("Final params validation failed");
      }
      
      // Pass single params object to SDK
      const response = await this.client.models.generateContent(finalParams);

      // Gemini API response structure: response.text or response.candidates[0].content.parts[0].text
      return response.text || response.candidates?.[0]?.content?.parts?.[0]?.text || "";
    } catch (error) {
      console.error("Gemini API error:", error);
      // Provide more specific error messages
      let errorMessage = error.message || "Unknown error";
      
      // Handle network/connection errors
      if (error.message?.includes("fetch failed") || error.message?.includes("network")) {
        errorMessage = "Gemini API network error. Please check your internet connection and try again.";
      } else if (error.status === 429 || error.message?.includes("quota") || error.message?.includes("rate limit")) {
        errorMessage = "Gemini API quota exceeded. Please try again later or switch to a different AI provider.";
      } else if (error.status === 401 || error.message?.includes("API key")) {
        errorMessage = "Gemini API authentication failed. Please check your GEMINI_API_KEY configuration.";
      }
      
      throw new Error(`Gemini API error: ${errorMessage}`);
    }
  }
}

/**
 * Grok Provider (xAI) - Uses OpenAI-compatible API with Responses API
 */
class GrokProvider extends AIProvider {
  constructor() {
    super({ apiKey: GROK_API_KEY });
    this.client = null;
    if (GROK_API_KEY) {
      try {
        this.client = new OpenAI({
          apiKey: GROK_API_KEY,
          baseURL: "https://api.x.ai/v1",
        });
      } catch (err) {
        console.warn(`Could not initialize Grok client: ${err}`);
      }
    }
  }

  async generateStream(messages, options, onChunk, checkAborted = null) {
    console.log("Generating stream with Grok");

    if (!this.client) {
      throw new Error("Grok API key not configured. Please set GROK_API_KEY.");
    }

    // Validate messages
    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      throw new Error("Messages array is required and cannot be empty");
    }

    // Try Responses API first, fallback to chat.completions if it fails
    try {
      // Convert messages format to Responses API format
      // Extract system message and user messages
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

      // Build request parameters for Responses API
      // Responses API uses max_output_tokens (not max_tokens or max_completion_tokens)
      const requestParams = {
        model: options.model || GROK_MODEL,
        temperature: options.temperature || GROK_TEMPERATURE,
        stream: true,
      };
      
      // Responses API uses max_output_tokens instead of max_tokens
      if (options.max_tokens || GROK_MAX_TOKENS) {
        requestParams.max_output_tokens = options.max_tokens || GROK_MAX_TOKENS;
      }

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

      const stream = await this.client.responses.create(requestParams);

      let fullAnswer = "";
      let chunkCount = 0;
      for await (const chunk of stream) {
        // Check if aborted
        if (checkAborted && checkAborted()) {
          break;
        }
        
        chunkCount++;
        // Responses API streaming format - check multiple possible structures
        let content = "";
        
        // Skip status chunks (response.done, response.incomplete, etc.) - they contain full output_text, not deltas
        // We only want to process actual content deltas, not the final complete output
        if (chunk.type && (chunk.type.startsWith("response.") && chunk.type !== "response.output_text.delta" && chunk.type !== "response.content_part.added")) {
          // This is a status chunk like response.done, response.incomplete, response.created
          // Skip it to avoid duplicating the full answer
          continue;
        }
        
        // Responses API uses event-based streaming with different types
        // Format 1: response.output_text.delta - this is the main text streaming format
        if (chunk.type === "response.output_text.delta" && chunk.delta) {
          content = typeof chunk.delta === "string" ? chunk.delta : "";
        }
        // Format 2: response.content_part.added - initial content part
        else if (chunk.type === "response.content_part.added" && chunk.part?.text) {
          content = typeof chunk.part.text === "string" ? chunk.part.text : "";
        }
        // Format 3: chunk.delta.output (string) - delta output
        else if (!content && chunk.delta?.output && typeof chunk.delta.output === "string") {
          content = chunk.delta.output;
        }
        // Format 4: chunk.delta.output.text
        else if (!content && chunk.delta?.output?.text && typeof chunk.delta.output.text === "string") {
          content = chunk.delta.output.text;
        }
        // Format 5: chunk.delta.output_items array
        else if (!content && chunk.delta?.output_items && Array.isArray(chunk.delta.output_items)) {
          for (const item of chunk.delta.output_items) {
            if (item.type === "text" && item.text) {
              content += item.text;
            } else if (item.text) {
              content += item.text;
            } else if (typeof item === "string") {
              content += item;
            }
          }
        }
        // Format 6: part.text in content_part
        else if (!content && chunk.part?.text && typeof chunk.part.text === "string") {
          content = chunk.part.text;
        }

        if (content) {
          fullAnswer += content;
          if (onChunk) {
            onChunk(content);
          }
        }
      }
      
      if (!fullAnswer && chunkCount > 0) {
        console.warn(`[Grok Responses API] Received ${chunkCount} chunks but no content extracted. Falling back to chat.completions.`);
        throw new Error(`Responses API returned ${chunkCount} chunks but no extractable content. Falling back to chat.completions.`);
      }
      
      if (!fullAnswer && chunkCount === 0) {
        // No chunks received at all
        throw new Error(`Responses API returned no chunks. Falling back to chat.completions.`);
      }
      
      return fullAnswer;
    } catch (error) {
      // If Responses API fails, fallback to chat.completions (old API)
      console.warn("Grok Responses API failed, falling back to chat.completions:", error.message);
      
      try {
        // Fallback to old chat.completions API
        const stream = await this.client.chat.completions.create({
          model: options.model || GROK_MODEL,
          messages: messages,
          temperature: options.temperature || GROK_TEMPERATURE,
          max_tokens: options.max_tokens || GROK_MAX_TOKENS,
          stream: true,
        });

        let fullAnswer = "";
        for await (const chunk of stream) {
          // Check if aborted
          if (checkAborted && checkAborted()) {
            break;
          }
          const content = chunk.choices[0]?.delta?.content || "";
          if (content) {
            fullAnswer += content;
            if (onChunk) {
              onChunk(content);
            }
          }
        }
        return fullAnswer;
      } catch (fallbackError) {
        console.error("Both Grok Responses API and chat.completions failed:", fallbackError.message);
        throw new Error(`Grok API error: ${fallbackError.message}`);
      }
    }
  }

  async generate(messages, options) {
    if (!this.client) {
      throw new Error("Grok API key not configured. Please set GROK_API_KEY.");
    }

    // Validate messages
    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      throw new Error("Messages array is required and cannot be empty");
    }

    // Try Responses API first, fallback to chat.completions if it fails
    try {
      // Convert messages format to Responses API format
      // Extract system message and user messages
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

      // Build request parameters for Responses API
      // Responses API uses max_output_tokens (not max_tokens or max_completion_tokens)
      const requestParams = {
        model: options.model || GROK_MODEL,
        temperature: options.temperature || GROK_TEMPERATURE,
      };
      
      // Responses API uses max_output_tokens instead of max_tokens
      if (options.max_tokens || GROK_MAX_TOKENS) {
        requestParams.max_output_tokens = options.max_tokens || GROK_MAX_TOKENS;
      }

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

      const response = await this.client.responses.create(requestParams);

      // Responses API response format: response.output or response.output_items
      if (response.output) {
        if (typeof response.output === "string") {
          return response.output;
        } else if (response.output.text && typeof response.output.text === "string") {
          return response.output.text;
        } else if (response.output.content && typeof response.output.content === "string") {
          return response.output.content;
        } else if (Array.isArray(response.output)) {
          // Handle array output
          const extracted = response.output.map(item => {
            if (typeof item === "string") return item;
            if (item?.text && typeof item.text === "string") return item.text;
            if (item?.content && typeof item.content === "string") return item.content;
            return "";
          }).filter(Boolean).join(" ");
          if (extracted) return extracted;
        } else if (typeof response.output === "object" && response.output !== null) {
          // response.output is an object - try to extract text from it
          // Check common properties
          if (response.output.text && typeof response.output.text === "string") {
            return response.output.text;
          }
          if (response.output.content && typeof response.output.content === "string") {
            return response.output.content;
          }
          if (response.output.message && response.output.message.content && typeof response.output.message.content === "string") {
            return response.output.message.content;
          }
          // If we can't extract text, log and trigger fallback
          console.warn("Grok Responses API: response.output is an object but no extractable text found. Structure:", JSON.stringify(response.output, null, 2).substring(0, 300));
        }
      }
      
      if (response.output_items && Array.isArray(response.output_items)) {
        // Extract text from output items
        let text = "";
        for (const item of response.output_items) {
          if (item.type === "text" && item.text && typeof item.text === "string") {
            text += item.text;
          } else if (item.text && typeof item.text === "string") {
            text += item.text;
          } else if (item.content && typeof item.content === "string") {
            text += item.content;
          }
        }
        if (text && text.trim()) return text;
      }

      // Check response.text and response.output_text as fallbacks
      if (response.text && typeof response.text === "string" && response.text.trim()) {
        return response.text;
      }
      if (response.output_text && typeof response.output_text === "string" && response.output_text.trim()) {
        return response.output_text;
      }

      // If we get here, we couldn't extract any text from the response
      console.warn("Grok Responses API: Could not extract text from response. Full response structure:", JSON.stringify(response, null, 2).substring(0, 1000));
      
      // Trigger fallback by throwing an error
      throw new Error("Responses API returned response but no extractable text content found. Falling back to chat.completions.");
    } catch (error) {
      // If Responses API fails, fallback to chat.completions (old API)
      console.warn("Grok Responses API failed, falling back to chat.completions:", error.message);
      
      try {
        // Fallback to old chat.completions API
        const completion = await this.client.chat.completions.create({
          model: options.model || GROK_MODEL,
          messages: messages,
          temperature: options.temperature || GROK_TEMPERATURE,
          max_tokens: options.max_tokens || GROK_MAX_TOKENS,
        });

        const fallbackResult = completion.choices[0].message.content;
        
        // Final safety check - never return "[object Object]"
        if (!fallbackResult || typeof fallbackResult !== "string" || fallbackResult === "[object Object]" || fallbackResult.includes("[object Object]")) {
          console.error("Grok chat.completions fallback also returned invalid result:", fallbackResult);
          throw new Error("Chat.completions API returned invalid response format.");
        }
        
        return fallbackResult;
      } catch (fallbackError) {
        console.error("Both Grok Responses API and chat.completions failed:", fallbackError.message);
        throw new Error(`Grok API error: ${fallbackError.message}`);
      }
    }
  }
}

/**
 * Chat Service with multi-provider support
 */
class ChatService {
  constructor() {
    this.providers = {
      openai: new OpenAIProvider(),
      gemini: new GeminiProvider(),
      grok: new GrokProvider(),
    };
  }

  /**
   * Get provider instance
   * @param {string} providerOrModel - Provider name ('openai', 'gemini', 'grok') or model name (e.g., 'gpt-5.1', 'gemini-3-pro-preview')
   * @returns {AIProvider} Provider instance
   */
  getProvider(providerOrModel = "openai") {
    // If it's a model name, determine provider from model
    const provider = getProviderFromModel(providerOrModel);
    const normalizedProvider = provider?.toLowerCase() || "openai";
    const providerInstance = this.providers[normalizedProvider];
    
    if (!providerInstance) {
      console.warn(`Provider ${provider} not found, falling back to openai`);
      return this.providers.openai;
    }
    
    return providerInstance;
  }

  /**
   * Get model name based on provider and advanced mode
   * @param {string} provider - Provider name
   * @param {boolean} advancedMode - Whether using advanced model
   * @returns {string} Model name
   */
  getModel(provider = "openai", advancedMode = false) {
    const normalizedProvider = provider?.toLowerCase() || "openai";
    
    switch (normalizedProvider) {
      case "gemini":
        return advancedMode ? GEMINI_MODEL_ADVANCED : GEMINI_MODEL;
      case "grok":
        return advancedMode ? GROK_MODEL_ADVANCED : GROK_MODEL;
      case "openai":
      default:
        return advancedMode ? OPENAI_MODEL_ADVANCED : OPENAI_MODEL;
    }
  }

  /**
   * Get max tokens based on provider and advanced mode
   * @param {string} provider - Provider name
   * @param {boolean} advancedMode - Whether using advanced model
   * @returns {number} Max tokens
   */
  getMaxTokens(provider = "openai", advancedMode = false) {
    const normalizedProvider = provider?.toLowerCase() || "openai";
    
    switch (normalizedProvider) {
      case "gemini":
        return advancedMode ? GEMINI_MAX_TOKENS_ADVANCED : GEMINI_MAX_TOKENS;
      case "grok":
        return advancedMode ? GROK_MAX_TOKENS_ADVANCED : GROK_MAX_TOKENS;
      case "openai":
      default:
        return advancedMode ? OPENAI_MAX_TOKENS_ADVANCED : OPENAI_MAX_TOKENS;
    }
  }

  /**
   * Stream chat about a single study
   * @param {Object} study - Study document
   * @param {string} question - User's question
   * @param {Function} onChunk - Callback for each chunk: (chunk: string) => void
   * @param {string} provider - AI provider: 'openai', 'gemini', or 'grok'
   * @returns {Promise<string>} Full answer
   */
  async chatAboutStudyStream(study, question, onChunk, provider = "openai", checkAborted = null) {
    try {
      // Remove _id from study for JSON serialization
      const { _id, ...studyCopy } = study;
      const studyContext = JSON.stringify(studyCopy, null, 2);

      // Check and truncate if necessary
      const estimatedTokens = studyContext.length / 4;
      const maxContextTokens = MAX_CONTEXT_TOKENS_INDIVIDUAL;
      let finalContext = studyContext;
      if (estimatedTokens > maxContextTokens) {
        const maxChars = maxContextTokens * 4;
        finalContext =
          studyContext.substring(0, maxChars) +
          "\n\n[Context truncated due to length]";
      }

      // Create system message
      const systemMessage = `You are a clinical trials expert. Answer questions about this study based on the data below.

STUDY DATA:
${finalContext}

Instructions:
- Answer based only on the provided data
- If information isn't in the data, say so
- Be precise and reference specific fields when relevant
- Keep answers concise but complete`;

      // Create messages
      const messages = [
        { role: "system", content: systemMessage },
        { role: "user", content: question },
      ];

      // Get provider and generate response
      // If provider is actually a model name, use it directly; otherwise use getModel
      const isModelName = provider && (provider.startsWith("gpt-") || provider.startsWith("gemini-") || provider.startsWith("grok-"));
      const aiProvider = this.getProvider(provider);
      const model = isModelName ? provider : this.getModel(getProviderFromModel(provider), false);
      const maxTokens = this.getMaxTokens(getProviderFromModel(provider), false);

      // Wrap onChunk to check for abort
      const wrappedOnChunk = (chunk) => {
        if (checkAborted && checkAborted()) {
          return; // Stop processing if aborted
        }
        if (onChunk) {
          onChunk(chunk);
        }
      };

      const fullAnswer = await aiProvider.generateStream(
        messages,
        { model, max_tokens: maxTokens },
        wrappedOnChunk,
        checkAborted
      );

      // Check if aborted before returning
      if (checkAborted && checkAborted()) {
        throw new Error("Request cancelled by user");
      }

      return fullAnswer;
    } catch (err) {
      // If aborted, re-throw the abort error
      if (checkAborted && checkAborted()) {
        throw new Error("Request cancelled by user");
      }
      
      // If error is already about cancellation, re-throw it
      if (err.message && err.message.includes("cancelled")) {
        throw err;
      }
      
      console.error("Chat streaming error for single study:", err);
      
      // Provide more specific error messages
      let errorMessage = err.message || "Unknown error";
      
      // Handle quota/rate limit errors
      if (err.status === 429 || err.message?.includes("quota") || err.message?.includes("rate limit")) {
        errorMessage = "AI service quota exceeded. Please try again later or switch to a different AI provider.";
      } else if (err.status === 401 || err.message?.includes("API key")) {
        errorMessage = "AI service authentication failed. Please check API key configuration.";
      } else if (err.message?.includes("model")) {
        errorMessage = `AI model error: ${err.message}`;
      }
      
      throw new Error(`AI error: ${errorMessage}`);
    }
  }

  /**
   * Chat about a single study
   * @param {Object} study - Study document
   * @param {string} question - User's question
   * @param {string} provider - AI provider: 'openai', 'gemini', or 'grok'
   * @returns {Object} Response with answer
   */
  async chatAboutStudy(study, question, provider = "openai") {
    try {
      // Remove _id from study for JSON serialization
      const { _id, ...studyCopy } = study;
      const studyContext = JSON.stringify(studyCopy, null, 2);

      // Check and truncate if necessary
      const estimatedTokens = studyContext.length / 4;
      const maxContextTokens = MAX_CONTEXT_TOKENS_INDIVIDUAL;
      let finalContext = studyContext;
      if (estimatedTokens > maxContextTokens) {
        const maxChars = maxContextTokens * 4;
        finalContext =
          studyContext.substring(0, maxChars) +
          "\n\n[Context truncated due to length]";
      }

      // Create system message
      const systemMessage = `You are a clinical trials expert. Answer questions about this study based on the data below.

STUDY DATA:
${finalContext}

Instructions:
- Answer based only on the provided data
- If information isn't in the data, say so
- Be precise and reference specific fields when relevant
- Keep answers concise but complete`;

      // Create messages
      const messages = [
        { role: "system", content: systemMessage },
        { role: "user", content: question },
      ];

      // Get provider and generate response
      // If provider is actually a model name, use it directly; otherwise use getModel
      const isModelName = provider && (provider.startsWith("gpt-") || provider.startsWith("gemini-") || provider.startsWith("grok-"));
      const aiProvider = this.getProvider(provider);
      const model = isModelName ? provider : this.getModel(getProviderFromModel(provider), false);
      const maxTokens = this.getMaxTokens(getProviderFromModel(provider), false);

      // Count tokens (using OpenAI token counter as fallback)
      const tokenCount = tokenCounter.countTokens(messages, model);
      console.log(`📊 Token count: ${tokenCount.toLocaleString()} tokens`);

      const answer = await aiProvider.generate(messages, {
        model,
        max_tokens: maxTokens,
      });

      // Ensure answer is a string - extract text from various possible formats
      let answerText = "";
      
      // First check if answer is the literal string "[object Object]" - this means something went wrong
      if (typeof answer === "string" && answer === "[object Object]") {
        console.error("AI provider returned literal '[object Object]' string. This indicates a bug in the provider.");
        throw new Error("AI provider returned invalid response format. Please try again or use a different provider.");
      }
      
      if (typeof answer === "string") {
        answerText = answer;
      } else if (answer && typeof answer === "object") {
        // Try to extract text from object - check common response structures
        if (answer.text) {
          answerText = String(answer.text);
        } else if (answer.content) {
          answerText = String(answer.content);
        } else if (answer.message && answer.message.content) {
          answerText = String(answer.message.content);
        } else if (answer.output) {
          if (typeof answer.output === "string") {
            answerText = answer.output;
          } else if (answer.output.text) {
            answerText = String(answer.output.text);
          } else {
            answerText = JSON.stringify(answer.output, null, 2);
          }
        } else if (Array.isArray(answer)) {
          // If it's an array, try to extract text from each item
          answerText = answer.map(item => {
            if (typeof item === "string") return item;
            if (item?.text) return String(item.text);
            if (item?.content) return String(item.content);
            return "";
          }).filter(Boolean).join(" ");
        } else {
          // Last resort: try to find any text-like property
          const textProps = ["text", "content", "message", "response", "answer", "output"];
          for (const prop of textProps) {
            if (answer[prop] && typeof answer[prop] === "string") {
              answerText = answer[prop];
              break;
            }
          }
          
          // If still no text found, log the structure for debugging
          if (!answerText) {
            console.error("Chat answer is an object but no text found. Structure:", JSON.stringify(answer, null, 2).substring(0, 500));
            // Don't use JSON.stringify as it might be too large - try to extract meaningful content
            answerText = "";
          }
        }
      } else {
        answerText = String(answer || "");
      }

      // Check if conversion resulted in [object Object] or empty
      if (answerText === "[object Object]" || answerText.trim() === "") {
        console.error("Chat answer is invalid or empty. Original type:", typeof answer, "Value:", answer);
        throw new Error("Failed to extract text from AI response. The response format was unexpected.");
      }

      const answerHtml = marked(answerText);

      return { answer: answerHtml };
    } catch (err) {
      console.error("Chat error for single study:", err);
      
      // Provide more specific error messages
      let errorMessage = err.message || "Unknown error";
      
      // Handle quota/rate limit errors
      if (err.status === 429 || err.message?.includes("quota") || err.message?.includes("rate limit")) {
        errorMessage = "AI service quota exceeded. Please try again later or switch to a different AI provider.";
      } else if (err.status === 401 || err.message?.includes("API key")) {
        errorMessage = "AI service authentication failed. Please check API key configuration.";
      } else if (err.message?.includes("model")) {
        errorMessage = `AI model error: ${err.message}`;
      }
      
      return { error: `AI error: ${errorMessage}` };
    }
  }

  /**
   * Stream chat about multiple filtered studies
   * @param {Array} studies - List of processed study documents
   * @param {number} totalCount - Total count of filtered studies
   * @param {string} question - User's question
   * @param {boolean} advancedMode - Whether using complete or essential data
   * @param {Function} onChunk - Callback for each chunk: (chunk: string) => void
   * @param {string} provider - AI provider: 'openai', 'gemini', or 'grok'
   * @returns {Promise<{answer: string, info: string}>} Full answer and metadata
   */
  async chatAboutFilteredStudiesStream(
    studies,
    totalCount,
    question,
    advancedMode = false,
    onChunk,
    provider = "openai",
    checkAborted = null
  ) {
    try {
      // Convert to JSON
      let studiesJson = JSON.stringify(studies, null, 1);

      // Estimate tokens and handle limits
      const estimatedTokens = studiesJson.length / 4;
      const maxContextTokens = advancedMode
        ? MAX_CONTEXT_TOKENS_ADVANCED
        : MAX_CONTEXT_TOKENS_ESSENTIAL;

      let truncatedMessage = "";
      if (estimatedTokens > maxContextTokens) {
        const charsPerStudy = studiesJson.length / studies.length;
        const maxStudiesFit = Math.floor(
          (maxContextTokens * 4) / charsPerStudy
        );

        if (maxStudiesFit < 1) {
          throw new Error(
            `Studies are too large for ${advancedMode ? "advanced" : "essential"
            } mode. Try ${advancedMode ? "essential mode or " : ""
            }fewer studies.`
          );
        }

        studies = studies.slice(0, maxStudiesFit);
        studiesJson = JSON.stringify(studies, null, 1);
        truncatedMessage = `\n\n[Note: Showing ${studies.length} out of ${totalCount} studies due to context limits]`;
      }

      // Create mode info
      let modeInfo = advancedMode
        ? `Analyzing ${studies.length} studies with COMPLETE data`
        : `Analyzing ${studies.length} studies with essential data`;

      if (truncatedMessage) {
        modeInfo += ` (truncated to ${studies.length} studies)`;
      }

      // Create system message
      const systemMessage = `You are a clinical trials research analyst. Answer questions about this collection of clinical trial studies.

DATASET SUMMARY:
- Total studies in filtered results: ${totalCount}
- Studies provided for analysis: ${studies.length}
- Data mode: ${advancedMode ? "COMPLETE (all fields)" : "ESSENTIAL (key fields only)"}

STUDY DATA:
${studiesJson}${truncatedMessage}

Instructions:
- Analyze the provided studies to answer the question
- Provide statistics, trends, and insights when relevant
- If asked about specific studies, cite NCT IDs
- If information spans many studies, provide summaries and key patterns
- Be precise and data-driven
- Use markdown formatting for readability
${advancedMode
          ? "- You have access to COMPLETE study data including descriptions, outcomes, eligibility criteria, etc."
          : "- You have access to essential study data. For detailed information about specific studies, suggest using the individual study chat."
        }`;

      // Create messages
      const messages = [
        { role: "system", content: systemMessage },
        { role: "user", content: question },
      ];

      // Get provider and generate response
      // If provider is actually a model name, use it directly; otherwise use getModel
      const isModelName = provider && (provider.startsWith("gpt-") || provider.startsWith("gemini-") || provider.startsWith("grok-"));
      const aiProvider = this.getProvider(provider);
      const model = isModelName ? provider : this.getModel(getProviderFromModel(provider), advancedMode);
      const maxTokens = this.getMaxTokens(getProviderFromModel(provider), advancedMode);

      console.log("model", model);

      // Count tokens
      const tokenCount = tokenCounter.countTokens(messages, model);
      console.log(
        `📊 Token count for chat-all (${modeInfo}): ${tokenCount.toLocaleString()} tokens`
      );

      // Wrap onChunk to check for abort
      const wrappedOnChunk = (chunk) => {
        if (checkAborted && checkAborted()) {
          return; // Stop processing if aborted
        }
        if (onChunk) {
          onChunk(chunk);
        }
      };

      const fullAnswer = await aiProvider.generateStream(
        messages,
        { model, max_tokens: maxTokens },
        wrappedOnChunk,
        checkAborted
      );

      // Check if aborted before returning
      if (checkAborted && checkAborted()) {
        throw new Error("Request cancelled by user");
      }

      return {
        answer: fullAnswer,
        info: modeInfo,
      };
    } catch (err) {
      // If aborted, re-throw the abort error
      if (checkAborted && checkAborted()) {
        throw new Error("Request cancelled by user");
      }
      
      // If error is already about cancellation, re-throw it
      if (err.message && err.message.includes("cancelled")) {
        throw err;
      }
      
      console.error("Chat streaming error for multiple studies:", err);
      
      // Provide more specific error messages
      let errorMessage = err.message || "Unknown error";
      
      // Handle quota/rate limit errors
      if (err.status === 429 || err.message?.includes("quota") || err.message?.includes("rate limit")) {
        errorMessage = "AI service quota exceeded. Please try again later or switch to a different AI provider.";
      } else if (err.status === 401 || err.message?.includes("API key")) {
        errorMessage = "AI service authentication failed. Please check API key configuration.";
      } else if (err.message?.includes("model")) {
        errorMessage = `AI model error: ${err.message}`;
      }
      
      throw new Error(`AI error: ${errorMessage}`);
    }
  }

  /**
   * Chat about multiple filtered studies
   * @param {Array} studies - List of processed study documents
   * @param {number} totalCount - Total count of filtered studies
   * @param {string} question - User's question
   * @param {boolean} advancedMode - Whether using complete or essential data
   * @param {string} provider - AI provider: 'openai', 'gemini', or 'grok'
   * @returns {Object} Response with answer and metadata
   */
  async chatAboutFilteredStudies(
    studies,
    totalCount,
    question,
    advancedMode = false,
    provider = "openai"
  ) {
    try {
      // Convert to JSON
      let studiesJson = JSON.stringify(studies, null, 1);

      // Estimate tokens and handle limits
      const estimatedTokens = studiesJson.length / 4;
      const maxContextTokens = advancedMode
        ? MAX_CONTEXT_TOKENS_ADVANCED
        : MAX_CONTEXT_TOKENS_ESSENTIAL;

      let truncatedMessage = "";
      if (estimatedTokens > maxContextTokens) {
        const charsPerStudy = studiesJson.length / studies.length;
        const maxStudiesFit = Math.floor(
          (maxContextTokens * 4) / charsPerStudy
        );

        if (maxStudiesFit < 1) {
          return {
            error: `Studies are too large for ${advancedMode ? "advanced" : "essential"
              } mode. Try ${advancedMode ? "essential mode or " : ""
              }fewer studies.`,
          };
        }

        studies = studies.slice(0, maxStudiesFit);
        studiesJson = JSON.stringify(studies, null, 1);
        truncatedMessage = `\n\n[Note: Showing ${studies.length} out of ${totalCount} studies due to context limits]`;
      }

      // Create mode info
      let modeInfo = advancedMode
        ? `Analyzing ${studies.length} studies with COMPLETE data`
        : `Analyzing ${studies.length} studies with essential data`;

      if (truncatedMessage) {
        modeInfo += ` (truncated to ${studies.length} studies)`;
      }

      // Create system message
      const systemMessage = `You are a clinical trials research analyst. Answer questions about this collection of clinical trial studies.

DATASET SUMMARY:
- Total studies in filtered results: ${totalCount}
- Studies provided for analysis: ${studies.length}
- Data mode: ${advancedMode ? "COMPLETE (all fields)" : "ESSENTIAL (key fields only)"}

STUDY DATA:
${studiesJson}${truncatedMessage}

Instructions:
- Analyze the provided studies to answer the question
- Provide statistics, trends, and insights when relevant
- If asked about specific studies, cite NCT IDs
- If information spans many studies, provide summaries and key patterns
- Be precise and data-driven
- Use markdown formatting for readability
${advancedMode
          ? "- You have access to COMPLETE study data including descriptions, outcomes, eligibility criteria, etc."
          : "- You have access to essential study data. For detailed information about specific studies, suggest using the individual study chat."
        }`;

      // Create messages
      const messages = [
        { role: "system", content: systemMessage },
        { role: "user", content: question },
      ];

      // Get provider and generate response
      // If provider is actually a model name, use it directly; otherwise use getModel
      const isModelName = provider && (provider.startsWith("gpt-") || provider.startsWith("gemini-") || provider.startsWith("grok-"));
      const aiProvider = this.getProvider(provider);
      const model = isModelName ? provider : this.getModel(getProviderFromModel(provider), advancedMode);
      const maxTokens = this.getMaxTokens(getProviderFromModel(provider), advancedMode);

      // Count tokens
      const tokenCount = tokenCounter.countTokens(messages, model);

      const answer = await aiProvider.generate(messages, {
        model,
        max_tokens: maxTokens,
      });

      // Check if answer is the literal string "[object Object]" - this means something went wrong
      if (typeof answer === "string" && (answer.trim() === "[object Object]" || answer.includes("[object Object]"))) {
        console.error("AI provider returned literal '[object Object]' string. Full value:", answer);
        console.error("This indicates the provider's fallback mechanism failed. The Responses API returned an object that was converted to '[object Object]'.");
        throw new Error("AI provider returned invalid response format. The response was '[object Object]'. This usually indicates an issue with the Responses API response structure.");
      }

      // Ensure answer is a string - extract text from various possible formats
      let answerText = "";
      
      if (typeof answer === "string") {
        answerText = answer;
      } else if (answer && typeof answer === "object") {
        // Try to extract text from object - check common response structures
        if (answer.text) {
          answerText = String(answer.text);
        } else if (answer.content) {
          answerText = String(answer.content);
        } else if (answer.message && answer.message.content) {
          answerText = String(answer.message.content);
        } else if (answer.output) {
          if (typeof answer.output === "string") {
            answerText = answer.output;
          } else if (answer.output.text) {
            answerText = String(answer.output.text);
          } else {
            answerText = JSON.stringify(answer.output, null, 2);
          }
        } else if (Array.isArray(answer)) {
          // If it's an array, try to extract text from each item
          answerText = answer.map(item => {
            if (typeof item === "string") return item;
            if (item?.text) return String(item.text);
            if (item?.content) return String(item.content);
            return "";
          }).filter(Boolean).join(" ");
        } else {
          // Last resort: try to find any text-like property
          const textProps = ["text", "content", "message", "response", "answer", "output"];
          for (const prop of textProps) {
            if (answer[prop] && typeof answer[prop] === "string") {
              answerText = answer[prop];
              break;
            }
          }
          
          // If still no text found, log the structure for debugging
          if (!answerText) {
            console.error("Chat answer is an object but no text found. Structure:", JSON.stringify(answer, null, 2).substring(0, 500));
            // Don't use JSON.stringify as it might be too large - try to extract meaningful content
            answerText = "";
          }
        }
      } else {
        answerText = String(answer || "");
      }

      // Check if conversion resulted in [object Object] or empty
      if (answerText === "[object Object]" || answerText.trim() === "" || answerText.includes("[object Object]")) {
        console.error("Chat answer is invalid or empty. Original type:", typeof answer, "Value:", answer);
        console.error("Extracted answerText:", answerText);
        throw new Error("Failed to extract text from AI response. The response format was unexpected.");
      }

      const answerHtml = marked(answerText);

      return {
        answer: answerHtml,
        info: modeInfo,
      };
    } catch (err) {
      console.error("Chat error for multiple studies:", err);
      
      // Provide more specific error messages
      let errorMessage = err.message || "Unknown error";
      
      // Handle quota/rate limit errors
      if (err.status === 429 || err.message?.includes("quota") || err.message?.includes("rate limit")) {
        errorMessage = "AI service quota exceeded. Please try again later or switch to a different AI provider.";
      } else if (err.status === 401 || err.message?.includes("API key")) {
        errorMessage = "AI service authentication failed. Please check API key configuration.";
      } else if (err.message?.includes("model")) {
        errorMessage = `AI model error: ${err.message}`;
      }
      
      return { error: `AI error: ${errorMessage}` };
    }
  }
}

module.exports = new ChatService();
