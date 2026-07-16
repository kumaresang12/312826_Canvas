import unittest
import ast
from pathlib import Path


def _load_inlined_function(function_name: str):
    service_path = (
        Path(__file__).resolve().parents[1]
        / "src"
        / "app"
        / "services"
        / "journey_service.py"
    )
    source = service_path.read_text(encoding="utf-8")
    module_ast = ast.parse(source)

    for node in module_ast.body:
        if isinstance(node, ast.FunctionDef) and node.name == function_name:
            fn_module = ast.Module(body=[node], type_ignores=[])
            compiled = compile(fn_module, filename=str(service_path), mode="exec")
            namespace: dict[str, object] = {}
            exec(compiled, namespace)
            return namespace[function_name]

    raise AssertionError(f"Function '{function_name}' not found in journey_service.py")


resolve_request_removal_status = _load_inlined_function(
    "resolve_request_removal_status",
)


class JourneyRemovalRulesTest(unittest.TestCase):
    def test_private_published_transitions_directly_to_disabled(self):
        result = resolve_request_removal_status(
            current_status="published",
            visibility="private",
        )

        self.assertEqual(result, "disabled")

    def test_public_published_transitions_to_pending_removal(self):
        result = resolve_request_removal_status(
            current_status="published",
            visibility="public",
        )

        self.assertEqual(result, "pending_removal")

    def test_disabled_is_idempotent(self):
        result = resolve_request_removal_status(
            current_status="disabled",
            visibility="private",
        )

        self.assertEqual(result, "disabled")

    def test_invalid_status_raises_value_error(self):
        with self.assertRaises(ValueError):
            resolve_request_removal_status(
                current_status="rejected",
                visibility="private",
            )
