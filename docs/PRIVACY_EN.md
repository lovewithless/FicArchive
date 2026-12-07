# FicArchive Privacy Policy

Scope: Android and Web v1.1.4 public edition (Android Build 46). Public privacy notice updated December 7, 2026. This policy describes data processing in the public edition; see the latest notice in this repository.

## Local-first design

FicArchive is a personal fiction library manager. It does not provide fiction reading, public fiction downloads, archive distribution or sharing services, scrape AO3, or require an AO3 account. The application is designed not to upload users' fiction files, library databases, reading records, or notes to the developer. There are no project-operated library accounts, advertisements, or analytics tracking services. Android data is stored in the app sandbox; web data is stored locally in the current browser and site origin using IndexedDB and related storage. Libraries are not automatically shared between sites, browsers, or devices.

Work-list browsing position (including recent filters, shelves, page numbers and scroll offsets) is stored only on the current device/site in local storage. It is not uploaded or included in library backups. Clearing app or site data removes this preference.

## Network features you choose to use

| Feature | Information that may be transmitted and recipients |
|---|---|
| Optional online translation | Selected titles, summaries, fandoms, categories, relationships, characters, archive warnings, and additional tags are sent to your configured DeepSeek, OpenAI, Gemini, or OpenAI-compatible endpoint. Your configured API credentials authenticate requests. Automatic translation does not send story text, author account names, or personal notes, and does not create translated editions. Manual test translations send the text you enter; do not enter story text or sensitive information. Charges, processing, and retention are governed by your chosen third party. |
| HTTPS-hosted images | After you explicitly authorize them, image servers may receive request URLs, IP addresses, browser information, and other network connection information. Disabled by default; avoid untrusted image sources. |
| Android file permissions and Google Drive | The system file picker accesses files available through your own account. Entering, parsing, or downloading other people's sharing links is not supported. No shared fiction archive downloads or Google Drive API key are required or provided. Folder authorization depends on the system and file provider. Scanning, linking, and reading uncached files may use the network and mobile data. |
| External readers | When you select Read, Android passes the selected file to a compatible installed reader. The Web edition has no Read button on work cards; users open their original fiction files themselves. Readers process data under their own policies. FicArchive does not provide a built-in reading service. |
| Web hosting | Visiting the site requires requests for static assets. The official site is hosted on GitHub Pages (https://lovewithless.github.io/FicArchive/). GitHub may process browser information and access records and logs visitors' IP addresses for security purposes. See the [GitHub General Privacy Statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement). These access records are not uploads of the library database. |

## API credentials and backups

On Android, API credentials you choose to save are managed separately by provider using local protection through Android Keystore. On the web, API keys are held only in the current page's session memory and must be configured again after closing or reloading the page. Do not send API keys, signing keys, or real libraries to the maintainer. You are responsible for safeguarding backups you export. Backups may contain library metadata, personal records, translation caches, settings, and file paths or association hints, but do not include original fiction files, API keys, or system file permissions. Necessary file permissions and links must be re-established after restoring on another device. Backups and screenshots may contain private information; do not upload them publicly.

## Managing and deleting data

Use the application's controls to manage records, clear caches, delete records, and restore backups. Revoking system file access, clearing app data or web site storage, or uninstalling the app may cause data loss; back up first. Deleting local library records does not delete information already processed by third-party services. Contact those services to manage their data.

## Feedback

Use [GitHub Issues](https://github.com/lovewithless/FicArchive/issues) for ordinary feedback. Do not submit private information. Remove private paths, account details, fiction content, credentials, and other personal information before reporting problems. For security issues, see [SECURITY.md](SECURITY.md). FicArchive is not affiliated with AO3, OTW, Google, or the API providers.


### Global UI CSS

Global CSS, skin settings and local decoration assets are stored on the device and can travel in user-initiated skin exports or library backups. HTTPS image rules in global and card CSS require explicit device-local permission in the skin editor and must pass safety checks. Permission is not carried by imported/exported skins or backups; preview may temporarily request images. Third-party hosts may receive IP and other connection information. Remote stylesheets and scripts remain blocked. The global CSS pause state remains on the device. Skins, assets and fonts are not automatically uploaded.
