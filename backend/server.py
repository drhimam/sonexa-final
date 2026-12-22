from fastapi import FastAPI, APIRouter, Request, HTTPException, Header
from fastapi.responses import StreamingResponse, JSONResponse
from starlette.background import BackgroundTask
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from urllib.parse import urlparse, urljoin
import re
import ipaddress
import socket
import os
import logging
from pathlib import Path
import httpx

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# Mongo is reserved for future account/billing data only. User content is never stored server-side.
client = AsyncIOMotorClient(os.environ['MONGO_URL'])
db = client[os.environ['DB_NAME']]

app = FastAPI(title="Sonexa API")
api_router = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger("sonexa")

FORWARD_REQ = {"content-type", "accept", "depth", "overwrite", "destination"}
FORWARD_RESP = {"content-type", "content-disposition", "etag", "last-modified"}
ALLOWED_METHODS = {"GET", "POST", "PUT", "DELETE", "PROPFIND", "MKCOL", "HEAD"}


def _check_target(url: str):
    p = urlparse(url)
    if p.scheme not in ("http", "https") or not p.hostname:
        raise HTTPException(400, "Invalid target URL")
    try:
        infos = socket.getaddrinfo(p.hostname, None)
    except socket.gaierror:
        raise HTTPException(400, "Host could not be resolved")
    for info in infos:
        ip = ipaddress.ip_address(info[4][0])
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
            raise HTTPException(400, "Private/local network targets can't go through the relay. Use direct mode.")


@api_router.get("/")
async def root():
    return {"app": "sonexa", "status": "ok"}


@api_router.get("/health")
async def health():
    return {"status": "ok", "stores_user_content": False}


@api_router.post("/relay")
async def relay(request: Request, target: str):
    """Stateless pass-through for CORS-restricted providers. Nothing is logged or persisted."""
    _check_target(target)
    method = request.headers.get("x-relay-method", "POST").upper()
    if method not in ALLOWED_METHODS:
        raise HTTPException(400, "Method not allowed")
    headers = {k: v for k, v in request.headers.items() if k.lower() in FORWARD_REQ}
    headers["User-Agent"] = "Mozilla/5.0 (compatible; SonexaRelay/1.0)"
    auth = request.headers.get("x-relay-authorization")
    if auth:
        headers["Authorization"] = auth
    body = await request.body()
    http = httpx.AsyncClient(timeout=httpx.Timeout(600, connect=20), follow_redirects=False)
    try:
        for _ in range(6):
            req = http.build_request(method, target, headers=headers, content=body or None)
            resp = await http.send(req, stream=True)
            if not resp.is_redirect:
                break
            target = urljoin(target, resp.headers.get("location", ""))
            await resp.aclose()
            _check_target(target)
            if resp.status_code in (301, 302, 303):
                method, body = "GET", b""
        else:
            raise HTTPException(502, "Too many redirects")
    except httpx.HTTPError as e:
        await http.aclose()
        raise HTTPException(502, f"Upstream error: {type(e).__name__}")
    except HTTPException:
        await http.aclose()
        raise

    async def close():
        await resp.aclose()
        await http.aclose()

    out = {k: v for k, v in resp.headers.items() if k.lower() in FORWARD_RESP}
    return StreamingResponse(resp.aiter_bytes(), status_code=resp.status_code, headers=out,
                             background=BackgroundTask(close))


SUPADATA = "https://api.supadata.ai/v1"
YT_HOSTS = {"youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"}


def _yt_key(key):
    if not key or not key.strip():
        raise HTTPException(401, "Add your YouTube transcript key in Settings")
    return key.strip()


def _yt_url(url: str) -> str:
    p = urlparse(url.strip())
    if p.scheme not in ("http", "https") or (p.hostname or "").lower() not in YT_HOSTS:
        raise HTTPException(400, "That doesn't look like a YouTube link")
    return url.strip()


async def _supadata(path: str, key: str, params: dict | None = None):
    """Pass-through to Supadata with the user's own key. Nothing is stored or logged."""
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(90, connect=10), follow_redirects=False) as c:
            r = await c.get(SUPADATA + path, params=params, headers={"x-api-key": key, "Accept": "application/json"})
    except httpx.TimeoutException:
        raise HTTPException(504, "The transcript service took too long to answer")
    except httpx.HTTPError:
        raise HTTPException(503, "Could not reach the transcript service")
    try:
        body = r.json()
    except ValueError:
        body = {"error": "upstream-error", "message": "The transcript service returned an unexpected answer"}
    return JSONResponse(status_code=r.status_code, content=body)


@api_router.get("/youtube/transcript")
async def yt_transcript(url: str, mode: str = "auto", lang: str = "", x_api_key: str | None = Header(default=None)):
    key = _yt_key(x_api_key)
    if mode not in ("auto", "native", "generate"):
        raise HTTPException(400, "Unknown transcript mode")
    params = {"url": _yt_url(url), "text": "false", "mode": mode}
    if re.fullmatch(r"[A-Za-z-]{2,10}", lang or ""):
        params["lang"] = lang
    return await _supadata("/transcript", key, params)


@api_router.get("/youtube/transcript/{job_id}")
async def yt_transcript_job(job_id: str, x_api_key: str | None = Header(default=None)):
    key = _yt_key(x_api_key)
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,200}", job_id):
        raise HTTPException(400, "Invalid job id")
    return await _supadata(f"/transcript/{job_id}", key)


@api_router.get("/youtube/playlist")
async def yt_playlist(id: str, limit: int = 50, x_api_key: str | None = Header(default=None)):
    key = _yt_key(x_api_key)
    if not re.fullmatch(r"[A-Za-z0-9_-]{10,64}", id):
        raise HTTPException(400, "That doesn't look like a YouTube playlist")
    return await _supadata("/youtube/playlist/videos", key, {"id": id, "limit": max(1, min(limit, 100))})


@api_router.get("/youtube/metadata")
async def yt_metadata(url: str, x_api_key: str | None = Header(default=None)):
    return await _supadata("/metadata", _yt_key(x_api_key), {"url": _yt_url(url)})


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
