"""
Simulated learner cohort, following the paper's generative design (Section III-C):

  * six latent traits (phonological awareness, rapid naming, working memory, approximate number sense,
    visuospatial ability, processing speed) from a hierarchical factor model with a general factor;
  * disorder liabilities = linear term + a super-additive double-deficit interaction (Wolf & Bowers)
    + a compensation term where strong working memory partly offsets weak phonology;
  * liability-threshold labels at 10% (dyslexia) and 6% (dyscalculia); comorbidity = both.

Each simulated child then "takes" THIS app's adaptive assessment: 5 items per domain chosen by the same
IRT rule as js/engine.js, with responses drawn from the item parameters in js/items.js. The features are
built exactly as the server builds them for a real session.

NO real children are involved. Everything learned from this cohort carries the assumptions written here.
"""
import numpy as np

from lumos_core import DOMAINS, GRID, PENALTY, TARGET, ITEMS_PER_DOMAIN, age_mean, load_items, p2pl

GUESS = {"pa": 0.2, "ra": 0.2, "ns": 0.2, "ar": 0.2, "wm": 0.0}       # chance of a lucky guess
RT_BASE = {"pa": 4.0, "ra": 4.5, "ns": 3.0, "ar": 4.0, "wm": 6.0}       # typical seconds per item


def relu(x):
    return np.maximum(x, 0.0)


def zscore(x):
    return (x - x.mean()) / x.std()


def latent_cohort(n, rng):
    age = rng.integers(5, 13, n)
    g = rng.standard_normal(n)
    lam = 0.6
    t = {k: lam * g + np.sqrt(1 - lam ** 2) * rng.standard_normal(n)
         for k in ["PA", "RAN", "WM", "ANS", "VS", "PS"]}

    dys_liab = (-(0.55 * t["PA"] + 0.35 * t["RAN"] + 0.15 * t["WM"])
                + 0.45 * relu(-t["PA"]) * relu(-t["RAN"])          # double deficit (super-additive)
                - 0.25 * relu(t["WM"]) * relu(-t["PA"])            # WM compensation
                + 0.55 * rng.standard_normal(n))
    dcl_liab = (-(0.55 * t["ANS"] + 0.25 * t["WM"] + 0.20 * t["VS"])
                + 0.35 * relu(-t["ANS"]) * relu(-t["WM"])
                + 0.55 * rng.standard_normal(n))
    dys = dys_liab > np.quantile(dys_liab, 0.90)
    dcl = dcl_liab > np.quantile(dcl_liab, 0.94)
    com = dys & dcl

    # What each app domain measures (noisy mixtures of the latent traits)
    ability = {
        "pa": 0.85 * t["PA"] + 0.20 * t["RAN"],
        "ra": 0.55 * t["PA"] + 0.45 * t["RAN"] + 0.15 * t["PS"],
        "ns": 0.80 * t["ANS"] + 0.20 * t["PS"],
        "ar": 0.55 * t["ANS"] + 0.35 * t["WM"] + 0.15 * t["PS"],
        "wm": 0.65 * t["WM"] + 0.45 * t["VS"],
    }
    ability = {d: zscore(zscore(v) + 0.5 * rng.standard_normal(n)) for d, v in ability.items()}
    labels = np.stack([dys, dcl, com], axis=1).astype(np.float32)
    return age, t, ability, labels


def simulate_sessions(age, t, ability, rng, bank=None):
    """Vectorised adaptive sessions. Returns feature matrix (n x 16) and the raw response logs."""
    bank = bank or load_items()
    n = len(age)
    mu = age_mean(age.astype(float))
    cols = []
    logs = {d: [] for d in DOMAINS}
    for d in DOMAINS:
        a = np.array([it["a"] for it in bank[d]])
        b = np.array([it["b"] for it in bank[d]])
        post = np.exp(-0.5 * (GRID[None, :] - mu[:, None]) ** 2)
        post /= post.sum(1, keepdims=True)
        used = np.zeros((n, len(a)), bool)
        theta_true = mu + ability[d]
        correct_n = np.zeros(n)
        rts = []
        for _ in range(ITEMS_PER_DOMAIN):
            th = post @ GRID
            P = p2pl(th[:, None], a[None, :], b[None, :])
            score = a[None, :] ** 2 * P * (1 - P) - PENALTY * np.abs(P - TARGET)
            score[used] = -np.inf
            j = score.argmax(1)
            used[np.arange(n), j] = True
            p_true = GUESS[d] + (1 - GUESS[d]) * p2pl(theta_true, a[j], b[j])
            corr = rng.random(n) < p_true
            correct_n += corr
            like = p2pl(GRID[None, :], a[j][:, None], b[j][:, None])
            post = post * np.where(corr[:, None], like, 1 - like)
            post /= post.sum(1, keepdims=True)
            log_rt = (np.log(RT_BASE[d]) - 0.04 * (age - 8) - 0.15 * t["PS"] - 0.10 * ability[d]
                      + 0.30 * rng.standard_normal(n))
            rts.append(np.exp(log_rt))
            logs[d].append((a[j], b[j], corr, np.exp(log_rt) * 1000))
        theta_hat = post @ GRID
        med_rt = np.median(np.stack(rts, 1), axis=1)
        cols += [theta_hat - mu, correct_n / ITEMS_PER_DOMAIN, np.log(med_rt)]
    cols.append((age - 8.5) / 2.3)
    X = np.stack(cols, axis=1).astype(np.float32)
    return X, logs


def make_dataset(n=20000, seed=0):
    rng = np.random.default_rng(seed)
    age, t, ability, Y = latent_cohort(n, rng)
    X, logs = simulate_sessions(age, t, ability, rng)
    return X, Y, age, logs


def describe(Y):
    dys, dcl, com = Y[:, 0], Y[:, 1], Y[:, 2]
    return {
        "dyslexia_prevalence": float(dys.mean()),
        "dyscalculia_prevalence": float(dcl.mean()),
        "comorbid_prevalence": float(com.mean()),
        "P(dcl | dys)": float(com.sum() / dys.sum()),
        "P(dys | dcl)": float(com.sum() / dcl.sum()),
    }


if __name__ == "__main__":
    X, Y, age, _ = make_dataset(20000, 0)
    print(X.shape, describe(Y))
