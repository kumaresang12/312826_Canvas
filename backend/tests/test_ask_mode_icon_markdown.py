import unittest

import app.helpers.streaming_event_handlers as streaming_event_handlers
from app.helpers.streaming_event_handlers import _inject_icons_into_ask_mode_markdown
from app.helpers.streaming_event_handlers import _build_ask_mode_links_markdown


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

        self.assertEqual(block, "")


if __name__ == "__main__":
    unittest.main()
