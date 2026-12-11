"""
Central version & release repository metadata for CppFlow Studio.
Used by FastAPI, the portable launcher, the self-updater, and build_portable.ps1.
"""

from __future__ import annotations

APP_NAME = "CppFlow Studio"
APP_VERSION = "2.0.0"

GITHUB_REPO = "LM-Rem/CppFlow"
GITEE_REPO = "iremainx/cpp-flow"

GITHUB_REPO_URL = f"https://github.com/{GITHUB_REPO}"
GITEE_REPO_URL = f"https://gitee.com/{GITEE_REPO}"

GITHUB_RELEASES_URL = f"{GITHUB_REPO_URL}/releases"
GITEE_RELEASES_URL = f"{GITEE_REPO_URL}/releases"

GITHUB_RELEASES_API = f"https://api.github.com/repos/{GITHUB_REPO}/releases/latest"
GITEE_RELEASES_API = f"https://gitee.com/api/v5/repos/{GITEE_REPO}/releases/latest"
