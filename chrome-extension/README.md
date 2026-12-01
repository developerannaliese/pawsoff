# PawsOff Chrome Extension

Scans text for personal data (PII) before you paste or send it to AI web apps like ChatGPT, Claude, and Gemini.

## Install

1. Open `chrome://extensions` in Chrome
2. Enable **Developer mode** (toggle in the top-right)
3. Click **Load unpacked**
4. Select this `chrome-extension` folder

## Supported sites

- chat.openai.com / chatgpt.com
- claude.ai
- gemini.google.com
- aistudio.google.com

## What it detects

- Email addresses
- Phone numbers
- Australian Tax File Numbers (with checksum validation)
- Credit card numbers (with Luhn validation)
- API keys and tokens

## How it works

When you paste text or press Enter to send a message, PawsOff scans the content for PII. If anything is found, a banner appears at the top of the page with two options:

- **Review** — highlights the detected PII in your message
- **Send anyway** — dismisses the banner and lets the message through

The banner auto-dismisses after 10 seconds if no action is taken.
