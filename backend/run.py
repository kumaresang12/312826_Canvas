#!/usr/bin/env python3
"""
Launcher for the canvas backend. Adds backend/src to PYTHONPATH so the app
module is found when uvicorn runs (including the reload worker subprocess).
Run from backend directory: python run.py  (or .venv/bin/python run.py)
"""
import os
import sys

# Resolve backend root and src directory (run.py lives in backend/)
_backend_dir = os.path.dirname(os.path.abspath(__file__))
_src_dir = os.path.join(_backend_dir, "src")

# Ensure child processes (e.g. uvicorn --reload worker) inherit PYTHONPATH
os.environ["PYTHONPATH"] = _src_dir + os.pathsep + os.environ.get("PYTHONPATH", "")
sys.path.insert(0, _src_dir)

if __name__ == "__main__":
    import uvicorn

    # Change to backend dir so .env and relative paths resolve correctly
    os.chdir(_backend_dir)
    port = int(os.environ.get("PORT", "8000"))
    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=port,
        reload=True,
    )
