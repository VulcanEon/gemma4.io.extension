# Gemma4 Page-to-Prompt

A minimal Chrome extension for turning selected text from any web page into a ready-to-use Gemma 4 prompt.

## What It Does

Gemma4 Page-to-Prompt lets a user:

1. Select text on any web page
2. Send that text to the extension from the right-click menu
3. Open the side panel
4. Pick a prompt mode
5. Copy the generated prompt or continue in [gemma4.io](https://gemma4.io/)

## Prompt Modes

- Explain This Page
- Summarize Text
- Analyze Code
- Translate to English
- Explain Technical Text
- Create Research Brief

## How It Works

The extension reads only the text the user actively selects and sends to it. Prompt generation happens locally in the browser side panel. The extension does not call any external AI API and does not send selected page text to a remote server by default.

## Permissions

- `activeTab`: read the user's current tab only after a direct user action
- `scripting`: capture the selected text from the current page
- `sidePanel`: show the selected text and generated prompt in a side panel
- `contextMenus`: add a right-click action for selected text
- `storage`: temporarily keep the latest selected text in the browser

## Files

- `manifest.json`: extension manifest
- `background.js`: background service worker and context-menu logic
- `sidepanel.html`: extension side panel markup
- `popup.css`: shared extension styles
- `popup.js`: prompt generation and UI behavior
- `icons/`: extension icons
- `store-assets/`: prepared Chrome Web Store assets

## Privacy

Privacy policy: [gemma4.io/privacy-policy](https://gemma4.io/privacy-policy)

## Screenshots

![Selection loaded](./store-assets/screenshot-2-selection-loaded.png)
![Summary mode](./store-assets/screenshot-3-summary-mode.png)
