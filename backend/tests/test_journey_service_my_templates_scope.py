import unittest
import ast
from pathlib import Path
from unittest.mock import MagicMock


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


apply_my_templates_scope = _load_inlined_function("apply_my_templates_scope")


class JourneyServiceMyTemplatesScopeTest(unittest.TestCase):
    def test_creator_scope_includes_private_disabled_templates(self):
        query = MagicMock()
        query.where.return_value = query

        result = apply_my_templates_scope(
            query,
            "creator-1",
            "creator-filter",
            "visibility-filter",
            "status-filter",
        )

        self.assertIs(result, query)
        self.assertEqual(query.where.call_count, 1)

    def test_non_creator_scope_still_limits_to_public_published_templates(self):
        query = MagicMock()
        query.where.return_value = query

        result = apply_my_templates_scope(
            query,
            None,
            "creator-filter",
            "visibility-filter",
            "status-filter",
        )

        self.assertIs(result, query)
        self.assertEqual(query.where.call_count, 2)
