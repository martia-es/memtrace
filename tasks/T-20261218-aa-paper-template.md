---
id: T-20261218-aa-paper-template
status: in_progress
phase: Research (mem-paper)
files:
  - docs/research/mem-paper/aa/
  - docs/research/mem-paper/build-aa.sh
approved_by: Marta
approved_on: 2026-12-18
fingerprint: 77e44459de72
sessions: 336eee3a-8bb4-4c19-832d-7bc06e452ccb
---
# Maquetar el paper con la plantilla LaTeX de Astronomy & Astrophysics

## Request
"puedes usar esta plantilla para el paper" (carpeta /Users/marta/Downloads/Archivo: aa.cls, aa_example.tex, aa.bst, lineno.sty, linenoaa.sty, figure.eps, natnotes.pdf).

## Clarifications
- Q: No hay LaTeX instalado, ¿cómo compilar? | A: Instalar MacTeX/BasicTeX (lo instala la persona; yo genero el .tex y compilo) | by: Marta
- Q: ¿Qué hago con el pipeline pandoc+typst actual? | A: Conservarlo | by: Marta
- Q: ¿Dónde van los archivos de la plantilla? | A: docs/research/mem-paper/aa/ | by: Marta
- Q: ¿Autor y afiliación en la cabecera? | A: Marta Fernández García, sin afiliación | by: Marta

## Target shape
```
docs/research/mem-paper/
  paper.md            # sigue siendo la única fuente del texto
  build-pdf.sh        # typst, sin cambios
  build-aa.sh         # nuevo: paper.md -> aa/paper.tex (pandoc) -> aa/paper.pdf (pdflatex + bibtex)
  aa/                 # aa.cls, aa.bst, lineno.sty, linenoaa.sty, plantilla pandoc (aa-template.tex)
```
Uso: `docs/research/mem-paper/build-aa.sh` produce `aa/paper.pdf` con la clase `aa`.

## Decisions
- Copiar solo los archivos necesarios de la plantilla (cls, bst, sty); figure.eps y natnotes.pdf no hacen falta. (Suposición.)
- BasicTeX falló (checksum del cask); se usa tectonic (`brew install tectonic`) en lugar de pdflatex.
- Pandoc genera `longtable` (no vale en dos columnas): `aa/fix-tables.py` lo pasa a `table*`+`tabularx` y cambia símbolos Unicode por comandos LaTeX. `aa/make-meta.py` parte el resumen en Aims/Methods/Results.
- Autor: "Marta Fernández García" sin afiliación (clarificación 4).

## Acceptance criteria
- [x] `build-aa.sh` genera `aa/paper.pdf` con la clase `aa`
- [x] `build-pdf.sh` (typst) sigue funcionando igual
- [x] Las tablas y fórmulas del paper se ven bien en el PDF

## Assumptions
- [ ] Solo copio aa.cls, aa.bst, lineno.sty y linenoaa.sty; el resto de la carpeta de la plantilla no
- [ ] Las tablas anchas se adaptan a mano si no caben en dos columnas

## Next step
Marta valida `aa/paper.pdf` (plan de pruebas en el mensaje); luego `/confirm`, `/accept` y fusión a main.

## History
- 2026-12-18 definición creada.
- 2026-12-18 aprobada. Copiados aa.cls, aa.bst, lineno.sty, linenoaa.sty; escritos aa/aa-template.tex y build-aa.sh. La conversión pandoc funciona; sin compilar (falta LaTeX).
- 2026-12-18 compila con tectonic: 8 páginas, igual que el PDF de typst; tablas y símbolos revisados a ojo.
