"""Check src/data/*.json against the four source PDFs.

Usage:
  pip install pymupdf
  python3 scripts/verify-against-pdfs.py \
    --liift-calendar LFM-BOD-Workout-Calendar.pdf --liift-tracker LIIFT_MORE_Tracker.pdf \
    --maxbuilt-calendar MAXBUILT_Workout-Calendar.pdf --maxbuilt-tracker MAXBUILT_Dumbells.pdf

The PDFs are not committed to this repo. Exits non-zero on any mismatch.
"""
import argparse, json, re, sys
from pathlib import Path
import pymupdf

ROOT = Path(__file__).resolve().parent.parent
results = []

def check(name, expected, actual):
    ok = expected == actual
    results.append((ok, name))
    if not ok:
        print(f"FAIL {name}\n  pdf : {expected}\n  data: {actual}")
    return ok

def norm(s):
    return re.sub(r"\s+", " ", s.replace("\u2019", "'")).strip().upper()

def lines(page):
    return [norm(l) for l in page.get_text().splitlines() if norm(l)]

def verify_liift_calendar(path, prog):
    toks = lines(pymupdf.open(path)[0])
    toks = toks[toks.index("DAYS 6/7") + 1:]
    weeks, cur, i = [], [], 0
    while i < len(toks):
        t = toks[i]
        if t in ("LIFT:", "LIFT/HIIT:"):
            cur.append({"format": t[:-1], "title": toks[i + 1]}); i += 2; continue
        if t.startswith("TAKE YOUR"):
            cur[-1]["note"] = t + " " + toks[i + 1]; i += 2; continue
        if t == "REST/RECOVERY":
            cur.append({"title": "REST/RECOVERY " + toks[i + 1]}); weeks.append(cur); cur = []; i += 2; continue
        i += 1
    data = []
    for w in prog["weeks"]:
        row = []
        for d in w["days"]:
            if d["type"] == "recovery":
                row.append({"title": norm(d["title"])})
            else:
                e = {"format": d["format"], "title": norm(prog["workouts"][d["workout"]]["title"])}
                if "note" in d: e["note"] = norm(d["note"])
                row.append(e)
        data.append(row)
    check("LIIFT MORE calendar: 8 weeks", 8, len(weeks))
    for n, (p, d) in enumerate(zip(weeks, data), 1):
        check(f"LIIFT MORE calendar week {n}", p, d)
    check("LIIFT MORE day labels", ["Day 1", "Day 2", "Day 3", "Day 4", "Day 5", "Days 6/7"],
          [d["label"] for d in prog["weeks"][0]["days"]])

def verify_liift_tracker(path, prog):
    doc = pymupdf.open(path)
    toks = lines(doc[0]) + lines(doc[1])
    groups = ["CHEST", "BACK", "SHOULDERS", "BICEPS", "TRICEPS", "QUADS", "HAMSTRINGS/ GLUTES", "CALVES"]
    toks = [("HAMSTRINGS/ GLUTES" if t == "HAMSTRINGS/" else t) for t in toks if t != "GLUTES"]
    pdf = {}
    for g in groups:
        start = toks.index(g) + 1
        end = next(j for j in range(start, len(toks)) if toks[j] in groups or toks[j].startswith("WEIGHT PROGRESSION"))
        pdf[g.replace("/ ", "/")] = toks[start:end]
    data = {norm(g["group"]): [norm(e) for e in g["exercises"]] for g in prog["exerciseLibrary"]}
    for g in pdf:
        check(f"LIIFT MORE tracker group {g}", pdf[g], data.get(g))
    for i, page in enumerate(doc):
        check(f"LIIFT MORE tracker page {i + 1}: 8 weeks x 3 sets", 24, sum(1 for t in lines(page) if t == "SET"))

def verify_liift_defaults(path, prog):
    """Each LIIFT MORE day's default exercises are its muscle groups' rows left unshaded for that week."""
    zoom = 4
    for pno, page in enumerate(pymupdf.open(path)):
        pm = page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom))
        def shade(x, y):
            return pm.samples[(int(y * zoom) * pm.width + int(x * zoom)) * pm.n]
        weeks, rows = [], {}
        for b in page.get_text("dict")["blocks"]:
            for l in b.get("lines", []):
                t = " ".join(s["text"].strip() for s in l["spans"]).strip()
                x0, y0, x1, y1 = l["bbox"]
                if t.startswith("WEEK"):
                    weeks.append((x0 + x1) / 2)
                elif 55 < x0 < 200 and t and not t.startswith("SET") and y0 > 90 and y1 < 600:
                    rows[t] = (y0 + y1) / 2
        weeks.sort()
        for name, y in rows.items():
            open_weeks = [n + 1 for n, wx in enumerate(weeks)
                          if sorted(shade(wx + dx, y) for dx in (-22, -8, 8, 22))[1] > 220]
            verify_liift_defaults.open_weeks[name] = open_weeks
    lib = {g["group"]: g["exercises"] for g in prog["exerciseLibrary"]}
    for w in prog["weeks"]:
        for d in w["days"]:
            if d["type"] != "training":
                continue
            groups = prog["workouts"][d["workout"]]["muscleGroups"]
            expected = [e for g in groups for e in lib[g] if w["week"] in verify_liift_defaults.open_weeks.get(e, [])]
            check(f"LIIFT MORE week {w['week']} {d['label']} default exercises", expected, d.get("exercises"))
verify_liift_defaults.open_weeks = {}

def verify_maxbuilt_calendar(path, prog):
    weeks, phase_of, phase, header = {}, {}, None, None
    for page in pymupdf.open(path):
        for table in page.find_tables().tables:
            for row in table.extract():
                row = [norm(c or "") for c in row]
                if row[0] == "WEEK":
                    header = row[1:]
                elif row[0].startswith("PHASE"):
                    phase = row[0] + "".join(row[1:])  # table cells split the phase title mid-word
                elif re.fullmatch(r"[1-9]", row[0]):
                    weeks[int(row[0])] = row[1:]
                    phase_of[int(row[0])] = phase
    check("MAXBUILT calendar: 9 weeks", list(range(1, 10)), sorted(weeks))
    for w in prog["weeks"]:
        n = w["week"]
        data = [norm(prog["workouts"][d["workout"]]["title"] if d["type"] == "training" else d["title"]) for d in w["days"]]
        check(f"MAXBUILT calendar week {n}", weeks.get(n), data)
        ph = next(p for p in prog["phases"] if n in p["weeks"])
        check(f"MAXBUILT week {n} phase", (phase_of.get(n) or "").replace(" ", ""), norm(ph["name"]).replace(" ", ""))
    check("MAXBUILT day labels", header, [norm(d["label"]) for d in prog["weeks"][0]["days"]])

def cell_is_grey(page, rect):
    r = pymupdf.Rect(rect)
    r = pymupdf.Rect(r.x0 + 4, r.y0 + 4, r.x1 - 4, r.y1 - 4)
    pix = page.get_pixmap(dpi=36, clip=r)
    samples = pix.samples
    n = pix.n
    vals = [samples[i] for i in range(0, len(samples), n)]
    return sum(vals) / len(vals) < 215

def verify_maxbuilt_tracker(path, prog):
    doc = pymupdf.open(path)
    titles = {norm(w["title"]): w for w in prog["workouts"].values()}
    seen = set()
    for page in doc:
        for table in page.find_tables().tables:
            text = table.extract()
            cur = None
            blocks = []
            for ri, row in enumerate(text):
                if row[1] and row[1].startswith("SET"):
                    sets = [tuple(map(int, re.match(r"SET (\d) \((\d+) REPS\)", c).groups())) for c in row[1:]]
                    cur = {"title": norm(row[0]), "sets": sets, "ex": []}
                    blocks.append(cur)
                elif cur and row[0]:
                    cells = table.rows[ri].cells[1:]
                    keep = [{"set": sn, "reps": reps} for (sn, reps), c in zip(cur["sets"], cells) if not cell_is_grey(page, c)]
                    cur["ex"].append({"name": norm(row[0]), "sets": keep, "perSide": any((c or "").strip() == "R/L" for c in row[1:])})
            for b in blocks:
                w = titles.get(b["title"])
                seen.add(b["title"])
                data_ex = [{"name": norm(e["name"]), "sets": e["sets"], "perSide": bool(e.get("perSide"))} for e in w["exercises"]] if w else None
                check(f"MAXBUILT tracker {b['title']}", b["ex"], data_ex)
    check("MAXBUILT tracker: all 15 workouts present", sorted(titles), sorted(seen))

ap = argparse.ArgumentParser()
for a in ("liift-calendar", "liift-tracker", "maxbuilt-calendar", "maxbuilt-tracker"):
    ap.add_argument("--" + a, required=True)
args = ap.parse_args()
liift = json.load(open(ROOT / "src/data/liift-more.json"))
mb = json.load(open(ROOT / "src/data/maxbuilt.json"))
verify_liift_calendar(args.liift_calendar, liift)
verify_liift_tracker(args.liift_tracker, liift)
verify_liift_defaults(args.liift_tracker, liift)
verify_maxbuilt_calendar(args.maxbuilt_calendar, mb)
verify_maxbuilt_tracker(args.maxbuilt_tracker, mb)
passed = sum(ok for ok, _ in results)
print(f"\n{passed}/{len(results)} checks passed")
sys.exit(0 if passed == len(results) else 1)
