from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread


class _QuietStaticHandler(SimpleHTTPRequestHandler):
    def log_message(self, format_string, *args):
        return


class LocalFrontendServer:
    def __init__(self, frontend_directory, port=0):
        self._directory = Path(frontend_directory).resolve()
        if not (self._directory / "index.html").is_file():
            raise FileNotFoundError(f"Frontend build not found in {self._directory}")

        handler = partial(_QuietStaticHandler, directory=str(self._directory))
        self._server = ThreadingHTTPServer(("127.0.0.1", port), handler)
        self._server.daemon_threads = True
        self._thread = None

    def start(self):
        if self._thread is not None:
            raise RuntimeError("The local frontend server is already running.")
        self._thread = Thread(target=self._server.serve_forever, daemon=True)
        self._thread.start()
        port = self._server.server_address[1]
        return f"http://127.0.0.1:{port}/"

    def stop(self):
        if self._thread is None:
            return
        self._server.shutdown()
        self._thread.join()
        self._server.server_close()
        self._thread = None
