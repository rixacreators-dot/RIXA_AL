import argparse
import sys
from pathlib import Path

from PySide6.QtCore import QTimer, QUrl
from PySide6.QtGui import QIcon
from PySide6.QtWebChannel import QWebChannel
from PySide6.QtWebEngineCore import QWebEngineScript
from PySide6.QtWebEngineWidgets import QWebEngineView
from PySide6.QtWidgets import QApplication, QMainWindow, QMessageBox

from desktop.bridge import RixaHostBridge
from desktop.static_server import LocalFrontendServer

PROJECT_ROOT = Path(__file__).resolve().parent.parent
FRONTEND_DIRECTORY = PROJECT_ROOT / "dist"
FRONTEND_PORT = 43127
BRIDGE_BOOTSTRAP = r"""
(() => {
  if (!window.qt || !qt.webChannelTransport) return;
  const script = document.createElement('script');
  script.src = 'qrc:///qtwebchannel/qwebchannel.js';
  script.onload = () => {
    new QWebChannel(qt.webChannelTransport, (channel) => {
      channel.objects.rixaHost.getAppInfo((info) => {
        window.rixaHostInfo = info;
        window.dispatchEvent(new Event('rixa-host-ready'));
      });
    });
  };
  script.onerror = () => {
    window.rixaHostInfo = {
      name: 'RIXA AL',
      platform: 'win32',
      isDesktop: true,
      shell: 'pyside6'
    };
    window.dispatchEvent(new Event('rixa-host-ready'));
    console.error('Could not load the Qt WebChannel client.');
  };
  document.head.appendChild(script);
})();
"""
DISABLE_UNSUPPORTED_WEB_SPEECH = r"""
Object.defineProperty(window, 'SpeechRecognition', { configurable: true, value: undefined });
Object.defineProperty(window, 'webkitSpeechRecognition', { configurable: true, value: undefined });
"""


class RixaWindow(QMainWindow):
    def __init__(self, frontend_url):
        super().__init__()
        self.setWindowTitle("RIXA AL")
        self.setMinimumSize(980, 680)
        self.resize(1280, 800)

        icon_path = PROJECT_ROOT / "public" / "favicon.svg"
        if icon_path.is_file():
            self.setWindowIcon(QIcon(str(icon_path)))

        self.web_view = QWebEngineView(self)
        self.setCentralWidget(self.web_view)
        speech_guard = QWebEngineScript()
        speech_guard.setName("rixa-disable-unsupported-web-speech")
        speech_guard.setInjectionPoint(QWebEngineScript.InjectionPoint.DocumentCreation)
        speech_guard.setWorldId(QWebEngineScript.ScriptWorldId.MainWorld)
        speech_guard.setRunsOnSubFrames(False)
        speech_guard.setSourceCode(DISABLE_UNSUPPORTED_WEB_SPEECH)
        self.web_view.page().scripts().insert(speech_guard)
        self.host_bridge = RixaHostBridge(self)
        self.channel = QWebChannel(self.web_view.page())
        self.channel.registerObject("rixaHost", self.host_bridge)
        self.web_view.page().setWebChannel(self.channel)
        self.web_view.loadFinished.connect(self._on_load_finished)
        self.web_view.setUrl(QUrl(frontend_url))

    def _on_load_finished(self, loaded):
        if not loaded:
            self.statusBar().showMessage("RIXA AL could not load its frontend.")
            return
        self.web_view.page().runJavaScript(BRIDGE_BOOTSTRAP)


def main():
    parser = argparse.ArgumentParser(description="Run the RIXA AL PySide6 desktop shell.")
    parser.add_argument("--smoke-test", action="store_true", help=argparse.SUPPRESS)
    arguments, qt_arguments = parser.parse_known_args()

    application = QApplication([sys.argv[0], *qt_arguments])
    application.setApplicationName("RIXA AL")
    application.setOrganizationName("RIXA AL")

    try:
        frontend_server = LocalFrontendServer(FRONTEND_DIRECTORY, port=FRONTEND_PORT)
    except FileNotFoundError as error:
        QMessageBox.critical(
            None,
            "RIXA AL",
            f"{error}\n\nBuild the existing frontend first with: npm run build",
        )
        return 2
    except OSError as error:
        QMessageBox.critical(
            None,
            "RIXA AL",
            f"Could not start the local frontend service on port {FRONTEND_PORT}.\n\n{error}",
        )
        return 2

    frontend_url = f"{frontend_server.start()}?shell=pyside6"
    window = RixaWindow(frontend_url)
    window.show()

    if arguments.smoke_test:
        QTimer.singleShot(8000, application.quit)

    try:
        return application.exec()
    finally:
        frontend_server.stop()


if __name__ == "__main__":
    raise SystemExit(main())
