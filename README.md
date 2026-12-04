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


---

