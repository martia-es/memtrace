"""Lee paper.md y escribe aa/meta.tmp.yaml (título, autor y resumen en tres campos A&A: aims, methods, results)."""
import re, sys
src = open("paper.md", encoding="utf-8").read()
title = src.splitlines()[0].lstrip("# ").strip()
abstract = re.search(r"^## Abstract\n(.*?)^## ", src, re.S | re.M).group(1).strip().replace("\n", " ")
i, j = abstract.find("Neither stage"), abstract.find("On synthetic traces")
if not 0 < i < j:
    sys.exit("make-meta: el resumen ya no tiene las frases 'Neither stage' / 'On synthetic traces'; ajusta la división en aa/make-meta.py")
parts = {"aims": abstract[:i], "methods": abstract[i:j], "results": abstract[j:]}
def block(k, v):
    return f"{k}: |\n  " + v.strip() + "\n"
out = "---\n" + f"title: {title!r}\n" + "author: Marta Fernández García\n" + "".join(block(k, v) for k, v in parts.items()) + "---\n"
open("aa/meta.tmp.yaml", "w", encoding="utf-8").write(out)
