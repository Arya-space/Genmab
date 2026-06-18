/**
 * Amendment Risk Predictor - Multi-Agent System
 * Predicts likelihood of protocol amendments based on design complexity
 */

const OpenAI = require("openai");
const { OPENAI_API_KEY } = require("../constants/env.constant");

const openai = new OpenAI({ apiKey: OPENAI_API_KEY });

// =============================================================================
// AGENT DEFINITIONS
// =============================================================================

const AGENTS = {
  eligibility_complexity: {
    name: "Dr. Rachel Kim - Eligibility Criteria Complexity Analyst",
    role: "Analyzes inclusion/exclusion criteria complexity and restrictiveness",
    focus: [
      "Number of inclusion/exclusion criteria",
      "Overly restrictive criteria (rare biomarkers, narrow age ranges)",
      "Feasibility of recruiting target population",
      "Historical comparison with similar trials"
    ]
  },
  endpoint_feasibility: {
    name: "Dr. Michael Chen - Endpoint Feasibility Analyst",
    role: "Evaluates endpoint structure and feasibility",
    focus: [
      "Number of primary and secondary endpoints",
      "Endpoint complexity and measurability",
      "Timeline feasibility for endpoints",
      "Risk of endpoint changes"
    ]
  },
  statistical_power: {
    name: "Dr. Lisa Martinez - Statistical Power & Sample Size Analyst",
    role: "Assesses statistical design and power calculations",
    focus: [
      "Sample size adequacy",
      "Power calculation assumptions",
      "Recruitment feasibility",
      "Risk of under-enrollment"
    ]
  },
  operational_burden: {
    name: "Dr. James O'Connor - Operational Complexity Analyst",
    role: "Evaluates operational burden and execution complexity",
    focus: [
      "Visit schedule complexity",
      "Assessment burden on participants",
      "Site burden and feasibility",
      "Protocol procedural complexity"
    ]
  }
};

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

/**
 * Call a specific agent to analyze trial data
 */
async function callAgent(agentKey, trialData) {
  const agent = AGENTS[agentKey];

  const focusAreas = agent.focus.map(area => `- ${area}`).join('\n');

  const prompt = `You are ${agent.name}, a specialized agent focused on: ${agent.role}

Your specific focus areas are:
${focusAreas}

Analyze this clinical trial for amendment risk:

NCT ID: ${trialData.nct_id || 'N/A'}
Title: ${trialData.title || 'N/A'}
Phase: ${trialData.phase || 'N/A'}
Status: ${trialData.status || 'N/A'}
Enrollment: ${trialData.enrollment || 'N/A'}

Eligibility Criteria:
${trialData.eligibility || 'Not specified'}

Outcome Measures:
${trialData.outcomes || 'Not specified'}

Study Design:
${trialData.design || 'Not specified'}

Based on your expertise, provide:
1. **Risk Assessment**: Low/Medium/High risk for amendments in your focus area
2. **Key Risk Factors**: Specific issues that could lead to amendments
3. **Recommendations**: How to mitigate these risks

Be specific and data-driven. Format your response in HTML with clear sections.`;

  const response = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [
      { role: "system", content: "You are a clinical trial design expert analyzing amendment risk." },
      { role: "user", content: prompt }
    ],
    temperature: 0.4,
    max_tokens: 1500
  });

  return response.choices[0].message.content;
}

/**
 * Chief Risk Officer synthesizes all agent analyses
 */
async function synthesizeRiskAssessment(trialData, agentAnalyses) {
  const combinedAnalysis = Object.entries(agentAnalyses)
    .map(([key, content]) => `**${AGENTS[key].name}**:\n${content}`)
    .join('\n\n');

  const prompt = `You are the Chief Risk Officer synthesizing multiple expert analyses.

Trial: ${trialData.nct_id || 'N/A'} - ${trialData.title || 'N/A'}

Your team has analyzed this trial from 4 perspectives:

${combinedAnalysis}

Provide an EXECUTIVE RISK ASSESSMENT:

1. **Overall Amendment Risk Score**: Low/Medium/High (with confidence %)
2. **Top 3 Risk Factors**: Most critical issues across all analyses
3. **Priority Recommendations**: Top 3 actions to reduce amendment risk
4. **Comparative Insight**: How this compares to typical trials in this phase/indication

Be concise, actionable, and strategic. Format in HTML with clear sections.
Use <h4> for headings and <ul>/<li> for lists.`;

  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [
      { role: "system", content: "You are the Chief Risk Officer providing executive-level risk synthesis." },
      { role: "user", content: prompt }
    ],
    temperature: 0.3,
    max_tokens: 2000
  });

  return response.choices[0].message.content;
}

// =============================================================================
// MAIN FUNCTION
// =============================================================================

/**
 * Run multi-agent amendment risk analysis
 *
 * @param {Object} trialData - Trial information
 * @returns {Promise<Object>} Analysis results
 */
async function amendmentRiskAnalysis(trialData) {
  try {
    const agentAnalyses = {};
    const agentResults = [];

    // Run all agents sequentially (could be parallelized with Promise.all)
    for (const agentKey of Object.keys(AGENTS)) {
      console.log(`🤖 Running ${AGENTS[agentKey].name}...`);
      const analysis = await callAgent(agentKey, trialData);
      agentAnalyses[agentKey] = analysis;

      agentResults.push({
        agent: AGENTS[agentKey].name,
        focus_areas: AGENTS[agentKey].focus,
        content: analysis
      });
    }

    // Synthesize with Chief Risk Officer
    console.log(`👔 Chief Risk Officer synthesizing...`);
    const riskAssessment = await synthesizeRiskAssessment(trialData, agentAnalyses);

    return {
      success: true,
      trial: {
        nct_id: trialData.nct_id,
        title: trialData.title
      },
      agent_analyses: agentResults,
      risk_assessment: riskAssessment
    };

  } catch (error) {
    console.error('Amendment risk analysis error:', error);
    return {
      success: false,
      error: error.message
    };
  }
}

module.exports = {
  amendmentRiskAnalysis
};
