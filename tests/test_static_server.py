import tempfile
import unittest
from pathlib import Path
from urllib.request import urlopen

from desktop.static_server import LocalFrontendServer


class LocalFrontendServerTests(unittest.TestCase):
    def test_serves_existing_frontend_build_from_loopback(self):
        with tempfile.TemporaryDirectory() as temporary_directory:
            frontend = Path(temporary_directory)
            (frontend / "index.html").write_text("<title>RIXA AL</title>", encoding="utf-8")
            server = LocalFrontendServer(frontend)
            try:
                url = server.start()
                with urlopen(url, timeout=3) as response:
                    body = response.read().decode("utf-8")
                    self.assertEqual(response.status, 200)
                    self.assertIn("RIXA AL", body)
                    self.assertIn("127.0.0.1", response.url)
            finally:
                server.stop()

    def test_requires_a_built_frontend(self):
        with tempfile.TemporaryDirectory() as temporary_directory:
            with self.assertRaises(FileNotFoundError):
                LocalFrontendServer(temporary_directory)


if __name__ == "__main__":
    unittest.main()
