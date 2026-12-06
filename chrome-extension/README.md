# PawsOff Browser Extension

Scans text for personal data (PII) before you paste or send it to AI web apps like ChatGPT, Claude, Gemini, Copilot, Perplexity, and more.

Everything runs locally in your browser. No data is sent anywhere.

## Install (unpacked — for development/testing)

1. Open `chrome://extensions` in Chrome (or `edge://extensions` in Edge)
2. Enable **Developer mode** (toggle in the top-right)
3. Click **Load unpacked**
4. Select this `chrome-extension` folder
5. The PawsOff paw icon appears in your toolbar

## Supported sites

- chat.openai.com / chatgpt.com (ChatGPT)
- claude.ai (Claude)
- gemini.google.com / aistudio.google.com (Gemini)
- copilot.microsoft.com (Microsoft Copilot)
- huggingface.co/chat (HuggingChat)
- poe.com (Poe)
- perplexity.ai (Perplexity)

## What it detects

| Type | Validation |
|------|-----------|
| Email addresses | Pattern match |
| Phone numbers | 8+ digit validation |
| Credit card numbers | Luhn checksum |
| Australian Tax File Numbers | TFN checksum (weights: 1,4,3,7,5,8,6,9,10) |
| API keys & tokens | Pattern match (sk-, pk-, bearer, etc.) |
| AWS access keys | AKIA/ASIA prefix match |
| GitHub tokens | ghp/gho/ghu/ghs/ghr prefix match |

## How it works

1. **On paste:** PawsOff scans the clipboard text for PII. If anything is found, a banner slides down from the top.
2. **On send (Enter or button click):** PawsOff intercepts the send action and scans the full message. If PII is found, the send is blocked and a banner appears.
3. **Banner options:**
   - **Review** — highlights the detected PII directly in your message
   - **Send anyway** — dismisses the banner and lets the message through
4. The banner auto-dismisses after 15 seconds if no action is taken.

## Popup controls

Click the PawsOff icon in your toolbar to:
- **Toggle protection on/off** — pause scanning without uninstalling
- **Toggle block-on-detect** — choose whether to block sends or just warn
- **View session stats** — see how many scans, catches, and blocks this session

## Package for Chrome Web Store

1. Make sure all files are present:
   ```
   chrome-extension/
     manifest.json
     background.js
     content.js
     popup.html
     popup.js
     pawsoff.css
     icon16.png
     icon48.png
     icon128.png
   ```
2. Create a ZIP of the `chrome-extension` folder (excluding README.md):
   ```bash
   cd chrome-extension
   zip -r ../pawsoff-extension.zip . -x "README.md" -x "*.bak"
   ```
3. Go to the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole)
4. Click **New Item**, upload the ZIP
5. Fill in the listing details:
   - **Name:** PawsOff — AI PII Guard
   - **Description:** Use the description from manifest.json
   - **Category:** Productivity
   - **Screenshots:** Take screenshots of the banner in action on ChatGPT/Claude
6. Submit for review

## Testing checklist

- [ ] Load as unpacked extension in Chrome
- [ ] Visit chatgpt.com — confirm console shows `[PawsOff] Content script loaded.`
- [ ] Type an email address and press Enter — banner should appear, send should be blocked
- [ ] Click "Review" — PII should be highlighted in the input
- [ ] Click "Send anyway" — banner dismisses, message sends normally
- [ ] Paste a credit card number — banner should appear on paste
- [ ] Click the toolbar icon — popup shows with stats and toggles
- [ ] Toggle "Protection" off — confirm PII is no longer caught
- [ ] Toggle back on — confirm it works again
- [ ] Repeat on claude.ai and gemini.google.com
