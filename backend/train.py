"""
Train the Coherence-Regularised Multi-Task Screening Network (CR-MTSN) on a SIMULATED cohort.

    python backend/train.py                # one seed, about 1–3 minutes on a laptop CPU
    python backend/train.py --seeds 10     # also repeats the paper's 10-seed Mann-Whitney comparison
    python backend/train.py --dry-run      # simulation + scikit-learn baselines only (no PyTorch needed)

Follows the paper's Section III-D:
  shared encoder  x -> 64 -> h in R^32 (ReLU)
  three heads     h -> 16 -> 1  (dyslexia, dyscalculia, comorbidity), each with a private hidden layer
  loss            inverse-prevalence-weighted BCE per task, pooled by homoscedastic uncertainty weighting
                  (Kendall et al.):  sum_k 0.5*exp(-s_k)*L_k + 0.5*s_k
  coherence       + lambda * mean( relu(p_com - min(p_dys, p_dcl))^2 ),  lambda chosen on validation
  calibration     Platt scaling per head (scikit-learn), fitted on the validation split
Baselines: independently trained single-task networks and scikit-learn logistic regression.

Outputs (backend/models/):
  crmtsn.npz    weights + feature scaling + Platt parameters + SHAP background (read by the server with NumPy)
  metrics.json  cohort statistics, test-set results, lambda sweep, SHAP global importance

These results come from simulation and establish no clinical accuracy.
"""
import argparse
import json
import os
import time

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, roc_auc_score

from lumos_core import DOMAINS, FEATURE_NAMES
from simulate import describe, make_dataset

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "models")
TASKS = ["dyslexia", "dyscalculia", "comorbidity"]


# ----------------------------------------------------------------- helpers
def violation_rate(P):
    return float(np.mean(P[:, 2] > np.minimum(P[:, 0], P[:, 1]) + 1e-9))


def evaluate(P, Y):
    out = {}
    for k, name in enumerate(TASKS):
        out[name] = {"auroc": round(float(roc_auc_score(Y[:, k], P[:, k])), 4),
                     "auprc": round(float(average_precision_score(Y[:, k], P[:, k])), 4)}
    out["coherence_violations"] = round(violation_rate(P), 4)
    return out


def ece(p, y, bins=10):
    edges = np.linspace(0, 1, bins + 1)
    idx = np.clip(np.digitize(p, edges) - 1, 0, bins - 1)
    return float(sum(abs(p[idx == b].mean() - y[idx == b].mean()) * (idx == b).mean()
                     for b in range(bins) if (idx == b).any()))


def split(n, seed):
    rng = np.random.default_rng(seed + 1000)
    perm = rng.permutation(n)
    a, b = int(0.70 * n), int(0.85 * n)
    return perm[:a], perm[a:b], perm[b:]


def logistic_baseline(Xtr, Ytr, Xte):
    P = []
    for k in range(3):
        m = LogisticRegression(max_iter=3000, class_weight="balanced").fit(Xtr, Ytr[:, k])
        P.append(m.predict_proba(Xte)[:, 1])
    return np.stack(P, 1)


# ----------------------------------------------------------------- PyTorch part
def torch_parts():
    import torch
    import torch.nn as nn
    import torch.nn.functional as F

    class CRMTSN(nn.Module):
        def __init__(self, d_in, n_tasks=3):
            super().__init__()
            self.enc = nn.Sequential(nn.Linear(d_in, 64), nn.ReLU(), nn.Linear(64, 32), nn.ReLU())
            self.heads = nn.ModuleList([nn.Sequential(nn.Linear(32, 16), nn.ReLU(), nn.Linear(16, 1))
                                        for _ in range(n_tasks)])
            self.log_vars = nn.Parameter(torch.zeros(n_tasks))   # s_k = log sigma_k^2

        def forward(self, x):
            h = self.enc(x)
            return torch.cat([head(h) for head in self.heads], dim=1)

    def train_model(Xtr, Ytr, Xva, Yva, tasks, lam, seed, epochs=40, lr=1e-3, batch=256):
        """tasks: list of label columns this network predicts (all three = multi-task)."""
        torch.manual_seed(seed)
        np.random.seed(seed)
        model = CRMTSN(Xtr.shape[1], len(tasks))
        opt = torch.optim.Adam(model.parameters(), lr=lr, weight_decay=1e-5)
        xt = torch.tensor(Xtr, dtype=torch.float32)
        yt = torch.tensor(Ytr[:, tasks], dtype=torch.float32)
        xv = torch.tensor(Xva, dtype=torch.float32)
        pos = yt.mean(0).clamp(min=1e-3)
        pos_weight = (1 - pos) / pos                            # inverse-prevalence weighting
        best, best_state = -1.0, None
        for ep in range(epochs):
            model.train()
            perm = torch.randperm(len(xt))
            for i in range(0, len(xt), batch):
                idx = perm[i:i + batch]
                logits = model(xt[idx])
                y = yt[idx]
                loss = 0.0
                for k in range(len(tasks)):
                    lk = F.binary_cross_entropy_with_logits(logits[:, k], y[:, k], pos_weight=pos_weight[k])
                    loss = loss + 0.5 * torch.exp(-model.log_vars[k]) * lk + 0.5 * model.log_vars[k]
                if len(tasks) == 3 and lam > 0:
                    p = torch.sigmoid(logits)
                    gap = F.relu(p[:, 2] - torch.minimum(p[:, 0], p[:, 1]))
                    loss = loss + lam * (gap ** 2).mean()
                opt.zero_grad()
                loss.backward()
                opt.step()
            # model selection on validation: mean AUPRC across this network's tasks
            model.eval()
            with torch.no_grad():
                pv = torch.sigmoid(model(xv)).numpy()
            score = np.mean([average_precision_score(Yva[:, t], pv[:, j]) for j, t in enumerate(tasks)])
            if score > best:
                best = score
                best_state = {k: v.detach().clone() for k, v in model.state_dict().items()}
        model.load_state_dict(best_state)
        model.eval()
        return model

    def predict_logits(model, X):
        with torch.no_grad():
            return model(torch.tensor(X, dtype=torch.float32)).numpy()

    return train_model, predict_logits


def sigmoid(z):
    return 1 / (1 + np.exp(-z))


def run_seed(Xs, Y, tr, va, te, seed, lambdas, epochs, log):
    train_model, predict_logits = torch_parts()
    # lambda sweep for the multi-task model
    sweep, models = [], {}
    for lam in lambdas:
        t0 = time.time()
        m = train_model(Xs[tr], Y[tr], Xs[va], Y[va], [0, 1, 2], lam, seed, epochs)
        Pv = sigmoid(predict_logits(m, Xs[va]))
        row = {"lambda": lam, "val_com_auprc": round(float(average_precision_score(Y[va, 2], Pv[:, 2])), 4),
               "val_violations": round(violation_rate(Pv), 4)}
        sweep.append(row)
        models[lam] = m
        log(f"  seed {seed} lambda={lam:<5} val comorbidity AUPRC={row['val_com_auprc']:.3f} "
            f"violations={row['val_violations']:.3f}  ({time.time() - t0:.0f}s)")
    best_auprc = max(r["val_com_auprc"] for r in sweep)
    ok = [r for r in sweep if r["val_com_auprc"] >= best_auprc - 0.01]
    lam = min(ok, key=lambda r: r["val_violations"])["lambda"]
    mtl = models[lam]

    # single-task control: one network per disorder, no shared representation
    st_logits_te, st_models = [], []
    for k in range(3):
        m = train_model(Xs[tr], Y[tr], Xs[va], Y[va], [k], 0.0, seed, epochs)
        st_models.append(m)
        st_logits_te.append(predict_logits(m, Xs[te])[:, 0])
    P_st = sigmoid(np.stack(st_logits_te, 1))
    P_mtl = sigmoid(predict_logits(mtl, Xs[te]))
    return {"lambda": lam, "sweep": sweep, "mtl": mtl, "P_mtl": P_mtl, "P_st": P_st,
            "predict_logits": predict_logits}


def export(mtl, predict_logits, Xs, Y, va, tr, mean, std, lam, seed, path):
    """Platt scaling on validation, then save everything the NumPy runtime needs."""
    Lv = predict_logits(mtl, Xs[va])
    platt_a, platt_b = np.zeros(3), np.zeros(3)
    for k in range(3):
        lr = LogisticRegression(C=1e6, max_iter=5000).fit(Lv[:, [k]], Y[va, k])
        platt_a[k], platt_b[k] = lr.coef_[0, 0], lr.intercept_[0]
    sd = {k: v.numpy() for k, v in mtl.state_dict().items()}
    rng = np.random.default_rng(seed)
    background = Xs[tr][rng.choice(len(tr), 100, replace=False)]
    info = {"model": "CR-MTSN", "trained_on": "simulated cohort (no real children)", "lambda": lam,
            "seed": seed, "created": time.strftime("%Y-%m-%d %H:%M"),
            "note": "Simulation-trained research prototype. Not clinically validated. Not a diagnosis."}
    np.savez(path,
             enc0_w=sd["enc.0.weight"], enc0_b=sd["enc.0.bias"],
             enc1_w=sd["enc.2.weight"], enc1_b=sd["enc.2.bias"],
             **{f"head{k}_0_w": sd[f"heads.{k}.0.weight"] for k in range(3)},
             **{f"head{k}_0_b": sd[f"heads.{k}.0.bias"] for k in range(3)},
             **{f"head{k}_1_w": sd[f"heads.{k}.2.weight"] for k in range(3)},
             **{f"head{k}_1_b": sd[f"heads.{k}.2.bias"] for k in range(3)},
             platt_a=platt_a, platt_b=platt_b, feat_mean=mean, feat_std=std,
             background=background.astype(np.float64), feature_names=np.array(FEATURE_NAMES),
             info_json=np.array(json.dumps(info)))
    return platt_a, platt_b


def block_permutation_importance(rt, Xs, Y, te, seed):
    """Paper-style check: permuting a domain block should hurt the head that depends on it."""
    rng = np.random.default_rng(seed)
    base = rt.proba_std(Xs[te])
    out = {}
    for d in DOMAINS:
        cols = [i for i, f in enumerate(FEATURE_NAMES) if f.startswith(d)]
        Xp = Xs[te].copy()
        Xp[:, cols] = Xp[rng.permutation(len(te))][:, cols]
        P = rt.proba_std(Xp)
        out[d] = {name: round(float(roc_auc_score(Y[te, k], base[:, k]) - roc_auc_score(Y[te, k], P[:, k])), 4)
                  for k, name in enumerate(TASKS)}
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--n", type=int, default=20000, help="simulated learners")
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--seeds", type=int, default=1, help="repeat training over this many seeds for statistics")
    ap.add_argument("--epochs", type=int, default=40)
    ap.add_argument("--lambdas", default="0,5,10,20,40")
    ap.add_argument("--dry-run", action="store_true", help="simulation + scikit-learn baselines only")
    args = ap.parse_args()
    os.makedirs(OUT, exist_ok=True)
    log = lambda s: print(s, flush=True)  # noqa: E731

    log(f"Simulating {args.n} learners taking the LUMOS assessment…")
    X, Y, age, _ = make_dataset(args.n, args.seed)
    cohort = describe(Y)
    log("  " + ", ".join(f"{k}={v:.3f}" for k, v in cohort.items()))
    tr, va, te = split(len(X), args.seed)
    mean, std = X[tr].mean(0), X[tr].std(0) + 1e-8
    Xs = (X - mean) / std

    metrics = {"cohort": cohort, "n": args.n, "split": [len(tr), len(va), len(te)],
               "features": FEATURE_NAMES, "disclaimer": "Simulation only. No clinical accuracy is implied."}
    P_lr = logistic_baseline(Xs[tr], Y[tr], Xs[te])
    metrics["logistic_regression"] = evaluate(P_lr, Y[te])
    log(f"  scikit-learn logistic regression (test): {metrics['logistic_regression']}")

    if args.dry_run:
        with open(os.path.join(OUT, "metrics_dryrun.json"), "w") as fh:
            json.dump(metrics, fh, indent=2)
        log("Dry run finished (no PyTorch used).")
        return

    try:
        import torch  # noqa: F401
    except ImportError:
        raise SystemExit("PyTorch is not installed. Run:  pip install -r backend/requirements-ml.txt")

    lambdas = [float(x) for x in args.lambdas.split(",")]
    seeds = [args.seed + i for i in range(args.seeds)]
    per_seed = []
    first = None
    for s in seeds:
        log(f"Training CR-MTSN and single-task control (seed {s})…")
        r = run_seed(Xs, Y, tr, va, te, s, lambdas, args.epochs, log)
        res = {"seed": s, "lambda": r["lambda"], "cr_mtsn": evaluate(r["P_mtl"], Y[te]),
               "single_task": evaluate(r["P_st"], Y[te])}
        per_seed.append(res)
        log(f"  CR-MTSN     test: {res['cr_mtsn']}")
        log(f"  single-task test: {res['single_task']}")
        if first is None:
            first = r
            metrics["lambda_sweep"] = r["sweep"]

    metrics["per_seed"] = per_seed
    metrics["chosen_lambda"] = first["lambda"]

    if len(seeds) > 1:  # paper Table II style comparison
        from scipy.stats import mannwhitneyu
        table = {}
        for task in TASKS:
            for m in ("auroc", "auprc"):
                a = [p["cr_mtsn"][task][m] for p in per_seed]
                b = [p["single_task"][task][m] for p in per_seed]
                u, pval = mannwhitneyu(a, b, alternative="two-sided")
                table[f"{task}_{m}"] = {"cr_mtsn_mean": round(float(np.mean(a)), 4),
                                        "single_task_mean": round(float(np.mean(b)), 4),
                                        "U": float(u), "p": round(float(pval), 4)}
        metrics["mann_whitney"] = table
        log("  Mann-Whitney U (CR-MTSN vs single-task):")
        for k, v in table.items():
            log(f"    {k:<24} {v}")

    # export the first seed's model
    path = os.path.join(OUT, "crmtsn.npz")
    platt_a, platt_b = export(first["mtl"], first["predict_logits"], Xs, Y, va, tr, mean, std,
                              first["lambda"], seeds[0], path)
    from model_runtime import HAVE_SHAP, CRMTSNRuntime
    rt = CRMTSNRuntime(path)
    Pcal = rt.proba_std(Xs[te])
    metrics["calibrated_test"] = evaluate(Pcal, Y[te])
    metrics["comorbidity_ece"] = {"before_platt": round(ece(first["P_mtl"][:, 2], Y[te, 2]), 4),
                                  "after_platt": round(ece(Pcal[:, 2], Y[te, 2]), 4)}
    metrics["block_permutation_auroc_drop"] = block_permutation_importance(rt, Xs, Y, te, seeds[0])

    if HAVE_SHAP:
        import shap
        log("Computing SHAP global importance (KernelExplainer, 200 test learners)…")
        f = lambda Z: 100 * rt.proba_std(Z)  # noqa: E731
        expl = shap.KernelExplainer(f, rt.background[:50])
        sv = np.array(expl.shap_values(Xs[te][:200], nsamples=200, silent=True))
        if sv.ndim == 3 and sv.shape[0] == 3:      # (outputs, n, features)
            sv = np.moveaxis(sv, 0, 2)              # -> (n, features, outputs)
        imp = np.abs(sv).mean(0)                    # (features, outputs)
        metrics["shap_global_mean_abs"] = {TASKS[k]: {FEATURE_NAMES[i]: round(float(imp[i, k]), 3)
                                                       for i in range(len(FEATURE_NAMES))} for k in range(3)}
    else:
        log("shap not installed – skipping global SHAP summary (pip install shap).")

    with open(os.path.join(OUT, "metrics.json"), "w") as fh:
        json.dump(metrics, fh, indent=2)
    log(f"Saved {path}")
    log(f"Saved {os.path.join(OUT, 'metrics.json')}")
    log(f"Calibrated test results: {metrics['calibrated_test']}")
    log("Done. Restart the server to use the model.  (Simulation only – no clinical accuracy implied.)")


if __name__ == "__main__":
    main()
