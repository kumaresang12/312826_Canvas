import unittest

import app.helpers.streaming_event_handlers as streaming_event_handlers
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


if __name__ == "__main__":
    unittest.main()
