# Sonexa

Sonexa is a local-first transcription workspace. It records or imports audio, organizes transcripts and documents, and connects to AI and cloud-storage providers configured by the user.

Live site: <https://sonexa.app/>

## Project layout

- `frontend/` — React single-page application.
- `backend/` — FastAPI API used for stateless relay and YouTube transcript requests.

## Run the frontend locally

```powershell
cd frontend
corepack yarn install
$env:REACT_APP_BACKEND_URL = "http://localhost:8001"
corepack yarn start
```

The backend is a separate service and is not included in the Cloudflare Pages deployment. API-backed features require a reachable backend URL; configure `REACT_APP_BACKEND_URL` as a frontend build environment variable.

## Build for Cloudflare Pages

Configure the Cloudflare Pages project with:

- Root directory: `frontend`
- Build command: `yarn build`
- Build output directory: `build`
- Environment variable: `REACT_APP_BACKEND_URL` set to the deployed API base URL

Without a backend URL, the static frontend can still be hosted, but features that call the API will not work.

The canonical site origin is `https://sonexa.app`. For cloud storage sign-in, add this origin to the Google OAuth client's authorized JavaScript origins and register `https://sonexa.app/auth/redirect` as the Microsoft SPA redirect URI.
