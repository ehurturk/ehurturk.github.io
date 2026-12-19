// Static site generator for the blog.
//
//   node build.mjs                 build ./dist (drafts excluded)
//   node build.mjs --dev --serve   build with drafts, serve on :4000, rebuild on change
//
// Markdown is read exactly as written (Material/Zensical flavour): front
// matter is ignored, the first "# H1" becomes the title, `!!!` / `???`
// admonitions, $...$ / $$...$$ math, footnotes, tables, task lists, mermaid.

import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkRehype from "remark-rehype";
import rehypeRaw from "rehype-raw";
import rehypeKatex from "rehype-katex";
import rehypeSlug from "rehype-slug";
import rehypeAutolinkHeadings from "rehype-autolink-headings";
import rehypeShiki from "@shikijs/rehype";
import rehypeStringify from "rehype-stringify";
import { visit, SKIP } from "unist-util-visit";
import { toString as hastToString } from "hast-util-to-string";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const POSTS = path.join(ROOT, "posts");
const ASSETS = path.join(ROOT, "assets");
const OUT = path.join(ROOT, "dist");

const args = new Set(process.argv.slice(2));
const DEV = args.has("--dev");

// ---------------------------------------------------------------------------
// Markdown preprocessing (in memory only; source files are never touched)
// ---------------------------------------------------------------------------

const escapeHtml = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function stripFrontMatter(src) {
  return src.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "");
}

// Python-Markdown admonitions / pymdownx.details:
//   !!! note "Optional title"      -> static box
//   ??? info "Title"               -> collapsed <details>
//   ???+ info "Title"              -> expanded <details>
// Body is the following block indented by a tab or 4 spaces.
const ADMONITION = /^(!!!|\?\?\?\+?)\s+([\w-]+)(?:\s+"(.*)")?\s*$/;

function convertAdmonitions(src) {
  const lines = src.split("\n");
  const out = [];
  let fence = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const f = line.match(/^\s*(`{3,}|~{3,})/);
    if (fence) {
      if (f && f[1][0] === fence[0] && f[1].length >= fence.length) fence = null;
      out.push(line);
      continue;
    }
    if (f) {
      fence = f[1];
      out.push(line);
      continue;
    }
    const m = line.match(ADMONITION);
    if (!m) {
      out.push(line);
      continue;
    }
    const [, marker, type, rawTitle] = m;
    const body = [];
    while (i + 1 < lines.length && (lines[i + 1].trim() === "" || /^(\t| {4})/.test(lines[i + 1]))) {
      body.push(lines[++i].replace(/^(\t| {1,4})/, ""));
    }
    // trailing blank lines belong to the document, not the admonition
    let trailing = 0;
    while (body.length && body[body.length - 1].trim() === "") body.pop(), trailing++;

    const title = rawTitle ?? type.charAt(0).toUpperCase() + type.slice(1);
    const inner = convertAdmonitions(body.join("\n"));
    const cls = `admonition ${escapeHtml(type.toLowerCase())}`;
    if (marker === "!!!") {
      out.push(`<div class="${cls}">`);
      if (rawTitle !== "") out.push(`<p class="admonition-title">${escapeHtml(title)}</p>`);
    } else {
      out.push(`<details class="${cls}"${marker === "???+" ? " open" : ""}>`);
      out.push(`<summary>${escapeHtml(title)}</summary>`);
    }
    out.push("", inner, "", marker === "!!!" ? "</div>" : "</details>");
    for (let t = 0; t < trailing; t++) out.push("");
  }
  return out.join("\n");
}

// ---------------------------------------------------------------------------
// Obsidian syntax and TikZ figures
// ---------------------------------------------------------------------------
//
//   ![[image.png|340]]     -> <img src="..." width="340">  (file looked up by name
//                             anywhere under the post's section folder)
//   ![[figure.tex|428]]    -> the TikZ picture rendered to inline SVG
//   [[Note title]]         -> link to the post with that title or file name
//   [[Note#Heading|text]]  -> link to a heading, with custom text

const CACHE = path.join(ROOT, ".cache");

let tikzjax = null;
let tikzQueue = Promise.resolve();

// TeX -> SVG via TikZJax (TeX compiled to WebAssembly), cached by content hash.
// The engine supplies its own \documentclass, so the file's one is dropped;
// the .tex files themselves stay complete standalone documents.
function renderTikz(file) {
  const src = fs.readFileSync(file, "utf8");
  const hash = createHash("sha1").update(src).digest("hex").slice(0, 16);
  const cached = path.join(CACHE, "tikz", `${hash}.svg`);
  if (fs.existsSync(cached)) return Promise.resolve(fs.readFileSync(cached, "utf8"));
  // The engine is not re-entrant: render one picture at a time.
  const job = tikzQueue.then(async () => {
    tikzjax ??= (await import("node-tikzjax")).default;
    const render = tikzjax.default ?? tikzjax;
    const t0 = Date.now();
    const svg = await render(src.replace(/^\\documentclass.*$/m, ""), { embedFontCss: false });
    fs.mkdirSync(path.dirname(cached), { recursive: true });
    fs.writeFileSync(cached, svg);
    console.log(`rendered ${path.relative(ROOT, file)} in ${Date.now() - t0}ms`);
    return svg;
  });
  tikzQueue = job.catch(() => {});
  return job;
}

function findFile(name, dir) {
  const hits = walk(dir).filter((f) => path.basename(f) === name);
  return hits[0] ?? null;
}

async function convertObsidian(src, { sourceFile, resolveNote, data }) {
  // Embeds are looked up under the section folder (posts/<section>/).
  const rel = path.relative(POSTS, sourceFile).split(path.sep);
  const searchDir = rel.length > 1 ? path.join(POSTS, rel[0]) : path.dirname(sourceFile);
  const lines = src.split("\n");
  let fence = null;
  for (let i = 0; i < lines.length; i++) {
    const f = lines[i].match(/^\s*(`{3,}|~{3,})/);
    if (fence) {
      if (f && f[1][0] === fence[0] && f[1].length >= fence.length) fence = null;
      continue;
    }
    if (f) {
      fence = f[1];
      continue;
    }
    if (!lines[i].includes("[[")) continue;

    let line = lines[i];
    const embeds = [...line.matchAll(/!\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]/g)];
    for (const m of embeds) {
      const [whole, target, opt = ""] = m;
      const file = findFile(target.trim(), searchDir);
      const width = opt.match(/^(\d+)/)?.[1];
      if (!file) {
        console.warn(`warning: ${path.relative(POSTS, sourceFile)} embeds missing file ${target}`);
        line = line.replace(whole, "");
        continue;
      }
      if (file.endsWith(".tex")) {
        const svg = (await renderTikz(file)).replace(/\s*\n\s*/g, " ");
        const name = path.basename(file, ".tex");
        data.tikz = true;
        const style = width ? ` style="max-width:${width}px"` : "";
        line = line.replace(whole, `<figure class="tikz" data-fig="${escapeHtml(name)}"${style}>${svg}</figure>`);
      } else {
        const href = encodeURI(path.relative(path.dirname(sourceFile), file).split(path.sep).join("/"));
        line = line.replace(whole, `<img src="${href}" alt=""${width ? ` width="${width}"` : ""}>`);
      }
    }
    line = line.replace(/\[\[([^\]|#]+)(#[^\]|]*)?(?:\|([^\]]*))?\]\]/g, (whole, target, hash = "", alias) => {
      const text = alias ?? target;
      const url = resolveNote(target.trim());
      if (!url) return text;
      const slug = hash ? "#" + hash.slice(1).trim().toLowerCase().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-") : "";
      return `[${text}](${url}${slug})`;
    });
    // An embed alone on its line is a block of its own, as in Obsidian.
    if (embeds.length && /^\s*<(img|figure)\b[^]*>\s*$/.test(line) && !/^\s*>/.test(lines[i])) line = `\n${line}\n`;
    lines[i] = line;
  }
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Unified plugins
// ---------------------------------------------------------------------------

// Display math with a top-level line break (`a \\ b` outside any environment)
// is stacked by MathJax/Obsidian but run together by KaTeX: wrap it in `gathered`.
function remarkMathLineBreaks() {
  return (tree) => {
    visit(tree, "math", (node) => {
      let outer = node.value;
      for (let prev; prev !== outer; ) {
        prev = outer;
        outer = outer.replace(/\\begin\{(\w+\*?)\}(?:(?!\\begin\{)[^])*?\\end\{\1\}/g, "");
      }
      if (!/\\\\/.test(outer)) return;
      node.value = `\\begin{gathered}${node.value}\\end{gathered}`;
      // remark-math pre-builds the hast text child from the original value.
      visit({ type: "root", children: node.data?.hChildren ?? [] }, "text", (t) => {
        t.value = node.value;
      });
    });
  };
}

// Pull the first H1 out of the document and use it as the page title.
function remarkExtractTitle() {
  return (tree, file) => {
    const idx = tree.children.findIndex((n) => n.type === "heading" && n.depth === 1);
    if (idx === -1) return;
    const text = (n) => (n.value ?? "") + (n.children ?? []).map(text).join("");
    file.data.title = text(tree.children[idx]).trim();
    tree.children.splice(idx, 1);
  };
}

// Rewrite relative links/images so they work at the post's URL:
//   ./other.md#x  -> /blog/<dir>/other/#x
//   ./image.png   -> /blog/<dir>/image.png  (and copy the file)
function rehypeRelativeUrls({ sourceFile, assets }) {
  const isRelative = (u) => u && !/^([a-z]+:|\/|#)/i.test(u);
  return (tree) => {
    visit(tree, "element", (node) => {
      const attr = node.tagName === "a" ? "href" : node.tagName === "img" ? "src" : null;
      if (!attr || !isRelative(node.properties[attr])) return;
      const [p, hash = ""] = String(node.properties[attr]).split("#");
      const abs = path.resolve(path.dirname(sourceFile), decodeURI(p));
      const rel = path.relative(POSTS, abs).split(path.sep).join("/");
      if (rel.startsWith("..")) return;
      if (rel.endsWith(".md")) {
        node.properties[attr] = `/blog/${rel.slice(0, -3)}/` + (hash ? `#${hash}` : "");
      } else {
        assets.add(rel);
        node.properties[attr] = encodeURI(`/blog/${rel}`) + (hash ? `#${hash}` : "");
        if (node.tagName === "img") node.properties.loading = "lazy";
      }
    });
  };
}

// A paragraph holding nothing but one image becomes a centered <figure>.
// The markdown title (`![alt](src "Caption")`) becomes the <figcaption>.
function rehypeFigures() {
  return (tree) => {
    // A bare <img> block (e.g. from an Obsidian ![[embed]]) also becomes a figure.
    visit(tree, "element", (node, index, parent) => {
      if (node.tagName !== "img" || !parent || !(parent.type === "root" || parent.tagName === "blockquote")) return;
      parent.children[index] = { type: "element", tagName: "figure", properties: {}, children: [node] };
      return SKIP;
    });
    visit(tree, "element", (node, index, parent) => {
      if (node.tagName !== "p" || !parent) return;
      const kids = node.children.filter((c) => !(c.type === "text" && !c.value.trim()));
      if (kids.length !== 1 || kids[0].type !== "element" || kids[0].tagName !== "img") return;
      const img = kids[0];
      const caption = img.properties.title;
      delete img.properties.title;
      const children = [img];
      if (caption) children.push({ type: "element", tagName: "figcaption", properties: {}, children: [{ type: "text", value: String(caption) }] });
      parent.children[index] = { type: "element", tagName: "figure", properties: {}, children };
      return SKIP;
    });
  };
}

// ```mermaid blocks are rendered client-side.
function rehypeMermaid() {
  return (tree, file) => {
    visit(tree, "element", (node, index, parent) => {
      if (node.tagName !== "pre") return;
      const code = node.children[0];
      const cls = code?.properties?.className ?? [];
      if (code?.tagName !== "code" || !cls.includes("language-mermaid")) return;
      parent.children[index] = {
        type: "element",
        tagName: "pre",
        properties: { className: ["mermaid"] },
        children: [{ type: "text", value: hastToString(code) }],
      };
      file.data.mermaid = true;
      return SKIP;
    });
  };
}

const shikiOptions = {
  themes: { light: "github-light", dark: "github-dark" },
  defaultColor: false,
  defaultLanguage: "text",
  fallbackLanguage: "text",
  langs: [
    "asm", "c", "cpp", "scala", "rust", "python", "bash", "shell", "console",
    "haskell", "java", "javascript", "typescript", "json", "toml", "yaml",
    "make", "cmake", "diff", "llvm", "go", "ocaml", "zig", "html", "css",
  ],
  transformers: [
    {
      pre(node) {
        if (this.options.lang && this.options.lang !== "text") node.properties["data-lang"] = this.options.lang;
      },
    },
  ],
};

// Plain-TeX forms that Obsidian's MathJax accepts but KaTeX does not.
const katexMacros = {
  "\\matrix": "\\begin{matrix}#1\\end{matrix}",
};

async function renderMarkdown(src, sourceFile, assets, resolveNote) {
  const data = {};
  const md = convertAdmonitions(await convertObsidian(stripFrontMatter(src), { sourceFile, resolveNote, data }));
  const file = await unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkMath)
    .use(remarkMathLineBreaks)
    .use(remarkExtractTitle)
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeRaw)
    .use(rehypeRelativeUrls, { sourceFile, assets })
    .use(rehypeFigures)
    .use(rehypeMermaid)
    .use(rehypeKatex, { strict: false, macros: katexMacros })
    .use(rehypeShiki, shikiOptions)
    .use(rehypeSlug)
    .use(rehypeAutolinkHeadings, {
      behavior: "append",
      properties: { className: ["anchor"], ariaHidden: "true", tabIndex: -1 },
      content: { type: "text", value: "#" },
      test: (node) => node.tagName !== "h1",
    })
    .use(rehypeStringify)
    .process(md);
  const html = String(file);
  // Prose word count only: inline SVG figures would otherwise inflate the read time.
  const words = md.replace(/<figure class="tikz"[^]*?<\/figure>/g, "").split(/\s+/).length;
  return { html, title: file.data.title, mermaid: !!file.data.mermaid, tikz: !!data.tikz, interactive: html.includes('class="ifig"') || !!data.tikz, words };
}

// ---------------------------------------------------------------------------
// Post discovery
// ---------------------------------------------------------------------------

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
}

function gitDate(file) {
  try {
    const out = execFileSync("git", ["log", "--follow", "--format=%aI", "--", file], {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return out ? out.split("\n").pop() : null;
  } catch {
    return null;
  }
}

export const slugify = (s) => s.toLowerCase().replace(/&/g, " ").replace(/[^\w\s-]/g, "").trim().replace(/[\s_-]+/g, "-");

async function loadPosts(config) {
  const posts = [];
  const files = walk(POSTS).filter((f) => f.endsWith(".md"));
  const keyOf = (file) => path.relative(POSTS, file).split(path.sep).join("/").slice(0, -3);

  // [[Wiki links]] resolve by configured title, aliases (e.g. the note's
  // original Obsidian file name) or file name.
  const noteUrls = new Map();
  for (const file of files) {
    const key = keyOf(file);
    const meta = config.posts[key] ?? {};
    for (const name of [meta.title, ...(meta.aliases ?? []), path.basename(key)]) {
      if (name) noteUrls.set(name.toLowerCase(), `/blog/${key}/`);
    }
  }
  const resolveNote = (name) => noteUrls.get(name.toLowerCase()) ?? null;

  for (const file of files) {
    const key = keyOf(file);
    const meta = config.posts[key] ?? {};
    if (meta.draft && !DEV) continue;
    const assets = new Set();
    const r = await renderMarkdown(fs.readFileSync(file, "utf8"), file, assets, resolveNote);
    const date = new Date(meta.date ?? gitDate(file) ?? fs.statSync(file).mtime);
    posts.push({
      key,
      url: `/blog/${key}/`,
      section: key.includes("/") ? key.split("/")[0] : null,
      tags: (meta.tags ?? []).map((name) => ({ name, slug: slugify(name) })),
      title: meta.title ?? r.title ?? path.basename(key),
      description: meta.description ?? "",
      draft: !!meta.draft,
      date,
      minutes: Math.max(1, Math.round(r.words / 220)),
      html: r.html,
      mermaid: r.mermaid,
      tikz: r.tikz,
      interactive: r.interactive,
      assets,
    });
  }
  return posts.sort((a, b) => b.date - a.date);
}

// ---------------------------------------------------------------------------
// Templates
// ---------------------------------------------------------------------------

const fmtDate = (d) => d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
const isoDate = (d) => d.toISOString().slice(0, 10);

// Sections are the top-level folders of posts/, in the order given in the config.
function sectionList(config, posts) {
  const known = Object.keys(config.sections ?? {});
  const used = [...new Set(posts.map((p) => p.section).filter(Boolean))];
  return [...known.filter((s) => used.includes(s)), ...used.filter((s) => !known.includes(s)).sort()].map((slug) => ({
    slug,
    title: config.sections?.[slug]?.title ?? slug.charAt(0).toUpperCase() + slug.slice(1),
    description: config.sections?.[slug]?.description ?? "",
  }));
}
const sectionTitle = (config, slug) => config.sections?.[slug]?.title ?? slug;

function layout(config, { title, description, body, mermaid = false, katex = true, tikz = false, interactive = false, sections = [], current = null }) {
  const pageTitle = title ? `${escapeHtml(title)} | ${escapeHtml(config.title)}` : escapeHtml(config.title);
  const sectionNav = sections
    .map((s, i) => `<a href="/${s.slug}/"${current === s.slug ? ' aria-current="page"' : ""}><span class="secnum">${i + 1}</span>${escapeHtml(s.title)}</a>`)
    .join("\n      ");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${pageTitle}</title>
<meta name="description" content="${escapeHtml(description || config.description)}">
<meta name="author" content="${escapeHtml(config.author)}">
<link rel="alternate" type="application/rss+xml" title="${escapeHtml(config.title)}" href="/feed.xml">
<script>try{var t=localStorage.getItem("theme");if(t)document.documentElement.dataset.theme=t}catch(e){}</script>
<link rel="preload" href="/assets/fonts/LM-regular.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:ital,wght@0,400;0,600;1,400&display=swap">
${katex ? '<link rel="stylesheet" href="/assets/katex/katex.min.css">\n' : ""}${tikz ? '<link rel="stylesheet" href="/assets/tikz/fonts.css">\n' : ""}<link rel="stylesheet" href="/assets/style.css">
</head>
<body>
<header class="site-header">
  <div class="wrap">
    <div class="masthead">
      <a class="site-title" href="/">${escapeHtml(config.title)}</a>
      <nav class="site-links">
        <a href="/"${current === "home" ? ' aria-current="page"' : ""}>All posts</a>
        <a href="${config.github}">GitHub</a>
        <a href="/feed.xml">RSS</a>
        <button class="theme-toggle" type="button" aria-label="Toggle dark mode" title="Toggle dark mode"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor"/></svg></button>
      </nav>
    </div>
    <nav class="section-nav" aria-label="Sections">
      ${sectionNav}
    </nav>
  </div>
</header>
<main class="wrap">
${body}
</main>
<footer class="site-footer">
  <div class="wrap">&copy; ${new Date().getFullYear()} ${escapeHtml(config.author)}</div>
</footer>
<script src="/assets/main.js" defer></script>
${interactive ? '<script src="/assets/katex/katex.min.js" defer></script>\n<script src="/assets/figures.js" defer></script>\n' : ""}${mermaid ? `<script type="module">import m from "https://cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.esm.min.mjs";m.initialize({startOnLoad:true,theme:matchMedia("(prefers-color-scheme: dark)").matches||document.documentElement.dataset.theme==="dark"?"dark":"default"});</script>\n` : ""}</body>
</html>
`;
}

const tagLinks = (tags) => tags.map((t) => `<a class="tag" href="/?tag=${t.slug}">${escapeHtml(t.name)}</a>`).join(" ");

function postPage(config, post, sections) {
  const body = `<article class="post">
  <header class="post-header">
    ${post.section ? `<p class="post-section"><a href="/${post.section}/">${escapeHtml(sectionTitle(config, post.section))}</a></p>` : ""}
    <h1 class="post-title">${escapeHtml(post.title)}</h1>
    <p class="post-meta">
      <time datetime="${isoDate(post.date)}">${fmtDate(post.date)}</time>
      <span>·</span> <span>${post.minutes} min read</span>
      ${post.draft ? '<span class="draft">draft</span>' : ""}
    </p>
    ${post.tags.length ? `<p class="post-tags">${tagLinks(post.tags)}</p>` : ""}
  </header>
  <div class="post-content">
${post.html}
  </div>
</article>`;
  return layout(config, {
    title: post.title,
    description: post.description,
    body,
    mermaid: post.mermaid,
    tikz: post.tikz,
    interactive: post.interactive,
    sections,
    current: post.section,
  });
}

// Posts newest first, grouped by year. Each entry carries its section and tags
// so the filter bar (assets/main.js) can show and hide entries in place.
function postList(config, posts, { showSection = true } = {}) {
  const byYear = new Map();
  for (const p of posts) {
    const y = p.date.getUTCFullYear();
    if (!byYear.has(y)) byYear.set(y, []);
    byYear.get(y).push(p);
  }
  return [...byYear]
    .map(
      ([year, ps]) => `<section class="year-group">
<h2 class="year">${year}</h2>
<ul class="post-list">
${ps
  .map(
    (p) => `  <li data-section="${p.section ?? ""}" data-tags="${p.tags.map((t) => t.slug).join(" ")}">
    <time datetime="${isoDate(p.date)}">${p.date.toLocaleDateString("en-US", { month: "short", day: "2-digit", timeZone: "UTC" })}</time>
    <div>
      <a class="post-link" href="${p.url}">${escapeHtml(p.title)}</a>${p.draft ? ' <span class="draft">draft</span>' : ""}
      ${(showSection && p.section) || p.tags.length ? `<p class="post-sub">${showSection && p.section ? `<a class="post-sec" href="/${p.section}/">${escapeHtml(sectionTitle(config, p.section))}</a>` : ""}${p.tags.length ? ` ${tagLinks(p.tags)}` : ""}</p>` : ""}
      ${p.description ? `<p class="post-desc">${escapeHtml(p.description)}</p>` : ""}
    </div>
  </li>`,
  )
  .join("\n")}
</ul>
</section>`,
    )
    .join("\n");
}

function filterBar(posts, sections) {
  const count = (pred) => posts.filter(pred).length;
  const btn = (kind, value, label, n) =>
    `<button type="button" data-filter="${kind}" data-value="${value}"${value === "" ? ' aria-pressed="true"' : ' aria-pressed="false"'}>${escapeHtml(label)}${n != null ? ` <span class="count">${n}</span>` : ""}</button>`;
  const tags = new Map();
  for (const p of posts) for (const t of p.tags) tags.set(t.slug, t.name);
  const rows = [];
  if (sections.length > 1) {
    rows.push(`<div class="filter-row"><span class="filter-label">Section</span>
    ${[btn("section", "", "All", posts.length), ...sections.map((s) => btn("section", s.slug, s.title, count((p) => p.section === s.slug)))].join("\n    ")}
  </div>`);
  }
  if (tags.size) {
    rows.push(`<div class="filter-row"><span class="filter-label">Tag</span>
    ${[btn("tag", "", "Any"), ...[...tags].map(([slug, name]) => btn("tag", slug, name, count((p) => p.tags.some((t) => t.slug === slug))))].join("\n    ")}
  </div>`);
  }
  return rows.length ? `<div class="filters" hidden>\n  ${rows.join("\n  ")}\n</div>` : "";
}

function indexPage(config, posts, sections) {
  const body = `<section class="intro">
  <p>${escapeHtml(config.description)}</p>
</section>
${filterBar(posts, sections)}
<div class="posts">
${postList(config, posts)}
<p class="no-match" hidden>No posts match these filters.</p>
</div>`;
  return layout(config, { body, katex: false, sections, current: "home" });
}

function sectionPage(config, section, posts, sections) {
  const n = sections.findIndex((s) => s.slug === section.slug) + 1;
  const body = `<header class="section-header">
  <h1><span class="secnum">${n}</span>${escapeHtml(section.title)}</h1>
  ${section.description ? `<p class="intro">${escapeHtml(section.description)}</p>` : ""}
</header>
${filterBar(posts, [])}
<div class="posts">
${postList(config, posts, { showSection: false })}
<p class="no-match" hidden>No posts match these filters.</p>
</div>`;
  return layout(config, { title: section.title, description: section.description, body, katex: false, sections, current: section.slug });
}

function feed(config, posts) {
  const items = posts
    .map(
      (p) => `  <item>
    <title>${escapeHtml(p.title)}</title>
    <link>${config.url}${p.url}</link>
    <guid>${config.url}${p.url}</guid>
    <pubDate>${p.date.toUTCString()}</pubDate>
${[p.section && sectionTitle(config, p.section), ...p.tags.map((t) => t.name)].filter(Boolean).map((c) => `    <category>${escapeHtml(c)}</category>\n`).join("")}    <description>${escapeHtml(p.description)}</description>
  </item>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
<channel>
  <title>${escapeHtml(config.title)}</title>
  <link>${config.url}/</link>
  <description>${escapeHtml(config.description)}</description>
${items}
</channel>
</rss>
`;
}

// ---------------------------------------------------------------------------
// Build
// ---------------------------------------------------------------------------

function write(rel, content) {
  const p = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content);
}

async function build() {
  const t0 = Date.now();
  const config = (await import(pathToFileURL(path.join(ROOT, "site.config.mjs")).href + `?t=${t0}`)).default;
  const posts = await loadPosts(config);

  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });

  fs.cpSync(ASSETS, path.join(OUT, "assets"), { recursive: true });
  // Ship the stylesheet of the KaTeX that rehype-katex renders with: the
  // layout CSS changes between versions, and a mismatch misplaces sub/superscripts.
  const katexDist = path.join(path.dirname(createRequire(createRequire(import.meta.url).resolve("rehype-katex")).resolve("katex/package.json")), "dist");
  fs.mkdirSync(path.join(OUT, "assets/katex"), { recursive: true });
  fs.copyFileSync(path.join(katexDist, "katex.min.css"), path.join(OUT, "assets/katex/katex.min.css"));
  fs.copyFileSync(path.join(katexDist, "katex.min.js"), path.join(OUT, "assets/katex/katex.min.js"));
  fs.cpSync(path.join(katexDist, "fonts"), path.join(OUT, "assets/katex/fonts"), { recursive: true });
  // Computer Modern fonts used by text in the TikZ SVGs (BaKoMa, see LICENCE).
  fs.cpSync(path.join(ROOT, "node_modules/node-tikzjax/css"), path.join(OUT, "assets/tikz"), { recursive: true });

  const sections = sectionList(config, posts);
  for (const post of posts) {
    write(`blog/${post.key}/index.html`, postPage(config, post, sections));
    for (const a of post.assets) {
      const src = path.join(POSTS, a);
      if (fs.existsSync(src)) fs.cpSync(src, path.join(OUT, "blog", a));
      else console.warn(`warning: ${post.key} references missing file ${a}`);
    }
  }
  write("index.html", indexPage(config, posts, sections));
  for (const section of sections) {
    write(`${section.slug}/index.html`, sectionPage(config, section, posts.filter((p) => p.section === section.slug), sections));
  }
  write("feed.xml", feed(config, posts.filter((p) => !p.draft)));
  write(
    "404.html",
    layout(config, { title: "Not found", body: '<h1>Not found</h1><p>That page does not exist. <a href="/">Back to posts</a>.</p>', katex: false, sections }),
  );
  write(".nojekyll", "");
  console.log(`built ${posts.length} posts in ${Date.now() - t0}ms${DEV ? " (with drafts)" : ""}`);
}

await build();

if (args.has("--serve")) {
  const port = Number(process.env.PORT) || 4000;
  const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".xml": "application/xml", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf" };
  http
    .createServer((req, res) => {
      let p = path.join(OUT, decodeURIComponent(new URL(req.url, "http://x").pathname));
      if (!p.startsWith(OUT)) return res.writeHead(403).end();
      if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, "index.html");
      if (!fs.existsSync(p)) {
        res.writeHead(404, { "content-type": "text/html" });
        return res.end(fs.readFileSync(path.join(OUT, "404.html")));
      }
      res.writeHead(200, { "content-type": types[path.extname(p)] ?? "application/octet-stream" });
      fs.createReadStream(p).pipe(res);
    })
    .listen(port, () => console.log(`serving http://localhost:${port}`));

  let timer;
  const rebuild = () => {
    clearTimeout(timer);
    timer = setTimeout(() => build().catch((e) => console.error(e)), 100);
  };
  fs.watch(POSTS, { recursive: true }, rebuild);
  fs.watch(ASSETS, { recursive: true }, rebuild);
  fs.watch(path.join(ROOT, "site.config.mjs"), rebuild);
}
