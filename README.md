# Remit receipts

Search an OR number, show a QR code, scan it with your phone, take a photo of the receipt, and it appears in the remit record on the web.

| Office app | Phone upload page |
| --- | --- |
| ![The remit record with three receipt photos laid on the desk](docs/office-record.png) | ![The phone page with the shutter button](docs/phone-upload.png) |

## Stack

- **Server:** Node.js, Express, TypeScript, multer (uploads), qrcode
- **Client:** React 18, TypeScript, Vite
- **Storage:** a JSON file and a folder of photos (swap for a real database later)

## Run it (development)

Requires Node.js 18 or newer.

```sh
npm run install:all
npm run dev
```

- Office app: http://localhost:5173
- API: http://localhost:4000
- Phone and computer must be on the same Wi-Fi. The QR code automatically uses your computer's LAN IP.
- If your firewall asks, allow Node.js on private networks.

On Windows PowerShell, if `npm` is blocked by the execution policy, run `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned` once, or call `npm.cmd` instead.

## Run it (production, one server)

```sh
npm run install:all
npm run build
npm start        # http://localhost:4000
```

Set `PUBLIC_URL` when hosting online so the QR points at your real domain, for example:

```sh
PUBLIC_URL=https://remits.yourcompany.com npm start
```

Use HTTPS in production.

## Deploy on Vercel

`vercel.json` deploys the repo as one project with two services: `client` (Vite, served at `/`) and `server` (Express, served at `/api/*` and `/uploads/*`). The browser calls the server through those public paths, so no service calls another and no bindings are needed.

**Storage is not production-ready on Vercel yet.** The server keeps remits in `data/db.json` and photos in `uploads/`. On Vercel the project folder is read-only, so the server falls back to the temp folder, which is wiped on cold starts and is not shared between instances. Photos and remits will disappear, and a phone upload can land on a different instance than the one the office is viewing. For real use, move remits and tokens to a database and photos to object storage (for example Vercel Blob). Locally and on any normal server nothing changes.

Vercel's default request limit is 4.5 MB. The phone page shrinks photos to about 1600 px before sending, which stays well under that.

## How it works

1. Open a remit and click **Capture with phone**. The server makes a random token (valid 15 minutes) and returns a QR code.
2. The phone opens `/m/upload/<token>`. **Take photo** opens the rear camera.
3. The photo is resized on the phone and sent to `POST /api/upload/<token>`.
4. The remit page checks for new photos every 2.5 seconds and shows them.

The open remit and the search are kept in the address bar (`/?remit=<id>&q=<text>`), so a reload or the back button lands where you were.

## Where data lives

- `server/data/db.json`: remits, receipts, tokens
- `server/uploads/`: the photos

Both are git-ignored. Three demo remits (OR-10001 to OR-10003) are created on first run.

## Project layout

```
client/            React app (Vite)
  src/App.tsx          list, remit record, new remit form
  src/MobileUpload.tsx the phone page behind the QR code
  src/api.ts           typed fetch helpers
  src/tokens.css       design tokens (colour, type, space, motion)
  src/base.css         resets and shared base rules
  src/styles.css       the app's styles
  src/cotton.svg, felt.svg  generated paper and desk textures
server/            Express API, uploads and QR codes
  src/index.ts
```

## Design notes

The interface uses a warm, paper-and-desk look: receipt photos are laid as slips on a felt desk, and a remit with a photo attached is marked **Filed**. Type is General Sans with Geist Mono for OR numbers and amounts, loaded from Fontshare and Google Fonts; without a connection the app falls back to your system fonts.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run install:all` | Installs the root, server and client dependencies |
| `npm run dev` | Starts the API and the Vite dev server together |
| `npm run build` | Type-checks and builds the client, then compiles the server |
| `npm start` | Runs the built server, which also serves the built client |
