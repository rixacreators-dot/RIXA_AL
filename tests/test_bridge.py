import unittest

from desktop.bridge import RixaHostBridge


class RixaHostBridgeTests(unittest.TestCase):
    def test_reports_the_preserved_product_name_and_shell(self):
        info = RixaHostBridge().getAppInfo()

        self.assertEqual(info["name"], "RIXA AL")
        self.assertTrue(info["isDesktop"])
        self.assertEqual(info["shell"], "pyside6")


if __name__ == "__main__":
    unittest.main()
