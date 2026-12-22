# Sonexa backend: health + stateless relay tests
import os
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")


# Health / root
def test_health():
    r = requests.get(f"{BASE_URL}/api/health", timeout=20)
    assert r.status_code == 200
    d = r.json()
    assert d["status"] == "ok"
    assert d["stores_user_content"] is False


def test_root():
    r = requests.get(f"{BASE_URL}/api/", timeout=20)
    assert r.status_code == 200
    assert r.json()["app"] == "sonexa"


# Relay: media proxy
def test_relay_get_media():
    r = requests.post(f"{BASE_URL}/api/relay", params={"target": "https://www.w3schools.com/html/horse.mp3"},
                      headers={"X-Relay-Method": "GET"}, timeout=60)
    assert r.status_code == 200
    assert "audio" in r.headers.get("content-type", "")
    assert len(r.content) > 1000


# Relay: SSRF protection
@pytest.mark.parametrize("target", [
    "http://127.0.0.1:8001/api/health",
    "http://localhost:8001/api/health",
    "http://10.0.0.1/",
    "http://192.168.1.1/",
    "http://169.254.169.254/latest/meta-data/",
    "http://[::1]/",
])
def test_relay_rejects_private(target):
    r = requests.post(f"{BASE_URL}/api/relay", params={"target": target},
                      headers={"X-Relay-Method": "GET"}, timeout=20)
    assert r.status_code == 400, r.text
    assert "detail" in r.json()


@pytest.mark.parametrize("target", ["ftp://example.com/x", "notaurl", "http://nonexistent-host-zzzz.invalid/"])
def test_relay_rejects_invalid(target):
    r = requests.post(f"{BASE_URL}/api/relay", params={"target": target}, headers={"X-Relay-Method": "GET"}, timeout=20)
    assert r.status_code == 400


def test_relay_rejects_bad_method():
    r = requests.post(f"{BASE_URL}/api/relay", params={"target": "https://example.com/"},
                      headers={"X-Relay-Method": "PATCH"}, timeout=20)
    assert r.status_code == 400


def test_relay_missing_target():
    r = requests.post(f"{BASE_URL}/api/relay", timeout=20)
    assert r.status_code == 422


def test_relay_forwards_auth_and_status():
    # Upstream 401 should be passed through (OpenAI w/ fake key)
    r = requests.post(f"{BASE_URL}/api/relay", params={"target": "https://api.openai.com/v1/models"},
                      headers={"X-Relay-Method": "GET", "X-Relay-Authorization": "Bearer sk-fake"}, timeout=30)
    assert r.status_code == 401
    assert "error" in r.json()
