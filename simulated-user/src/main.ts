import "dotenv/config.js";
import { SimulatedUser } from "./simulatedUser.js";
import { SimulatedUserConfig } from "./types.js";

const provider = process.env.AI_PROVIDER || "openai";
if (provider !== "openai" && provider !== "anthropic") {
  console.error(`❌ Error: AI_PROVIDER must be "openai" or "anthropic", got "${provider}"`);
  process.exit(1);
}
const apiKeyVariable = provider === "anthropic" ? "ANTHROPIC_API_KEY" : "OPENAI_API_KEY";
const heatmapMode = process.env.HEATMAP_MODE || "attention";
if (heatmapMode !== "attention" && heatmapMode !== "clicks") {
  console.error(`❌ Error: HEATMAP_MODE must be "attention" or "clicks", got "${heatmapMode}"`);
  process.exit(1);
}

// Configuration
const config: SimulatedUserConfig = {
  targetUrl: process.env.TARGET_URL || "https://example.com",
  apiKey: process.env[apiKeyVariable] || "",
  provider,
  heatmapMode,
  model: process.env.AI_MODEL,
  userGoal: process.env.USER_GOAL,
  maxIterations: parseInt(process.env.MAX_ITERATIONS || "5"),
  outputDir: process.env.OUTPUT_DIR || "./output",
  headless: process.env.HEADLESS !== "false",
  viewport: {
    width: parseInt(process.env.VIEWPORT_WIDTH || "1440"),
    height: parseInt(process.env.VIEWPORT_HEIGHT || "900"),
  },
  testData: {
    email: process.env.TEST_EMAIL || "test@example.com",
    firstName: process.env.TEST_FIRST_NAME || "John",
    lastName: process.env.TEST_LAST_NAME || "Doe",
    phone: process.env.TEST_PHONE || "555-0123",
    streetAddress: process.env.TEST_STREET || "123 Main Street",
    city: process.env.TEST_CITY || "Springfield",
    state: process.env.TEST_STATE || "IL",
    postalCode: process.env.TEST_POSTAL || "62701",
    country: process.env.TEST_COUNTRY || "The Netherlands",
    cardNumber: process.env.TEST_CARD_NUMBER || "4111111111111111",
    cardExpiry: process.env.TEST_CARD_EXPIRY || "12/25",
    cardCvc: process.env.TEST_CARD_CVC || "123",
  },
};

// Validate required config
if (!config.apiKey) {
  console.error(`❌ Error: ${apiKeyVariable} environment variable is required`);
  process.exit(1);
}

if (!config.targetUrl || config.targetUrl === "https://example.com") {
  console.error("❌ Error: TARGET_URL environment variable is required");
  process.exit(1);
}

// Run the simulated user
const user = new SimulatedUser(config);
user
  .run()
  .then((session) => {
    console.log("\n✅ Session completed successfully!");
    console.log(`📊 Open ./output/index.html to view the full report`);
    process.exit(0);
  })
  .catch((error) => {
    console.error("❌ Fatal error:", error);
    process.exit(1);
  });
