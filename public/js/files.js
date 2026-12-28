// Chiba-AI Large File & Codebase Reader Engine
// Handles large text/code/log/JSON/CSV/Markdown files cleanly with chunked reading & token estimation.

const EXT_LANG_MAP = {
  js: "javascript", mjs: "javascript", cjs: "javascript", jsx: "jsx",
  ts: "typescript", tsx: "tsx", py: "python", kt: "kotlin", kts: "kotlin",
  java: "java", c: "c", cpp: "cpp", h: "c", cs: "csharp", go: "go",
  rs: "rust", php: "php", rb: "ruby", swift: "swift", dart: "dart",
  html: "html", htm: "html", css: "css", scss: "scss", svg: "svg",
  json: "json", xml: "xml", yaml: "yaml", yml: "yaml", toml: "toml",
  md: "markdown", txt: "text", log: "log", csv: "csv", sql: "sql",
  sh: "bash", bash: "bash", zsh: "bash", bat: "batch", ps1: "powershell",
  dockerfile: "dockerfile", env: "env", ini: "ini", gradle: "groovy"
};

export function detectFileLanguage(filename) {
  const lower = String(filename || "").toLowerCase();
  if (lower === "dockerfile") return "dockerfile";
  const parts = lower.split(".");
  const ext = parts.length > 1 ? parts.pop() : "";
  return EXT_LANG_MAP[ext] || "text";
}

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function estimateStringTokens(text) {
  if (!text) return 0;
  return Math.ceil(text.length / 3.6);
}

/**
 * Reads a large file safely in slices so the browser UI never freezes.
 * Caps injected character payload based on plan tier while preserving head + tail for huge logs.
 */
export async function readUploadedFile(file, isPro) {
  const maxBytes = (isPro ? 20 : 2) * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error(`SIZE_LIMIT:${isPro ? 20 : 2}`);
  }

  const maxCharsForContext = isPro ? 320000 : 60000;
  const lang = detectFileLanguage(file.name);

  // Read file text using modern Blob.text() or sliced head+tail for huge multi-MB files
  let content = "";
  let truncated = false;

  if (file.size <= maxCharsForContext * 2) {
    content = await file.text();
    if (content.length > maxCharsForContext) {
      const half = Math.floor(maxCharsForContext * 0.65);
      const tail = Math.floor(maxCharsForContext * 0.3);
      content =
        content.slice(0, half) +
        `\n\n/* ... [${content.length - half - tail} chars omitted to optimize context] ... */\n\n` +
        content.slice(-tail);
      truncated = true;
    }
  } else {
    // Very large file (e.g., 5MB-20MB log/dataset): slice head + tail without loading whole file into RAM
    const headChunk = await file.slice(0, Math.floor(maxCharsForContext * 0.65)).text();
    const tailChunk = await file.slice(Math.max(0, file.size - Math.floor(maxCharsForContext * 0.3))).text();
    content =
      headChunk +
      `\n\n/* ... [Large file ${formatBytes(file.size)} — middle section smart-compressed] ... */\n\n` +
      tailChunk;
    truncated = true;
  }

  const lines = content ? content.split("\n").length : 0;
  return {
    id: `f_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: file.name,
    size: file.size,
    sizeLabel: formatBytes(file.size),
    lang,
    lines,
    tokens: estimateStringTokens(content),
    truncated,
    content
  };
}

export function buildFileContextBlock(files) {
  if (!files || files.length === 0) return "";
  return files
    .map(
      (f) =>
        `### Attached File: \`${f.name}\` (${f.sizeLabel}, ${f.lines} lines${f.truncated ? ", smart-trimmed" : ""})\n\`\`\`${f.lang}\n${f.content}\n\`\`\``
    )
    .join("\n\n");
}
