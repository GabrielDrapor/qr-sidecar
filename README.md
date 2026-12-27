# QR Sidecar

**Open QR links without reaching for your phone.** QR Sidecar puts a clickable address and a Copy button beside QR codes on web pages. It also works with codes that appear when you hover over a button.

![A QR code revealed on hover with its address displayed in a card to the right](https://cdn.jsdelivr.net/gh/GabrielDrapor/qr-sidecar@0f76b1219ed6c2a9d425ed4a754a14635fd228b2/store/en/02-hover.png)

[Try the sample QR code](https://cdn.jsdelivr.net/gh/GabrielDrapor/qr-sidecar@0f76b1219ed6c2a9d425ed4a754a14635fd228b2/assets/example-qr.png) · [Privacy policy](PRIVACY.md) · [Report an issue](https://github.com/GabrielDrapor/qr-sidecar/issues)

## Using QR Sidecar

1. Visit an ordinary HTTP or HTTPS page and scroll the code into view. If the code is hidden, hover over its trigger.
2. Check the domain in the card. Click the link to open a new tab, or choose **Copy** for the entire address, including query parameters and fragments.
3. If moving the pointer hides the code, keep moving to the card. It remains available briefly and stays open while you interact with it. Press **Esc** or click **×** to dismiss it.

For images Chrome cannot read directly, leave the code on screen and press **Option + Shift + Q** on macOS or **Alt + Shift + Q** on Windows and Linux. The toolbar button runs the same one-time scan. You can change the shortcut at `chrome://extensions/shortcuts`.

With the extension enabled, the sample above should display `https://example.org/`. No login is needed. If you report an issue, please use a sample code or redact any personal links and tokens.

## What it can read

QR Sidecar checks visible images, canvases, inline SVGs and common CSS backgrounds. It handles late-loading images, repainted canvases and many hover popups. It shows HTTP and HTTPS links only. It ignores embedded login credentials and non-web payloads. Always review the destination before opening a link.

Chrome restricts access to certain pages and images. Very small or blurred codes may also fail to decode. The extension runs on Chrome 121 or later.

## Privacy and permissions

Automatic detection needs access to matching web pages to find images and display the link. The separate `activeTab` permission is used for the visible-area scan that you request. QR decoding happens on your device. There is no analytics service or saved scan history.

Some images may be requested again from their original host. For details on image loading, screenshots, link handling and retention, see the [privacy policy](PRIVACY.md).

## Build and test

Use Node.js 22 or later, npm and a system `zip` command.

```sh
npm ci
npx playwright install chromium
npm test
npm run package
```

To run the local build, open `chrome://extensions`, turn on Developer mode, press **Load unpacked** and choose the generated `extension/` directory. Refresh any tabs that were open before installation. Keep the directory in place while it is loaded. Disable the development copy before installing another distribution of the extension.

- `npm run build` type-checks TypeScript and bundles the Manifest V3 content script and service worker.
- `npm test` loads the actual extension into an isolated Chrome for Testing profile. The test pages and QR codes are generated locally.
- `npm run package` creates a versioned ZIP with the manifest at its root.
- `npm run store:assets` captures the real card on example pages in English and Simplified Chinese and checks the destination in each screenshot. It needs Chrome for Testing with the corresponding UI locales.

The extension uses the browser's BarcodeDetector where available and bundles [jsQR](https://github.com/cozmo/jsQR) as a local fallback. The package includes jsQR’s Apache 2.0 license.
