import tempfile
import unittest
from pathlib import Path

import calibration_store


class ListCalibrationsTest(unittest.TestCase):
    def test_unreadable_calibration_is_skipped_with_a_single_warning(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "cal-broken").mkdir()
            (root / "cal-broken" / "sitting_1.json").write_text("{}")

            with self.assertLogs("calibration_store", level="WARNING") as logs:
                items = calibration_store.list_calibrations(root)

            self.assertEqual(items, [])
            self.assertEqual(len(logs.records), 1)
            self.assertEqual(logs.records[0].levelname, "WARNING")
            self.assertIn("cal-broken", logs.output[0])
            self.assertIsNone(logs.records[0].exc_info)
