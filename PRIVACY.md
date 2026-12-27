# QR Sidecar privacy policy

Effective December 27, 2026

QR Sidecar finds QR codes on web pages and displays a link you can open or copy. The extension decodes QR codes locally. It has no developer-operated scanning service, analytics, advertising, or account system.

## What the extension processes

- **Automatic detection.** On HTTP and HTTPS pages where you allow it to run, QR Sidecar inspects visible images, canvas pixels, SVGs and backgrounds, including in matching frames. It uses page events such as hovering and scrolling to detect newly visible codes and position the link card. It processes candidate pixels and decoded URLs in memory on your device.
- **On-demand scan.** Clicking the toolbar icon or using the shortcut requests a screenshot of the visible area of the active tab. This may include sensitive content currently on screen. QR Sidecar checks the active tab and page URL to avoid showing results on another page, decodes the screenshot locally, and returns matching links and positions to the page's extension script. The extension does not save the screenshot or send it to the website or a server.
- **Opening and copying.** QR Sidecar displays HTTP and HTTPS destinations. You choose whether to visit them. Clicking a link opens the destination in a new tab, which makes a normal browser request to that site. Choosing Copy writes the full link to the system clipboard. The extension does not read your clipboard.

## Network requests and sharing

The extension does not upload page contents, screenshots, decoded links or browsing history to its developer or a QR scanning provider. To read a background image or a clearly identified QR image, Chrome may request the image again from its original URL. Cross-origin retries use anonymous CORS requests without a referrer. As with loading an image on a website, its host may receive network information such as your IP address and the requested image URL.

QR Sidecar does not sell user data, use it for advertising, or share it for unrelated purposes. Its use of data is limited to providing the QR link feature described here and follows the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data) and its Limited Use requirements.

## Retention and control

The extension does not maintain a scan database or log browsing activity. Page-level results are held in memory for that document and are discarded when the document is unloaded. Your browser may retain its ordinary cache or history for sites you visit, and copied text may remain in your system clipboard. These are controlled by your browser and operating system.

You can restrict QR Sidecar’s site access, disable it or remove it in Chrome's extension settings. Do not use the manual scan when you do not want visible information processed.

## Contact

For questions about this policy, use the [QR Sidecar issue tracker](https://github.com/GabrielDrapor/qr-sidecar/issues) or the support contact on the Chrome Web Store listing. Please omit private QR codes, credentials and personal links from public reports.

---

## 简体中文

QR Sidecar 在本机识别网页中的二维码，让你查看、打开或复制网址。自动识别会读取允许访问的网页及其子框架中可见的图片、画布、SVG 和背景图，并响应悬停、滚动等操作来更新卡片位置。只有点击工具栏图标或使用快捷键时，扩展才会截取当前标签页的可见区域。截图可能包含屏幕上的敏感内容，扩展仅在本机内存中识别，并核对当前标签页与网址，避免将结果显示到其他页面。

扩展不会向开发者或扫码服务上传网页、截图、网址或浏览历史。浏览器有时会从原图片地址重新加载背景图或明确标注的二维码。跨域重试使用匿名请求，不发送来源页面地址。图片服务器仍可能收到 IP 地址及所请求的图片网址。扩展不会出售数据、用于广告或将其分享给无关第三方。

扩展不会自动访问识别出的链接。点击网址才会打开目标网站，点击复制才会写入系统剪贴板。扩展不读取剪贴板，不保存截图或扫码历史。页面内的临时识别结果随文档卸载而释放。浏览器缓存、访问历史及剪贴板由浏览器和操作系统管理。你可以在 Chrome 的扩展设置中限制访问范围、停用或移除 QR Sidecar。

如有疑问，可在 [GitHub 反馈](https://github.com/GabrielDrapor/qr-sidecar/issues)，或使用 Chrome 网上应用店中的支持入口。公开反馈请勿附上私人二维码、登录信息或个人链接。
