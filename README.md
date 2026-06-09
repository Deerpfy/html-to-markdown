# HTML to Markdown

A tiny, offline tool that converts HTML into clean GitHub-flavored Markdown.
Paste an HTML fragment or a full document on the left, get Markdown on the
right, then copy it or download it as a `.md` file.

## How to open it

Double-click `index.html`. It opens in your browser and runs directly from
disk over the `file://` protocol. There is nothing to install, build, or
start, and it never touches the network.

- Type or paste HTML into the left pane. Conversion runs automatically as you
  type, and the **Convert** button forces an immediate pass.
- **Copy Markdown** copies the output to the clipboard.
- **Download .md** saves the output as `output.md`.
- **Load .html** reads a local `.html` file into the input pane.
- **Clear** empties both panes.

Copy and Download stay disabled until there is output to act on.

## What it converts

The converter parses your input with the browser's built-in `DOMParser` and
walks the resulting document, emitting GitHub-flavored Markdown for:

- Headings `h1`-`h6`
- Paragraphs and line breaks (`br`)
- Bold (`strong`, `b`) and italic (`em`, `i`)
- Strikethrough (`del`, `s`)
- Inline code (`code`) and fenced code blocks (`pre`, including the language
  hint from a `language-*` class)
- Ordered and unordered lists, including nested lists
- Links (href, text, and title) and images (alt, src, and title)
- Blockquotes, including nested quotes
- Horizontal rules (`hr`)
- Tables, rendered as GitHub-flavored Markdown tables with column alignment

Handling rules:

- `script` and `style` content is stripped, along with non-text embedded
  media (`svg`, `canvas`, `iframe`, and similar).
- Unknown or unsupported tags are unwrapped, so their text content is kept
  rather than dropped.
- Insignificant whitespace is collapsed, while whitespace inside code is
  preserved exactly.
- Edge cases degrade gracefully: empty input yields empty output, malformed
  HTML is handled by the lenient parser, and images without alt, links
  without text, and tables with missing cells never cause an error. The tool
  never throws on input.

## Offline and dependencies

100% client-side and fully offline. No build step, no server, no network
request, no telemetry, and no third-party dependencies. The interface uses
your system fonts, and all logic lives in a single classic script.

## Files

```
index.html            Markup and layout
assets/css/style.css  Visual system (desktop two-pane and mobile stacked)
assets/js/tool.js     Converter (window.htmlToMarkdown) and UI wiring
README.md             This file
```
