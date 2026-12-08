"""Start the barter bot service: python run_service.py, from this folder or the repo root."""
import sys
from pathlib import Path

HERE = str(Path(__file__).resolve().parent)
if HERE not in sys.path:
    sys.path.insert(0, HERE)

from barter_bot.service import main  # noqa: E402

main()
