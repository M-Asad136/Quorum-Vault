import os
import sys
import tempfile
from pathlib import Path

os.environ["DATA_DIR"] = tempfile.mkdtemp(prefix="qv-test-")
os.environ["RATE_LIMIT_PER_MINUTE"] = "100000"
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
