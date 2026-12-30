import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { AIProvider } from "./types.js";

export class VisionProvider {
  private client: OpenAI | Anthropic;
  private provider: AIProvider;
  private model: string;

  constructor(apiKey: string, provider: AIProvider = "openai", model?: string) {
    this.provider = provider;
    if (provider === "openai") {
      this.client = new OpenAI({ apiKey });
      this.model = model || "gpt-6.1-terra";
    } else if (provider === "anthropic") {
      this.client = new Anthropic({ apiKey });
      this.model = model || "claude-sonnet-5-5";
    } else {
      throw new Error(`Unsupported AI provider: ${provider}`);
    }
  }

  async analyze(base64Image: string, prompt: string, maxTokens: number): Promise<{
    content: string | null;
    reason: string;
  }> {
    if (this.client instanceof OpenAI) {
      const response = await this.client.chat.completions.create({
        model: this.model,
        max_completion_tokens: maxTokens,
        messages: [{
          role: "user",
          content: [
            { type: "image_url", image_url: { url: `data:image/png;base64,${base64Image}`, detail: "high" } },
            { type: "text", text: prompt },
          ],
        }],
      });
      const choice = response.choices[0];
      return {
        content: choice?.message?.content || null,
        reason: choice?.message?.refusal || choice?.finish_reason || "unknown",
      };
    }

    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: maxTokens,
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: "image/png", data: base64Image } },
          { type: "text", text: prompt },
        ],
      }],
    });
    if (response.stop_reason === "max_tokens" || response.stop_reason === "refusal") {
      throw new Error(`Anthropic response stopped: ${response.stop_reason}`);
    }
    return {
      content: response.content.filter((block) => block.type === "text").map((block) => block.text).join("") || null,
      reason: response.stop_reason || "unknown",
    };
  }

  get name(): string {
    return this.provider === "openai" ? "OpenAI" : "Anthropic";
  }
}
