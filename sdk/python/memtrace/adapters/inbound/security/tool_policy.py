"""`ToolPolicy` bound to the active tracer."""

from memtrace.application.security.policy import ToolPolicy as _ToolPolicy
from memtrace.dependency_container import active_service


class ToolPolicy(_ToolPolicy):
    """Declares which tools an agent may call and with which arguments (see `PolicyRules`); records to the active tracer."""

    def _service(self):
        return active_service()
