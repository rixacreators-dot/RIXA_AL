import sys

from PySide6.QtCore import QObject, Slot


class RixaHostBridge(QObject):
    @Slot(result="QVariantMap")
    def getAppInfo(self):
        return {
            "name": "RIXA AL",
            "platform": sys.platform,
            "isDesktop": True,
            "shell": "pyside6",
        }
