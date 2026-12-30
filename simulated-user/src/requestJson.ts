import { VisionProvider } from "./visionProvider.js";

export async function requestJson(
  client: VisionProvider,
  image: string,
  prompt: string,
  maxTokens: number
) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const response = await client.analyze(image, prompt, maxTokens);
    let problem: string;

    if (!response.content) {
      problem = `empty response (reason: ${response.reason})`;
    } else {
      const jsonMatch = response.content.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        problem = "no JSON object found";
      } else {
        try {
          return JSON.parse(jsonMatch[0]);
        } catch (error) {
          if (!(error instanceof SyntaxError)) throw error;
          problem = "invalid JSON";
        }
      }
    }

    if (attempt === 3) {
      throw new Error(`${client.name} returned ${problem} after ${attempt} attempts`);
    }
    console.warn(`  ⚠️ ${client.name} returned ${problem} (attempt ${attempt}/3); retrying`);
  }
}
