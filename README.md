# LUMOS – Early Learning Screening & Adaptive Support (v2)

A child-friendly screening and learning prototype based on the research paper
*"Joint Early Screening of Dyslexia and Dyscalculia Using a Coherence-Regularised Multi-Task Model"*
(New Horizon College of Engineering, Bengaluru).

> ⚠️ **LUMOS is an early screening prototype, not a diagnostic tool.**
> The CR-MTSN model is trained **only on a simulated cohort** (no real children), exactly as in the paper.
> Its scores have **no clinical validation**. Any concern should be followed up by a qualified professional
> using a full standardised assessment.

---

## What's new in v2

| Technology | Where it is used |
|---|---|
| **Python + Flask** | `backend/app.py` serves the app and a small JSON API |
| **SQLite** | `backend/lumos.db` stores finished sessions (created automatically) |
| **PyTorch** | `backend/train.py` trains the CR-MTSN: shared encoder → 3 heads, uncertainty weighting, coherence penalty |
| **scikit-learn** | logistic-regression baselines, Platt calibration, evaluation metrics |
| **SHAP** | per-child "Why these scores?" bars in the Grown-ups dashboard + global importance in `metrics.json` |
| **Web Audio API** | `js/sound.js` – soft chimes, stars and memory-box tones generated in code (🔔 button mutes) |
| **Cloud hosting (ready)** | `Dockerfile` + `render.yaml`, with a parent-consent screen, private session tokens and a teacher PIN |

The screens are the same. The only visible additions are the 🔔 sound button, a "Getting your results ready…" pause
while the server scores, and the SHAP section in the Grown-ups dashboard.

**The app still works with no Python at all.** Double-click `index.html` and it runs exactly like v1,
using demonstration scoring and browser storage.

---

## 1. Requirements

- A modern browser (Chrome or Edge recommended).
- **Python 3.10 – 3.12** (from python.org; on Windows tick *"Add Python to PATH"* during install).
  PyTorch does not yet support every newer Python version, so 3.11 or 3.12 is the safest choice.

## 2. First-time setup (once)

Open a terminal (Windows: *Command Prompt*; macOS: *Terminal*) **inside the `lumos` folder**:

```bash
# 1. create a private Python environment (recommended)
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS / Linux:
source .venv/bin/activate

# 2. install everything (PyTorch is a large download, about 200 MB+)
pip install -r backend/requirements-ml.txt

# 3. train the CR-MTSN model on the simulated cohort (about 1–3 minutes on a laptop)
python backend/train.py
```

Training prints the cohort statistics, the λ (coherence weight) sweep and the test results, then writes
`backend/models/crmtsn.npz` (the model) and `backend/models/metrics.json` (the model card).

Optional:
```bash
python backend/train.py --seeds 10     # repeats training 10 times and runs the paper's Mann-Whitney U comparison (~15 min)
python backend/train.py --dry-run      # simulation + scikit-learn baselines only, no PyTorch needed
```

## 3. Run LUMOS (every time)

```bash
# with the virtual environment activated, inside the lumos folder:
python backend/app.py
```
Then open **http://localhost:5050**. Stop the server with `Ctrl + C`.
Shortcuts: double-click `start.bat` (Windows) or run `./start.sh` (macOS/Linux). These use whichever Python is on
your PATH, so activate the virtual environment first if you created one.

The terminal shows whether the model is loaded and whether the SHAP library is available.

| Situation | What scores you get |
|---|---|
| Server running, model trained | **CR-MTSN** scores + SHAP explanation, saved in SQLite |
| Server running, model not trained yet | demonstration formulas (saved in SQLite) |
| No server (just `index.html`) | demonstration formulas (saved in this browser only) |

The Grown-ups dashboard always states which source produced the scores.

## 4. Folder structure

```
lumos/
├── index.html              ← the app (unchanged screens)
├── css/style.css
├── js/
│   ├── i18n.js             English + Kannada text
│   ├── items.js            question bank (IRT a, b values)
│   ├── engine.js           in-browser IRT engine, demo scoring, merge with model scores
│   ├── activities.js       7 learning games
│   ├── sound.js            Web Audio sound effects            (new)
│   ├── api.js              talks to the Python server         (new)
│   └── app.js              screens and navigation
├── assets/lumo.svg
├── backend/                                                  (new)
│   ├── app.py              Flask API + serves the front end
│   ├── lumos_core.py       item parameters, IRT (port of engine.js), feature extraction
│   ├── simulate.py         simulated cohort, following the paper's generative model
│   ├── train.py            PyTorch CR-MTSN + scikit-learn baselines + SHAP
│   ├── model_runtime.py    runs the trained model with NumPy; SHAP explanations
│   ├── models/             crmtsn.npz + metrics.json appear here after training
│   ├── requirements.txt    server only (Flask, NumPy)
│   └── requirements-ml.txt everything incl. PyTorch, scikit-learn, SHAP
├── Dockerfile, render.yaml, .dockerignore                    (cloud hosting)
└── start.bat, start.sh
```

## 5. How the model works

**Simulated cohort (`simulate.py`, paper §III-C).** For each of 20,000 learners:
- Six latent traits (phonological awareness, rapid naming, working memory, number sense, visuospatial ability,
  processing speed) are drawn with a shared general factor.
- The dyslexia and dyscalculia liabilities combine a linear term, a **double-deficit** interaction and a
  **working-memory compensation** term.
- Labels are set at **10% / 6%** prevalence, and comorbidity means both.

The current settings give about 2.4% comorbid prevalence, with 24% / 41% conditional comorbidity (inside the
20–60% clinical band). Each simulated child then takes **this app's own adaptive assessment**: the same items,
the same IRT selection rule and the same features as a real session.

**Features (16).** For each of the 5 domains: age-adjusted ability θ, accuracy, and log median response time.
Plus age.

**CR-MTSN (`train.py`, paper §III-D).**
- Shared encoder 16 → 64 → **32**, then three heads (32 → 16 → 1).
- Inverse-prevalence-weighted BCE, pooled by **homoscedastic uncertainty weighting**.
- One-sided **coherence penalty** λ·relu(p_com − min(p_dys, p_dcl))². λ is chosen on the validation split.
- **Platt scaling** for calibration.

Baselines are independently trained single-task networks and scikit-learn logistic regression.
Results go into `metrics.json`.

**In the app.** `DRI = 100·p_dys`, `DCRI = 100·p_dcl`, `CPS = 100·p_com`, with tiers at 25 / 50 / 75.
`CPS ≤ min(DRI, DCRI)` is **guaranteed**: it is encouraged during training and enforced again at scoring time.
If CPS is 25 or more, literacy and numeracy activities run together.

**SHAP.** For each child, the server explains each score in "score points" for the 5 skill areas and age.
- With the `shap` package installed, it uses `shap.KernelExplainer`.
- Without it, it computes exact Shapley values over the same groups.

## 6. Cloud hosting (optional)

Data leaves the laptop when hosted, so hosted mode adds safeguards automatically (`LUMOS_HOSTED=1`):
- A **parent/guardian consent** screen appears before anything is saved. The server refuses sessions without consent.
- Each device can read and delete **only its own sessions**, using a private token.
- **Listing or deleting all sessions requires a teacher PIN** (`LUMOS_ADMIN_PIN`).

Steps for Render.com (free plan):
1. Train the model locally first, so that `backend/models/crmtsn.npz` exists.
2. Put the `lumos` folder in a GitHub repository.
3. On render.com: **New → Blueprint →** select the repo (it reads `render.yaml` and the `Dockerfile`).
4. When prompted, set **`LUMOS_ADMIN_PIN`** to a private number.
5. Open the URL Render gives you.

⚠️ On Render's free plan the SQLite file is **wiped on every restart or redeploy**. For lasting data, add a paid
persistent disk mounted at `/data`, or move to a managed database. The same `Dockerfile` also works on Railway,
Fly.io or Google Cloud Run.

## 7. Privacy

- Only age, an optional nickname, the language and the answers are stored. There is no audio and no microphone.
- Locally, data stays on your laptop (`backend/lumos.db` and the browser).
- *Grown-ups → Delete all saved data* deletes everything from the browser and the server
  (in hosted mode: the device's own sessions, or all sessions with the PIN).

## 8. Kannada audio

Spoken questions use the browser's built-in voices. Kannada needs a Kannada voice on the device.
Microsoft Edge with internet usually provides one (Sapna / Gagan), and Android Chrome with Google TTS also works.
The Kannada text was drafted by AI and should be reviewed by a native speaker.

## 9. Testing performed

**Tested here:**
- Simulation statistics.
- Training features vs. server features: identical to within 1e-7.
- scikit-learn baselines.
- Model export → NumPy runtime: forward pass identical to the PyTorch layer layout.
- Calibration, coherence after the cap (0 violations), and SHAP additivity.
- Every API endpoint, including validation, hosted consent, tokens, PIN, and blocking access to `backend/` files.
- Full browser runs (English/Kannada, phone/tablet/laptop):
  - without a server
  - with the server
  - page opened as a file and talking to the server
  - hosted mode

**Not tested here:** the PyTorch training loop and the `shap` library were not installed in the build environment.
They were written to standard APIs and run for the first time when you execute `train.py`.
If anything fails there, the error message and `--dry-run` will help locate it.

## 10. Limitations

- Simulation only. The paper's 47-feature battery is approximated by the 16 features this short app can measure.
- 5 questions per domain gives uncertain estimates (± shown in the dashboard).
- Item difficulties are hand-set, not calibrated on children.
- A language difference is not a learning difficulty. Interpret bilingual results with care.
