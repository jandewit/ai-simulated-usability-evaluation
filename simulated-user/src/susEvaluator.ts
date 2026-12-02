import OpenAI from "openai";
import fs from "fs";
import { SystemUsabilityScale, SessionStep } from "./types.js";
import { STUDY_PERSONA } from "./studyPrompt.js";

export class SusEvaluator {
  private client: OpenAI;

  constructor(apiKey: string) {
    this.client = new OpenAI({ apiKey });
  }

  async evaluateSessionUsability(
    screenshotPath: string,
    steps: SessionStep[],
    userGoal?: string,
    stoppingReason?: string
  ): Promise<SystemUsabilityScale> {
    const imageBuffer = fs.readFileSync(screenshotPath);
    const base64Image = imageBuffer.toString("base64");

    const stepsSummary = steps
      .map(
        (step) => `
Step ${step.iteration}:
  - Action: ${step.action.action}
  - Target: ${step.action.target || "N/A"}
  - Reasoning: ${step.action.reasoning}
  - Confidence: ${(step.action.confidence * 100).toFixed(1)}%
  - Page: ${step.pageTitle || "Unknown"}`
      )
      .join("\n");

    const goalContext = userGoal ? `User's goal: ${userGoal}\n` : "";

    const evaluationPrompt = `${STUDY_PERSONA}

${goalContext}
The final state screenshot is provided. Here's your interaction history:

${stepsSummary}

Session ended: ${stoppingReason || "The session reached its maximum number of iterations."}
Use only your experience in the interaction history and final screenshot. Do not invent events or assume the purchase was completed without evidence.

Now answer the following questions as yourself, the person described in your persona, about your own experience just now. Write the open answers in your own words, the way this person would type them into a questionnaire.
P1. Were you able to complete the purchase? Answer "Yes", "No" or "I'm not sure".
P2. Please describe any problems, obstacles or confusing moments you experienced while doing the task. For each one explain where it happened, what you tried to do, and what happened instead. If you had no problems, write "none".
P3. If you stopped before finishing, what made you stop? If you finished, write "not applicable".

AI SUS questionnaire: Please think about the website you just used. For each statement below, choose how much you agree or disagree, as yourself, the person described in your persona, based on your own experience during the task. Go with your first impression.
1 = Strongly disagree, 2 = Disagree, 3 = Neither agree nor disagree, 4 = Agree, 5 = Strongly agree

The 10 SUS questions are:
1. I think that I would like to use this website frequently.
2. I found the website unnecessarily complex.
3. I thought the website was easy to use.
4. I think that I would need the support of a technical person to be able to use this website.
5. I found the various functions in the website were well integrated.
6. I thought there was too much inconsistency in this website.
7. I imagine that most people would learn to use this website very quickly.
8. I found the website very awkward to use.
9. I felt very confident using the website.
10. I needed to learn a lot of things before I could get going with this website.

Respond with ONLY a valid JSON object (no markdown, no additional text):
{
  "participantResponses": {
    "P1": "I'm not sure",
    "P2": "Your answer",
    "P3": "Your answer"
  },
  "questions": {
    "1": 4,
    "2": 2,
    "3": 4,
    "4": 2,
    "5": 4,
    "6": 2,
    "7": 4,
    "8": 2,
    "9": 4,
    "10": 2
  },
  "analysis": "Brief explanation of your responses"
}`;

    const response = await this.client.chat.completions.create({
      model: "gpt-6.1-terra",
      max_completion_tokens: 2048,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image_url",
              image_url: {
                url: `data:image/png;base64,${base64Image}`,
                detail: "low",
              },
            },
            {
              type: "text",
              text: evaluationPrompt,
            },
          ],
        },
      ],
    });

    const content = response.choices[0].message.content;
    if (!content) {
      throw new Error("No content in response from OpenAI for SUS evaluation");
    }

    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error(`No JSON found in SUS response: ${content}`);
    }

    const parsed = JSON.parse(jsonMatch[0]);

    if (!parsed || typeof parsed !== "object") {
      throw new Error("Invalid questionnaire response");
    }
    const participantResponses = parsed.participantResponses;
    if (
      !participantResponses ||
      !["Yes", "No", "I'm not sure"].includes(participantResponses.P1) ||
      typeof participantResponses.P2 !== "string" ||
      !participantResponses.P2.trim() ||
      typeof participantResponses.P3 !== "string" ||
      !participantResponses.P3.trim()
    ) {
      throw new Error("Invalid participant questionnaire responses");
    }
    if (
      !parsed.questions ||
      Array.from({ length: 10 }, (_, i) => parsed.questions[String(i + 1)])
        .some((answer) => !Number.isInteger(answer) || answer < 1 || answer > 5) ||
      typeof parsed.analysis !== "string"
    ) {
      throw new Error("Invalid SUS questionnaire responses");
    }

    // Calculate SUS score using the official formula
    // Odd questions (1,3,5,7,9): contribution = response - 1
    // Even questions (2,4,6,8,10): contribution = 5 - response
    // Total score = sum of contributions * 2.5 (scales to 0-100)
    const contribution =
      (parsed.questions["1"] - 1) +
      (5 - parsed.questions["2"]) +
      (parsed.questions["3"] - 1) +
      (5 - parsed.questions["4"]) +
      (parsed.questions["5"] - 1) +
      (5 - parsed.questions["6"]) +
      (parsed.questions["7"] - 1) +
      (5 - parsed.questions["8"]) +
      (parsed.questions["9"] - 1) +
      (5 - parsed.questions["10"]);

    const score = Math.round(contribution * 2.5);

    // Determine adjective based on score
    let adjective: string;
    if (score >= 85) {
      adjective = "excellent";
    } else if (score >= 68) {
      adjective = "good";
    } else if (score >= 50) {
      adjective = "ok";
    } else {
      adjective = "poor";
    }

    return {
      score,
      adjective,
      questions: parsed.questions,
      participantResponses,
      analysis: parsed.analysis,
      timestamp: new Date().toISOString(),
    };
  }
}
