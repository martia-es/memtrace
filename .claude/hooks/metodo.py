#!/usr/bin/env python3
"""Hace cumplir el método de tareas (ver .claude/skills/task/SKILL.md).

Estados: definicion -> en_progreso -> verificacion -> hecha
Solo la persona aprueba (/approve), acepta (/accept) o rechaza (/reject).
"""

import datetime
import fnmatch
import hashlib
import json
import os
import re
import subprocess
import sys

LOCKED = (
    "estado",
    "aprobado_por",
    "aprobado_el",
    "huella",
    "aceptado_por",
    "aceptado_el",
)
PROTECTED = (
    ".claude/hooks/",
    ".claude/skills/task/",
    ".claude/skills/approve/",
    ".claude/skills/accept/",
    ".claude/skills/reject/",
    ".claude/settings.json",
    ".claude/settings.local.json",
)
TASK_RE = re.compile(r"^tasks/T-[\w-]+\.md$")


class Denied(Exception):
    pass


def git(cwd, *args):
    r = subprocess.run(["git", "-C", cwd, *args], capture_output=True, text=True)
    return r.stdout.strip() if r.returncode == 0 else None


def repo_of(path):
    """(raíz, git común) del repo que contiene la ruta, aunque aún no exista."""
    d = path
    while not os.path.isdir(d):
        d = os.path.dirname(d)
    root = git(d, "rev-parse", "--show-toplevel")
    if not root:
        return None, None
    common = git(d, "rev-parse", "--git-common-dir")
    return os.path.realpath(root), os.path.realpath(os.path.join(d, common))


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


def parse(text):
    m = re.match(r"^---\n(.*?)\n---\n(.*)$", text, re.DOTALL)
    if not m:
        raise Denied("La tarea necesita una cabecera entre líneas '---'.")
    meta, files, key = {}, [], None
    for line in m.group(1).splitlines():
        item = re.match(r"^\s+-\s+(.+)$", line)
        if item and key == "archivos":
            files.append(item.group(1).strip().strip("\"'"))
            continue
        kv = re.match(r"^(\w+):\s*(.*)$", line)
        if kv:
            key = kv.group(1)
            if key in meta:
                raise Denied(f"Campo repetido en la cabecera: {key}")
            meta[key] = kv.group(2).strip()
    return meta, files, m.group(2)


def section(body, title):
    m = re.search(
        rf"^## {title}[^\n]*\n(.*?)(?=^## |\Z)", body, re.DOTALL | re.MULTILINE
    )
    return m.group(1).strip() if m else ""


def criteria(body):
    """Lista de (marcado, texto, evidencia)."""
    out = []
    for m in re.finditer(
        r"^- \[([ xX])\] (.+)$", section(body, "Criterios de aceptación"), re.MULTILINE
    ):
        text, _, proof = m.group(2).partition("| evidencia:")
        out.append((m.group(1) != " ", text.strip(), proof.strip()))
    return out


def fingerprint(text):
    """Cubre lo que la persona aprueba: petición, archivos y criterios."""
    _, files, body = parse(text)
    data = [section(body, "Petición"), sorted(files), [c[1] for c in criteria(body)]]
    return hashlib.sha256(json.dumps(data).encode()).hexdigest()[:12]


def tasks(root):
    folder = os.path.join(root, "tasks")
    if not os.path.isdir(folder):
        return
    for name in sorted(os.listdir(folder)):
        if TASK_RE.match("tasks/" + name):
            yield os.path.join(folder, name)


def check_code(root, rel):
    stale = []
    for path in tasks(root):
        text = read(path)
        meta, files, _ = parse(text)
        if meta.get("estado") != "en_progreso":
            continue
        if meta.get("huella") != fingerprint(text):
            stale.append(meta.get("id", path))
            continue
        for pattern in files:
            if (
                rel == pattern
                or (pattern.endswith("/") and rel.startswith(pattern))
                or fnmatch.fnmatchcase(rel, pattern)
            ):
                return
    if stale:
        raise Denied(
            f"{', '.join(stale)} cambió después de aprobarse. Pide a la persona /approve otra vez."
        )
    raise Denied(
        f"No se puede tocar '{rel}': ninguna tarea aprobada y en progreso lo incluye. "
        "Usa la skill 'task' para definirla y pide /approve."
    )


def check_task(path, new_text):
    new, _, body = parse(new_text)
    if not os.path.exists(path):
        if new.get("estado") != "definicion" or any(new.get(k) for k in LOCKED[1:]):
            raise Denied(
                "Una tarea nueva empieza en 'estado: definicion' y sin aprobaciones."
            )
        return
    old_text = read(path)
    old, _, _ = parse(old_text)
    if old.get("estado") in ("verificacion", "hecha"):
        raise Denied(
            f"La tarea está en '{old.get('estado')}': solo la persona la mueve (/accept o /reject)."
        )
    changed = [k for k in LOCKED if old.get(k, "") != new.get(k, "")]
    if not changed:
        return
    if (
        changed == ["estado"]
        and old.get("estado") == "en_progreso"
        and new.get("estado") == "verificacion"
    ):
        if old.get("huella") != fingerprint(new_text):
            raise Denied(
                "La definición cambió después de aprobarse. Pide /approve otra vez."
            )
        found = criteria(body)
        if not found or not all(done and proof for done, _, proof in found):
            raise Denied(
                "Para pasar a verificación, cada criterio va marcado [x] y con '| evidencia: ...'."
            )
        return
    raise Denied(f"No puedes cambiar {', '.join(changed)}: lo registra la persona.")


def check_tool(data, project):
    tool, args = data.get("tool_name"), data.get("tool_input", {})
    if tool in ("ScheduleWakeup", "CronCreate"):
        if re.search(r"/(approve|accept|reject)\b", args.get("prompt", "")):
            raise Denied("No puedes programar una aprobación.")
        return
    if tool == "Bash":
        # Barrera orientativa: la terminal no se puede vigilar del todo.
        cmd = args.get("command", "")
        if (
            re.search(
                r"\bclaude\b.*/(approve|accept|reject)|metodo\.py", cmd, re.DOTALL
            )
            and "test_metodo" not in cmd
        ):
            raise Denied("No puedes aprobar ni ejecutar el hook por tu cuenta.")
        writes = r"(>|\bsed\s+-i|\btee\b|\brm\b|\bmv\b|\bcp\b|\bpython3?\b|\bnode\b|\bperl\b)"
        guarded = r"(tasks/T-|\.claude/(hooks|skills|settings))"
        for part in re.split(r"&&|\|\||;|\n", cmd):
            if (
                re.search(guarded, part)
                and re.search(writes, part)
                and "test_metodo" not in part
            ):
                raise Denied("Las tareas y el método no se modifican por terminal.")
        return
    target = args.get("file_path") or args.get("notebook_path")
    if not target:
        return
    path = os.path.realpath(os.path.join(data.get("cwd", project), target))
    root, common = repo_of(path)
    if not root or common != repo_of(project)[1]:
        return  # fuera de este proyecto
    rel = os.path.relpath(path, root).replace(os.sep, "/")
    if rel.startswith(PROTECTED):
        raise Denied(f"'{rel}' es parte del método y solo lo cambia la persona.")
    if not TASK_RE.match(rel):
        check_code(root, rel)
        return
    if tool == "Write":
        new_text = args.get("content", "")
    elif tool == "Edit" and os.path.exists(path):
        count = -1 if args.get("replace_all") else 1
        new_text = read(path).replace(
            args.get("old_string", ""), args.get("new_string", ""), count
        )
    else:
        raise Denied("Edita las tareas con Write o Edit.")
    check_task(path, new_text)


def set_fields(path, values):
    text = read(path)
    head, sep, body = text[4:].partition("\n---\n")
    for key, value in values.items():
        line = f"{key}: {value}".rstrip()
        head, n = re.subn(rf"^{key}:.*$", lambda _: line, head, flags=re.MULTILINE)
        if not n:
            head += "\n" + line
    with open(path, "w", encoding="utf-8") as f:
        f.write("---\n" + head + sep + body)


def decide(command, task_id, reason, cwd):
    """Registra la decisión de la persona. Devuelve el mensaje para el agente."""
    listing = git(cwd, "worktree", "list", "--porcelain") or ""
    roots = [git(cwd, "rev-parse", "--show-toplevel")]
    roots += [l[9:] for l in listing.splitlines() if l.startswith("worktree ")]
    matches = []
    for root in dict.fromkeys(r for r in roots if r):
        path = os.path.join(root, "tasks", task_id + ".md")
        if os.path.exists(path):
            matches.append(path)
            if root == roots[0]:
                break
    if len(matches) != 1:
        return f"No registrado: hay {len(matches)} tareas '{task_id}'. Lánzalo desde su worktree."
    path = matches[0]
    text = read(path)
    meta, files, body = parse(text)
    state = meta.get("estado")
    who = git(cwd, "config", "user.name") or "desconocido"
    today = datetime.date.today().isoformat()
    if command == "approve":
        if state not in ("definicion", "en_progreso"):
            return f"No registrado: la tarea está en '{state}'."
        if not (section(body, "Petición") and files and criteria(body)):
            return "No registrado: faltan petición, archivos o criterios."
        set_fields(
            path,
            {
                "estado": "en_progreso",
                "aprobado_por": who,
                "aprobado_el": today,
                "huella": fingerprint(text),
            },
        )
        return f"{task_id} aprobada por {who}. Ya puedes trabajar en sus archivos."
    if state != "verificacion":
        return f"No registrado: la tarea está en '{state}', no en verificación."
    if command == "accept":
        set_fields(path, {"estado": "hecha", "aceptado_por": who, "aceptado_el": today})
        return f"{task_id} aceptada por {who}."
    if not reason:
        return "No registrado: indica el motivo del rechazo."
    set_fields(path, {"estado": "en_progreso"})
    with open(path, "a", encoding="utf-8") as f:
        f.write(f"\n- {today}, {who} rechazó: {reason}\n")
    return f"{task_id} vuelve a en_progreso. Motivo: {reason}"


def main():
    data = json.load(sys.stdin)
    project = os.environ.get("CLAUDE_PROJECT_DIR") or data.get("cwd") or os.getcwd()
    if data.get("hook_event_name") == "UserPromptSubmit":
        m = re.match(
            r"^\s*/(approve|accept|reject)\s+(T-[\w-]+)\s*(.*)$",
            data.get("prompt", ""),
            re.DOTALL,
        )
        if m:
            print(
                "[método] "
                + decide(m[1], m[2], " ".join(m[3].split()), data.get("cwd", project))
            )
        return
    check_tool(data, os.path.realpath(project))


if __name__ == "__main__":
    try:
        main()
    except Denied as e:
        print(f"[método] {e}", file=sys.stderr)
        sys.exit(2)
    except Exception as e:  # ante un fallo, bloquear
        print(f"[método] Error en el hook: {e!r}", file=sys.stderr)
        sys.exit(2)
