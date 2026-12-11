# Tic-tac-toe: teach `llama3.2:1b` to play

**Goal:** fine-tune `llama3.2:1b` so it answers each board with the best move, then use the test to check
that it has learned the game rather than memorised answers.

## Files

| File | What it is |
|---|---|
| `index.js` | The test runner (`npm start`) |
| `generate-data.js` | Builds the training and test data (`npm run generate-data`) |
| `data/prompt.txt` | The original prompt, with all the rules; `{{input}}` is replaced with the board |
| `data/prompt-tuned.txt` | The prompt from Step 1: a short guide to reading the board; `{{input}}` is replaced with the board |
| `data/io.json` | Six hand-written test boards |
| `data/training.json` | Boards to train on |
| `data/test.json` | Boards to test on, kept out of training |
| `output/` | One report per test run, named with the model and the IST time |
| `.env` | `OLLAMA_MODEL` (the model to test), `OLLAMA_HOST`, and optionally `PROMPT_FILE` (the prompt in `data/`; `prompt.txt` if not set) |

## Done

- [x] **Test runner.** `npm start` tests the model named in `.env` on the 103 boards in `data/test.json`,
      using Ollama's default settings. It saves a report in `output/`, named with the IST time.
- [x] **Model chosen:** `llama3.2:1b`, Ollama's 1.2-billion-parameter chat model, stored in 8-bit (Q8_0).
      It answers with just a cell and takes about 10 seconds for all 103 boards.
- [x] **Training data:** `data/training.json`, 3,786 boards: 1,944 win now, 1,121 block a win,
      175 forks and 546 other strategy moves. Each one has its best move, all equally good moves, the kind
      of move, and whether each empty cell leads to a win, draw or loss.
- [x] **Test data:** `data/test.json`, 103 boards: the 6 from `io.json` plus 97 kept out of training.
      None of them is in the training data, not even rotated or mirrored. Each has exactly one best move:
      57 win now, 40 block a win, 3 forks and 3 other strategy moves.
- [x] **Board format:** every board in `io.json`, `training.json` and `test.json` is written like
      `"x . . | o x . | . . ."`: rows a, b and c separated by `|`, a space between cells, and `.` for an
      empty cell. Each cell is then a token of its own for the model. Until 2026-12-11 boards were written
      `"x  |ox |   "`, and a run of spaces became a single token.

## Report

### Results

Each score is the average of the accuracy test's runs on `data/test.json` (see [To do](#to-do)).
The rows marked *old format* were tested with boards written `"x  |ox |   "`, before the change to
`"x . . | o x . | . . ."`.

| Step | Method | Accuracy (average) | Runs |
|---|---|---|---|
| – | For comparison: a random empty cell | 38% (expected) | – |
| – | Untrained, original prompt (`prompt.txt`), *old format* | 12.5% (10–16%) | 6 |
| 1 | Prompt tuning, reading guide, *old format* | 8% | 1 |
| – | Untrained, original prompt (`prompt.txt`) | 8% | 1 |
| 1 | Prompt tuning (`prompt-tuned.txt`) | 15% | 1 |
| 2 | LoRA or QLoRA | | |
| 3 | Full fine-tuning | | |
| 4 | Reinforcement learning | | |

### Score before training (long prompt, old format)

**10–16%, average 12.5%,** over six runs of `llama3.2:1b` with the original long prompt and the old board
format. The score changes from run to run because Ollama's default settings let the answers vary.

| Of 103 boards, over six runs | Lowest–highest |
|---|---|
| Format: answered with a cell name | 94–97 |
| Legal: that cell is empty | 31–40 |
| Best move | 10–16 |

So the model keeps to the format but doesn't read the board: most answers are cells already taken, and
most are in the top row (a1, a2 or a3). Reports: `output/llama3.2-1b-2026-12-08T*.json`.

### Prompt tuning: what was tried

Every version is fixed text: only `{{input}}` changes, to the board exactly as in the data. Each was run
3 times on the same 100 boards from `data/training.json`, not the test boards, so that choosing a prompt
doesn't make the test score look better than it is. The numbers are averages out of 100. A random empty
cell would be the best move 33 times.

| Version | What it changed | Format | Legal | Best |
|---|---|---|---|---|
| Original `prompt.txt` | All the rules, and one example of reading a board | 93 | 41 | 11 |
| Short | One line of instructions | 61 | 26 | 4 |
| Reading guide | How to read the board, three boards read out cell by cell, whose turn it is, then win, block, centre | 100 | 40 | 9 |
| Solved examples | Short instructions and four solved boards | 0 | 0 | 0 |
| Solved examples, explained | The same, with the reason for each move | 0 | 0 | 0 |
| Original + solved examples | `prompt.txt` with four solved boards | 32 | 19 | 5 |
| Original, `.` boards \* | Boards written `"x..\|ox.\|..."` | 68 | 31 | 9 |
| Reading guide, `.` boards \* | Boards written `"x..\|ox.\|..."` | 100 | 43 | 13 |
| Original, spaced `.` boards \* (`prompt.txt` now) | Boards written `"x . . \| o x . \| . . ."` | 74 | 28 | 7 |
| **Reading guide, spaced `.` boards** \* (`prompt-tuned.txt` now) | Boards written `"x . . \| o x . \| . . ."` | **100** | **46** | **12** |

\* A trial of changing the data, not the prompt. The data now uses the spaced form, and both prompt files
describe it.

What it shows:

- **No fixed prompt raised the best-move score.** Every version stayed at about 10 out of 100. That is
  within the 8–15 the original gets from run to run, and far below the 33 of a random empty cell.
- **The reading guide fixed only the format.** Every answer was a cell name, but still only 4 in 10 were
  empty cells. Explaining the board doesn't make this 1B model read it.
- **Solved examples broke the format.** The model explained itself ("Based on the information
  provided…") or wrote more boards instead of a cell name.
- **Writing empty cells as `.` barely helped the untrained model:** 12–13 against 9 for the reading guide,
  within the run-to-run range. The data uses spaced dots anyway, because each cell is then one token,
  which should make the boards easier to learn from in training.
- **On the test boards, in the old format, the reading guide scored 8% in its first run.** All 103 answers
  were cell names but only 27 were empty cells. Report: `output/llama3.2-1b-2026-12-10T19-12-12-209-IST.json`.
- **In the new format, its first run scored 15%:** 103 cell names, 34 empty cells. The original prompt
  scored 8% (71 cell names, 29 empty cells). These are single runs, so test 3 to 5 times before comparing.
  Reports: `output/llama3.2-1b-2026-12-11T11-17-14-525-IST.json` (reading guide) and
  `output/llama3.2-1b-2026-12-11T11-17-25-872-IST.json` (original).

An earlier try had `index.js` work out whose turn it is and list the empty cells in the prompt. It scored
37% on the test boards, about the same as a random empty cell (38%). It was dropped because the prompt
must be fixed text. Report: `output/llama3.2-1b-2026-12-09T16-00-39-696-IST.json`.

## To do

Four ways to teach the model, from changing only the prompt to changing all of its weights. After each
one, run the same accuracy test, so the scores can be compared.

**The same test every time:** the boards in `data/test.json`, tested with `npm start` and Ollama's default
settings. Run it 3 to 5 times, because the score changes from run to run, and record the average in
[Results](#results).

### Step 1: Prompt tuning

Improve the prompt without training the model. A prompt is fixed text: only `{{input}}` is replaced, with
the board exactly as in the data. Try one change at a time, for example:

- a short prompt instead of the current long one;
- a guide to reading the board;
- a few solved example boards in the prompt.

**Then test:** run the accuracy test for each version and keep the best prompt. The later steps train and
test with that prompt, so every method is compared on the same prompt.

To test a prompt file in `data/`, run `PROMPT_FILE=prompt-tuned.txt npm start`, or set `PROMPT_FILE` in
`.env`. What was tried so far is in [Prompt tuning: what was tried](#prompt-tuning-what-was-tried).

### Step 2: LoRA or QLoRA training

Train a small set of new weights (an adapter) on `data/training.json` while the model's own weights stay
frozen. QLoRA is the same, but loads the frozen model in 4-bit to use less memory.

- Train from `unsloth/Llama-3.2-1B-Instruct`, the Hugging Face copy of `llama3.2:1b`, and wrap each board
  in the same chat template that Ollama's `/api/chat` uses.
- Use Python 3.12, which is installed; Python 3.15 is probably too new for `torch`.
- QLoRA on this Mac: `bitsandbytes`, the usual QLoRA library, is built mainly for NVIDIA GPUs. Apple's
  `mlx-lm` does QLoRA by training the adapter on a 4-bit copy of the model.
- To test it, merge the adapter into the model and load the result into Ollama with the same `TEMPLATE`
  as `llama3.2:1b`. `ollama create --quantize q8_0` stores it in 8-bit, like `llama3.2:1b`, so training
  is the only difference between the two.

**Then test:** the same accuracy test.

### Step 3: Full fine-tuning

Train all of the model's weights on the same data, then load the result into Ollama the same way.

- Memory: with the usual optimizer (AdamW) in 32-bit, training all 1.2 billion weights needs roughly
  20 GB, more than this Mac's 16 GB. Keep the weights and the optimizer in 16-bit, or use an optimizer
  that needs less memory.

**Then test:** the same accuracy test.

### Step 4: Reinforcement learning

The model plays moves and gets a reward for each one: for example the most for the best move, less for
another empty cell, and a penalty for a taken cell or an answer that isn't a move. `data/training.json`
already has the result (win, draw or loss) of every empty cell, which can set the reward. Decide when you
get here whether to start from the untrained model or from the best trained one.

**Then test:** the same accuracy test.

## Optional

- **Report format and legal scores too.** The test runner reports only the best-move score. Adding format
  (answered with a cell name) and legal (that cell is empty) shows whether a method taught the answer
  format or the game.
- **Fairer test.** Also use boards with several best moves and accept any of them, so the test includes
  more forks and strategy moves; 94% of the test boards are now win now or block a win. Do this before
  Step 1, because changing the test later means testing everything again.
- **Play full games** against the perfect player (minimax), with the model as x and as o.
- **Free about 7 GB of disk:** remove the models that were tried and won't be used:
  ```bash
  ollama rm gemma3:270m smollm2:360m qwen3:0.6b qwen3.5:0.8b qwen3:1.7b gemma3:1b smollm2-360m-base:backup
  ```

## Useful commands

| Command | What it does |
|---|---|
| `npm start` | Tests the model named in `.env` with the prompt named in `.env`, on `data/test.json`, and saves a report in `output/` |
| `PROMPT_FILE=prompt.txt npm start` | The same test with another prompt in `data/`, here the original, without changing `.env` |
| `npm run generate-data` | Rebuilds `data/training.json` and `data/test.json` (same result every time) |
