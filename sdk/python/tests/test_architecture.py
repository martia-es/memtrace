"""Hexagonal dependency rule: the core knows neither technologies nor adapters.

Layers (inside → outside): `domain` ← `ports` ← `application` ← `adapters`. The composition root
(`dependency_container.py`) and the folders of the functions the user calls (`adapters/inbound/prompts/`,
`mem/`, ..., which pick the default adapter for the user) are the only places that choose concrete adapters.
"""

import ast
from pathlib import Path

import memtrace

ROOT = Path(memtrace.__file__).parent
TECHNOLOGIES = ("opentelemetry", "langchain_core")
INNER = ("memtrace.ports", "memtrace.application", "memtrace.adapters", "memtrace.dependency_container")
FORBIDDEN = {
    "domain": (*TECHNOLOGIES, *INNER),
    "ports": (
        *TECHNOLOGIES,
        "memtrace.application",
        "memtrace.adapters",
        "memtrace.dependency_container",
    ),
    "application": (*TECHNOLOGIES, "memtrace.adapters", "memtrace.dependency_container"),
    "adapters/inbound": ("opentelemetry", "memtrace.adapters.outbound", "memtrace.dependency_container"),
    "adapters/outbound": ("memtrace.adapters.inbound", "memtrace.dependency_container"),
}
LAYERS = {"domain", "ports", "application", "adapters"}
ROOT_MODULES = {"__init__.py", "_version.py", "dependency_container.py", "py.typed"}
INBOUND = Path("adapters/inbound")
TOPICS = tuple(INBOUND / t for t in ("evaluation", "feedback", "lessons", "mem", "pii", "prompts", "redteam", "security"))


def _imports(path):
    for node in ast.walk(ast.parse(path.read_text())):
        if isinstance(node, ast.Import):
            yield from (a.name for a in node.names)
        elif isinstance(node, ast.ImportFrom) and node.module:
            yield node.module


def test_layers_respect_dependency_rule():
    violations = []
    for layer, banned in FORBIDDEN.items():
        for file in (ROOT / layer).rglob("*.py"):
            if set(TOPICS) & set(file.relative_to(ROOT).parents):
                continue  # the topic folders may import the container and outbound adapters
            for mod in _imports(file):
                # inbound adapters may import the framework they adapt, including its OTel instrumentor
                if layer == "adapters/inbound" and (
                    mod == "langchain_core" or mod.startswith("opentelemetry.instrumentation")
                ):
                    continue
                if mod.startswith(banned):
                    violations.append(f"{file.relative_to(ROOT)} imports {mod}")
    assert not violations, "\n".join(violations)


CALLABLE_PROTOCOLS = {"TaskFunction", "Evaluator"}  # users write these as plain functions: they cannot inherit


def _classes(folder):
    for file in (ROOT / folder).rglob("*.py"):
        for node in ast.walk(ast.parse(file.read_text())):
            if isinstance(node, ast.ClassDef):
                yield file, node


def _base_names(node):
    return {getattr(b, "id", getattr(b, "attr", "")) for b in node.bases}


def _methods(node):
    return {n.name for n in node.body if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef))}


def _abstract_methods(node):
    return {
        n.name
        for n in node.body
        if isinstance(n, ast.FunctionDef)
        and any(getattr(d, "id", getattr(d, "attr", "")) == "abstractmethod" for d in n.decorator_list)
    }


def test_ports_are_abstract_base_classes():
    """A port is an ABC (or a plain value / exception); only the callables users write as functions are Protocols."""
    offenders = []
    for file, node in _classes("ports"):
        bases = _base_names(node)
        decorators = {getattr(d, "id", getattr(getattr(d, "func", None), "id", "")) for d in node.decorator_list}
        if "Protocol" in bases:
            if node.name not in CALLABLE_PROTOCOLS:
                offenders.append(f"{file.relative_to(ROOT)}: {node.name} is a Protocol, make it an ABC")
        elif not (bases & {"ABC", "Exception", "str"} or "dataclass" in decorators):
            offenders.append(f"{file.relative_to(ROOT)}: {node.name} is not a contract")
    assert not offenders, "\n".join(offenders)


def test_adapters_name_the_port_they_implement():
    """A class that defines every abstract method of a port must inherit that port explicitly."""
    ports = {node.name: _abstract_methods(node) for _, node in _classes("ports") if _abstract_methods(node)}
    ports["SpanNormalizer"] = {"normalize"}
    offenders = []
    for folder in ("adapters", "application"):
        for file, node in _classes(folder):
            if node.name in ports or "ABC" in _base_names(node):
                continue
            for port, required in ports.items():
                if len(required) >= 2 and required <= _methods(node) and port not in _base_names(node):
                    offenders.append(f"{file.relative_to(ROOT)}: {node.name} implements {port} without inheriting it")
    assert not offenders, "\n".join(offenders)


def test_package_root_has_only_the_four_layers_and_the_container():
    loose = sorted(p.name for p in ROOT.iterdir() if p.is_file() and p.name not in ROOT_MODULES and p.suffix == ".py")
    folders = sorted(p.name for p in ROOT.iterdir() if p.is_dir() and p.name not in LAYERS and p.name != "__pycache__")
    assert not loose and not folders, f"move these into a layer: {loose + folders}"


def test_only_the_container_and_adapters_choose_adapters():
    """Outside `adapters/` and the composition root, nothing imports a concrete adapter."""
    offenders = []
    for file in ROOT.rglob("*.py"):
        if file.relative_to(ROOT).parts[0] in ("adapters", "dependency_container.py", "__init__.py"):
            continue
        offenders += [
            f"{file.relative_to(ROOT)} imports {m}" for m in _imports(file) if m.startswith("memtrace.adapters")
        ]
    assert not offenders, "\n".join(offenders)


def test_inbound_init_files_only_re_export():
    offenders = [
        f"{file.relative_to(ROOT)} defines {node.name}"
        for file in (ROOT / INBOUND).rglob("__init__.py")
        for node in ast.parse(file.read_text()).body
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef))
    ]
    assert not offenders, "\n".join(offenders)


def test_layer_roots_have_no_loose_modules():
    allowed = {"application": {"__init__.py", "settings.py"}}
    loose = [
        str(f.relative_to(ROOT))
        for layer in ("application", "adapters/inbound", "adapters/outbound")
        for f in (ROOT / layer).glob("*.py")
        if f.name not in allowed.get(layer, {"__init__.py"})
    ]
    assert not loose, f"move these into a folder: {loose}"


def test_no_module_imports_a_private_name_from_another():
    offenders = [
        f"{file.relative_to(ROOT)} imports {alias.name}"
        for file in ROOT.rglob("*.py")
        for node in ast.walk(ast.parse(file.read_text()))
        if isinstance(node, ast.ImportFrom) and (node.module or "").startswith("memtrace")
        for alias in node.names
        if alias.name.startswith("_") and not alias.name.startswith("__")
    ]
    assert not offenders, "\n".join(offenders)


def test_topic_folders_do_not_speak_http_themselves():
    offenders = [
        f"{file.relative_to(ROOT)} imports {mod}"
        for topic in TOPICS
        for file in (ROOT / topic).rglob("*.py")
        for mod in _imports(file)
        if mod == "httpx" or mod.endswith(".http.client")
    ]
    assert not offenders, "\n".join(offenders)
