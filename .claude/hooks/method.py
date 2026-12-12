#!/usr/bin/env python3
"""Enforces the task method (see .claude/skills/task/SKILL.md).

States: definition -> in_progress -> verification -> done
Approval and acceptance come from the person (/approve, /accept) or from the `reviewer`
subagent, which never writes code. The person can always reject (/reject), and only a person
signs sensitive tasks and confirms the agent's assumptions (/confirm). Approval is refused until the
definition records the person's answers (Clarifications, Target shape); acceptance is refused while an
assumption is unconfirmed. This hook also records each task's sessions and builds tasks/KANBAN.md.
"""
import datetime
import fnmatch
import hashlib
import json
import os
import re
import subprocess
import sys

STAMPS = ("approved_by", "approved_on", "fingerprint", "accepted_by", "accepted_on", "sessions")
LOCKED = ("status", "review") + STAMPS
REVIEWER = "reviewer"
# These paths always need a person's signature.
SENSITIVE = ("migrations/", "deploy/", "k8s/", ".github/", "CLAUDE.md")
STATES = (("definition", "Definition"), ("in_progress", "In progress"),
          ("verification", "In verification"), ("done", "Done"))
PROTECTED = (".claude/hooks/", ".claude/skills/task/", ".claude/skills/approve/",
             ".claude/skills/accept/", ".claude/skills/reject/",
             ".claude/skills/backlog/", ".claude/skills/confirm/", ".claude/agents/reviewer.md",
             ".claude/settings.json", ".claude/settings.local.json")
TASK_RE = re.compile(r"^tasks/T-[\w-]+\.md$")


class Denied(Exception):
    pass


def git(cwd, *args):
    r = subprocess.run(["git", "-C", cwd, *args], capture_output=True, text=True)
    return r.stdout.strip() if r.returncode == 0 else None


def repo_of(path):
    """(root, common git dir) of the repo containing the path, even if it does not exist yet."""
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
        raise Denied("A task needs a header between '---' lines.")
    meta, files, key = {}, [], None
    for line in m.group(1).splitlines():
        item = re.match(r"^\s+-\s+(.+)$", line)
        if item and key == "files":
            files.append(item.group(1).strip().strip("\"'"))
            continue
        kv = re.match(r"^(\w+):\s*(.*)$", line)
        if kv:
            key = kv.group(1)
            if key in meta:
                raise Denied(f"Repeated header field: {key}")
            meta[key] = kv.group(2).strip()
    return meta, files, m.group(2)


def section(body, title):
    m = re.search(rf"^## {title}[^\n]*\n(.*?)(?=^## |\Z)", body, re.S | re.M)
    return m.group(1).strip() if m else ""


def criteria(body):
    """List of (checked, text, evidence)."""
    out = []
    for m in re.finditer(r"^- \[([ xX])\] (.+)$", section(body, "Acceptance criteria"), re.M):
        text, _, proof = m.group(2).partition("| evidence:")
        out.append((m.group(1) != " ", text.strip(), proof.strip()))
    return out


def clarifications(body):
    """(questions, none_reason, malformed). A question is (question, answer, author); `none_reason` is None
    unless the task declares `- none: <reason>`."""
    questions, none, malformed = [], None, []
    for line in section(body, "Clarifications").splitlines():
        line = line.strip()
        if not line.startswith("- "):
            continue
        skip = re.match(r"^- none:\s*(.*)$", line)
        q = re.match(r"^- Q:\s*(.+?)\s*\|\s*A:\s*(.*?)\s*(?:\|\s*by:\s*(.*))?$", line)
        if skip:
            none = skip.group(1).strip()
        elif q:
            questions.append((q.group(1), q.group(2).strip(), (q.group(3) or "").strip()))
        else:
            malformed.append(line)
    return questions, none, malformed


def assumptions(body):
    """List of (checked, line) for the Assumptions section."""
    return [(m.group(1) != " ", m.group(0).strip())
            for m in re.finditer(r"^- \[([ xX])\] .+$", section(body, "Assumptions"), re.M)]


def pending_assumptions(body):
    return [line for done, line in assumptions(body) if not done]


def forged(old_body, new_body):
    """Confirmed assumptions in `new_body` that were not already confirmed in `old_body`."""
    before = {line for done, line in assumptions(old_body) if done}
    return [line for done, line in assumptions(new_body) if done and line not in before]


def readiness(meta, files, body):
    """What is missing before the definition can be approved (empty list = ready)."""
    if not section(body, "Clarifications"):
        return ["Clarifications is missing: ask the person, record each '- Q: ... | A: ... | by: ...', "
                "or '- none: <reason>' for a trivial task"]
    questions, none, malformed = clarifications(body)
    problems = [f"malformed Clarifications line: {line[:60]}" for line in malformed]
    if none is not None:
        own = [f for f in files if not TASK_RE.match(f)]
        if questions:
            problems.append("'none:' cannot be combined with questions")
        if not none:
            problems.append("'none:' needs a reason")
        if len(own) != 1 or own[0].endswith("/") or needs_human(meta, files):
            problems.append("'none:' is only for trivial tasks: one file (not a folder), not review: human, "
                            "nothing sensitive")
        return problems
    if not questions:
        problems.append("Clarifications has no questions")
    for question, answer, author in questions:
        if answer in ("", "?"):
            problems.append(f"unanswered: {question[:60]}")
        elif not author:
            problems.append(f"answer without 'by:': {question[:60]}")
    if not section(body, "Target shape"):
        problems.append("Target shape is missing: describe the end state with a concrete example")
    return problems


def fingerprint(text):
    """Covers what gets approved: request, files, criteria and dependencies. Clarifications and Target shape
    count only when the task has them, so tasks approved before they existed keep their fingerprint."""
    meta, files, body = parse(text)
    data = [section(body, "Request"), sorted(files), [c[1] for c in criteria(body)]]
    if meta.get("depends_on"):
        data.append(meta["depends_on"])
    for title in ("Clarifications", "Target shape"):
        if section(body, title):
            data.append([title, section(body, title)])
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
    return meta.get("review") == "human" or any(f.startswith(SENSITIVE) for f in files)


def items(value):
    return [v.strip() for v in (value or "").split(",") if v.strip()]


def pending(root, meta):
    """Dependencies that are not done yet."""
    out = []
    for dep in items(meta.get("depends_on")):
        path = os.path.join(root, "tasks", dep + ".md")
        if not os.path.exists(path) or parse(read(path))[0].get("status") != "done":
            out.append(dep)
    return out


def check_code(root, rel):
    """Returns the task that allows touching `rel`, or blocks."""
    problems = []
    for path in tasks(root):
        text = read(path)
        meta, files, _ = parse(text)
        if meta.get("status") != "in_progress" or not any(matches(rel, f) for f in files):
            continue
        name = meta.get("id", path)
        if meta.get("fingerprint") != fingerprint(text):
            problems.append(f"{name} changed after approval: move it back to 'definition' and ask for approval.")
        elif pending(root, meta):
            problems.append(f"{name} depends on {', '.join(pending(root, meta))}, not finished yet.")
        elif rel.startswith(SENSITIVE) and meta.get("approved_by", "").startswith("agent:"):
            problems.append(f"'{rel}' is sensitive: a person has to approve {name} (/approve).")
        else:
            return path
    raise Denied(" ".join(problems) or
                 f"Cannot touch '{rel}': no approved, in-progress task includes it. "
                 "Use the 'task' skill to define one and ask for approval.")


def check_task(path, new_text, reviewer=False):
    new, files, body = parse(new_text)
    if not os.path.exists(path):
        if reviewer or new.get("status") != "definition" or any(new.get(k) for k in STAMPS):
            raise Denied("A new task starts with 'status: definition' and no approvals.")
        if forged("", body):
            raise Denied("Only a person confirms an assumption (/confirm); a new task has none confirmed.")
        return
    old_text = read(path)
    old, old_files, old_body = parse(old_text)
    changed = [k for k in LOCKED if old.get(k, "") != new.get(k, "")]
    move = (old.get("status"), new.get("status"))
    if forged(old_body, body):
        raise Denied("Only a person confirms an assumption (/confirm); you cannot tick it.")
    if reviewer:
        if changed not in ([], ["status"]) or fingerprint(old_text) != fingerprint(new_text):
            raise Denied("The reviewer only changes status and history, not the definition.")
        if assumptions(old_body) != assumptions(body):
            raise Denied("The reviewer does not change the assumptions.")
        if not changed:
            return
        if needs_human(old, old_files):
            raise Denied("Sensitive task: only a person can approve or accept it.")
        if move == ("definition", "in_progress"):
            if not (section(body, "Request") and files and criteria(body)):
                raise Denied("Request, files or criteria are missing.")
            missing = readiness(old, files, body)
            if missing:
                raise Denied("Not ready to approve: " + "; ".join(missing))
        elif move == ("verification", "done"):
            if pending_assumptions(body):
                raise Denied(f"{len(pending_assumptions(body))} assumption(s) not confirmed by a person yet.")
        elif move != ("verification", "in_progress"):
            raise Denied(f"The reviewer cannot move from '{move[0]}' to '{move[1]}'.")
        return
    if old.get("status") in ("verification", "done"):
        raise Denied(f"The task is in '{old.get('status')}': only the reviewer or a person moves it.")
    if not changed:
        return
    if changed == ["status"] and move == ("in_progress", "definition"):
        return
    if changed == ["status"] and move == ("in_progress", "verification"):
        if old.get("fingerprint") != fingerprint(new_text):
            raise Denied("The definition changed after approval. Ask for approval again.")
        found = criteria(body)
        if not found or not all(done and proof for done, _, proof in found):
            raise Denied("To move to verification, every criterion is marked [x] with '| evidence: ...'.")
        if section(body, "Clarifications") and not section(body, "Assumptions"):
            raise Denied("To move to verification, add '## Assumptions' (list what you decided without asking, "
                         "or '- none').")
        return
    raise Denied(f"You cannot change {', '.join(changed)}: the reviewer or a person records it.")


def locate(data, project):
    """(path, root, relative path) of the file the tool touches, if it belongs to this project."""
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
        if re.search(r"/(approve|accept|reject|confirm)\b", args.get("prompt", "")):
            raise Denied("You cannot schedule an approval.")
        return
    if tool == "Bash":
        # Best-effort barrier: the terminal cannot be fully policed.
        cmd = args.get("command", "")
        if re.search(r"\bclaude\b.*/(approve|accept|reject|confirm)|method\.py", cmd, re.S) and "test_method" not in cmd:
            raise Denied("You cannot approve or run the hook on your own.")
        writes = r"(>|\bsed\s+-i|\btee\b|\brm\b|\bmv\b|\bcp\b|\bpython3?\b|\bnode\b|\bperl\b)"
        guarded = r"(tasks/T-|\.claude/(hooks|skills|settings|agents))"
        for part in re.split(r"&&|\|\||;|\n", cmd):
            if re.search(guarded, part) and re.search(writes, part) and "test_method" not in part:
                raise Denied("Tasks and the method are not modified from the terminal.")
        return
    found = locate(data, project)
    if not found:
        return
    path, root, rel = found
    reviewer = data.get("agent_type") == REVIEWER
    if rel.startswith(PROTECTED):
        raise Denied(f"'{rel}' is part of the method and only the person changes it.")
    if not TASK_RE.match(rel):
        if reviewer:
            raise Denied("The reviewer does not write code: send the task back with the reason.")
        check_code(root, rel)
        return
    if tool == "Write":
        new_text = args.get("content", "")
    elif tool == "Edit" and os.path.exists(path):
        count = -1 if args.get("replace_all") else 1
        new_text = read(path).replace(args.get("old_string", ""), args.get("new_string", ""), count)
    else:
        raise Denied("Edit tasks with Write or Edit.")
    check_task(path, new_text, reviewer)


def today():
    return datetime.date.today().isoformat()


def add_session(path, session):
    known = items(parse(read(path))[0].get("sessions"))
    if session and session not in known:
        set_fields(path, {"sessions": ", ".join(known + [session])})


def after_tool(data, project):
    """After an edit: sign the reviewer's decisions, record the session and rebuild the board."""
    found = locate(data, project)
    if not found:
        return
    path, root, rel = found
    if TASK_RE.match(rel):
        text = read(path)
        meta, _, _ = parse(text)
        if data.get("agent_type") == REVIEWER:
            who = "agent:" + REVIEWER
            if meta.get("status") == "in_progress" and meta.get("fingerprint") != fingerprint(text):
                set_fields(path, {"approved_by": who, "approved_on": today(), "fingerprint": fingerprint(text)})
            elif meta.get("status") == "done" and not meta.get("accepted_by"):
                set_fields(path, {"accepted_by": who, "accepted_on": today()})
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
    """Tasks from every worktree. When repeated, the most advanced copy wins."""
    rank = [s for s, _ in STATES]
    found = {}
    for root in worktrees(cwd):
        for path in tasks(root):
            try:
                meta, _, body = parse(read(path))
            except Denied:
                continue
            name = os.path.basename(path)[:-3]
            state = meta.get("status") if meta.get("status") in rank else "definition"
            if name not in found or rank.index(state) > rank.index(found[name][0]):
                found[name] = (state, path, meta, body)
    return found


def card(name, link, meta, body):
    title = re.search(r"^# (.+)$", body, re.M)
    next_step = " ".join(section(body, "Next step").split())
    parts = [f"[{name}]({link})" if link else name, title[1] if title else ""]
    for label, value in (("phase", meta.get("phase")), ("depends on", meta.get("depends_on")),
                         ("approved by", meta.get("approved_by")), ("next", next_step)):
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
    out = ["# Kanban", "", "Generated by the hook from the task files. Do not edit."]
    for state, title in STATES:
        cards = [card(n, os.path.relpath(p, os.path.realpath(folder)), m, b)
                 for n, (s, p, m, b) in sorted(found.items()) if s == state]
        out += ["", f"## {title} ({len(cards)})", *cards]
    with open(os.path.join(folder, "KANBAN.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(out) + "\n")


def session_summary(cwd):
    write_board(cwd)
    open_tasks = [card(n, "", m, b) + f" · status: {s} · file: {p}"
                  for n, (s, p, m, b) in sorted(board(cwd).items()) if s != "done"]
    if open_tasks:
        print("[method] Open tasks (read the task file and check nothing is broken before continuing):")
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
    """Records the person's decision. Returns the message for the agent."""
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
        return f"Not recorded: there are {len(matches)} tasks '{task_id}'. Run it from its worktree."
    path = matches[0]
    text = read(path)
    meta, files, body = parse(text)
    state = meta.get("status")
    who = git(cwd, "config", "user.name") or "unknown"
    if command == "approve":
        if state not in ("definition", "in_progress"):
            return f"Not recorded: the task is in '{state}'."
        if not (section(body, "Request") and files and criteria(body)):
            return "Not recorded: request, files or criteria are missing."
        missing = readiness(meta, files, body)
        if missing:
            return ("Not recorded: the definition is not ready. Missing: " + "; ".join(missing) +
                    ". Ask the person, record the answers and ask for /approve again.")
        set_fields(path, {"status": "in_progress", "approved_by": who,
                          "approved_on": today(), "fingerprint": fingerprint(text)})
        return f"{task_id} approved by {who}. You can now work on its files."
    if command == "confirm":
        waiting = pending_assumptions(body)
        if not waiting:
            return "Not recorded: there are no pending assumptions."
        stamp = f" | confirmed: {who} {today()}"
        block = re.search(r"^## Assumptions[^\n]*\n(.*?)(?=^## |\Z)", text, re.S | re.M)
        ticked = re.sub(r"^- \[ \] (.+)$", lambda m: f"- [x] {m.group(1)}{stamp}", block.group(1), flags=re.M)
        with open(path, "w", encoding="utf-8") as f:
            f.write(text[:block.start(1)] + ticked + text[block.end(1):])
        return f"{task_id}: {len(waiting)} assumption(s) confirmed by {who}."
    if state != "verification" and not (command == "reject" and state == "done"):
        return f"Not recorded: the task is in '{state}', not in verification."
    if command == "accept":
        waiting = pending_assumptions(body)
        if waiting:
            return (f"Not recorded: {len(waiting)} assumption(s) not confirmed yet (see the task). "
                    "Run /confirm to confirm them all, or /reject with the reason.")
        set_fields(path, {"status": "done", "accepted_by": who, "accepted_on": today()})
        return f"{task_id} accepted by {who}."
    if not reason:
        return "Not recorded: give the reason for rejecting."
    set_fields(path, {"status": "in_progress", "accepted_by": "", "accepted_on": ""})
    with open(path, "a", encoding="utf-8") as f:
        f.write(f"\n- {today()}, {who} rejected: {reason}\n")
    return f"{task_id} goes back to in_progress. Reason: {reason}"


def main():
    data = json.load(sys.stdin)
    project = os.environ.get("CLAUDE_PROJECT_DIR") or data.get("cwd") or os.getcwd()
    cwd = data.get("cwd", project)
    event = data.get("hook_event_name")
    if event == "UserPromptSubmit":
        m = re.match(r"^\s*/(approve|accept|reject|confirm)\s+(T-[\w-]+)\s*(.*)$", data.get("prompt", ""), re.S)
        if m:
            print("[method] " + decide(m[1], m[2], " ".join(m[3].split()), cwd))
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
        print(f"[method] {e}", file=sys.stderr)
        sys.exit(2)
    except Exception as e:  # on failure, block
        print(f"[method] Hook error: {e!r}", file=sys.stderr)
        sys.exit(2)
