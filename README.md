# Sonexa

Sonexa is a local-first transcription workspace. It records or imports audio, organizes transcripts and documents, and connects to AI and cloud-storage providers configured by the user.

Live site: <https://sonexa.app/>

The workspace quick-access bar opens cloud, local-storage, and AI/transcription setup in dialogs. Its Google Drive shortcut opens setup until connected, then offers quick backup and restore actions. The desktop install control opens the browser's native install prompt when available and otherwise displays installation instructions. A PWA manifest and service worker support standalone installation and offline app-shell loading.

Saved session documents open in the **Saved docs** tab, where they can be read in focus mode, shared, or downloaded as Markdown, text, or PDF. PDF export opens a separate, paginated HTML view before the browser's print dialog.

## Project layout

- `frontend/` — React single-page application.
- `frontend/functions/` — Cloudflare Pages account API.
- `frontend/migrations/` — D1 schema migrations for account, security, and encrypted provider-vault data.
- `backend/` — FastAPI API used for stateless relay and YouTube transcript requests.

## Run the frontend locally

```powershell
cd frontend
corepack yarn install
$env:REACT_APP_BACKEND_URL = "http://localhost:8001"
corepack yarn start
```

The backend is a separate service and is not included in the Cloudflare Pages deployment. API-backed features require a reachable backend URL; configure `REACT_APP_BACKEND_URL` as a frontend build environment variable.

The account API runs as Cloudflare Pages Functions. To run the frontend alone, use the CRA development server; sign-up, sign-in, and email flows require the Pages Functions runtime and a local D1 binding.

## Build for Cloudflare Pages

Configure the Cloudflare Pages project with:

- Root directory: `frontend`
- Build command: `yarn build`
- Build output directory: `build`
- Environment variable: `REACT_APP_BACKEND_URL` set to the deployed API base URL

Without a backend URL, the static frontend can still be hosted, but features that call the API will not work.

### Account database and email

The Cloudflare Pages project uses the dedicated `sonexa-auth` D1 database. Apply the schema before deploying account features:

```powershell
cd frontend
wrangler d1 migrations apply sonexa-auth --remote
```

Email verification and password-reset messages are sent through Zoho ZeptoMail from the verified `noreply@sonexa.app` sender. Set the ZeptoMail API key as a Cloudflare Pages secret; never put the key in source control or a frontend build variable:

```powershell
wrangler pages secret put ZEPTOMAIL_API_KEY --project-name sonexa-final
```

The Pages configuration sets the sender, public origin, and privacy contact. If your ZeptoMail account uses a different regional API endpoint, configure `ZEPTOMAIL_API_URL` as a Pages environment variable. The API key itself is only read by the server-side Pages Function.

For local account-flow development, build and run Pages Functions with Wrangler from `frontend/`; Wrangler uses a local D1 database by default:

```powershell
corepack yarn build
wrangler pages dev build
```

Account records, password hashes, session-token hashes, sign-in/security events, account preferences/profile settings, cloud setup, and encrypted provider-vault snapshots are stored in D1. Workspace preferences (including the selected theme), profile details, and cloud setup sync to the signed-in account; the account email comes from the account record, while the default local folder and custom template definitions remain device-specific. Cloud setup sync includes provider enabled states, OAuth client IDs, OneDrive account, WebDAV URL/username, and backup options. OAuth access tokens, WebDAV passwords, and Google Picker API keys are never synced; a new browser may need Google/Microsoft authorization and must re-enter its WebDAV password and optional Picker API key. New provider settings are encrypted in the browser using AES-256-GCM and a PBKDF2 key derived from the account password and a 4–6 digit PIN; plaintext keys and PINs are never sent to the Pages API or written to local storage. Pre-existing provider settings from older versions remain in browser storage only until the user explicitly imports or discards them; they are never assigned to an account automatically. The browser keeps the password-derived key in memory only, clears it on sign-out, and locks provider settings after 15 minutes of inactivity. There is no vault recovery: forgetting the PIN or changing/resetting the account password means the vault must be deleted and recreated. Media, transcripts, documents, and chats remain in browser storage and are not uploaded to Sonexa's account database.

### Public policies and Google OAuth branding

The public policy URLs are:

- Privacy Policy: <https://sonexa.app/privacy>
- Terms of Service: <https://sonexa.app/terms>

Use those exact URLs in Google Auth Platform → Branding for the privacy policy and application terms links.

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

The key is stored in your encrypted provider settings vault and is decrypted only in this browser after you unlock it. Don't enter it on shared devices; revoke it from the Deepgram Console if it is exposed. See Deepgram's [API key guide](https://developers.deepgram.com/docs/create-additional-api-keys) and [pre-recorded audio guide](https://developers.deepgram.com/docs/pre-recorded-audio).
