const HTML_ESCAPE = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

const KEYWORDS = {
  php: new Set("as break case catch class const continue declare default do echo else elseif extends false final finally for foreach function if implements interface namespace new null private protected public readonly return static throw trait true try use var while".split(" ")),
  javascript: new Set("async await break case catch class const continue default do else export extends false finally for from function if import in instanceof let new null of return static super switch this throw true try typeof undefined var void while yield".split(" ")),
  js: new Set("async await break case catch class const continue default do else export extends false finally for from function if import in instanceof let new null of return static super switch this throw true try typeof undefined var void while yield".split(" ")),
  sql: new Set("add all alter as asc begin by case commit constraint create database delete desc distinct drop else end exists foreign from group having in index insert into is join key limit not null offset on or order primary references rollback select set table then transaction update values when where".split(" ")),
  bash: new Set("case do done elif else esac fi for function if in local printf return shift source then unset while".split(" ")),
};

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => HTML_ESCAPE[character]);
}

function highlightCode(code, language) {
  const source = String(code);
  const lang = String(language || "text").toLowerCase();
  const keywords = KEYWORDS[lang] || (lang === "typescript" ? KEYWORDS.javascript : new Set());
  const tokenPattern = /(\/\*[\s\S]*?\*\/|\/\/[^\n]*|#[^\n]*|--[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\$[A-Za-z_][\w]*|\b\d+(?:\.\d+)?\b|[A-Za-z_][A-Za-z0-9_$]*|===|!==|=>|->|==|!=|<=|>=|&&|\|\||[{}()[\].,;:+*/%=!<>?-])/g;
  let html = "";
  let cursor = 0;
  let match;

  while ((match = tokenPattern.exec(source)) !== null) {
    const token = match[0];
    html += escapeHtml(source.slice(cursor, match.index));
    let tokenClass = "";

    if (/^(\/\/|\/\*|#|--)/.test(token)) tokenClass = "hljs-comment";
    else if (/^["'`]/.test(token)) tokenClass = "hljs-string";
    else if (token.startsWith("$")) tokenClass = "hljs-variable";
    else if (/^\d/.test(token)) tokenClass = "hljs-number";
    else if (keywords.has(token.toLowerCase())) tokenClass = "hljs-keyword";
    else if (/^(true|false|null|undefined)$/i.test(token)) tokenClass = "hljs-literal";
    else if (lang === "json" && /^\s*:/.test(source.slice(tokenPattern.lastIndex))) tokenClass = "hljs-attr";
    else if (/^(===|!==|=>|->|==|!=|<=|>=|&&|\|\|)$/.test(token)) tokenClass = "hljs-operator";
    else if (/^[{}()[\].,;:+*/%=!<>?-]$/.test(token)) tokenClass = "hljs-punctuation";

    html += tokenClass ? `<span class="${tokenClass}">${escapeHtml(token)}</span>` : escapeHtml(token);
    cursor = tokenPattern.lastIndex;
  }

  return html + escapeHtml(source.slice(cursor));
}

function headingId(text, usedIds) {
  const base = String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "section";
  const count = (usedIds.get(base) || 0) + 1;
  usedIds.set(base, count);
  return count === 1 ? base : `${base}-${count}`;
}

function renderArticleContent(blocks = []) {
  const usedIds = new Map();
  const toc = [];
  const html = blocks.map((block) => {
    if (block.type === "paragraph") return `<p>${escapeHtml(block.text)}</p>`;
    if (block.type === "heading") {
      const id = headingId(block.text, usedIds);
      if (block.level === 2) toc.push({ id, text: block.text });
      return `<h${block.level} id="${escapeHtml(id)}">${escapeHtml(block.text)}</h${block.level}>`;
    }
    if (block.type === "code") {
      const language = /^[a-z0-9_-]{1,30}$/i.test(block.language || "") ? block.language.toLowerCase() : "text";
      return `<figure class="code-block"><figcaption><span>${escapeHtml(language)}</span><button class="copy-code" type="button" aria-label="Copy ${escapeHtml(language)} code">Copy</button></figcaption><pre tabindex="0"><code class="language-${escapeHtml(language)}">${highlightCode(block.code, language)}</code></pre></figure>`;
    }
    if (block.type === "list") {
      return `<ul>${block.items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`;
    }
    throw new TypeError("Unsupported article content block.");
  }).join("\n");
  return { html, toc };
}

module.exports = { escapeHtml, highlightCode, renderArticleContent };
