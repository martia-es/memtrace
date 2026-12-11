"""Hexagonal dependency rule: the core knows neither technologies nor adapters.

Layers (inside → outside): `domain` ← `ports` ← `application` ← `adapters`. The composition root
(`dependency_container.py`) and the public packages (`prompts`, `mem`, ...) are the only places that
choose concrete adapters.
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
            for mod in _imports(file):
                # inbound adapters may import the framework they adapt, including its OTel instrumentor
                if layer == "adapters/inbound" and (
                    mod == "langchain_core" or mod.startswith("opentelemetry.instrumentation")
                ):
                    continue
                if mod.startswith(banned):
                    violations.append(f"{file.relative_to(ROOT)} imports {mod}")
    assert not violations, "\n".join(violations)


def test_ports_hold_contracts_only():
    """A port package declares protocols and plain values; the implementations live in adapters or application."""
    concrete = []
    for file in (ROOT / "ports").rglob("*.py"):
        for node in ast.walk(ast.parse(file.read_text())):
            if isinstance(node, ast.ClassDef) and not _is_contract(node):
                concrete.append(f"{file.relative_to(ROOT)}: {node.name}")
    assert not concrete, "\n".join(concrete)


def _is_contract(node: ast.ClassDef) -> bool:
    bases = {getattr(b, "id", getattr(b, "attr", "")) for b in node.bases}
    decorators = {getattr(d, "id", getattr(getattr(d, "func", None), "id", "")) for d in node.decorator_list}
    return bool(bases & {"Protocol", "Exception", "str"}) or "dataclass" in decorators


def test_package_root_has_no_loose_modules():
    loose = sorted(p.name for p in ROOT.iterdir() if p.is_file() and p.name not in ROOT_MODULES and p.suffix == ".py")
    assert not loose, f"move these into a layer or a public package: {loose}"


def test_only_the_composition_root_and_public_packages_choose_adapters():
    """Outside `adapters/` and the public packages, nothing imports a concrete adapter."""
    public = {p.name for p in ROOT.iterdir() if p.is_dir() and p.name not in LAYERS and not p.name.startswith("_")}
    offenders = []
    for file in ROOT.rglob("*.py"):
        top = file.relative_to(ROOT).parts[0]
        if top in public or top in ("adapters", "dependency_container.py", "__init__.py"):
            continue
        offenders += [
            f"{file.relative_to(ROOT)} imports {m}" for m in _imports(file) if m.startswith("memtrace.adapters")
        ]
    assert not offenders, "\n".join(offenders)
