/* HTML to Markdown converter.
   Classic script, window globals only. No imports, no exports, no network.
   Parsing uses the built-in DOMParser; a recursive DOM walker emits
   GitHub-flavored Markdown. The walker never throws on user input. */

/* ===================================================================
   1. Converter  ->  window.htmlToMarkdown(htmlString)
   =================================================================== */
(function () {
  "use strict";

  /* Elements whose contents are not document text: removed entirely. */
  var STRIP = makeSet([
    "script", "style", "noscript", "template", "head", "title", "meta",
    "link", "base", "svg", "canvas", "iframe", "object", "embed", "audio",
    "video", "source", "track", "param", "map", "area"
  ]);

  /* Block-level elements: used only to decide where blank lines go. */
  var BLOCK = makeSet([
    "address", "article", "aside", "blockquote", "caption", "dd", "details",
    "dialog", "div", "dl", "dt", "fieldset", "figcaption", "figure", "footer",
    "form", "h1", "h2", "h3", "h4", "h5", "h6", "header", "hgroup", "hr",
    "li", "main", "nav", "ol", "p", "pre", "section", "summary", "table",
    "tbody", "tfoot", "thead", "tr", "ul"
  ]);

  /* Inline wrappers with no Markdown equivalent: keep their text. */
  var INLINE_UNWRAP = makeSet([
    "span", "font", "small", "mark", "ins", "u", "abbr", "cite", "q",
    "time", "sub", "sup", "var", "samp", "kbd", "bdi", "bdo", "data",
    "dfn", "label", "picture", "ruby", "wbr"
  ]);

  function makeSet(list) {
    var set = {};
    for (var i = 0; i < list.length; i++) { set[list[i]] = true; }
    return set;
  }

  /* -------------------------------------------------------- node helpers */
  function isElement(node) { return node && node.nodeType === 1; }
  function isText(node) { return node && node.nodeType === 3; }
  function tagOf(node) { return isElement(node) ? node.tagName.toLowerCase() : ""; }
  function isBlockNode(node) { return isElement(node) && BLOCK[tagOf(node)] === true; }

  /* -------------------------------------------------------- text helpers */
  function collapseWs(text) { return text.replace(/\s+/g, " "); }

  function escapeText(text) {
    return text
      .replace(/\\/g, "\\\\")
      .replace(/([`*_\[\]])/g, "\\$1");
  }

  /* Flatten to a single trimmed line (headings, links, table cells). */
  function oneLine(text) { return text.replace(/\s*\n\s*/g, " ").trim(); }

  function longestBacktickRun(text) {
    var runs = text.match(/`+/g);
    if (!runs) { return 0; }
    var max = 0;
    for (var i = 0; i < runs.length; i++) {
      if (runs[i].length > max) { max = runs[i].length; }
    }
    return max;
  }

  function inlineCode(raw) {
    var text = String(raw).replace(/\r?\n/g, " ");
    var fence = repeat("`", longestBacktickRun(text) + 1);
    var pad = /^`|`$|^\s|\s$/.test(text) ? " " : "";
    return fence + pad + text + pad + fence;
  }

  function wrapUrl(url) { return /[()\s]/.test(url) ? "<" + url + ">" : url; }

  function titlePart(node) {
    var t = node.getAttribute("title");
    return t ? ' "' + t.replace(/"/g, '\\"') + '"' : "";
  }

  function repeat(str, count) {
    var out = "";
    for (var i = 0; i < count; i++) { out += str; }
    return out;
  }

  /* ------------------------------------------------------------- walker */
  /* Walk a parent's children, joining block pieces with blank lines and
     concatenating inline pieces directly. */
  function convertChildren(parent, ctx) {
    var pieces = [];
    var nodes = parent.childNodes;
    for (var i = 0; i < nodes.length; i++) {
      var rendered = convertNode(nodes[i], ctx);
      if (rendered === "") { continue; }
      pieces.push({ text: rendered, block: isBlockNode(nodes[i]) });
    }

    var out = "";
    for (var j = 0; j < pieces.length; j++) {
      var p = pieces[j];
      if (out === "") {
        out = p.block ? p.text.replace(/^[ \t\n]+/, "") : p.text;
        continue;
      }
      var prev = pieces[j - 1];
      if (p.block || prev.block) {
        if (!p.block && /^\s*$/.test(p.text)) { continue; } /* drop stray ws */
        /* Trim trailing newlines too, so a <br> at a block edge cannot
           stack into 3+ blank lines. Code blocks end in a fence, never
           a newline, so their internal blank lines stay untouched. */
        out = out.replace(/[ \t\n]+$/, "") + "\n\n" + p.text.replace(/^[ \t\n]+/, "");
      } else {
        out += p.text;
      }
    }
    return out;
  }

  function convertNode(node, ctx) {
    if (isText(node)) {
      return ctx.pre ? node.nodeValue : escapeText(collapseWs(node.nodeValue));
    }
    if (!isElement(node)) { return ""; } /* comments, etc. */

    var tag = tagOf(node);
    if (STRIP[tag]) { return ""; }
    if (INLINE_UNWRAP[tag]) { return convertChildren(node, ctx); }

    switch (tag) {
      case "h1": case "h2": case "h3":
      case "h4": case "h5": case "h6": {
        var level = Number(tag.charAt(1));
        var heading = oneLine(convertChildren(node, ctx));
        return heading ? repeat("#", level) + " " + heading : "";
      }
      case "p":
        return convertChildren(node, ctx).trim();
      case "br":
        return "  \n";
      case "hr":
        return "---";
      case "strong": case "b": {
        var bold = convertChildren(node, ctx).trim();
        return bold ? "**" + bold + "**" : "";
      }
      case "em": case "i": {
        var ital = convertChildren(node, ctx).trim();
        return ital ? "*" + ital + "*" : "";
      }
      case "del": case "s": case "strike": {
        var strk = convertChildren(node, ctx).trim();
        return strk ? "~~" + strk + "~~" : "";
      }
      case "code":
        return inlineCode(node.textContent || "");
      case "pre":
        return convertPre(node);
      case "a":
        return convertLink(node, ctx);
      case "img":
        return convertImage(node);
      case "ul":
        return convertList(node, ctx, false);
      case "ol":
        return convertList(node, ctx, true);
      case "blockquote":
        return convertQuote(node, ctx);
      case "table":
        return convertTable(node, ctx);
      default:
        /* Unknown or generic container: unwrap, keep children. */
        return convertChildren(node, ctx);
    }
  }

  /* ---------------------------------------------------------- block kinds */
  function convertPre(pre) {
    var code = (pre.textContent || "").replace(/\n$/, "");
    var fence = repeat("`", Math.max(3, longestBacktickRun(code) + 1));
    return fence + detectLang(pre) + "\n" + code + "\n" + fence;
  }

  function detectLang(pre) {
    var el = pre.querySelector("code") || pre;
    var cls = el.getAttribute("class") || "";
    var m = cls.match(/(?:language|lang)-([\w+#.-]+)/i);
    return m ? m[1] : "";
  }

  function convertLink(a, ctx) {
    var href = a.getAttribute("href");
    var text = oneLine(convertChildren(a, ctx));
    if (href == null || href === "") { return text; }   /* no href: unwrap */
    if (text === "") { text = href; }                   /* no text: use url */
    return "[" + text + "](" + wrapUrl(href) + titlePart(a) + ")";
  }

  function convertImage(img) {
    var src = img.getAttribute("src");
    var alt = (img.getAttribute("alt") || "").replace(/\r?\n/g, " ");
    if (src == null || src === "") { return alt; }       /* no src: alt only */
    return "![" + alt + "](" + wrapUrl(src) + titlePart(img) + ")";
  }

  function convertList(list, ctx, ordered) {
    var n = ordered ? parseInt(list.getAttribute("start"), 10) : 1;
    if (!isFinite(n)) { n = 1; }

    var items = [];
    var kids = list.children;
    for (var i = 0; i < kids.length; i++) {
      if (tagOf(kids[i]) !== "li") { continue; }
      var marker = ordered ? (n++ + ". ") : "- ";
      var indent = repeat(" ", marker.length);
      var body = convertChildren(kids[i], ctx).split("\n");
      var item = marker + (body[0] || "");
      for (var k = 1; k < body.length; k++) {
        item += "\n" + (body[k] ? indent + body[k] : "");
      }
      items.push(item);
    }
    return items.join("\n");
  }

  function convertQuote(bq, ctx) {
    var lines = convertChildren(bq, ctx).split("\n");
    for (var i = 0; i < lines.length; i++) {
      lines[i] = lines[i].length ? "> " + lines[i] : ">";
    }
    return lines.join("\n");
  }

  /* ---------------------------------------------------------------- tables */
  function cellAlign(cell) {
    var a = (cell.getAttribute("align") || "").toLowerCase();
    if (a === "left" || a === "right" || a === "center") { return a; }
    var m = (cell.getAttribute("style") || "").toLowerCase()
      .match(/text-align\s*:\s*(left|right|center)/);
    return m ? m[1] : "";
  }

  function convertTable(table, ctx) {
    var rows = [];
    var allTr = table.querySelectorAll("tr");
    for (var i = 0; i < allTr.length; i++) {
      /* Skip rows that belong to a nested table. */
      if (allTr[i].closest && allTr[i].closest("table") !== table) { continue; }
      var cells = [];
      var children = allTr[i].children;
      for (var c = 0; c < children.length; c++) {
        var t = tagOf(children[c]);
        if (t !== "td" && t !== "th") { continue; }
        cells.push({
          text: oneLine(convertChildren(children[c], ctx)).replace(/\|/g, "\\|"),
          align: cellAlign(children[c])
        });
      }
      rows.push(cells);
    }
    if (!rows.length) { return ""; }

    var cols = 0;
    for (var r = 0; r < rows.length; r++) {
      if (rows[r].length > cols) { cols = rows[r].length; }
    }
    if (cols === 0) { return ""; }

    var header = rows[0];
    var sep = [];
    for (var s = 0; s < cols; s++) {
      var al = header[s] ? header[s].align : "";
      sep.push(al === "center" ? ":---:" : al === "right" ? "---:" : al === "left" ? ":---" : "---");
    }

    function fmt(cells) {
      var parts = [];
      for (var x = 0; x < cols; x++) { parts.push(cells[x] ? cells[x].text : ""); }
      return "| " + parts.join(" | ") + " |";
    }

    var lines = [fmt(header), "| " + sep.join(" | ") + " |"];
    for (var b = 1; b < rows.length; b++) { lines.push(fmt(rows[b])); }
    return lines.join("\n");
  }

  /* ------------------------------------------------------------- public */
  function htmlToMarkdown(html) {
    if (html == null) { return ""; }
    html = String(html);
    if (!html.trim()) { return ""; }
    var md = "";
    try {
      var doc = new DOMParser().parseFromString(html, "text/html");
      var body = doc.body || doc.documentElement;
      md = body ? convertChildren(body, { pre: false }) : "";
    } catch (e) {
      md = ""; /* DOMParser is lenient; this is a final safety net. */
    }
    /* Block joins already guarantee at most one blank line between blocks,
       so the only remaining cleanup is trimming the document edges. Any
       intentional two-space hard breaks inside paragraphs are preserved. */
    return md.trim();
  }

  window.htmlToMarkdown = htmlToMarkdown;
})();

/* ===================================================================
   2. User interface wiring
   =================================================================== */
(function () {
  "use strict";

  var els = {};
  var liveTimer = null;
  var statusTimer = null;
  var btnTimers = {};

  function byId(id) { return document.getElementById(id); }

  function ready(fn) {
    if (document.readyState !== "loading") { fn(); }
    else { document.addEventListener("DOMContentLoaded", fn); }
  }

  function setStatus(msg) { if (els.status) { els.status.textContent = msg; } }

  function flash(msg) {
    setStatus(msg);
    clearTimeout(statusTimer);
    statusTimer = setTimeout(function () { setStatus("Ready"); }, 1800);
  }

  function flashButton(btn, label) {
    var original = btn.getAttribute("data-label") || btn.textContent;
    btn.setAttribute("data-label", original);
    btn.textContent = label;
    btn.classList.add("is-flash");
    clearTimeout(btnTimers[btn.id]);
    btnTimers[btn.id] = setTimeout(function () {
      btn.textContent = btn.getAttribute("data-label") || original;
      btn.classList.remove("is-flash");
    }, 1500);
  }

  function counts(text) {
    if (!text) { return "Empty"; }
    var chars = text.length;
    var lines = text.split("\n").length;
    return chars + (chars === 1 ? " char" : " chars") + ", " +
           lines + (lines === 1 ? " line" : " lines");
  }

  function refreshState() {
    var hasIn = els.input.value.length > 0;
    var hasOut = els.output.value.length > 0;
    els.copyBtn.disabled = !hasOut;
    els.downloadBtn.disabled = !hasOut;
    els.clearBtn.disabled = !(hasIn || hasOut);
  }

  function convert(announce) {
    var md;
    try {
      md = window.htmlToMarkdown(els.input.value);
    } catch (e) {
      md = "";
    }
    els.output.value = md;
    els.inCount.textContent = counts(els.input.value);
    els.outCount.textContent = counts(md);
    refreshState();
    if (announce) { flash(md ? "Converted" : "Nothing to convert"); }
  }

  /* ------------------------------------------------------------- actions */
  function copyOutput() {
    var text = els.output.value;
    if (!text) { return; }
    var ok = function () { flashButton(els.copyBtn, "Copied"); flash("Copied to clipboard"); };
    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(ok, function () { fallbackCopy(text, ok); });
    } else {
      fallbackCopy(text, ok);
    }
  }

  function fallbackCopy(text, ok) {
    try {
      els.output.removeAttribute("readonly");
      els.output.focus();
      els.output.select();
      var copied = document.execCommand && document.execCommand("copy");
      els.output.setAttribute("readonly", "readonly");
      if (window.getSelection) { window.getSelection().removeAllRanges(); }
      if (copied) { ok(); }
      else { flash("Copy unavailable. Select the text and copy manually."); }
    } catch (e) {
      flash("Copy unavailable. Select the text and copy manually.");
    }
  }

  function downloadOutput() {
    var text = els.output.value;
    if (!text) { return; }
    try {
      var blob = new Blob([text + "\n"], { type: "text/markdown;charset=utf-8" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = "output.md";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 0);
      flashButton(els.downloadBtn, "Downloaded");
      flash("Downloaded output.md");
    } catch (e) {
      flash("Download unavailable in this browser.");
    }
  }

  function clearAll() {
    els.input.value = "";
    els.output.value = "";
    els.inCount.textContent = counts("");
    els.outCount.textContent = counts("");
    refreshState();
    setStatus("Ready");
    els.input.focus();
  }

  function loadFile(file) {
    if (!file) { return; }
    var reader = new FileReader();
    reader.onload = function () {
      els.input.value = String(reader.result || "");
      convert(false);
      flash("Loaded " + file.name);
    };
    reader.onerror = function () { flash("Could not read that file."); };
    reader.readAsText(file);
  }

  /* --------------------------------------------------------------- setup */
  ready(function () {
    els.input = byId("htmlInput");
    els.output = byId("mdOutput");
    els.convertBtn = byId("convertBtn");
    els.copyBtn = byId("copyBtn");
    els.downloadBtn = byId("downloadBtn");
    els.loadBtn = byId("loadBtn");
    els.clearBtn = byId("clearBtn");
    els.fileInput = byId("fileInput");
    els.status = byId("status");
    els.inCount = byId("inCount");
    els.outCount = byId("outCount");

    els.input.addEventListener("input", function () {
      els.inCount.textContent = counts(els.input.value);
      refreshState();
      clearTimeout(liveTimer);
      liveTimer = setTimeout(function () { convert(false); }, 250);
    });

    els.convertBtn.addEventListener("click", function () {
      clearTimeout(liveTimer);
      convert(true);
    });
    els.copyBtn.addEventListener("click", copyOutput);
    els.downloadBtn.addEventListener("click", downloadOutput);
    els.clearBtn.addEventListener("click", clearAll);
    els.loadBtn.addEventListener("click", function () { els.fileInput.click(); });
    els.fileInput.addEventListener("change", function (e) {
      loadFile(e.target.files && e.target.files[0]);
      els.fileInput.value = ""; /* allow re-loading the same file */
    });

    els.inCount.textContent = counts("");
    els.outCount.textContent = counts("");
    refreshState();
    setStatus("Ready");
  });
})();
