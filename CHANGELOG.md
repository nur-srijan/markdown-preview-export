# Changelog

## [2.0.0] - 2026-12-28

### 🚀 New Features (Major Changes)

- **Mermaid Diagrams**: Fenced `mermaid` code blocks now render as diagrams in the Enhanced Preview, exported HTML, and exported PDF (other code blocks continue using `highlight.js`).
  - **Offline & Bundled**: Vendors Mermaid 11 locally (`assets/vendor/mermaid/mermaid.min.js`), loads it only when a document contains Mermaid diagrams, and inlines it into exported HTML for offline viewing.
  - **Theme-Aware Rendering**: Diagrams in Enhanced Preview and exported HTML automatically adapt to VS Code light/dark themes and OS `prefers-color-scheme` changes.
  - **PDF Export Support**: Waits for diagrams to finish rendering before printing, uses a clean light theme with vector SVG labels (`htmlLabels: false`), and avoids page breaks inside diagram blocks.
- **Interactive Zoom & Pan Viewer**: Added a lightbox zoom modal (`#preview-zoom-modal`) for both Mermaid diagrams (via the **Zoom** button or clicking the diagram) and standalone images (`img:not(.emoji)`):
  - Supports Zoom In / Zoom Out / Reset (`20%`–`600%`), mouse-wheel zoom, drag-to-pan, and closing via the close button, `Esc`, or clicking the backdrop.
  - Automatically omitted from PDF exports.

### ✨ Improvements

- **Diagram & Image Sizing**:
  - Styled Mermaid blocks as centered cards (`max-width: 88%`, `margin: 1.5em auto`, horizontal scroll fallback) with dynamic container fitting so small diagrams stay compact while large diagrams expand cleanly without collapsing.
  - Applied standard document margins (`max-width: 88%` in preview/HTML, `85%` in PDF) to standalone images while preserving inline sizing for emojis, table images, and alert images.
- **Documentation & Examples**: Updated `README.md` (including the refreshed demo asset) and added `example-mermaid.md` with sample diagrams.

### 🔒 Security & Dependencies

- **Mermaid Sanitization**: HTML-escapes diagram source before insertion and initializes Mermaid with `securityLevel: 'strict'`.
- **Vulnerability Fixes**: Updated `sanitize-html` (`^2.17.7`), `puppeteer-core` (`^24.43.1`), and lockfile dependencies (`brace-expansion`, `browserslist`, `fast-uri`, `ip-address`, `js-yaml`, `linkify-it`, `nanoid`, `postcss`, `qs`, `undici`) to remediate reported security advisories.

## [1.3.0](https://marketplace.visualstudio.com/items?itemName=nur-srijan.markdown-rich-preview&version=1.3.0) - 2026-06-30

### 🚀 New Features

- System Theme Auto-detection (for HTML Exports):

    - When you export to HTML, the page will now auto-detect the user's system preferences using standard CSS variables and media queries.
    - If the system is in Dark mode, the entire document (background, typography, code block container, and headers) will dynamically switch to a dark theme, and github-dark.min.css will be loaded.
    - If the system is in Light mode, it uses a clean GitHub-style light theme with light code blocks and github.min.css.
    - It dynamically listens for changes to the system theme (prefers-color-scheme), so it updates instantly if you switch your OS theme.

### 🐛 Bug Fixes

- Reverted page-break-inside avoiding for code blocks to fix inconveniences for long code blocks.
- Fixed incorrect rendering of box-shadow as grey border.
- Fixed missing background after page break.
- Hid the copy-to-clipboard button (.copy-button { display: none !important; }) from exported PDFs


## [1.2.2](https://marketplace.visualstudio.com/items?itemName=nur-srijan.markdown-rich-preview&version=1.2.2) - 2026-04-21

- Version bump due to internal changes.

## [1.2.1](https://marketplace.visualstudio.com/items?itemName=nur-srijan.markdown-rich-preview&version=1.2.1) - 2026-04-21
### 🐛 Bug Fixes

- **Theme Support**: Fixed an issue where the preview was not loading on some systems.
- **Code Block Theme**: Fixed an issue where the code block theme was not loading on some systems.
- **Dependencies**: Updated dependencies to fix CVEs.

## [1.2.0](https://marketplace.visualstudio.com/items?itemName=nur-srijan.markdown-rich-preview&version=1.2.0) - 2026-01-21
### 🚀 New Features

- **Advanced GFM Support**: Added support for Footnotes, Task Lists, and automatically generated Heading IDs for easier section linking.
- **Front Matter Rendering**: YAML front matter is now correctly parsed and rendered as a clean, GitHub-style table at the top of the preview.
- **Theme Awareness**: Tables and front matter now dynamically adapt to VS Code's light and dark themes using native CSS variables.
- **Enhanced Security**: Implemented robust HTML sanitization to ensure safe rendering of untrusted markdown content.
- **Community Documentation**: Added `SECURITY.md`, `CONTRIBUTING.md`, and `CODE_OF_CONDUCT.md` to foster a better open-source environment.

### 🐛 Bug Fixes

- **Local Image Loading**: Fixed `401 Unauthorized` errors when loading local relative images (e.g., `assets/image.png`) in the webview by correctly configuring `localResourceRoots`.
- **Renderer Compatibility**: Updated extension to work seamlessly with `marked` v15 renderer API changes.

## [1.1.2](https://marketplace.visualstudio.com/items?itemName=nur-srijan.markdown-rich-preview&version=1.1.2) - 2025-09-03
### 🐛 Bug Fixes

- Improve browser launch reliability with multi-strategy Puppeteer initialization

## [1.1.0](https://marketplace.visualstudio.com/items?itemName=nur-srijan.markdown-rich-preview&version=1.1.0) - 2025-07-24
### 🚀 New Features

- 🎨 Emojis are now visible in exported PDFs: Emoji characters are automatically replaced with Twemoji SVG images during PDF export, ensuring consistent emoji rendering across all platforms.

### 🐛 Bug Fixes

- 🐛 General optimizations and code improvements.
- 📦 Extension size significantly reduced: Minified from ~38MB to ~7MB for faster installs and updates!

All notable changes to this project will be documented in this file.

---

## [1.0.3](https://marketplace.visualstudio.com/items?itemName=nur-srijan.markdown-rich-preview&version=1.0.3) - 2025-07-07
### Fixed

- 🐛 Fixed some internal issues.

## [1.0.2](https://marketplace.visualstudio.com/items?itemName=nur-srijan.markdown-rich-preview&version=1.0.2) - 2025-07-06
### Added

- 🌃 Dark theme support for the code blocks.
- 📄 Created discussions page for general questions and ideas.

### Fixed

- 🐛 Fixed an issue where the preview was not loading on some systems.
- 🐛 Fixed some components that were broken.

## [1.0.1](https://marketplace.visualstudio.com/items?itemName=nur-srijan.markdown-rich-preview&version=1.0.1) - 2025-07-06
### Added

- 🧩 Support for VSCode forks (e.g. VSCodium) with OpenVSX.
- 📄 Added Issue templates for bug reports and feature requests on GitHub.

### Fixed

- 🐛 Fixed an issue where the preview was not loading on some systems.

## [1.0.0](https://marketplace.visualstudio.com/items?itemName=nur-srijan.markdown-rich-preview) - 2025-06-16
### 🚀 Initial Release

- ✨ Rich, GitHub-style Markdown preview inside VS Code.
- 📄 Export Markdown to beautifully styled **PDF** and **HTML** files.
- ⚡ Real-time rendering with syntax highlighting for code blocks.
- 📱 Responsive preview design — looks sharp across all screen sizes.
- 💡 Seamless integration with VS Code, no external tools required.
- 🧮 LaTeX rendering support via KaTeX.

---

## [Planned]
### 🚧 Coming Soon

- 🧜‍♀️ Support for **PlantUML**.
- 🎨 Support for custom themes.
- ⚡ Fixing possible performance issues, memory leaks and other bugs.
- 🚀 Support for JetBrains, Vim, Sublime Text (as standalone tools or plugins).
- 🤖 AI-powered README and Changelog generation based on workspace analysis.
