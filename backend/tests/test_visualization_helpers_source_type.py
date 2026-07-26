"""Unit tests for _detect_source_type in visualization_helpers.

Covers:
- Standard HTTPS URLs for GitHub and GitLab
- HTTP URLs
- Scheme-less URLs (no ://)
- SCP-style SSH URLs (git@host:org/repo.git)
- SSH URLs with explicit scheme (ssh://)
- Git protocol URLs (git://)
- GitHub subdomain URLs (e.g. api.github.com)
- GitLab subdomains and self-hosted instances
- Attacker bypass attempts (github.com as path segment or hostname prefix)
- Edge cases: empty string, None-like, trailing dot, port in URL
"""

import pytest

from app.helpers.visualization_helpers import _detect_source_type


# ---------------------------------------------------------------------------
# GitHub — should return "github"
# ---------------------------------------------------------------------------
@pytest.mark.parametrize(
    "url",
    [
        # Standard HTTPS
        "https://github.com/org/repo",
        "https://github.com/org/repo.git",
        # HTTP
        "http://github.com/org/repo",
        # Trailing slash variants
        "https://github.com/",
        # Scheme-less
        "github.com/org/repo",
        "github.com/org/repo.git",
        # SCP-style SSH
        "git@github.com:org/repo.git",
        "git@github.com:org/repo",
        # SSH with explicit scheme
        "ssh://git@github.com/org/repo.git",
        "ssh://github.com/org/repo.git",
        # Git protocol
        "git://github.com/org/repo.git",
        # GitHub subdomain
        "https://api.github.com/repos/org/repo",
        "git@api.github.com:org/repo.git",
        # Trailing dot in hostname (some DNS resolvers emit these)
        "https://github.com./org/repo",
    ],
)
def test_detects_github(url: str) -> None:
    assert _detect_source_type(url) == "github", f"Expected 'github' for: {url}"


# ---------------------------------------------------------------------------
# GitLab — should return "gitlab"
# ---------------------------------------------------------------------------
@pytest.mark.parametrize(
    "url",
    [
        # gitlab.com
        "https://gitlab.com/org/repo",
        "http://gitlab.com/org/repo",
        "gitlab.com/org/repo",
        "git@gitlab.com:org/repo.git",
        "ssh://git@gitlab.com/org/repo.git",
        # Self-hosted GitLab
        "https://gitlab.company.com/org/repo",
        "git@gitlab.company.com:org/repo.git",
        "https://code.internal.example.com/org/repo",
        # Generic / unknown
        "https://bitbucket.org/org/repo",
        "git@bitbucket.org:org/repo.git",
    ],
)
def test_detects_gitlab(url: str) -> None:
    assert _detect_source_type(url) == "gitlab", f"Expected 'gitlab' for: {url}"


# ---------------------------------------------------------------------------
# Security — bypass attempts must NOT be classified as "github"
# ---------------------------------------------------------------------------
@pytest.mark.parametrize(
    "url",
    [
        # "github.com" in path segment — old substring check would wrongly pass
        "https://evil.com/github.com/org/repo",
        "https://evil.com/path/github.com",
        # "github.com" as a subdomain prefix of attacker domain
        "https://github.com.evil.com/org/repo",
        "git@github.com.evil.com:org/repo.git",
        # Credentialed URL with github.com in path
        "https://user:pass@evil.com/github.com/repo",
    ],
)
def test_rejects_bypass_attempts(url: str) -> None:
    assert _detect_source_type(url) == "gitlab", f"Bypass attempt should return 'gitlab': {url}"


# ---------------------------------------------------------------------------
# Edge cases
# ---------------------------------------------------------------------------
def test_empty_string_returns_gitlab() -> None:
    assert _detect_source_type("") == "gitlab"


def test_whitespace_only_returns_gitlab() -> None:
    assert _detect_source_type("   ") == "gitlab"


def test_url_with_port_github() -> None:
    assert _detect_source_type("https://github.com:443/org/repo") == "github"


def test_url_with_port_gitlab() -> None:
    assert _detect_source_type("https://gitlab.company.com:8443/org/repo") == "gitlab"


def test_scheme_less_with_subdomain_github() -> None:
    assert _detect_source_type("api.github.com/repos/org/repo") == "github"


def test_scheme_less_self_hosted_gitlab() -> None:
    assert _detect_source_type("gitlab.company.com/org/repo") == "gitlab"
