import unittest

from app.helpers.streaming_event_handlers import _inject_icons_into_ask_mode_markdown


class AskModeIconMarkdownTest(unittest.TestCase):
    def test_injects_icons_into_matching_h2_sections(self):
        source = """# Retail Analytics Platform

## Overview
Some overview text.

## Related Platforms/Assets
- Item A
"""

        rendered = _inject_icons_into_ask_mode_markdown(source)

        self.assertIn("<img src=\"/riai/canvas-backend/assets/", rendered)
        self.assertIn("interface/SVG/info.svg", rendered)
        self.assertIn("interface/SVG/layers.svg", rendered)

    def test_does_not_duplicate_existing_icon_heading(self):
        source = """## <img src=\"/existing.svg\" alt=\"\" /> Overview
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


if __name__ == "__main__":
    unittest.main()
