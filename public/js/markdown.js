// Chiba-AI Safe Markdown Renderer + Lightweight Code Syntax Highlighter + Code Action Toolbar

export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function highlightCode(rawCode, lang) {
  let code = escapeHtml(rawCode);
  const l = (lang || "").toLowerCase();

  if (["json"].includes(l)) {
    code = code
      .replace(/(&quot;[^&]*?&quot;)(\s*:)/g, '<span class="tok-key">$1</span>$2')
      .replace(/:\s*(&quot;[^&]*?&quot;)/g, ': <span class="tok-str">$1</span>')
      .replace(/\b(true|false|null)\b/g, '<span class="tok-kw">$1</span>')
      .replace(/\b(-?\d+(?:\.\d+)?)\b/g, '<span class="tok-num">$1</span>');
    return code;
  }

  // Protect comments and strings with placeholders so keyword regexes don't mangle HTML
  const tokens = [];
  const stash = (cls, text) => {
    const idx = tokens.length;
    tokens.push(`<span class="${cls}">${text}</span>`);
    return `@@TOK_${idx}@@`;
  };

  // Comments
  code = code.replace(/(\/\/[^\n]*|\/\*[\s\S]*?\*\/|#[^\n]*)/g, (m) => stash("tok-com", m));
  // Strings
  code = code.replace(/(&quot;(?:\\.|[^&]|&(?!quot;))*?&quot;|&#39;(?:\\.|[^&]|&(?!#39;))*?&#39;|`[\s\S]*?`)/g, (m) =>
    stash("tok-str", m)
  );

  // Keywords
  const kwPattern =
    /\b(const|let|var|function|return|async|await|if|else|for|while|switch|case|break|continue|class|extends|import|export|from|default|try|catch|finally|throw|new|typeof|def|elif|pass|with|as|yield|lambda|None|True|False|public|private|protected|val|fun|override|interface|struct|enum|SELECT|FROM|WHERE|INSERT|INTO|UPDATE|DELETE|JOIN|CREATE|TABLE|echo|fi|then|done|do)\b/g;
  code = code.replace(kwPattern, '<span class="tok-kw">$1</span>');

  // Numbers
  code = code.replace(/\b(\d+(?:\.\d+)?)\b/g, '<span class="tok-num">$1</span>');

  // Function calls
  code = code.replace(/\b([a-zA-Z_]\w*)(?=\s*\()/g, '<span class="tok-fn">$1</span>');

  // Restore stashed tokens
  code = code.replace(/@@TOK_(\d+)@@/g, (_, idx) => tokens[Number(idx)] || "");
  return code;
}

let codeBlockCounter = 0;
export const CODE_STORE = new Map();

export function resetCodeStore() {
  CODE_STORE.clear();
  codeBlockCounter = 0;
}

export function renderMarkdown(mdText, t) {
  if (!mdText) return "";

  const codeBlocks = [];
  let text = String(mdText);

  // Extract fenced code blocks (including unclosed block during live streaming)
  text = text.replace(/```([a-zA-Z0-9_+-]*)\n([\s\S]*?)(?:```|$)/g, (_, langRaw, codeBody) => {
    const id = `cb_${++codeBlockCounter}`;
    const lang = (langRaw || "text").trim() || "text";
    const cleanCode = codeBody.replace(/\n$/, "");
    CODE_STORE.set(id, { lang, code: cleanCode });

    const canPreview = ["html", "htm", "svg"].includes(lang.toLowerCase());
    const lines = cleanCode ? cleanCode.split("\n").length : 0;

    const html = `
      <div class="code-card" dir="ltr">
        <div class="code-head">
          <div class="code-lang">
            <span class="dot"></span>
            <span>${escapeHtml(lang.toUpperCase())}</span>
            <span class="code-meta">${lines} ${escapeHtml(t.linesUnit || "lines")}</span>
          </div>
          <div class="code-actions">
            ${canPreview ? `<button type="button" class="code-btn" data-action="preview-code" data-id="${id}">${escapeHtml(t.preview || "Preview")}</button>` : ""}
            <button type="button" class="code-btn" data-action="download-code" data-id="${id}">${escapeHtml(t.download || "Download")}</button>
            <button type="button" class="code-btn primary" data-action="copy-code" data-id="${id}">${escapeHtml(t.copy || "Copy")}</button>
          </div>
        </div>
        <pre class="code-pre"><code>${highlightCode(cleanCode, lang)}</code></pre>
      </div>
    `;
    const slot = `@@CODEBLOCK_${codeBlocks.length}@@`;
    codeBlocks.push(html);
    return `\n${slot}\n`;
  });

  // Escape remaining HTML safely
  text = escapeHtml(text);

  // Inline code
  text = text.replace(/`([^`\n]+)`/g, '<code class="inline-code">$1</code>');

  // Headings
  text = text.replace(/^###\s+(.*)$/gm, "<h3>$1</h3>");
  text = text.replace(/^##\s+(.*)$/gm, "<h2>$1</h2>");
  text = text.replace(/^#\s+(.*)$/gm, "<h1>$1</h1>");

  // Bold & Italic
  text = text.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  text = text.replace(/(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)/g, "<em>$1</em>");

  // Links (safe http/https only)
  text = text.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
  );

  // Blockquotes
  text = text.replace(/^&gt;\s?(.*)$/gm, "<blockquote>$1</blockquote>");

  // Simple Markdown tables
  text = text.replace(
    /(?:^|\n)(\|.+\|\n\|[\s:|-]+\|\n(?:\|.+\|\n?)*)/g,
    (_, tableBlock) => {
      const rows = tableBlock.trim().split("\n").filter(Boolean);
      if (rows.length < 2) return tableBlock;
      const parseRow = (r) =>
        r
          .replace(/^\||\|$/g, "")
          .split("|")
          .map((c) => c.trim());
      const headers = parseRow(rows[0]);
      const bodyRows = rows.slice(2).map(parseRow);
      const thead = `<thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead>`;
      const tbody = `<tbody>${bodyRows
        .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`)
        .join("")}</tbody>`;
      return `\n<div class="md-table-wrap"><table class="md-table">${thead}${tbody}</table></div>\n`;
    }
  );

  // Unordered & ordered lists
  const lines = text.split("\n");
  const out = [];
  let inUl = false;
  let inOl = false;

  const closeLists = () => {
    if (inUl) { out.push("</ul>"); inUl = false; }
    if (inOl) { out.push("</ol>"); inOl = false; }
  };

  for (const line of lines) {
    const ulMatch = line.match(/^\s*[-*•]\s+(.+)$/);
    const olMatch = line.match(/^\s*\d+\.\s+(.+)$/);
    if (ulMatch) {
      if (inOl) { out.push("</ol>"); inOl = false; }
      if (!inUl) { out.push("<ul>"); inUl = true; }
      out.push(`<li>${ulMatch[1]}</li>`);
    } else if (olMatch) {
      if (inUl) { out.push("</ul>"); inUl = false; }
      if (!inOl) { out.push("<ol>"); inOl = true; }
      out.push(`<li>${olMatch[1]}</li>`);
    } else {
      closeLists();
      const trimmed = line.trim();
      if (!trimmed) {
        out.push("");
      } else if (
        trimmed.startsWith("<h") ||
        trimmed.startsWith("<blockquote") ||
        trimmed.startsWith("<div") ||
        trimmed.startsWith("@@CODEBLOCK_")
      ) {
        out.push(trimmed);
      } else {
        out.push(`<p>${trimmed}</p>`);
      }
    }
  }
  closeLists();

  let finalHtml = out.join("\n");
  finalHtml = finalHtml.replace(/@@CODEBLOCK_(\d+)@@/g, (_, idx) => codeBlocks[Number(idx)] || "");
  return finalHtml;
}
