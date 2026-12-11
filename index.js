const fs = require("fs");
const path = require("path");

try { process.loadEnvFile(path.join(__dirname, ".env")); } catch {}

const MODEL = process.env.OLLAMA_MODEL;
const HOST = process.env.OLLAMA_HOST || "http://localhost:11434";
const TEST_DATA = "test.json"; // test boards in data/: io.json's six plus boards held out of training.json (npm run generate-data)
const PROMPT_FILE = process.env.PROMPT_FILE || "prompt.txt"; // fixed prompt in data/; only its {{input}} changes, to the board
const DATA = path.join(__dirname, "data");
const OUTPUT = path.join(__dirname, "output");
const MOVES = ["a1", "a2", "a3", "b1", "b2", "b3", "c1", "c2", "c3"];
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000; // India Standard Time is UTC+05:30 all year (no daylight saving)

/** The current time in IST as ISO 8601, e.g. "2026-12-08T12:45:30.123+05:30". */
function nowIST() {
  return new Date(Date.now() + IST_OFFSET_MS).toISOString().replace("Z", "+05:30");
}

/** Send one prompt to Ollama with the model's default settings and return the reply text. */
async function ask(prompt) {
  const res = await fetch(`${HOST}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      stream: false,
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (!res.ok) throw new Error(`Ollama API error ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return (data.message?.content || "").trim();
}

/** The reply as a move ("a1"…"c3") if that is all it says, ignoring case, quotes and a final full stop; else null. */
function toMove(text) {
  const move = text.toLowerCase().replace(/^["'`]+|["'`.]+$/g, "");
  return MOVES.includes(move) ? move : null;
}

async function main() {
  if (!MODEL) throw new Error("OLLAMA_MODEL is not set. Add it to .env, e.g. OLLAMA_MODEL=llama3.1:8b");

  const cases = JSON.parse(fs.readFileSync(path.join(DATA, TEST_DATA), "utf8"));
  const template = fs.readFileSync(path.join(DATA, PROMPT_FILE), "utf8");

  const results = [];
  for (const [i, c] of cases.entries()) {
    const r = {
      index: i + 1,
      type: c.type,
      player: c.player,
      input: c.input,
      expectedOutput: c.expectedOutput,
      output: null,
      raw: "",
      match: false,
      error: null,
    };
    try {
      r.raw = await ask(template.replace("{{input}}", c.input));
      r.output = toMove(r.raw);
      r.match = r.output === c.expectedOutput.toLowerCase();
    } catch (err) {
      r.error = err.message;
    }
    results.push(r);

    if (r.error) console.log(`input ${r.index} error: ${r.error}`);
    else if (r.match) console.log(`input ${r.index} success.`);
    else console.log(`input ${r.index} expected: ${r.expectedOutput} received: ${r.output || JSON.stringify(r.raw.slice(0, 80))}`);
  }

  const total = results.length;
  const passed = results.filter((r) => r.match).length;
  const errored = results.filter((r) => r.error).length;
  const accuracy = total ? Math.round((passed / total) * 100) : 0;
  const report = {
    model: MODEL,
    testData: TEST_DATA,
    promptFile: PROMPT_FILE,
    generatedAt: nowIST(),
    summary: { total, passed, failed: total - passed - errored, errored, accuracy },
    results,
  };

  const stamp = report.generatedAt.slice(0, 23).replace(/[:.]/g, "-") + "-IST";
  const file = path.join(OUTPUT, `${MODEL.replace(/[^\w.-]/g, "-")}-${stamp}.json`);
  fs.mkdirSync(OUTPUT, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(report, null, 2) + "\n");

  console.log(`\naccuracy: ${accuracy}%`);
  console.log(`Report written to ${file}`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
