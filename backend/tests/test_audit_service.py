import unittest

from app.services.audit_service import _derive_event_category


class AuditServiceClassificationTest(unittest.TestCase):
    def test_classifies_configuration_from_event_type(self):
        self.assertEqual(
            _derive_event_category(
                event_type="project.updated",
                event_data={},
            ),
            "configuration",
        )

    def test_classifies_configuration_from_nested_event_data_keys(self):
        self.assertEqual(
            _derive_event_category(
                event_type="project.activity",
                event_data={
                    "fields_audited": {
                        "changed_fields": ["title"],
                    },
                },
            ),
            "configuration",
        )

    def test_classifies_execution_from_event_type(self):
        self.assertEqual(
            _derive_event_category(
                event_type="execution.completed",
                event_data={},
            ),
            "execution",
        )

    def test_classifies_execution_from_nested_event_data_keys(self):
        self.assertEqual(
            _derive_event_category(
                event_type="workflow.event",
                event_data={
                    "payload": {
                        "result": {
                            "status": "completed",
                        },
                    },
                },
            ),
            "execution",
        )


if __name__ == "__main__":
    unittest.main()