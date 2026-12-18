"""Arregla el .tex de pandoc para la clase aa: (1) longtable -> table* + tabularx; (2) símbolos Unicode -> comandos LaTeX. Convierte los longtable de pandoc en table* + tabularx (ancho completo, la última columna se ajusta), porque longtable no funciona en dos columnas."""
import re, sys
p = sys.argv[1]
s = open(p, encoding="utf-8").read()
blk = re.compile(r"\{\\def\\LTcaptype\{none\}[^\n]*\n\\begin\{longtable\}\[\]\{@\{\}(l+)@\{\}\}\n(.*?)\\end\{longtable\}\n\}", re.S)
def conv(m):
    cols, body = m.group(1), m.group(2)
    body = body.replace("\\endhead\n", "").replace("\\endlastfoot\n", "")
    # el \bottomrule que pandoc deja antes de las filas va al final
    body = body.replace("\\bottomrule\\noalign{}\n", "")
    body = body.replace("\\noalign{}", "") + "\\bottomrule\n"
    spec = "l" * (len(cols) - 1) + "X"
    return ("\\begin{table*}[t]\n\\footnotesize\n\\begin{tabularx}{\\textwidth}{" + spec + "}\n"
            + body + "\\end{tabularx}\n\\end{table*}")
s, n = blk.subn(conv, s)
s = s.replace("\\usepackage{longtable}", "\\usepackage{tabularx}")
# txfonts no tiene estos símbolos Unicode: se pasan a comandos de matemáticas
SYM = {"±": r"\pm", "→": r"\rightarrow", "−": "-", "·": r"\cdot", "×": r"\times", "≈": r"\approx", "≥": r"\geq",
       "α": r"\alpha", "÷": r"\div", "≤": r"\leq", "′": "'", "∈": r"\in", "∩": r"\cap", "∪": r"\cup",
       "⁻": "^{-}", "⁺": "^{+}", "₀": "_{0}", "⁹": "^{9}", "⁴": "^{4}"}
for k, v in SYM.items():
    s = s.replace(k, r"\ensuremath{" + v + "}")
open(p, "w", encoding="utf-8").write(s)
print(f"tablas convertidas: {n}")
