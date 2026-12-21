"""WSGI entry point template for PythonAnywhere.

The GitHub Actions deploy job replaces __PA_USERNAME__ with the real
username and uploads this to
/var/www/<username>_pythonanywhere_com_wsgi.py
"""

import sys

path = "/home/__PA_USERNAME__/mini-game-arcade"
if path not in sys.path:
    sys.path.insert(0, path)

from app import application  # noqa: E402,F401
