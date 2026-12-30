# 🤖 Simulated User - AI-Powered Website Usability Testing

An intelligent automation tool that simulates human users interacting with websites. Uses Playwright for browser automation and OpenAI or Anthropic Claude for visual decisions and attention heatmaps.

## Features

✨ **AI-Powered Navigation** – Uses an OpenAI or Claude vision model to analyze website screenshots and decide the next action
📸 **Attention Heatmaps** – Visualizes where the AI focuses its attention on each page  
🎯 **Goal-Oriented Testing** – Specify user goals and let the AI navigate toward them  
📊 **System Usability Scale (SUS)** – Automatically evaluates website usability on a 0-100 scale  
⏹️ **Smart Early Stopping** – Stops when success is reached or website appears broken  
📋 **Detailed Reports** – Beautiful HTML reports with timeline, screenshots, heatmaps, and SUS evaluation  
🔄 **Multi-Step Sessions** – Tracks complete user journeys across multiple pages  

## Installation

1. **Clone or initialize the project:**
   ```bash
   cd simulated-user
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Set up environment variables:**
   ```bash
   cp .env.example .env
   ```
   Edit `.env` and add:
   - `OPENAI_API_KEY` – Your OpenAI API key, or select Anthropic as shown below
   - `TARGET_URL` – The website to test (e.g., `https://example.com`)
   - `USER_GOAL` – (Optional) Override the default Reboot laptop checkout task

## Quick Start

```bash
# Set environment variables
export OPENAI_API_KEY="sk-your-key-here"
export TARGET_URL="https://example.com"
export USER_GOAL="Find the pricing page"

# Run the simulated user
npm run dev
```

The session will:
1. Launch a browser and navigate to the target URL
2. Take a screenshot
3. Send it to the selected vision model for analysis
4. Get recommended action and attention points
5. Execute the action and repeat
6. Stop early if goal reached or website breaks
7. Evaluate website usability with System Usability Scale
8. Generate HTML report with heatmaps and SUS results

## Configuration

### Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `AI_PROVIDER` | ❌ No | `openai` | `openai` or `anthropic` |
| `OPENAI_API_KEY` | For OpenAI | - | Your OpenAI API key |
| `ANTHROPIC_API_KEY` | For Anthropic | - | Your Anthropic API key |
| `AI_MODEL` | ❌ No | `gpt-6.1-terra` (OpenAI), `claude-sonnet-5-5` (Anthropic) | Vision-capable model ID for the selected provider |
| `TARGET_URL` | ✅ Yes | - | Website URL to test |
| `USER_GOAL` | ❌ No | Reboot cheapest Apple laptop checkout | Override the default task |
| `MAX_ITERATIONS` | ❌ No | 5 | Maximum steps (may stop earlier with early stopping) |
| `OUTPUT_DIR` | ❌ No | ./output | Where to save results |
| `HEATMAP_MODE` | ❌ No | `attention` | `attention` for AI attention points, or `clicks` for recorded browser clicks |
| `HEADLESS` | ❌ No | true | Run browser in headless mode |
| `VIEWPORT_WIDTH` / `VIEWPORT_HEIGHT` | ❌ No | 1440 / 900 | Browser window size in pixels |

To use Claude, add the following to `.env`:

```dotenv
AI_PROVIDER=anthropic
ANTHROPIC_API_KEY=your-anthropic-api-key
# AI_MODEL=claude-sonnet-5-5
```

The selected provider and model are used for both screenshot analysis and the final questionnaire. Screenshots, task history, and supplied test data are sent to that provider. Anthropic API usage is billed separately and requires access to the selected model.

Empty or malformed JSON responses are retried up to three total attempts for both screenshot analysis and the final questionnaire. If all attempts fail, the error is reported rather than using an incomplete response. Retries make additional provider requests and may incur charges.

OpenAI screenshot requests use high image detail for navigation and the final questionnaire; this may increase image token usage and cost. This does not guarantee accurate reading or clicks.

Set `HEATMAP_MODE=clicks` in `.env` to show only actual browser clicks, rather than AI-estimated attention points. Iterations without a recorded click have an empty overlay. Attention points remain in `session_report.json`; click coordinates are also saved there as percentages of the screenshot. Script-generated click events without an actual pointer click are not plotted. The screenshot is taken before the action, so markers may not align with elements that move or change between capture and the click, including fixed elements after scrolling.

For each action with model-supplied coordinates, the console and `session_report.json` show `rawCoordinates` and the normalized `coordinates`. Each axis above 100 is divided by 10 (for example, 819 becomes 81.9%); remaining out-of-range values are clamped. This is a heuristic and cannot determine whether the model actually intended a decimal or another coordinate scale. These are model estimates, not necessarily the actual click: named-element matching can move the click. When click recording is enabled, compare them with the step's `clickPoints`.

## 📊 System Usability Scale (SUS) & Early Stopping

### SUS Evaluation

The simulated participant is a regular online shopper visiting Reboot for the first time. By default, the task is to find the cheapest Apple laptop and complete the prototype checkout using only supplied test data. `USER_GOAL` can override the task; the persona remains the same. The CLI provides fictional default test data, which can be overridden with `TEST_*` environment variables. If required information is missing, the participant is instructed to stop rather than invent it.

After all interactions, the simulated participant answers three questions about purchase completion, problems and stopping, followed by the **10-item System Usability Scale questionnaire**. These are AI-generated responses, not responses from a human participant.

**What you get:**
- **SUS Score:** 0-100 (Industry average: 68, >68 is "good")
- **Adjective:** "poor", "ok", "good", or "excellent"
- **10-Item Responses:** Each question rated 1-5 scale
- **Participant Responses:** P1 (Yes, No, or I'm not sure), P2 (problems), and P3 (reason for stopping), in `susEvaluation.participantResponses` in the JSON report and in the HTML report
- **Analysis:** AI-generated reasoning

**The 10 Official SUS Questions:**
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

**SUS Scoring:**
Uses the official validated formula with reversed scoring for negative questions, calculated from 1-5 responses, scaled to 0-100.

📖 See [SUS_QUESTIONNAIRE.md](./SUS_QUESTIONNAIRE.md) for complete details and interpretation guide.

### Early Stopping

The session automatically stops when:
- **Success:** AI decides no more actions needed (action="none")
- **Failure:** AI confidence drops below 30%
- **Breakdown:** 2+ consecutive low-confidence actions (< 50%)

This means MAX_ITERATIONS acts as a hard upper limit, but most sessions end earlier.

### Example Use Cases

**Test e-commerce checkout:**
```bash
export TARGET_URL="https://shop.example.com"
export USER_GOAL="Add a product to cart and proceed to checkout"
npm run dev
```

**Test SaaS onboarding:**
```bash
export TARGET_URL="https://app.example.com"
export USER_GOAL="Sign up and create an account"
npm run dev
```

**General exploration:**
```bash
export TARGET_URL="https://docs.example.com"
export USER_GOAL="Explore the website naturally"
npm run dev
```

## Output

After running, you'll find in `./output`:

- **index.html** – Main report with SUS evaluation, timeline, and metrics
- **heatmap_1.html, heatmap_2.html, etc.** – Individual iteration heatmaps  
- **screenshot_1.png, screenshot_2.png, etc.** – Browser screenshots
- **heatmap_1.svg, heatmap_2.svg, etc.** – SVG heatmap overlays
- **session_report.json** – Complete session data including SUS evaluation

### Viewing Results

```bash
# Open the main report with SUS evaluation
open ./output/index.html  # macOS
start ./output/index.html  # Windows
xdg-open ./output/index.html  # Linux
```

The HTML report includes:
- **SUS Score** – 0-100 usability rating (poor/ok/good/excellent)
- **Dimension Ratings** – Learnability, efficiency, memorability, error prevention, satisfaction
- **AI Analysis** – Summary of usability strengths and weaknesses
- **Action Timeline** – All steps taken with confidence levels
- **Early Stopping Reason** – Why session ended (if applicable)

## System Usability Scale (SUS) & Early Stopping

### SUS Evaluation

After all interactions, the tool automatically evaluates the website using the System Usability Scale:
- **Score:** 0-100 (higher is better)
- **Adjective:** "poor", "ok", "good", or "excellent"
- **Dimensions:** Learnability, Efficiency, Memorability, Error Prevention, Satisfaction

### Early Stopping

Sessions automatically stop when:
- **Goal reached:** AI decides no more actions needed
- **Low confidence:** AI unsure what to do (confidence < 30%)
- **Website broken:** 2+ consecutive uncertain actions

See [SUS_AND_EARLY_STOPPING.md](SUS_AND_EARLY_STOPPING.md) for complete details.

## How It Works

### Architecture

```
┌─────────────────────────────────────────┐
│         Simulated User (Orchestrator)   │
└─────────────────────────────────────────┘
     ↓          ↓           ↓          ↓
  Browser   Vision API   Heatmap    SUS
Controller Analyzer    Generator  Evaluator
(Playwright)(AI model) (SVG)  (Scoring)
```

### Session Flow

1. **Browser Launch** – Playwright launches chromium, navigates to target URL
2. **Screenshot** – Full-page screenshot is captured
3. **Vision Analysis** – Screenshot + context sent to the selected model
4. **Action Decision** – The model returns:
   - Next action (click, type, scroll, wait, navigate, none)
   - Reasoning for the action
   - Confidence score (0.0-1.0)
   - Attention points (where AI is focusing)
5. **Early Stopping Check** – Verify if conditions met to stop early
6. **Heatmap Generation** – Attention points visualized as SVG overlay
7. **Action Execution** – Browser executes the recommended action
8. **Loop** – Repeat until max iterations or early stop triggered
9. **Questionnaire** – The simulated participant answers the open questions and 10 SUS items
10. **Report Generation** – HTML report with all data and visualizations

### Vision Analysis Details

The selected model analyzes:
- **Page layout** – Identifies interactive elements
- **Content** – Reads text and understands context
- **User goal** – Remembers what the user is trying to accomplish
- **History** – Considers previous actions to avoid loops
- **Attention** – Provides focus areas (x/y coordinates, intensity 0-1)

## API Costs

Costs depend on the selected provider, model, image size, and number of iterations, plus the final questionnaire call. Check the provider's current pricing and usage dashboard.

## Troubleshooting

### API key is required
- Set `OPENAI_API_KEY` or `ANTHROPIC_API_KEY` in `.env` or the environment for the selected provider
- Check that the key is valid and not expired

### Browser hangs/timeout
- Increase timeout by setting `waitUntil: 'load'` instead of `'networkidle'`
- Some sites may require additional wait time

### No attention points generated
- The selected model may not detect interactive elements
- Try with a different website or check page HTML structure
- The AI will still provide action recommendations even if attention detection fails

### Action not executed
- The browser selector may not match the intended element
- Try specifying more precise descriptions in user prompts
- Check browser console for errors (enable `headless: false`)

## Advanced Usage

### Running with TypeScript directly
```bash
npx ts-node src/main.ts
```

### Building for production
```bash
npm run build  # Compile TypeScript
node dist/main.js  # Run compiled version
```

### Programmatic Usage
```typescript
import { SimulatedUser } from "./src/simulatedUser";

const user = new SimulatedUser({
  targetUrl: "https://example.com",
  apiKey: process.env.OPENAI_API_KEY,
  // For Claude: provider: "anthropic", apiKey: process.env.ANTHROPIC_API_KEY
  // Optionally set model: "claude-sonnet-5-5"
  userGoal: "Find the pricing page",
  maxIterations: 10,
  outputDir: "./results",
});

const session = await user.run();
console.log("Completed iterations:", session.steps.length);
```

## Limitations & Considerations

- ⏱️ **Speed**: Vision API adds ~3-5 seconds per iteration
- 🎯 **Accuracy**: AI might make suboptimal choices on complex UIs
- 📱 **Responsive Design**: Only tests desktop viewport by default
- 🔐 **No Authentication**: Doesn't handle login flows
- 💾 **Session Limits**: Runs until max iterations or AI says "done"

## Future Enhancements

- [ ] Mobile viewport testing
- [ ] Multi-modal interaction (keyboard combinations)
- [ ] Form filling with realistic data
- [ ] Error recovery and retry logic
- [ ] Performance metrics collection
- [ ] Accessibility scanning
- [ ] Video recording of sessions
- [ ] Parallel session execution

## Contributing

Found a bug or have suggestions? Feel free to open an issue or submit a PR.

## License

MIT

## Support

For issues or questions:
1. Check the troubleshooting section above
2. Review environment variable configuration
3. Ensure Playwright browsers are properly installed: `npx playwright install`
4. Check API key validity at OpenAI dashboard

---

**Made with ❤️ for better web usability testing**
