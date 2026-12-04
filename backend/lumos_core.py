"""
LUMOS core: item parameters, 2PL IRT (a Python port of js/engine.js) and feature extraction.

The SAME feature function is used for the simulated training cohort and for real sessions sent
by the app, so the model sees identical inputs in training and in use.
"""
import math
import os
import re

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ITEMS_JS = os.path.join(HERE, "..", "js", "items.js")

DOMAINS = ["pa", "ra", "ns", "ar", "wm"]
DOMAIN_NAMES = {
    "pa": "Phonological awareness",
    "ra": "Reading accuracy & fluency",
    "ns": "Number sense & subitising",
    "ar": "Arithmetic & symbols",
    "wm": "Visuospatial working memory",
}
ITEMS_PER_DOMAIN = 5

# Grid and selection rule identical to js/engine.js
GRID = np.linspace(-4.0, 4.0, 121)
TARGET = 0.75
PENALTY = 1.0

FEATURE_NAMES = [f"{d}_{k}" for d in DOMAINS for k in ("theta", "acc", "logrt")] + ["age"]


def age_mean(age):
    return -1.4 + (age - 5) * 0.4


def load_items(path=ITEMS_JS):
    """Read item ids, difficulty (b) and discrimination (a) from js/items.js."""
    with open(path, encoding="utf-8") as f:
        src = f.read()
    items = {}
    for m in re.finditer(r'id: "([a-z]{2})(\d+)", b: (-?[\d.]+), a: ([\d.]+)', src):
        dom, num, b, a = m.group(1), m.group(2), float(m.group(3)), float(m.group(4))
        items[dom + num] = {"id": dom + num, "domain": dom, "b": b, "a": a}
    bank = {d: sorted([it for it in items.values() if it["domain"] == d], key=lambda x: x["b"]) for d in DOMAINS}
    for d in DOMAINS:
        if not bank[d]:
            raise RuntimeError(f"No items found for domain {d} in {path}")
    return bank


def p2pl(theta, a, b):
    return 1.0 / (1.0 + np.exp(-a * (theta - b)))


def prior(age):
    post = np.exp(-0.5 * (GRID - age_mean(age)) ** 2)
    return post / post.sum()


def posterior_from_responses(age, responses):
    """responses: list of (a, b, correct). Returns (theta_EAP, SE)."""
    post = prior(age)
    for a, b, c in responses:
        p = p2pl(GRID, a, b)
        post = post * (p if c else 1 - p)
        post = post / post.sum()
    mean = float((GRID * post).sum())
    se = float(math.sqrt(((GRID - mean) ** 2 * post).sum()))
    return mean, se


def features_from_log(age, log):
    """
    Build the 16-value feature vector from a session log.
    log entries: {"domain", "a", "b", "correct", "rt"(ms)}.
    Per domain: age-adjusted ability (theta - age expectation), accuracy, log median response time (s).
    """
    feats = []
    for d in DOMAINS:
        entries = [e for e in log if e.get("domain") == d]
        resp = [(float(e["a"]), float(e["b"]), bool(e["correct"])) for e in entries]
        theta, _ = posterior_from_responses(age, resp)
        acc = (sum(1 for e in entries if e["correct"]) / len(entries)) if entries else 0.5
        rts = [max(float(e.get("rt", 3000)), 200.0) / 1000.0 for e in entries]
        logrt = math.log(float(np.median(rts))) if rts else math.log(3.0)
        feats += [theta - age_mean(age), acc, logrt]
    feats.append((age - 8.5) / 2.3)
    return np.array(feats, dtype=np.float64)
