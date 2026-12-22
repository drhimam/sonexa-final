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

The canonical site origin is `https://sonexa.app`. Google Drive backup works on this site with Sonexa's built-in OAuth client; users don't need to create credentials. Self-hosters can override the built-in client ID with `REACT_APP_GOOGLE_CLIENT_ID` or enter a custom client ID in **Settings → Cloud sync → Advanced: Use custom Google Cloud project**. A Picker API key is optional. For OneDrive, register `https://sonexa.app/auth/redirect` as the Microsoft SPA redirect URI.

## Import media into a session

When creating a session, choose **Upload file**, **Google Drive**, **OneDrive**, **Media URL**, or **YouTube** as its source. Audio and video from local or cloud storage are copied into the browser's local database before transcription. Direct media URLs are fetched through the configured backend relay.

On `https://sonexa.app`, both Google Drive backup and media import work without custom credentials. Google Drive backup creates a visible `sonexa-backup.json` file in the user's Drive and uses only the non-sensitive `drive.file` scope. Self-hosters using a custom Google Cloud project can enable the Google Drive and Google Picker APIs, configure OAuth, and optionally add an API key in the advanced Cloud sync settings. To import from OneDrive, add the delegated Microsoft Graph `Files.Read` permission to the app registration (along with `Files.ReadWrite.AppFolder` for backup/restore); reconnect to grant consent if OneDrive was already connected.

## Export and restore local data

Open **Settings → Local storage** and choose **Export complete backup** to download a JSON file containing folders, sessions, recordings and imported media, transcripts, documents, chats, templates, and settings. **Restore from backup file** merges that data into the current browser. Backups include saved API keys and other settings, so keep the file private. You can turn off media inclusion before exporting to create a smaller backup without recordings.

## Set up Deepgram transcription

Deepgram is an additional transcription option; OpenAI Whisper, Groq Whisper, and local Whisper servers remain available.

1. Open the [Deepgram Console](https://console.deepgram.com/) and sign in or create an account. Deepgram creates a project for new accounts.
2. Select your project, then open **Settings → API Keys → Create a New API Key**.
3. Give the key a recognizable name such as `Sonexa transcription`. Choose a role that permits speech-to-text and project read access, and set an expiration.
4. Create the key and copy its secret immediately. Deepgram will not show the secret again.
5. In Sonexa, open **Settings → AI & transcription** and choose **Deepgram (Nova-3)** under **Transcription provider**.
6. Paste the API key. Keep the model as `nova-3`, leave language on **Auto-detect** or choose a default language, then select **Test connection**. This sends one second of silent audio and may count toward your Deepgram usage.
7. Record or attach audio in a session, then select **Transcribe now**. Sonexa sends the audio to Deepgram and saves the transcript on this device.

The key is stored in this browser's local settings. Don't enter it on shared devices; revoke it from the Deepgram Console if it is exposed. See Deepgram's [API key guide](https://developers.deepgram.com/docs/create-additional-api-keys) and [pre-recorded audio guide](https://developers.deepgram.com/docs/pre-recorded-audio).
