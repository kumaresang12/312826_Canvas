import unittest

import app.helpers.streaming_event_handlers as streaming_event_handlers
from app.helpers.streaming_event_handlers import _inject_icons_into_ask_mode_markdown
from app.helpers.streaming_event_handlers import _build_ask_mode_links_markdown
from app.helpers.streaming_event_handlers import (
    _query_relevance_score,
    _rank_ask_mode_links,
)


class AskModeIconMarkdownTest(unittest.TestCase):
    def test_injects_icons_into_matching_h2_sections(self):
        source = """# Retail Analytics Platform

## Overview
Some overview text.

## Related Platforms/Assets
- Item A
"""

        rendered = _inject_icons_into_ask_mode_markdown(source)

        self.assertIn("<img src=\"/assets/", rendered)
        self.assertNotIn("/riai/canvas-backend/assets/", rendered)
        self.assertIn("interface/SVG/info.svg", rendered)
        self.assertIn("interface/SVG/layers.svg", rendered)

    def test_honors_configured_icon_base_path(self):
        source = """## Overview
Text
"""

        original_base_path = streaming_event_handlers._ASK_MODE_ICON_BASE_PATH
        try:
            streaming_event_handlers._ASK_MODE_ICON_BASE_PATH = "/riai/canvas-assets"
            rendered = _inject_icons_into_ask_mode_markdown(source)
        finally:
            streaming_event_handlers._ASK_MODE_ICON_BASE_PATH = original_base_path

        self.assertIn("<img src=\"/riai/canvas-assets/", rendered)

    def test_does_not_duplicate_existing_icon_heading(self):
        source = """## <img src=\"/existing.svg\" alt=\"\" /> Overview
Body
"""

        rendered = _inject_icons_into_ask_mode_markdown(source)

        self.assertEqual(rendered, source)

    def test_does_not_duplicate_existing_inline_svg_heading(self):
        source = """## <svg width=\"16\" height=\"16\"></svg> Overview
Body
"""

        rendered = _inject_icons_into_ask_mode_markdown(source)

        self.assertEqual(rendered, source)

    def test_ignores_non_h2_headings(self):
        source = """# Overview
### Related Platforms/Assets
"""

        rendered = _inject_icons_into_ask_mode_markdown(source)

        self.assertEqual(rendered, source)

    def test_builds_links_block_from_ih_text(self):
        ih_text = """Useful docs:
- React docs: https://react.dev/
- [React Router](https://reactrouter.com/)
"""

        block = _build_ask_mode_links_markdown(ih_text)

        self.assertIn("[react.dev](https://react.dev/)", block)
        self.assertIn("[React Router](https://reactrouter.com/)", block)
        self.assertEqual(block.splitlines()[0], "[react.dev](https://react.dev/)")
        self.assertEqual(block.splitlines()[1], "- [React Router](https://reactrouter.com/)")

    def test_preserves_true_occurrence_order_across_link_styles(self):
        ih_text = """Plain first: https://example.com/plain
Then markdown: [Example Docs](https://example.com/docs)
"""

        block = _build_ask_mode_links_markdown(ih_text)

        self.assertEqual(
            block.splitlines(),
            [
                "[example.com](https://example.com/plain)",
                "- [Example Docs](https://example.com/docs)",
            ],
        )

    def test_builds_links_block_from_bracket_heavy_input(self):
        ih_text = """[\\](http://example.com)
[!](http://example.org)
[!](http://example.org)
"""

        block = _build_ask_mode_links_markdown(ih_text)

        self.assertIn("[example.com](http://example.com)", block)
        self.assertIn("[example.org](http://example.org)", block)
        self.assertEqual(block.count("http://example.org"), 1)

    def test_builds_links_block_from_context_and_dedupes(self):
        ask_mode_context_data = {
            "data": {
                "entities": [
                    {
                        "components": [
                            {"type": "link", "label": "View in Console", "url": "https://example.com/console"},
                            {"type": "link", "label": "View in Console", "url": "https://example.com/console"},
                        ]
                    }
                ]
            }
        }

        block = _build_ask_mode_links_markdown(
            "Reference: https://example.com/console",
            ask_mode_context_data=ask_mode_context_data,
            exclude_text="https://example.com/console",
        )

        self.assertEqual(block, "[View in Console](https://example.com/console)")

        def test_ranks_deep_link_above_additional_docs(self):
            """deep_link type must score higher than additional_docs for the same confidence."""
            candidates = [
                {
                    "label": "Extra Docs",
                    "url": "https://example.com/docs",
                    "link_type": "additional_docs",
                    "entity_confidence": 90.0,
                    "entity_name": "My Product",
                },
                {
                    "label": "Deep Link",
                    "url": "https://example.com/deeplink",
                    "link_type": "deep_link",
                    "entity_confidence": 50.0,
                    "entity_name": "My Product",
                },
            ]
            ranked = _rank_ask_mode_links(candidates, ih_content="", user_question="")
            # deep_link (+3) + 50% confidence (+1) = 4  beats  additional_docs (+0) + 90% confidence (+1.8) = 1.8
            self.assertEqual(ranked[0][1], "https://example.com/deeplink")
            self.assertEqual(ranked[1][1], "https://example.com/docs")

        def test_ih_citation_bonus_promotes_link(self):
            """A URL that appears in the IH text must get the +3 citation bonus."""
            ih_content = "See https://example.com/cited for details."
            candidates = [
                {
                    "label": "Not Cited",
                    "url": "https://example.com/other",
                    "link_type": "deep_link",
                    "entity_confidence": 100.0,
                    "entity_name": "",
                },
                {
                    "label": "Cited Link",
                    "url": "https://example.com/cited",
                    "link_type": "additional_docs",
                    "entity_confidence": 0.0,
                    "entity_name": "",
                },
            ]
            ranked = _rank_ask_mode_links(candidates, ih_content=ih_content, user_question="")
            # "Not Cited": deep_link(3) + confidence(2) = 5
            # "Cited":     ih_bonus(3) + additional_docs(0) = 3
            # Not Cited wins
            self.assertEqual(ranked[0][1], "https://example.com/other")
            # But if confidence is 0 for Not Cited:
            candidates[0]["entity_confidence"] = 0.0
            ranked2 = _rank_ask_mode_links(candidates, ih_content=ih_content, user_question="")
            # "Not Cited": deep_link(3) + confidence(0) = 3
            # "Cited":     ih_bonus(3) + additional_docs(0) = 3  => tie => insertion order (Not Cited first)
            self.assertEqual(ranked2[0][1], "https://example.com/other")

        def test_max_three_links_returned(self):
            """_build_ask_mode_links_markdown must return at most 3 links by default."""
            ih_text = (
                "https://a.com/1 "
                "https://b.com/2 "
                "https://c.com/3 "
                "https://d.com/4 "
                "https://e.com/5"
            )
            block = _build_ask_mode_links_markdown(ih_text)
            urls_found = [line for line in block.splitlines() if "http" in line]
            self.assertLessEqual(len(urls_found), 3)

        def test_query_relevance_boosts_matching_label(self):
            """A link whose label overlaps the user question scores above a generic one."""
            candidates = [
                {
                    "label": "Retail Analytics Dashboard",
                    "url": "https://example.com/retail",
                    "link_type": "direct",
                    "entity_confidence": 50.0,
                    "entity_name": "Retail Analytics",
                },
                {
                    "label": "Unrelated Platform",
                    "url": "https://example.com/other",
                    "link_type": "direct",
                    "entity_confidence": 50.0,
                    "entity_name": "Other Platform",
                },
            ]
            ranked = _rank_ask_mode_links(
                candidates, ih_content="", user_question="retail analytics dashboard"
            )
            self.assertEqual(ranked[0][1], "https://example.com/retail")

        def test_query_relevance_score_empty_question(self):
            self.assertEqual(_query_relevance_score("", "Some Label", "Entity"), 0.0)

        def test_query_relevance_score_full_overlap(self):
            score = _query_relevance_score("retail analytics", "Retail Analytics", "Platform")
            self.assertAlmostEqual(score, 2.0)

        def test_user_question_passed_into_build(self):
            """_build_ask_mode_links_markdown should accept user_question without error."""
            ih_text = "Check https://example.com/product for the retail analytics platform."
            block = _build_ask_mode_links_markdown(
                ih_text, user_question="retail analytics platform"
            )
            self.assertIn("example.com", block)

    def test_ih_citation_exact_match_not_substring(self):
        """IH citation bonus must use exact URL matching, not substring matching.
        
        Ensure https://a.com/1 does NOT match https://a.com/12 in the IH text.
        """
        ih_content = "See https://a.com/12 for details."
        candidates = [
            {
                "label": "Exact Match",
                "url": "https://a.com/12",
                "link_type": "direct",
                "entity_confidence": 0.0,
                "entity_name": "",
            },
            {
                "label": "Substring (should not match)",
                "url": "https://a.com/1",
                "link_type": "direct",
                "entity_confidence": 0.0,
                "entity_name": "",
            },
        ]
        ranked = _rank_ask_mode_links(candidates, ih_content=ih_content, user_question="")
        # Exact match gets +3 bonus: 3 + 1 + 0 + 0 = 4
        # Substring gets no bonus: 0 + 1 + 0 + 0 = 1
        self.assertEqual(ranked[0][1], "https://a.com/12")
        self.assertEqual(ranked[1][1], "https://a.com/1")


if __name__ == "__main__":
    unittest.main()
