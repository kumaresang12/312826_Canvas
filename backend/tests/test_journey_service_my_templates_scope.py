import unittest
import ast
from pathlib import Path
from unittest.mock import MagicMock, call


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
    @staticmethod
    def _build_query() -> MagicMock:
        query = MagicMock()
        query.where.return_value = query
        return query

    def test_journey_my_templates_scope_filters_creator_private_and_status(self):
        query = self._build_query()

        result = apply_my_templates_scope(
            query,
            "journey",
            "creator-1",
            "all-filter",
            "creator-filter",
            "visibility-filter",
            "status-filter",
            "private-filter",
            "journey-status-filter",
        )

        self.assertIs(result, query)
        self.assertEqual(query.where.call_count, 3)
        self.assertEqual(
            query.where.call_args_list,
            [
                call("creator-filter"),
                call("private-filter"),
                call("journey-status-filter"),
            ],
        )

    def test_journey_template_library_scope_filters_public_published(self):
        query = self._build_query()

        result = apply_my_templates_scope(
            query,
            "journey",
            None,
            "all-filter",
            "creator-filter",
            "visibility-filter",
            "status-filter",
            "private-filter",
            "journey-status-filter",
        )

        self.assertIs(result, query)
        self.assertEqual(query.where.call_count, 2)
        self.assertEqual(
            query.where.call_args_list,
            [call("visibility-filter"), call("status-filter")],
        )

    def test_prompt_template_library_scope_has_no_visibility_status_filters(self):
        query = self._build_query()

        result = apply_my_templates_scope(
            query,
            "prompt",
            None,
            "all-filter",
            "creator-filter",
            "visibility-filter",
            "status-filter",
            "private-filter",
            "journey-status-filter",
        )

        self.assertIs(result, query)
        self.assertEqual(query.where.call_count, 0)

    def test_prompt_my_templates_scope_filters_by_creator_only(self):
        query = self._build_query()

        result = apply_my_templates_scope(
            query,
            "prompt",
            "creator-1",
            "all-filter",
            "creator-filter",
            "visibility-filter",
            "status-filter",
            "private-filter",
            "journey-status-filter",
        )

        self.assertIs(result, query)
        self.assertEqual(query.where.call_count, 1)
        query.where.assert_called_once_with("creator-filter")

    def test_no_template_type_template_library_scope_has_no_additional_filters(self):
        query = self._build_query()

        result = apply_my_templates_scope(
            query,
            None,
            None,
            "all-filter",
            "creator-filter",
            "visibility-filter",
            "status-filter",
            "private-filter",
            "journey-status-filter",
        )

        self.assertIs(result, query)
        query.where.assert_called_once_with("all-filter")

    def test_no_template_type_my_templates_scope_filters_by_creator_only(self):
        query = self._build_query()

        result = apply_my_templates_scope(
            query,
            None,
            "creator-1",
            "all-filter",
            "creator-filter",
            "visibility-filter",
            "status-filter",
            "private-filter",
            "journey-status-filter",
        )

        self.assertIs(result, query)
        query.where.assert_called_once_with("creator-filter")

    def test_unknown_template_type_template_library_scope_has_no_visibility_status_filters(self):
        query = self._build_query()

        result = apply_my_templates_scope(
            query,
            "itsm",
            None,
            "all-filter",
            "creator-filter",
            "visibility-filter",
            "status-filter",
            "private-filter",
            "journey-status-filter",
        )

        self.assertIs(result, query)
        self.assertEqual(query.where.call_count, 0)

    def test_unknown_template_type_my_templates_scope_filters_by_creator_only(self):
        query = self._build_query()

        result = apply_my_templates_scope(
            query,
            "itsm",
            "creator-1",
            "all-filter",
            "creator-filter",
            "visibility-filter",
            "status-filter",
            "private-filter",
            "journey-status-filter",
        )

        self.assertIs(result, query)
        query.where.assert_called_once_with("creator-filter")

    def test_journey_my_templates_with_empty_creator_id_still_uses_creator_branch(self):
        query = self._build_query()

        result = apply_my_templates_scope(
            query,
            "journey",
            "",
            "all-filter",
            "creator-filter",
            "visibility-filter",
            "status-filter",
            "private-filter",
            "journey-status-filter",
        )

        self.assertIs(result, query)
        self.assertEqual(
            query.where.call_args_list,
            [
                call("creator-filter"),
                call("private-filter"),
                call("journey-status-filter"),
            ],
        )
