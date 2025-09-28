# Slurp-E Extension

A Chrome extension that captures YouTube captions and stores them securely on the Internet Computer using Internet Identity authentication.

## Features

- 🎥 Capture YouTube video captions in real-time
- 🤖 Clean captions with AI (Claude/Groq)
- 🔐 Authenticate with Internet Identity
- 🌐 Save captions securely to Internet Computer Protocol (ICP)
- 📝 Summarize captured content
- 👀 Preview and edit captions live
- 🗂️ Organize captions by video with user isolation

## Development Setup

### Prerequisites
- dfx (Internet Computer SDK)
- Node.js and npm
- Chrome browser

### Quick Start

1. **Start local IC network:**
```bash
npm run start:local
```

2. **Deploy canisters:**
```bash
npm run deploy:local
```

3. **Build extension:**
```bash
npm run build:dev
```

4. **Load in Chrome:**
   - Go to `chrome://extensions/`
   - Enable "Developer mode"
   - Click "Load unpacked" and select this directory

### Usage

1. Navigate to a YouTube video
2. Open the Slurp-E extension popup
3. Login with Internet Identity
4. Enable caption recording and capture content
5. Use "🧠 Slurp-E to ICP" to save authenticated content
6. View your saved captions anytime

## Architecture

- **Frontend**: Chrome extension with Internet Identity auth
- **Backend**: Motoko canister on Internet Computer
- **Storage**: User-isolated caption data on ICP
- **Authentication**: Internet Identity for secure access

## Project Structure

```
slurp-e/
├── src/                          # Source code
│   ├── slurp_backend/           # Motoko backend canister
│   │   └── main.mo              # Main canister logic
│   ├── declarations/            # Generated canister declarations
│   ├── auth.js                  # Internet Identity authentication
│   ├── canister.js              # Backend canister interface
│   ├── popup.js                 # Main extension logic
│   ├── background.js            # Service worker
│   └── content.js               # YouTube content script
├── dist/                        # Built files (generated)
├── docs/                        # Documentation
│   └── DEV_SETUP.md            # Development setup guide
├── icons/                       # Extension icons
├── popup.html                   # Extension popup UI
├── manifest.json               # Chrome extension manifest
├── dfx.json                    # Internet Computer configuration
└── webpack.config.js           # Build configuration
```

## Commands

- `npm run start:local` - Start local IC network
- `npm run deploy:local` - Deploy canisters locally
- `npm run build:dev` - Build for development
- `npm run build` - Build for production
- `npm run dev` - Build and watch for changes
- `npm run stop:local` - Stop local IC network

## Development

See [`docs/DEV_SETUP.md`](docs/DEV_SETUP.md) for detailed development instructions.

## License

MIT