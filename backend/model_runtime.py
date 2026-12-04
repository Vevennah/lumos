"""
Runs the trained CR-MTSN with NumPy only (the server does not need PyTorch),
and explains each child's scores with SHAP.

Explanations:
  * If the `shap` package is installed: shap.KernelExplainer over the 16 features,
    summed into 6 groups (5 domains + age). Summing is valid because SHAP values are additive.
  * Otherwise: exact Shapley values over the same 6 groups, computed by enumerating all 64 coalitions
    against the same background sample (the quantity KernelSHAP approximates).
"""
import itertools
import json
import math
import os

import numpy as np

from lumos_core import DOMAINS, FEATURE_NAMES

HERE = os.path.dirname(os.path.abspath(__file__))
MODEL_PATH = os.environ.get("LUMOS_MODEL", os.path.join(HERE, "models", "crmtsn.npz"))
METRICS_PATH = os.path.join(HERE, "models", "metrics.json")
GROUPS = DOMAINS + ["age"]
GROUP_IDX = {g: [i for i, f in enumerate(FEATURE_NAMES) if f.startswith(g)] for g in GROUPS}

try:
    import shap  # noqa: F401
    HAVE_SHAP = True
except Exception:  # pragma: no cover - depends on the machine
    HAVE_SHAP = False


def _relu(x):
    return np.maximum(x, 0)


def _sigmoid(x):
    return 1 / (1 + np.exp(-x))


class CRMTSNRuntime:
    def __init__(self, path=MODEL_PATH):
        z = np.load(path, allow_pickle=False)
        self.p = {k: z[k] for k in z.files}
        self.mean, self.std = self.p["feat_mean"], self.p["feat_std"]
        self.background = self.p["background"]          # standardised rows
        self.info = json.loads(str(self.p["info_json"]))
        names = [str(x) for x in self.p["feature_names"]]
        if names != FEATURE_NAMES:
            raise ValueError("Model was trained on different features than this server builds.")

    # ---- forward pass (mirrors the PyTorch module in train.py) ----
    def logits(self, Xs):
        p = self.p
        h = _relu(Xs @ p["enc0_w"].T + p["enc0_b"])
        h = _relu(h @ p["enc1_w"].T + p["enc1_b"])
        out = []
        for k in range(3):
            z = _relu(h @ p[f"head{k}_0_w"].T + p[f"head{k}_0_b"])
            out.append((z @ p[f"head{k}_1_w"].T + p[f"head{k}_1_b"])[:, 0])
        return np.stack(out, 1)

    def proba_std(self, Xs):
        """Platt-calibrated probabilities (n x 3: dyslexia, dyscalculia, comorbidity)."""
        return _sigmoid(self.p["platt_a"] * self.logits(Xs) + self.p["platt_b"])

    def standardise(self, x):
        return (np.atleast_2d(x) - self.mean) / self.std

    # ---- scores for one child ----
    def score(self, x):
        pd, pc, pm = self.proba_std(self.standardise(x))[0]
        dri, dcri = round(100 * pd), round(100 * pc)
        cps_raw = round(100 * pm)
        cps = min(cps_raw, dri, dcri)                     # hard coherence guarantee: CPS <= min(DRI, DCRI)
        return {"DRI": int(dri), "DCRI": int(dcri), "CPS": int(cps), "CPSraw": int(cps_raw),
                "clamped": bool(cps_raw > min(dri, dcri))}

    # ---- explanations ----
    def explain(self, x):
        xs = self.standardise(x)
        f = lambda X: 100 * self.proba_std(X)             # noqa: E731 - outputs in score points
        if HAVE_SHAP:
            try:
                return self._explain_shap(xs, f)
            except Exception:
                pass
        return self._explain_exact(xs, f)

    def _explain_shap(self, xs, f):
        import shap
        bg = self.background[:50]
        expl = shap.KernelExplainer(f, bg)
        sv = expl.shap_values(xs, nsamples=300, silent=True)
        sv = np.array(sv)
        # shap returns (outputs, n, features) or (n, features, outputs) depending on version
        if sv.shape[0] == 3 and sv.ndim == 3 and sv.shape[2] == len(FEATURE_NAMES):
            vals = sv[:, 0, :]
        else:
            vals = np.moveaxis(sv.reshape(1, len(FEATURE_NAMES), 3)[0], 1, 0)
        base = np.array(expl.expected_value).reshape(-1)
        return self._pack(vals, base, "shap.KernelExplainer")

    def _explain_exact(self, xs, f):
        bg = self.background
        G = len(GROUPS)
        cache = {}

        def value(S):
            key = tuple(sorted(S))
            if key not in cache:
                X = bg.copy()
                for g in key:
                    X[:, GROUP_IDX[GROUPS[g]]] = xs[0, GROUP_IDX[GROUPS[g]]]
                cache[key] = f(X).mean(0)
            return cache[key]

        phi = np.zeros((3, G))
        for g in range(G):
            others = [o for o in range(G) if o != g]
            for r in range(G):
                for S in itertools.combinations(others, r):
                    w = math.factorial(r) * math.factorial(G - r - 1) / math.factorial(G)
                    phi[:, g] += w * (value(S + (g,)) - value(S))
        base = value(())
        # expand to feature-level array shape for _pack (all of a group's value on its first feature)
        vals = np.zeros((3, len(FEATURE_NAMES)))
        for g, name in enumerate(GROUPS):
            vals[:, GROUP_IDX[name][0]] = phi[:, g]
        return self._pack(vals, base, "exact Shapley (domain groups)")

    def _pack(self, vals, base, method):
        out = {"method": method, "base": {}, "groups": {}}
        for k, key in enumerate(["DRI", "DCRI", "CPS"]):
            out["base"][key] = round(float(base[k]), 1)
            out["groups"][key] = {g: round(float(vals[k, GROUP_IDX[g]].sum()), 2) for g in GROUPS}
        return out


_runtime = None
_runtime_error = None


def get_runtime():
    """Load the model once; returns None if it has not been trained yet."""
    global _runtime, _runtime_error
    if _runtime is None and _runtime_error is None:
        if os.path.exists(MODEL_PATH):
            try:
                _runtime = CRMTSNRuntime(MODEL_PATH)
            except Exception as e:  # pragma: no cover
                _runtime_error = str(e)
        else:
            _runtime_error = "not trained yet – run: python backend/train.py"
    return _runtime


def runtime_status():
    rt = get_runtime()
    return {"loaded": rt is not None, "error": _runtime_error, "shap": HAVE_SHAP,
            "info": rt.info if rt else None}


def load_metrics():
    if os.path.exists(METRICS_PATH):
        with open(METRICS_PATH, encoding="utf-8") as fh:
            return json.load(fh)
    return None
