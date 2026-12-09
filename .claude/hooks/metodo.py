#!/usr/bin/env python3
"""Hace cumplir el método de tareas (ver .claude/skills/task/SKILL.md).

Estados: definicion -> en_progreso -> verificacion -> hecha
Aprueba y acepta la persona (/approve, /accept) o el subagente `reviewer`, que nunca
programa. La persona puede rechazar siempre (/reject), y las tareas sensibles solo las firma ella.
Este hook también apunta las sesiones de cada tarea y genera tasks/KANBAN.md.
"""
import datetime
import fnmatch
import hashlib
import json
import os
import re
import subprocess
import sys

STAMPS = ("aprobado_por", "aprobado_el", "huella", "aceptado_por", "aceptado_el", "sesiones")
LOCKED = ("estado", "revision") + STAMPS
REVIEWER = "reviewer"
# Estas rutas siempre necesitan la firma de una persona.
SENSITIVE = ("migrations/", "deploy/", "k8s/", ".github/", "CLAUDE.md")
STATES = (("definicion", "Definición"), ("en_progreso", "En progreso"),
          ("verificacion", "En verificación"), ("hecha", "Hecha"))
PROTECTED = (".claude/hooks/", ".claude/skills/task/", ".claude/skills/approve/",
             ".claude/skills/accept/", ".claude/skills/reject/",
             ".claude/skills/backlog/", ".claude/agents/reviewer.md",
             ".claude/settings.json", ".claude/settings.local.json")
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
    m = re.match(r"^---\n(.*?)\n---\n(.*)$", text, re.S)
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
    m = re.search(rf"^## {title}[^\n]*\n(.*?)(?=^## |\Z)", body, re.S | re.M)
    return m.group(1).strip() if m else ""


def criteria(body):
    """Lista de (marcado, texto, evidencia)."""
    out = []
    for m in re.finditer(r"^- \[([ xX])\] (.+)$", section(body, "Criterios de aceptación"), re.M):
        text, _, proof = m.group(2).partition("| evidencia:")
        out.append((m.group(1) != " ", text.strip(), proof.strip()))
    return out


def fingerprint(text):
    """Cubre lo que se aprueba: petición, archivos, criterios y dependencias."""
    meta, files, body = parse(text)
    data = [section(body, "Petición"), sorted(files), [c[1] for c in criteria(body)]]
    if meta.get("depende"):
        data.append(meta["depende"])
    return hashlib.sha256(json.dumps(data).encode()).hexdigest()[:12]


def tasks(root):
    folder = os.path.join(root, "tasks")
    if not os.path.isdir(folder):
        return
    for name in sorted(os.listdir(folder)):
        if TASK_RE.match("tasks/" + name):
            yield os.path.join(folder, name)


def matches(rel, pattern):
    return rel == pattern or (pattern.endswith("/") and rel.startswith(pattern)) \
        or fnmatch.fnmatchcase(rel, pattern)


def needs_human(meta, files):
    return meta.get("revision") == "humano" or any(f.startswith(SENSITIVE) for f in files)


def items(value):
    return [v.strip() for v in (value or "").split(",") if v.strip()]


def pending(root, meta):
    """Dependencias que aún no están hechas."""
    out = []
    for dep in items(meta.get("depende")):
        path = os.path.join(root, "tasks", dep + ".md")
        if not os.path.exists(path) or parse(read(path))[0].get("estado") != "hecha":
            out.append(dep)
    return out


def check_code(root, rel):
    """Devuelve la tarea que permite tocar `rel`, o bloquea."""
    problems = []
    for path in tasks(root):
        text = read(path)
        meta, files, _ = parse(text)
        if meta.get("estado") != "en_progreso" or not any(matches(rel, f) for f in files):
            continue
        name = meta.get("id", path)
        if meta.get("huella") != fingerprint(text):
            problems.append(f"{name} cambió después de aprobarse: devuélvela a 'definicion' y pide aprobación.")
        elif pending(root, meta):
            problems.append(f"{name} depende de {', '.join(pending(root, meta))}, sin terminar.")
        elif rel.startswith(SENSITIVE) and meta.get("aprobado_por", "").startswith("agente:"):
            problems.append(f"'{rel}' es sensible: {name} la tiene que aprobar una persona (/approve).")
        else:
            return path
    raise Denied(" ".join(problems) or
                 f"No se puede tocar '{rel}': ninguna tarea aprobada y en progreso lo incluye. "
                 "Usa la skill 'task' para definirla y pide aprobación.")


def check_task(path, new_text, reviewer=False):
    new, files, body = parse(new_text)
    if not os.path.exists(path):
        if reviewer or new.get("estado") != "definicion" or any(new.get(k) for k in STAMPS):
            raise Denied("Una tarea nueva empieza en 'estado: definicion' y sin aprobaciones.")
        return
    old_text = read(path)
    old, old_files, _ = parse(old_text)
    changed = [k for k in LOCKED if old.get(k, "") != new.get(k, "")]
    move = (old.get("estado"), new.get("estado"))
    if reviewer:
        if changed not in ([], ["estado"]) or fingerprint(old_text) != fingerprint(new_text):
            raise Denied("El revisor solo cambia el estado y el historial, no la definición.")
        if not changed:
            return
        if needs_human(old, old_files):
            raise Denied("Tarea sensible: solo una persona puede aprobarla o aceptarla.")
        if move == ("definicion", "en_progreso"):
            if not (section(body, "Petición") and files and criteria(body)):
                raise Denied("Faltan petición, archivos o criterios.")
        elif move not in (("verificacion", "hecha"), ("verificacion", "en_progreso")):
            raise Denied(f"El revisor no puede pasar de '{move[0]}' a '{move[1]}'.")
        return
    if old.get("estado") in ("verificacion", "hecha"):
        raise Denied(f"La tarea está en '{old.get('estado')}': la mueve el revisor o una persona.")
    if not changed:
        return
    if changed == ["estado"] and move == ("en_progreso", "definicion"):
        return
    if changed == ["estado"] and move == ("en_progreso", "verificacion"):
        if old.get("huella") != fingerprint(new_text):
            raise Denied("La definición cambió después de aprobarse. Pide aprobación otra vez.")
        found = criteria(body)
        if not found or not all(done and proof for done, _, proof in found):
            raise Denied("Para pasar a verificación, cada criterio va marcado [x] y con '| evidencia: ...'.")
        return
    raise Denied(f"No puedes cambiar {', '.join(changed)}: lo registra el revisor o una persona.")


def locate(data, project):
    """(ruta, raíz, ruta relativa) del archivo que toca la herramienta, si es de este proyecto."""
    args = data.get("tool_input", {})
    target = args.get("file_path") or args.get("notebook_path")
    if not target:
        return None
    path = os.path.realpath(os.path.join(data.get("cwd", project), target))
    root, common = repo_of(path)
    if not root or common != repo_of(project)[1]:
        return None
    return path, root, os.path.relpath(path, root).replace(os.sep, "/")


def check_tool(data, project):
    tool, args = data.get("tool_name"), data.get("tool_input", {})
    if tool in ("ScheduleWakeup", "CronCreate"):
        if re.search(r"/(approve|accept|reject)\b", args.get("prompt", "")):
            raise Denied("No puedes programar una aprobación.")
        return
    if tool == "Bash":
        # Barrera orientativa: la terminal no se puede vigilar del todo.
        cmd = args.get("command", "")
        if re.search(r"\bclaude\b.*/(approve|accept|reject)|metodo\.py", cmd, re.S) and "test_metodo" not in cmd:
            raise Denied("No puedes aprobar ni ejecutar el hook por tu cuenta.")
        writes = r"(>|\bsed\s+-i|\btee\b|\brm\b|\bmv\b|\bcp\b|\bpython3?\b|\bnode\b|\bperl\b)"
        guarded = r"(tasks/T-|\.claude/(hooks|skills|settings|agents))"
        for part in re.split(r"&&|\|\||;|\n", cmd):
            if re.search(guarded, part) and re.search(writes, part) and "test_metodo" not in part:
                raise Denied("Las tareas y el método no se modifican por terminal.")
        return
    found = locate(data, project)
    if not found:
        return
    path, root, rel = found
    reviewer = data.get("agent_type") == REVIEWER
    if rel.startswith(PROTECTED):
        raise Denied(f"'{rel}' es parte del método y solo lo cambia la persona.")
    if not TASK_RE.match(rel):
        if reviewer:
            raise Denied("El revisor no programa: devuelve la tarea con el motivo.")
        check_code(root, rel)
        return
    if tool == "Write":
        new_text = args.get("content", "")
    elif tool == "Edit" and os.path.exists(path):
        count = -1 if args.get("replace_all") else 1
        new_text = read(path).replace(args.get("old_string", ""), args.get("new_string", ""), count)
    else:
        raise Denied("Edita las tareas con Write o Edit.")
    check_task(path, new_text, reviewer)


def today():
    return datetime.date.today().isoformat()


def add_session(path, session):
    known = items(parse(read(path))[0].get("sesiones"))
    if session and session not in known:
        set_fields(path, {"sesiones": ", ".join(known + [session])})


def after_tool(data, project):
    """Tras editar: firma las decisiones del revisor, apunta la sesión y rehace el tablero."""
    found = locate(data, project)
    if not found:
        return
    path, root, rel = found
    if TASK_RE.match(rel):
        text = read(path)
        meta, _, _ = parse(text)
        if data.get("agent_type") == REVIEWER:
            who = "agente:" + REVIEWER
            if meta.get("estado") == "en_progreso" and meta.get("huella") != fingerprint(text):
                set_fields(path, {"aprobado_por": who, "aprobado_el": today(), "huella": fingerprint(text)})
            elif meta.get("estado") == "hecha" and not meta.get("aceptado_por"):
                set_fields(path, {"aceptado_por": who, "aceptado_el": today()})
    elif rel.startswith("tasks/"):
        return
    else:
        path = check_code(root, rel)
    add_session(path, data.get("session_id"))
    write_board(root)


def worktrees(cwd):
    listing = git(cwd, "worktree", "list", "--porcelain") or ""
    return [l[9:] for l in listing.splitlines() if l.startswith("worktree ") and os.path.isdir(l[9:])]


def board(cwd):
    """Tareas de todos los worktrees. Si se repiten, gana la copia más avanzada."""
    rank = [s for s, _ in STATES]
    found = {}
    for root in worktrees(cwd):
        for path in tasks(root):
            try:
                meta, _, body = parse(read(path))
            except Denied:
                continue
            name = os.path.basename(path)[:-3]
            state = meta.get("estado") if meta.get("estado") in rank else "definicion"
            if name not in found or rank.index(state) > rank.index(found[name][0]):
                found[name] = (state, path, meta, body)
    return found


def card(name, link, meta, body):
    title = re.search(r"^# (.+)$", body, re.M)
    next_step = " ".join(section(body, "Siguiente paso").split())
    parts = [f"[{name}]({link})" if link else name, title[1] if title else ""]
    for label, value in (("fase", meta.get("fase")), ("depende de", meta.get("depende")),
                         ("aprobó", meta.get("aprobado_por")), ("sigue", next_step)):
        if value:
            parts.append(f"{label}: {value}")
    return "- " + " · ".join(p for p in parts if p)


def write_board(cwd):
    roots = worktrees(cwd)
    if not roots:
        return
    folder = os.path.join(roots[0], "tasks")
    os.makedirs(folder, exist_ok=True)
    found = board(cwd)
    out = ["# Kanban", "", "Generado por el hook a partir de las fichas. No lo edites."]
    for state, title in STATES:
        cards = [card(n, os.path.relpath(p, os.path.realpath(folder)), m, b)
                 for n, (s, p, m, b) in sorted(found.items()) if s == state]
        out += ["", f"## {title} ({len(cards)})", *cards]
    with open(os.path.join(folder, "KANBAN.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(out) + "\n")


def session_summary(cwd):
    write_board(cwd)
    open_tasks = [card(n, "", m, b) + f" · estado: {s} · ficha: {p}"
                  for n, (s, p, m, b) in sorted(board(cwd).items()) if s != "hecha"]
    if open_tasks:
        print("[método] Tareas abiertas (lee la ficha y comprueba que nada esté roto antes de seguir):")
        print("\n".join(open_tasks[:30]))


def set_fields(path, values):
    text = read(path)
    head, sep, body = text[4:].partition("\n---\n")
    for key, value in values.items():
        line = f"{key}: {value}".rstrip()
        head, n = re.subn(rf"^{key}:.*$", lambda _: line, head, flags=re.M)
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
    if command == "approve":
        if state not in ("definicion", "en_progreso"):
            return f"No registrado: la tarea está en '{state}'."
        if not (section(body, "Petición") and files and criteria(body)):
            return "No registrado: faltan petición, archivos o criterios."
        set_fields(path, {"estado": "en_progreso", "aprobado_por": who,
                          "aprobado_el": today(), "huella": fingerprint(text)})
        return f"{task_id} aprobada por {who}. Ya puedes trabajar en sus archivos."
    if state != "verificacion" and not (command == "reject" and state == "hecha"):
        return f"No registrado: la tarea está en '{state}', no en verificación."
    if command == "accept":
        set_fields(path, {"estado": "hecha", "aceptado_por": who, "aceptado_el": today()})
        return f"{task_id} aceptada por {who}."
    if not reason:
        return "No registrado: indica el motivo del rechazo."
    set_fields(path, {"estado": "en_progreso", "aceptado_por": "", "aceptado_el": ""})
    with open(path, "a", encoding="utf-8") as f:
        f.write(f"\n- {today()}, {who} rechazó: {reason}\n")
    return f"{task_id} vuelve a en_progreso. Motivo: {reason}"


def main():
    data = json.load(sys.stdin)
    project = os.environ.get("CLAUDE_PROJECT_DIR") or data.get("cwd") or os.getcwd()
    cwd = data.get("cwd", project)
    event = data.get("hook_event_name")
    if event == "UserPromptSubmit":
        m = re.match(r"^\s*/(approve|accept|reject)\s+(T-[\w-]+)\s*(.*)$", data.get("prompt", ""), re.S)
        if m:
            print("[método] " + decide(m[1], m[2], " ".join(m[3].split()), cwd))
            write_board(cwd)
    elif event == "SessionStart":
        session_summary(cwd)
    elif event == "PostToolUse":
        after_tool(data, os.path.realpath(project))
    else:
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
