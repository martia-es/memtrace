#!/usr/bin/env bash
# Genera aa/paper.pdf con la clase LaTeX de Astronomy & Astrophysics desde paper.md.
# Requiere pandoc y una distribución LaTeX (brew install pandoc basictex; luego sudo tlmgr install txfonts booktabs longtable).
# Uso, desde cualquier carpeta:   docs/research/mem-paper/build-aa.sh
set -euo pipefail
cd "$(dirname "$0")"
command -v pandoc >/dev/null || { echo "Falta pandoc: brew install pandoc" >&2; exit 1; }
command -v tectonic >/dev/null || { echo "Falta tectonic: brew install tectonic" >&2; exit 1; }

python3 aa/make-meta.py

# cuerpo: desde "## 1. Introduction"; se quitan los números a mano (LaTeX numera solo) y "## " pasa a \section
tail -n +2 paper.md | sed -n '/^## 1\. Introduction/,$p' \
  | sed -E 's/^(#{2,3}) [0-9]+(\.[0-9]+)*\.? /\1 /' > aa/body.tmp.md

pandoc -f markdown+pipe_tables -t latex --template=aa/aa-template.tex --columns=100000 \
  --shift-heading-level-by=-1 --syntax-highlighting=none \
  --metadata-file=aa/meta.tmp.yaml \
  -o aa/paper.tex aa/body.tmp.md
rm -f aa/body.tmp.md aa/meta.tmp.yaml

cd aa
python3 fix-tables.py paper.tex
tectonic paper.tex
echo "OK: $(pwd)/paper.pdf"
