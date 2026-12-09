# Next steps: teach `llama3.2:1b` to play tic-tac-toe

**Goal:** fine-tune `llama3.2:1b` so it answers each board with the best move, then use the test to check
that it has learned the game rather than memorised answers.

## Done

- [x] **Test runner.** `npm start` tests the model named in `.env` on the 103 boards in `data/test.json`.
      It saves a report in `output/`, named with the IST time.
- [x] **Model chosen:** `llama3.2:1b`. It answers with just a cell and takes about 10 seconds for all 103 boards.
- [x] **Score before training: 10%** (10 of 103).
      Report: `output/llama3.2-1b-2026-12-08T17-03-20-617-IST.json`
- [x] **Training data:** `data/training.json`, 3,786 boards. Each one has its best move, all equally good
      moves, the kind of move, and whether each empty cell leads to a win, draw or loss.
- [x] **Test data:** `data/test.json`, 103 boards: the 6 from `io.json` plus 97 kept out of training.
      None of them is in the training data, not even rotated or mirrored.

## To do

### Step 1: Choose the prompt (you decide)

The model must see the same prompt in training and in testing.

| | Short prompt *(recommended)* | Long prompt (current `data/prompt.txt`) |
|---|---|---|
| What the model sees | One line of instructions plus the board | All the rules plus the board |
| Training time | Much faster | About 15 times longer |
| What changes | `data/prompt.txt` becomes short | Nothing |

➡️ Tell Claude **"short"** or **"long"**.

### Step 2: Create the training files (Claude)

A new `training/` folder in this project:

| File | What it does |
|---|---|
| `training/requirements.txt` | The Python libraries to install |
| `training/train.py` | Teaches `llama3.2:1b` using `data/training.json`, on the Mac's GPU |
| `training/merge.py` | Combines the training result with the base model into one complete model |
| `training/Modelfile` | Loads that model into Ollama as `tictactoe-llama` |

If you chose **short**, Claude also shortens `data/prompt.txt` and re-tests the untrained `llama3.2:1b`
with it. That way the before and after scores use the same prompt.

### Step 3: Install the Python libraries (you, once)

Run these from this project's folder:

```bash
cd ~/spike/ai-spike/tic-tac-toe-game
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -r training/requirements.txt
```

If installing `torch` fails, Python 3.15 is probably too new for it. Install Python 3.12 (for example
`brew install python@3.12`), delete the `.venv` folder, and repeat the steps using `python3.12 -m venv .venv`.

### Step 4: Train (you)

```bash
source .venv/bin/activate
python training/train.py
```

### Step 5: Merge and load into Ollama (you)

```bash
python training/merge.py
ollama create tictactoe-llama -f training/Modelfile
```

### Step 6: Test the trained model (you)

1. In `.env`, set:
   ```
   OLLAMA_MODEL=tictactoe-llama
   ```
2. Run:
   ```bash
   npm start
   ```
3. Compare the score with before training: **10%**.

> The commands in Steps 3 to 5 are the plan. They will be final once Step 2 has created the files.

## Optional

- **Fairer grading:** accept any move in `all_optimal_moves`. The test could then include more fork and
  strategy boards; only 6 of the 103 are those now.
- **Free about 7 GB of disk:** remove the models that were tried and won't be used:
  ```bash
  ollama rm gemma3:270m smollm2:360m qwen3:0.6b qwen3.5:0.8b qwen3:1.7b gemma3:1b smollm2-360m-base:backup
  ```

## Useful commands

| Command | What it does |
|---|---|
| `npm start` | Tests the model named in `.env` on `data/test.json` and saves a report in `output/` |
| `npm run generate-data` | Rebuilds `data/training.json` and `data/test.json` (same result every time) |
