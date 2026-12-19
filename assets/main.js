// Theme toggle: cycles between light and dark, remembered per browser.
document.querySelector(".theme-toggle")?.addEventListener("click", () => {
  const root = document.documentElement;
  const current = root.dataset.theme ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  const next = current === "dark" ? "light" : "dark";
  root.dataset.theme = next;
  try { localStorage.setItem("theme", next); } catch {}
});

// Copy button on code blocks.
for (const pre of document.querySelectorAll(".post-content pre:not(.mermaid)")) {
  const btn = document.createElement("button");
  btn.className = "copy-btn";
  btn.type = "button";
  btn.textContent = "copy";
  btn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(pre.querySelector("code")?.innerText ?? pre.innerText);
      btn.textContent = "copied";
    } catch {
      btn.textContent = "failed";
    }
    setTimeout(() => (btn.textContent = "copy"), 1500);
  });
  pre.appendChild(btn);
}

// Post list filters (index and section pages). Without JS the full list shows.
const filters = document.querySelector(".filters");
if (filters) {
  const items = [...document.querySelectorAll(".post-list li")];
  const groups = [...document.querySelectorAll(".year-group")];
  const noMatch = document.querySelector(".no-match");
  const state = { section: "", tag: "" };
  const params = new URLSearchParams(location.search);
  for (const k of Object.keys(state)) {
    const v = params.get(k) ?? "";
    if (filters.querySelector(`button[data-filter="${k}"][data-value="${CSS.escape(v)}"]`)) state[k] = v;
  }

  const apply = () => {
    for (const b of filters.querySelectorAll("button")) b.setAttribute("aria-pressed", String(state[b.dataset.filter] === b.dataset.value));
    let shown = 0;
    for (const li of items) {
      const ok = (!state.section || li.dataset.section === state.section) && (!state.tag || li.dataset.tags.split(" ").includes(state.tag));
      li.hidden = !ok;
      shown += ok;
    }
    for (const g of groups) g.hidden = !g.querySelector("li:not([hidden])");
    if (noMatch) noMatch.hidden = shown > 0;
  };

  filters.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-filter]");
    if (!b) return;
    state[b.dataset.filter] = b.dataset.value;
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(state)) if (v) q.set(k, v);
    history.replaceState(null, "", location.pathname + (q.size ? `?${q}` : ""));
    apply();
  });
  filters.hidden = false;
  apply();
}
