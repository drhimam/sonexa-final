import os
import requests

BASE = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/") or open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].split()[0]
VIDEO = "https://youtu.be/jNQXAC9IVRw"


def test_missing_key_rejected():
    r = requests.get(f"{BASE}/api/youtube/metadata", params={"url": VIDEO})
    assert r.status_code == 401


def test_non_youtube_url_rejected():
    r = requests.get(f"{BASE}/api/youtube/transcript", params={"url": "https://vimeo.com/1"}, headers={"x-api-key": "x"})
    assert r.status_code == 400


def test_bad_mode_rejected():
    r = requests.get(f"{BASE}/api/youtube/transcript", params={"url": VIDEO, "mode": "nope"}, headers={"x-api-key": "x"})
    assert r.status_code == 400


def test_invalid_key_passes_supadata_error_through():
    r = requests.get(f"{BASE}/api/youtube/transcript", params={"url": VIDEO}, headers={"x-api-key": "invalid"})
    assert r.status_code == 401
    assert r.json().get("error") == "unauthorized"


def test_bad_job_id_rejected():
    r = requests.get(f"{BASE}/api/youtube/transcript/bad$id", headers={"x-api-key": "x"})
    assert r.status_code in (400, 404)


def test_old_download_endpoint_removed():
    r = requests.post(f"{BASE}/api/media/youtube", json={"url": VIDEO})
    assert r.status_code in (404, 405)


def test_playlist_bad_id_rejected():
    r = requests.get(f"{BASE}/api/youtube/playlist", params={"id": "bad!"}, headers={"x-api-key": "x"})
    assert r.status_code == 400


def test_playlist_invalid_key_passthrough():
    r = requests.get(f"{BASE}/api/youtube/playlist", params={"id": "PLbpi6ZahtOH6Blw3RGYpWkSByi_T7Rygb"}, headers={"x-api-key": "invalid"})
    assert r.status_code == 401


# Playlist: missing key and non-integer limit
def test_playlist_missing_key_rejected():
    r = requests.get(f"{BASE}/api/youtube/playlist", params={"id": "PLbpi6ZahtOH6Blw3RGYpWkSByi_T7Rygb"})
    assert r.status_code == 401
    assert "key" in r.json()["detail"].lower()


def test_playlist_bad_limit_rejected():
    r = requests.get(f"{BASE}/api/youtube/playlist", params={"id": "PLbpi6ZahtOH6Blw3RGYpWkSByi_T7Rygb", "limit": "abc"}, headers={"x-api-key": "x"})
    assert r.status_code == 422
