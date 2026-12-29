"""Pre-deploy automated QA check for changmin-site."""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
errors = []

# 1. Validate all JSON files in data/
for name in os.listdir(os.path.join(ROOT, "data")):
    if not name.endswith(".json"):
        continue
    path = os.path.join(ROOT, "data", name)
    try:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
    except Exception as e:
        errors.append(f"Invalid JSON {name}: {e}")
        continue

    raw = json.dumps(data, ensure_ascii=False)
    # Check sensitive keys never leak into public JSON
    for forbidden in ["returnPct", "totalReturnPct", "buyAmount", "evalAmount", "avgPrice", "totalPnl", "totalEval", "totalBuy", "나를 담기"]:
        if forbidden in raw:
            errors.append(f"Forbidden key/text '{forbidden}' found in public data/{name}")

    if name == "portfolio.json":
        w_sum = sum(float(h.get("weightPct", 0)) for h in data.get("holdings", []))
        if not (98.0 <= w_sum <= 102.0):
            errors.append(f"portfolio.json weight sum out of range: {w_sum:.2f}%")

# 2. Check HTML pages have no internal data/*.json references in footers
for name in sorted(os.listdir(ROOT)):
    if not name.endswith(".html"):
        continue
    with open(os.path.join(ROOT, name), encoding="utf-8") as f:
        html = f.read()
    for m in re.finditer(r"<footer[\s\S]*?</footer>", html):
        footer = m.group(0)
        if "data/" in footer and ".json" in footer:
            errors.append(f"Internal filename leaked in {name} footer")

if errors:
    print("CHECK FAILED:")
    for e in errors:
        print(" -", e)
    sys.exit(1)

print("ALL CHECKS PASSED (JSON valid, zero private leaks, weight sum OK, clean footers)")
