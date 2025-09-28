# Slurp-E Local Development Setup

This guide will help you set up local Internet Computer development with Internet Identity and the Slurp-E backend canister.

## Prerequisites

- dfx installed
- Node.js and npm
- Chrome browser

## Quick Start

1. **Start local IC network:**
```bash
npm run start:local
```

2. **Deploy canisters:**
```bash
npm run deploy:local
```

3. **Build extension for development:**
```bash
npm run build:dev
```

4. **Load extension in Chrome:**
   - Go to `chrome://extensions/`
   - Enable "Developer mode"
   - Click "Load unpacked" and select this directory

## Canister Information

After running `dfx deploy`, you'll see output like:
```
URLs:
  Backend canister via Candid interface:
    internet_identity: http://127.0.0.1:4943/?canisterId=u6s2n-gx777-77774-qaaba-cai&id=rdmx6-jaaaa-aaaaa-aaadq-cai
    slurp_backend: http://127.0.0.1:4943/?canisterId=u6s2n-gx777-77774-qaaba-cai&id=uxrrr-q7777-77774-qaaaq-cai
```

The important IDs are:
- **Internet Identity**: `rdmx6-jaaaa-aaaaa-aaadq-cai`
- **Slurp-E Backend**: `uxrrr-q7777-77774-qaaaq-cai` (update in `src/canister.js` if different)

## Local Internet Identity

The local Internet Identity will be available at:
`http://rdmx6-jaaaa-aaaaa-aaadq-cai.localhost:4943`

## Testing Flow

1. Navigate to a YouTube video
2. Open the extension popup
3. Click "Login with Internet Identity"
4. Create a local Internet Identity (first time)
5. Complete authentication
6. Capture some captions
7. Click "Slurp to ICP" - this will save to your local canister
8. Click "View Saved" to see captions stored in the canister
9. Test summary and delete functions

## Development Commands

- `npm run start:local` - Start local IC network
- `npm run deploy:local` - Deploy canisters
- `npm run build:dev` - Build extension for development
- `npm run dev` - Build and watch for changes
- `npm run stop:local` - Stop local IC network

## Troubleshooting

### If Internet Identity login fails:
1. Check that dfx is running: `dfx ping`
2. Verify Internet Identity is deployed: visit the Candid interface URL
3. Clear browser cache and extension storage

### If canister calls fail:
1. Check browser console for detailed errors
2. Verify you're authenticated
3. Check canister ID in `src/canister.js` matches deployed ID

### To reset everything:
```bash
dfx stop
dfx start --background --clean
dfx deploy
npm run build:dev
```

## File Structure

- `src/slurp_backend/main.mo` - Backend Motoko canister
- `src/auth.js` - Internet Identity authentication
- `src/canister.js` - Backend canister interface
- `src/popup.js` - Main extension logic
- `dfx.json` - dfx configuration
- `src/declarations/` - Generated TypeScript declarations (auto-generated)

## Backend API

The backend provides these functions:
- `saveCaption(request)` - Save a caption to the canister
- `getUserCaptions()` - Get all captions for authenticated user
- `deleteCaption(captionId)` - Delete a specific caption
- `updateCaptionSummary(captionId, summary)` - Add/update summary
- `whoami()` - Get your principal ID