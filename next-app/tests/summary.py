"""Summarize only complete benchmark runs. Run from next-app."""
import json
from pathlib import Path
from statistics import median

runs = json.loads(Path("benchmark.local.json").read_text())
metrics = [
    ("cold","card"), ("warm","card"), ("first","delta"), ("second","delta"),
    ("direct","visible"), ("cold","ttfb"), ("cold","bytes"), ("first","bytes"),
    ("cold","requests"), ("first","requests")
]
print("| Build | Tela | Lista fria | Quente | Clique | Reabertura | Direto visível | TTFB | Bytes lista | Bytes acumulados | Recursos lista | Recursos acumulados |")
print("|---|---|" + "---:|" * len(metrics))
for mobile in (True,False):
    for variant in ("vite","next"):
        rows = [r for r in runs if r["mobile"] == mobile and r["variant"] == variant]
        if sorted(r["run"] for r in rows) != [1,2,3]:
            raise ValueError("Benchmark incompleto")
        values = [str(round(median(r[k][m] for r in rows))) for k,m in metrics]
        print("| " + " | ".join([variant, "390" if mobile else "1366", *values]) + " |")
