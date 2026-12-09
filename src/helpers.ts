import * as process from 'process';
import * as path from 'path';
import { Marked } from 'marked';
import hljs from 'highlight.js';
import twemoji from 'twemoji';
import markedKatex from 'marked-katex-extension';
import markedAlert from 'marked-alert';
import markedFootnote from 'marked-footnote';
import { gfmHeadingId } from 'marked-gfm-heading-id';
import * as yaml from 'js-yaml';
import sanitizeHtml from 'sanitize-html';

export function getChromeExecutableCandidates(): string[] {
    const candidates: Array<string> = [];
    const platform = process.platform;
    if (platform === 'linux') {
        candidates.push(
            '/usr/bin/google-chrome-stable',
            '/usr/bin/google-chrome',
            '/usr/bin/chromium',
            '/usr/bin/chromium-browser',
            '/snap/bin/chromium',
            '/opt/google/chrome/chrome',
            '/usr/bin/brave'
        );
    } else if (platform === 'darwin') {
        candidates.push(
            '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
            '/Applications/Chromium.app/Contents/MacOS/Chromium',
            '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
            '/Applications/Comet.app/Contents/MacOS/Comet'
        );
    } else if (platform === 'win32') {
        candidates.push(
            'C:/Program Files/Google/Chrome/Application/chrome.exe',
            'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
            'C:/Program Files/Chromium/Application/chrome.exe',
            'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',
            'C:/Program Files/Comet/Comet.exe'
        );
    }

    const envPaths = [
        process.env.PUPPETEER_EXECUTABLE_PATH,
        process.env.CHROME_PATH
    ].filter((p): p is string => !!p && p.length > 0);
    return [...envPaths, ...candidates].filter((p, idx, arr) => arr.indexOf(p) === idx);
}

function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function mermaidLibraryTag(vendor: string | undefined, inlineMermaidJs?: string): string {
    if (inlineMermaidJs) {
        const safe = inlineMermaidJs.replace(/<\/script/gi, '<\\/script');
        return `<script>${safe}</script>`;
    }
    if (vendor) {
        return `<script src="${vendor}/mermaid/mermaid.min.js"></script>`;
    }
    return '';
}

function mermaidBootScript(isForPdf: boolean): string {
    const lightScript = isForPdf
        ? 'var light = true;'
        : `var isVSCode = document.body.classList.contains('vscode-light') || document.body.classList.contains('vscode-dark') || document.body.classList.contains('vscode-high-contrast');
        var light = isVSCode ? document.body.classList.contains('vscode-light') : !window.matchMedia('(prefers-color-scheme: dark)').matches;`;

    return `<script>
window.renderMermaid = async function () {
    try {
        if (!window.mermaid) {
            return;
        }
        var nodes = Array.prototype.slice.call(document.querySelectorAll('.mermaid'));
        if (!nodes.length) {
            return;
        }
        nodes.forEach(function (el) {
            if (!el.dataset.source) {
                el.dataset.source = el.textContent;
            }
            el.removeAttribute('data-processed');
            el.textContent = el.dataset.source;
        });
        ${lightScript}
        window.mermaid.initialize({
            startOnLoad: false,
            securityLevel: 'strict',
            theme: light ? 'default' : 'dark',
            htmlLabels: ${isForPdf ? 'false' : 'true'},
            flowchart: { htmlLabels: ${isForPdf ? 'false' : 'true'} }
        });
        await window.mermaid.run({ nodes: nodes });
        nodes.forEach(function (el) {
            var svg = el.querySelector('svg');
            if (!svg) {
                return;
            }
            svg.style.width = '100%';
            var block = el.closest('.mermaid-block');
            if (block && svg.style.maxWidth) {
                var maxW = parseFloat(svg.style.maxWidth);
                if (maxW && !isNaN(maxW)) {
                    block.style.maxWidth = 'min(88%, ' + Math.max(maxW + 48, 160) + 'px)';
                }
            }
        });
    } catch (err) {
        console.error(err);
    } finally {
        window.__mermaidReady = true;
    }
};
${isForPdf ? 'window.renderMermaid();' : ''}
</script>`;
}


export function getHtmlForWebview(
    markdownContent: string,
    isForPdf: boolean = false,
    assetBase?: string,
    documentPath?: string,
    workspaceRoot?: string,
    imageResolver?: (href: string) => string,
    cspSource?: string,
    inlineMermaidJs?: string
): string {
    const marked = new Marked();
    const renderer = new marked.Renderer();

    renderer.image = ({ href, title, text }: { href: string | null, title: string | null, text: string }) => {
        if (!href) {
            return `<img src="" alt="${text}" title="${title || ''}">`;
        }

        let resolvedHref = href;

        // Resolve absolute paths (starting with /) relative to workspace root
        if (href.startsWith('/') && workspaceRoot) {
            resolvedHref = path.join(workspaceRoot, href);
        }
        // Resolve relative paths relative to document directory
        else if (!href.startsWith('/') && !href.match(/^[a-z]+:\/\//i) && documentPath) {
            const documentDir = path.dirname(documentPath);
            resolvedHref = path.resolve(documentDir, href);
        }

        // Use custom resolver if provided, but ONLY for local resources
        if (imageResolver && !resolvedHref.match(/^[a-z]+:\/\//i)) {
            resolvedHref = imageResolver(resolvedHref);
        } else if (path.isAbsolute(resolvedHref) && !resolvedHref.startsWith('http') && !imageResolver) {
            // Default to file:// for absolute paths if no resolver provided (mainly for exports)
            // Encode the path to handle spaces and special characters
            const encodedPath = resolvedHref.split(path.sep).map(segment => encodeURIComponent(segment)).join('/');
            resolvedHref = `file://${encodedPath.startsWith('/') ? '' : '/'}${encodedPath}`;
        }

        return `<img src="${resolvedHref}" alt="${text}" title="${title || ''}">`;
    };

    renderer.code = ({ text: code, lang: language }: { text: string, lang?: string }) => {
        const lang = language || 'plaintext';
        if (lang.trim().split(/\s+/)[0].toLowerCase() === 'mermaid') {
            const zoomButton = !isForPdf
                ? `<button class="mermaid-zoom-btn" type="button" title="Zoom Diagram" aria-label="Zoom Diagram" onclick="zoomMermaid(this)"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"></polyline><polyline points="9 21 3 21 3 15"></polyline><line x1="21" y1="3" x2="14" y2="10"></line><line x1="3" y1="21" x2="10" y2="14"></line></svg><span>Zoom</span></button>`
                : '';
            return `<div class="mermaid-block">${zoomButton}<div class="mermaid">${escapeHtml(code)}</div></div>`;
        }
        try {
            const validLanguage = hljs.getLanguage(lang) ? lang : 'plaintext';
            const highlightedCode = hljs.highlight(code, { language: validLanguage }).value;

            return `
                <div class="code-block">
                    <div class="code-header">
                        <span class="language">${lang}</span>
                        <button class="copy-button" onclick="copyToClipboard(this)" title="Copy to clipboard">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                            </svg>
                        </button>
                    </div>
                    <pre><code class="hljs language-${validLanguage}">${highlightedCode}</code></pre>
                </div>
            `;
        } catch (e) {
            return `
                <div class="code-block">
                    <div class="code-header">
                        <span class="language">${lang}</span>
                        <button class="copy-button" onclick="copyToClipboard(this)" title="Copy to clipboard">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                            </svg>
                        </button>
                    </div>
                    <pre><code>${code}</code></pre>
                </div>
            `;
        }
    };


    // Use plugins instead of setOptions for better stability
    marked.use(markedKatex({
        throwOnError: false,
        nonStandard: true,
        output: 'html'
    }));

    marked.use(markedAlert());
    marked.use(markedFootnote());
    marked.use(gfmHeadingId());

    marked.use({
        renderer,
        gfm: true,
        breaks: false,
    });

    // Extract and parse front matter
    let frontMatterTable = '';
    let processedMarkdown = markdownContent;

    const frontMatterRegex = /^---\n([\s\S]*?)\n---\n/;
    const match = markdownContent.match(frontMatterRegex);

    if (match) {
        try {
            const frontMatterYaml = match[1];
            const frontMatterData = yaml.load(frontMatterYaml) as Record<string, any>;

            if (frontMatterData && Object.keys(frontMatterData).length > 0) {
                frontMatterTable = '<div class="front-matter"><div class="front-matter-title">Front Matter</div><table>';
                for (const [key, value] of Object.entries(frontMatterData)) {
                    const displayValue = Array.isArray(value) ? value.join(', ') : String(value);
                    frontMatterTable += `<tr><td><strong>${key}</strong></td><td>${displayValue}</td></tr>`;
                }
                frontMatterTable += '</table></div>';
            }

            // Remove front matter from markdown
            processedMarkdown = markdownContent.replace(frontMatterRegex, '');
        } catch (e) {
            // If YAML parsing fails, leave the content as-is
            console.warn('Failed to parse front matter:', e);
        }
    }

    // Fix math block spacing: Ensure empty line before $$
    // This fixes the issue where $$ block following text directly is treated as inline or ignored
    processedMarkdown = processedMarkdown.replace(/([^\n])\n(\$\$)/g, '$1\n\n$2');

    let htmlContent = marked.parse(processedMarkdown) as string;

    if (frontMatterTable) {
        htmlContent = frontMatterTable + htmlContent;
    }

    // Sanitize the HTML content
    // We need to allow specific tags and attributes for KaTeX and highlighting
    // Sanitize the HTML content
    // We need to allow specific tags and attributes for KaTeX and highlighting
    htmlContent = sanitizeHtml(htmlContent, {
        allowedTags: sanitizeHtml.defaults.allowedTags.concat([
            'math', 'semantics', 'mrow', 'mi', 'mo', 'mn', 'msup', 'sub', 'sup', 'annotation', 'mtable', 'mtr', 'mtd', 'none', 'mpadded', 'mphantom', 'maligngroup', 'malignmark',
            'svg', 'path', 'rect', 'span', 'style', 'link', 'div', 'button', 'use', 'img',
            'defs', 'linearGradient', 'radialGradient', 'stop', 'clipPath', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text', 'tspan', 'g', 'symbol', 'marker', 'mask', 'pattern', 'foreignObject'
        ]),
        allowedAttributes: {
            ...sanitizeHtml.defaults.allowedAttributes,
            '*': ['style', 'class', 'id', 'title', 'aria-hidden', 'aria-label', 'data-copy-text', 'onclick'],
            'button': ['class', 'id', 'title', 'aria-label', 'onclick', 'type'],
            'div': ['class', 'id', 'style'],
            'p': ['class', 'id', 'style'],
            'span': ['class', 'id', 'style'],
            'li': ['class', 'id', 'style'],
            'input': ['type', 'checked', 'disabled', 'class'],
            'section': ['class', 'id'],
            'ol': ['start', 'class', 'id'],
            'sup': ['id', 'class'],
            'svg': ['xmlns', 'viewBox', 'fill', 'stroke', 'stroke-width', 'width', 'height', 'preserveAspectRatio', 'version'],
            'path': ['d', 'fill', 'stroke', 'stroke-width', 'transform'],
            'rect': ['x', 'y', 'width', 'height', 'rx', 'ry', 'fill', 'stroke', 'stroke-width'],
            'circle': ['cx', 'cy', 'r', 'fill', 'stroke', 'stroke-width'],
            'ellipse': ['cx', 'cy', 'rx', 'ry', 'fill', 'stroke', 'stroke-width'],
            'line': ['x1', 'y1', 'x2', 'y2', 'stroke', 'stroke-width'],
            'polyline': ['points', 'fill', 'stroke', 'stroke-width'],
            'polygon': ['points', 'fill', 'stroke', 'stroke-width'],
            'linearGradient': ['id', 'gradientUnits', 'x1', 'y1', 'x2', 'y2', 'gradientTransform', 'spreadMethod'],
            'radialGradient': ['id', 'gradientUnits', 'cx', 'cy', 'r', 'fx', 'fy', 'gradientTransform', 'spreadMethod'],
            'stop': ['offset', 'stop-color', 'stop-opacity'],
            'use': ['href', 'x', 'y', 'width', 'height', 'fill'],
            'text': ['x', 'y', 'dx', 'dy', 'text-anchor', 'fill', 'font-family', 'font-size', 'font-weight'],
            'tspan': ['x', 'y', 'dx', 'dy', 'fill'],
            'g': ['fill', 'stroke', 'stroke-width', 'transform', 'clip-path', 'mask', 'filter'],
            'marker': ['id', 'markerWidth', 'markerHeight', 'refX', 'refY', 'orient', 'markerUnits'],
            'mask': ['id', 'x', 'y', 'width', 'height', 'maskUnits', 'maskContentUnits'],
            'pattern': ['id', 'x', 'y', 'width', 'height', 'patternUnits', 'patternContentUnits', 'preserveAspectRatio', 'viewBox', 'patternTransform'],
            'img': ['src', 'alt', 'title', 'width', 'height'],
            'a': ['href', 'title', 'target'],
            'link': ['rel', 'href', 'type']
        },
        allowedSchemes: ['http', 'https', 'ftp', 'mailto', 'tel', 'file', 'data', 'webview-uri', 'vscode-resource', 'vscode-webview-resource'],
        allowedSchemesByTag: {
            'img': ['http', 'https', 'file', 'data', 'webview-uri', 'vscode-resource', 'vscode-webview-resource'],
            'link': ['http', 'https', 'file', 'webview-uri', 'vscode-resource', 'vscode-webview-resource']
        },
        allowProtocolRelative: false,
        allowVulnerableTags: true, // Allow style tags for KaTeX
        parser: {
            lowerCaseTags: false,
            lowerCaseAttributeNames: false
        }
    });

    if (isForPdf) {
        htmlContent = twemoji.parse(htmlContent, {
            folder: 'svg',
            ext: '.svg',
            base: 'https://cdnjs.cloudflare.com/ajax/libs/twemoji/14.0.2/'
        }) as string;
    }

    let vendor = assetBase ? assetBase.replace(/\/$/, '') : undefined;
    if (vendor && vendor.startsWith('file://')) {
        const urlPart = vendor.substring(7);
        const encodedPath = urlPart.split('/').map(segment => encodeURIComponent(segment)).join('/');
        vendor = `file://${encodedPath.startsWith('/') ? '' : '/'}${encodedPath}`;
    }

    const hasMermaid = htmlContent.includes('class="mermaid"');
    const mermaidMarkup = hasMermaid
        ? `${mermaidLibraryTag(vendor, inlineMermaidJs)}\n${mermaidBootScript(isForPdf)}`
        : '';

    return `<!DOCTYPE html>
<html lang="en"${isForPdf ? ' data-export="pdf"' : ''}>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${cspSource || '*'} 'self' data: https: file:; script-src ${cspSource || '*'} 'unsafe-inline' 'unsafe-eval' file:; style-src ${cspSource || '*'} 'unsafe-inline' https: file:; font-src ${cspSource || '*'} https: file:;">
    <title>Markdown: Rich Preview</title>
    ${!isForPdf ? `
    <link id="highlight-css-light" rel="stylesheet" href="${vendor ? vendor + '/highlight/styles/github.min.css' : 'https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.8.0/styles/github.min.css'}" disabled>
    <link id="highlight-css-dark" rel="stylesheet" href="${vendor ? vendor + '/highlight/styles/github-dark-dimmed.min.css' : 'https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.8.0/styles/github-dark-dimmed.min.css'}">
    ` : `
    <link rel="stylesheet" href="${vendor ? vendor + '/highlight/styles/github.min.css' : 'https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.8.0/styles/github.min.css'}">
    `}
    <link rel="stylesheet" href="${vendor ? vendor + '/katex/katex.min.css' : 'https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.css'}" onerror="console.error('Failed to load KaTeX CSS:', this.href)">
    <script>
        // Highlighting is done on the extension side during markdown parsing.
        // No browser-side initialization of highlight.js is needed.

        // Copy to clipboard function
        function copyToClipboard(button) {
            const codeBlock = button.closest('.code-block');
            const code = codeBlock.querySelector('code').textContent;
            navigator.clipboard.writeText(code).then(() => {
                const originalText = button.textContent;
                button.textContent = 'Copied!';
                button.style.backgroundColor = '#4CAF50';
                button.style.color = 'white';
                setTimeout(() => {
                    button.textContent = originalText;
                    button.style.backgroundColor = '';
                    button.style.color = '';
                }, 2000);
            }).catch(err => {
                console.error('Failed to copy: ', err);
            });
        }
    </script>
    <style>
        ${isForPdf ? `
        @media print {
            h1, h2, h3 {
                page-break-before: auto;
            }
            figure, table {
                page-break-inside: avoid;
            }
            pre, code {
                background-color: #f6f8fa !important;
                color: #24292e !important;
                overflow: visible !important;
                white-space: pre-wrap !important;
                overflow-wrap: break-word !important;
            }
            .code-block {
                background-color: #f6f8fa !important;
                box-shadow: none !important;
                border: 1px solid #eaecef !important;
                overflow: visible !important;
            }
            .code-header {
                background-color: #eaecef !important;
                border-bottom: 1px solid #eaecef !important;
            }
            .copy-button,
            .mermaid-zoom-btn,
            .preview-zoom-overlay {
                display: none !important;
            }
            .hljs {
                background: #f6f8fa !important;
                color: #24292e !important;
            }
            .mermaid-block {
                page-break-inside: avoid;
                background-color: transparent !important;
                border: 1px solid #eaecef !important;
                box-shadow: none !important;
                max-width: 85% !important;
                margin: 1.5em auto !important;
            }
            img:not(.emoji) {
                max-width: 85% !important;
                margin: 1.5em auto !important;
                page-break-inside: avoid !important;
                box-shadow: none !important;
            }
            hr {
                page-break-after: auto;
            }
        }
        ` : ''}
        :root {
            --preview-bg: #ffffff;
            --preview-fg: #24292e;
            --code-bg: #f6f8fa;
            --code-header-bg: #eaecef;
            --code-fg: #24292e;
            --border-color: #eaecef;
            --link-color: #0366d6;
            --blockquote-fg: #6a737d;
            --blockquote-border: #dfe2e5;
            --table-row-border: #dfe2e5;
            --table-row-bg: #ffffff;
            --table-zebra-bg: #f6f8fa;
            --button-border: #ccc;
            --button-hover-bg: #e9e9e9;
        }

        ${!isForPdf ? `
        @media (prefers-color-scheme: dark) {
            :root {
                --preview-bg: #0d1117;
                --preview-fg: #c9d1d9;
                --code-bg: #161b22;
                --code-header-bg: #21262d69;
                --code-fg: #c9d1d9;
                --border-color: #30363d;
                --link-color: #58a6ff;
                --blockquote-fg: #8b949e;
                --blockquote-border: #30363d;
                --table-row-border: #30363d;
                --table-row-bg: #0d1117;
                --table-zebra-bg: #161b22;
                --button-border: #30363d;
                --button-hover-bg: #30363d;
            }
        }
        ` : ''}

        body.vscode-light {
            --preview-bg: var(--vscode-editor-background);
            --preview-fg: var(--vscode-editor-foreground);
            --code-bg: var(--vscode-textCodeBlock-background, var(--vscode-editor-background));
            --code-header-bg: var(--vscode-editorGroupHeader-tabsBackground, var(--vscode-editor-background));
            --code-fg: var(--vscode-editor-foreground);
            --border-color: var(--vscode-editorGroup-border, #eaecef);
            --link-color: var(--vscode-textLink-foreground, #0366d6);
            --blockquote-fg: var(--vscode-descriptionForeground, #6a737d);
            --blockquote-border: var(--vscode-editorGroup-border, #dfe2e5);
            --table-row-border: var(--vscode-editorGroup-border, #dfe2e5);
            --table-row-bg: var(--vscode-editor-background, #ffffff);
            --table-zebra-bg: var(--vscode-list-hoverBackground, #f6f8fa);
            --button-border: var(--vscode-button-border, #ddd);
            --button-hover-bg: var(--vscode-button-secondaryHoverBackground, #e9e9e9);
        }

        body.vscode-dark, body.vscode-high-contrast {
            --preview-bg: var(--vscode-editor-background);
            --preview-fg: var(--vscode-editor-foreground);
            --code-bg: var(--vscode-textCodeBlock-background, var(--vscode-editor-background));
            --code-header-bg: var(--vscode-editorGroupHeader-tabsBackground, var(--vscode-editor-background));
            --code-fg: var(--vscode-editor-foreground);
            --border-color: var(--vscode-editorGroup-border, #eaecef);
            --link-color: var(--vscode-textLink-foreground, #0366d6);
            --blockquote-fg: var(--vscode-descriptionForeground, #6a737d);
            --blockquote-border: var(--vscode-editorGroup-border, #dfe2e5);
            --table-row-border: var(--vscode-editorGroup-border, #dfe2e5);
            --table-row-bg: var(--vscode-editor-background, #ffffff);
            --table-zebra-bg: var(--vscode-list-hoverBackground, #f6f8fa);
            --button-border: var(--vscode-button-border, #ddd);
            --button-hover-bg: var(--vscode-button-secondaryHoverBackground, #e9e9e9);
        }

        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe WPC', 'Segoe UI', system-ui, 'Ubuntu', 'Droid Sans', sans-serif;
            font-size: 14px;
            line-height: 1.6;
            padding: 0 20px;
            background-color: var(--preview-bg);
            color: var(--preview-fg);
        }
        img.emoji {
            height: 1em;
            width: 1em;
            margin: 0 .05em 0 .1em;
            vertical-align: -0.1em;
            display: inline;
        }
        h1, h2, h3, h4, h5, h6 {
            font-weight: 600;
            margin-top: 24px;
            margin-bottom: 16px;
            line-height: 1.25;
        }
        h1 { 
            font-size: 2em; 
            border-bottom: 1px solid var(--border-color); 
            padding-bottom: 0.3em;
            margin-top: 0.67em 0;
        }
        h2 { 
            font-size: 1.5em; 
            border-bottom: 1px solid var(--border-color); 
            padding-bottom: 0.3em;
            margin-top: 1.5em;
        }
        hr {
            border: 0;
            border-bottom: 1px solid var(--border-color);
            margin: 1.5em 0;
        }
        h3 { 
            font-size: 1.25em; 
            margin-top: 1.25em;
        }
        h4 { 
            font-size: 1em; 
            margin-top: 1em;
        }
        a { 
            color: var(--link-color); 
            text-decoration: none; 
        }
        a:hover { 
            text-decoration: underline; 
        }
        strong { 
            font-weight: 600; 
        }
        pre {
            background-color: var(--code-bg);
            overflow: auto;
            margin: 0;
        }
        code {
            font-family: SFMono-Regular, Consolas, 'Liberation Mono', Menlo, monospace;
            padding: 0.2em 0.4em;
            font-size: 90%;
        }
        pre code {
            background-color: transparent;
            padding: 0;
        }
        .code-block {
            position: relative;
            background-color: var(--code-bg);
            border-radius: 6px;
            margin: 1em 0;
            box-shadow: 0 1px 3px rgba(0,0,0,0.1);
            overflow: hidden;
        }
        .code-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 4px 10px;
            background-color: var(--code-header-bg);
            border-top-left-radius: 6px;
            border-top-right-radius: 6px;
        }
        .language {
            color: var(--preview-fg);
            font-size: 0.9em;
            font-family: SFMono-Regular, Consolas, 'Liberation Mono', Menlo, monospace;
        }
        .copy-button {
            padding: 4px 8px;
            font-size: 0.9em;
            color: var(--preview-fg);
            background-color: transparent;
            border: 1px solid var(--border-color);
            border-radius: 4px;
            cursor: pointer;
            transition: all 0.2s;
        }
        .copy-button:hover {
            background-color: var(--button-hover-bg);
            border-color: var(--button-border);
        }
        blockquote {
            margin: 0;
            padding: 0 1em;
            color: var(--blockquote-fg);
            border-left: 0.25em solid var(--blockquote-border);
        }
        ul, ol {
            padding-left: 2em;
        }
        table {
            border-collapse: collapse;
            border-spacing: 0;
            width: 100%;
            overflow: auto;
            margin-bottom: 16px;
        }
        table th {
            font-weight: 600;
        }
        table th, table td {
            padding: 6px 13px;
            border: 1px solid var(--table-row-border);
        }
        table tr {
            background-color: var(--table-row-bg);
            border-top: 1px solid var(--table-row-border);
        }
        table tr:nth-child(2n) {
            background-color: var(--table-zebra-bg);
        }
        img:not(.emoji) {
            max-width: 88%;
            height: auto;
            box-sizing: border-box;
            border-radius: 4px;
        }
        p > img:only-child:not(.emoji),
        p > a:only-child > img:only-child:not(.emoji) {
            display: block;
            margin: 1.5em auto;
            cursor: zoom-in;
            box-shadow: 0 1px 4px rgba(0, 0, 0, 0.08);
            transition: opacity 0.2s;
        }
        p > img:only-child:not(.emoji):hover,
        p > a:only-child > img:only-child:not(.emoji):hover {
            opacity: 0.95;
        }
        table img:not(.emoji) {
            max-width: 100%;
            margin: 0 auto;
            display: inline-block;
            box-shadow: none;
        }
        .markdown-alert img:not(.emoji) {
            max-width: 100%;
            margin: 0.5em auto;
            box-shadow: none;
        }
        /* GitHub-style Alerts */
        .markdown-alert {
            padding: 0.25rem 1rem;
            margin-bottom: 1rem;
            color: inherit;
            border-left: 0.25em solid #dfe2e5;
            border-radius: 6px;
        }
        .markdown-alert-title {
            display: flex;
            align-items: center;
            font-weight: 500;
            line-height: 1;
        }
        .markdown-alert-title svg {
            margin-right: 8px;
        }
        .markdown-alert-note { border-left-color: #0969da; }
        .markdown-alert-note .markdown-alert-title { color: #0969da; }
        .markdown-alert-tip { border-left-color: #1a7f37; }
        .markdown-alert-tip .markdown-alert-title { color: #1a7f37; }
        .markdown-alert-important { border-left-color: #8250df; }
        .markdown-alert-important .markdown-alert-title { color: #8250df; }
        .markdown-alert-warning { border-left-color: #9a6700; }
        .markdown-alert-warning .markdown-alert-title { color: #9a6700; }
        .markdown-alert-caution { border-left-color: #d1242f; }
        .markdown-alert-caution .markdown-alert-title { color: #d1242f; }

        /* Footnotes */
        .footnotes {
            font-size: 12px;
            color: var(--blockquote-fg);
            border-top: 1px solid var(--border-color);
            margin-top: 24px;
        }
        .footnotes ol {
            padding-left: 16px;
        }
        .footnote-backref {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
            margin-left: 4px;
        }

        /* Task Lists */
        ul.contains-task-list {
            list-style-type: none;
            padding-left: 0;
        }
        .task-list-item {
            display: flex;
            align-items: flex-start;
            margin-bottom: 4px;
        }
        .task-list-item input[type="checkbox"] {
            margin: 0.25em 0.5em 0 0;
            vertical-align: middle;
        }

        /* Front Matter */
        .front-matter {
            margin-bottom: 24px;
            border: 1px solid var(--border-color);
            border-radius: 6px;
            padding: 12px;
            background-color: var(--table-zebra-bg);
        }
        .front-matter table {
            margin-bottom: 0;
            border: none;
        }
        .front-matter table tr {
            background-color: transparent;
            border: none;
        }
        .front-matter table td {
            border: none;
            padding: 4px 8px;
        }
        .front-matter-title {
            font-weight: 600;
            margin-bottom: 8px;
            font-size: 12px;
            color: var(--blockquote-fg);
            text-transform: uppercase;
        }
        .mermaid-block {
            position: relative;
            margin: 1.5em auto;
            max-width: 88%;
            background-color: var(--code-bg);
            border: 1px solid var(--border-color);
            border-radius: 6px;
            padding: 1.5em 1em;
            box-sizing: border-box;
            text-align: center;
            overflow-x: auto;
        }
        .mermaid-block .mermaid {
            display: block;
            margin: 0 auto;
            text-align: center;
            cursor: zoom-in;
        }
        .mermaid-block svg {
            max-width: 100%;
            height: auto;
            display: inline-block;
            margin: 0 auto;
        }
        .mermaid-zoom-btn {
            position: absolute;
            top: 8px;
            right: 8px;
            display: inline-flex;
            align-items: center;
            gap: 4px;
            padding: 4px 8px;
            font-size: 12px;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif;
            color: var(--preview-fg);
            background-color: var(--code-header-bg);
            border: 1px solid var(--border-color);
            border-radius: 4px;
            cursor: pointer;
            opacity: 0.75;
            transition: opacity 0.2s, background-color 0.2s;
            z-index: 5;
        }
        .mermaid-block:hover .mermaid-zoom-btn,
        .mermaid-zoom-btn:focus-visible {
            opacity: 1;
        }
        .mermaid-zoom-btn:hover {
            opacity: 1;
            background-color: var(--button-hover-bg);
        }
        .preview-zoom-overlay {
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            z-index: 10000;
            background: rgba(0, 0, 0, 0.78);
            backdrop-filter: blur(6px);
            display: none;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            user-select: none;
        }
        .preview-zoom-overlay.active {
            display: flex;
        }
        .preview-zoom-toolbar {
            position: absolute;
            top: 16px;
            display: inline-flex;
            align-items: center;
            gap: 8px;
            padding: 6px 12px;
            background: var(--code-header-bg, #21262d);
            border: 1px solid var(--border-color, #30363d);
            border-radius: 20px;
            box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4);
            z-index: 10002;
        }
        .preview-zoom-tool-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            padding: 4px 8px;
            font-size: 13px;
            font-family: inherit;
            color: var(--preview-fg, #c9d1d9);
            background: transparent;
            border: none;
            border-radius: 4px;
            cursor: pointer;
            transition: background-color 0.15s, color 0.15s;
        }
        .preview-zoom-tool-btn:hover {
            background: var(--button-hover-bg, rgba(255, 255, 255, 0.1));
        }
        .preview-zoom-close:hover {
            background: rgba(230, 50, 50, 0.35);
            color: #ff6b6b;
        }
        .preview-zoom-viewport {
            position: relative;
            width: 100%;
            height: 100%;
            overflow: hidden;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: grab;
        }
        .preview-zoom-viewport.is-dragging {
            cursor: grabbing;
        }
        .preview-zoom-canvas {
            transform-origin: center center;
            transition: transform 0.08s ease-out;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            background: var(--preview-bg, #ffffff);
            color: var(--preview-fg, #24292e);
            padding: 24px;
            border-radius: 8px;
            box-shadow: 0 8px 32px rgba(0, 0, 0, 0.45);
            border: 1px solid var(--border-color, #30363d);
            box-sizing: border-box;
            max-width: 90vw;
            max-height: 85vh;
            overflow: visible;
        }
        .preview-zoom-canvas svg {
            max-width: 85vw;
            max-height: 80vh;
            width: auto;
            height: auto;
            display: block;
        }
        .preview-zoom-canvas img {
            max-width: 85vw;
            max-height: 80vh;
            width: auto;
            height: auto;
            display: block;
            margin: 0 !important;
            box-shadow: none !important;
        }
    </style>
</head>
<body>
    ${htmlContent}
    ${mermaidMarkup}
    ${!isForPdf ? `
    <div id="preview-zoom-modal" class="preview-zoom-overlay" aria-hidden="true" role="dialog" aria-label="Diagram and Image Viewer">
        <div class="preview-zoom-toolbar">
            <button class="preview-zoom-tool-btn" id="preview-zoom-out" title="Zoom Out" aria-label="Zoom Out" onclick="zoomModalAction('out')">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <circle cx="11" cy="11" r="8"></circle>
                    <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                    <line x1="8" y1="11" x2="14" y2="11"></line>
                </svg>
            </button>
            <button class="preview-zoom-tool-btn preview-zoom-level-btn" id="preview-zoom-reset" title="Reset Zoom" aria-label="Reset Zoom" onclick="zoomModalAction('reset')">
                <span id="preview-zoom-level">100%</span>
            </button>
            <button class="preview-zoom-tool-btn" id="preview-zoom-in" title="Zoom In" aria-label="Zoom In" onclick="zoomModalAction('in')">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <circle cx="11" cy="11" r="8"></circle>
                    <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                    <line x1="11" y1="8" x2="11" y2="14"></line>
                    <line x1="8" y1="11" x2="14" y2="11"></line>
                </svg>
            </button>
            <button class="preview-zoom-tool-btn preview-zoom-close" id="preview-zoom-close" title="Close (Esc)" aria-label="Close" onclick="closeZoomModal()">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <line x1="18" y1="6" x2="6" y2="18"></line>
                    <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
            </button>
        </div>
        <div class="preview-zoom-viewport" id="preview-zoom-viewport">
            <div class="preview-zoom-canvas" id="preview-zoom-canvas"></div>
        </div>
    </div>
    <script>
        var currentZoomScale = 1;
        var currentPanX = 0;
        var currentPanY = 0;
        var isDragging = false;
        var dragStartX = 0;
        var dragStartY = 0;
        var initialPanX = 0;
        var initialPanY = 0;

        function updateZoomTransform() {
            var canvas = document.getElementById('preview-zoom-canvas');
            var levelLabel = document.getElementById('preview-zoom-level');
            if (canvas) {
                canvas.style.transform = 'translate(' + currentPanX + 'px, ' + currentPanY + 'px) scale(' + currentZoomScale + ')';
            }
            if (levelLabel) {
                levelLabel.textContent = Math.round(currentZoomScale * 100) + '%';
            }
        }

        function openZoomModal(node, type) {
            var modal = document.getElementById('preview-zoom-modal');
            var canvas = document.getElementById('preview-zoom-canvas');
            if (!modal || !canvas) return;

            canvas.innerHTML = '';
            
            if (type === 'svg') {
                node.style.maxWidth = 'none';
                node.style.maxHeight = 'none';
                node.style.width = '100%';
                node.style.height = 'auto';
                node.style.cursor = 'default';
                canvas.appendChild(node);
            } else if (type === 'img') {
                node.style.maxWidth = '100%';
                node.style.maxHeight = '80vh';
                node.style.width = 'auto';
                node.style.height = 'auto';
                node.style.cursor = 'default';
                canvas.appendChild(node);
            } else {
                canvas.appendChild(node);
            }

            currentZoomScale = 1;
            currentPanX = 0;
            currentPanY = 0;
            updateZoomTransform();

            modal.classList.add('active');
            modal.setAttribute('aria-hidden', 'false');
            document.body.style.overflow = 'hidden';
        }

        function closeZoomModal() {
            var modal = document.getElementById('preview-zoom-modal');
            var canvas = document.getElementById('preview-zoom-canvas');
            if (!modal) return;

            modal.classList.remove('active');
            modal.setAttribute('aria-hidden', 'true');
            document.body.style.overflow = '';
            if (canvas) {
                canvas.innerHTML = '';
            }
        }

        function setZoomScale(newScale) {
            currentZoomScale = Math.min(Math.max(newScale, 0.2), 6.0);
            updateZoomTransform();
        }

        function zoomModalAction(action) {
            if (action === 'in') {
                setZoomScale(currentZoomScale * 1.25);
            } else if (action === 'out') {
                setZoomScale(currentZoomScale / 1.25);
            } else if (action === 'reset') {
                currentZoomScale = 1;
                currentPanX = 0;
                currentPanY = 0;
                updateZoomTransform();
            }
        }

        function zoomMermaid(button) {
            var block = button.closest('.mermaid-block');
            if (!block) return;
            var svg = block.querySelector('.mermaid svg');
            if (svg) {
                openZoomModal(svg.cloneNode(true), 'svg');
            } else {
                var mermaidDiv = block.querySelector('.mermaid');
                if (mermaidDiv) {
                    openZoomModal(mermaidDiv.cloneNode(true), 'element');
                }
            }
        }

        (function initZoomInteractions() {
            var viewport = document.getElementById('preview-zoom-viewport');
            if (!viewport) return;

            viewport.addEventListener('wheel', function(e) {
                e.preventDefault();
                var delta = e.deltaY < 0 ? 1.15 : 0.85;
                setZoomScale(currentZoomScale * delta);
            }, { passive: false });

            viewport.addEventListener('mousedown', function(e) {
                if (e.target.closest('.preview-zoom-toolbar')) return;
                isDragging = true;
                dragStartX = e.clientX;
                dragStartY = e.clientY;
                initialPanX = currentPanX;
                initialPanY = currentPanY;
                viewport.classList.add('is-dragging');
            });

            window.addEventListener('mousemove', function(e) {
                if (!isDragging) return;
                currentPanX = initialPanX + (e.clientX - dragStartX);
                currentPanY = initialPanY + (e.clientY - dragStartY);
                updateZoomTransform();
            });

            window.addEventListener('mouseup', function() {
                if (isDragging) {
                    isDragging = false;
                    viewport.classList.remove('is-dragging');
                }
            });

            viewport.addEventListener('click', function(e) {
                if (e.target === viewport) {
                    closeZoomModal();
                }
            });

            window.addEventListener('keydown', function(e) {
                if (e.key === 'Escape' || e.key === 'Esc') {
                    closeZoomModal();
                }
            });

            document.addEventListener('click', function(e) {
                var img = e.target.closest('img:not(.emoji)');
                if (img && !img.closest('.preview-zoom-overlay')) {
                    if (img.closest('a')) {
                        return;
                    }
                    openZoomModal(img.cloneNode(true), 'img');
                    return;
                }
                var mermaidEl = e.target.closest('.mermaid-block .mermaid');
                if (mermaidEl && !e.target.closest('.mermaid-zoom-btn')) {
                    var svg = mermaidEl.querySelector('svg');
                    if (svg) {
                        openZoomModal(svg.cloneNode(true), 'svg');
                    }
                }
            });
        })();

        function updateTheme() {
            const isVSCode = document.body.classList.contains('vscode-light') || 
                             document.body.classList.contains('vscode-dark') || 
                             document.body.classList.contains('vscode-high-contrast');
            
            let isLight;
            if (isVSCode) {
                isLight = document.body.classList.contains('vscode-light');
            } else {
                isLight = !window.matchMedia('(prefers-color-scheme: dark)').matches;
            }
            
            const linkLight = document.getElementById('highlight-css-light');
            const linkDark = document.getElementById('highlight-css-dark');
            if (linkLight && linkDark) {
                linkLight.disabled = !isLight;
                linkDark.disabled = isLight;
            }
            if (window.renderMermaid) {
                window.renderMermaid();
            }
        }
        
        updateTheme();
        
        new MutationObserver((mutations) => {
            for (const mutation of mutations) {
                if (mutation.attributeName === 'class') {
                    updateTheme();
                }
            }
        }).observe(document.body, { attributes: true });

        window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', updateTheme);
    </script>
    ` : ''}
</body>
</html>`;
}
