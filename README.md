# ehurturk.github.io

Personal blog. Posts are plain Markdown in `posts/<section>/<slug>.md` and are published at `/blog/<section>/<slug>/`.
Each top-level folder of `posts/` is a section (`maths`, `graphics`, `systems`, `compilers`) with its own page at `/<section>/`.

```sh
npm install
npm run dev     # http://localhost:4000, includes drafts, rebuilds on save
npm run build   # production build into dist/ (drafts excluded)
```

- Title: the post's first `# H1` (or `title` in `site.config.mjs`)
- Date, description, tags, draft flag, section names: `site.config.mjs`
- Supported: `$…$` / `$$…$$` math (KaTeX), fenced code (Shiki), `!!!` / `???` / `???+` admonitions,
  footnotes, tables, task lists, mermaid code blocks, relative images and `.md` links.
- Obsidian syntax: `![[image.png|340]]` embeds (looked up anywhere under the post's section folder)
  and `[[Note title]]` links (matched against post titles and file names).
- TikZ: `![[figure.tex|428]]` renders a standalone `.tex` file to inline SVG at build time with
  TikZJax (TeX in WebAssembly, no TeX install needed); renders are cached in `.cache/`.
- Interactive figures: `<div class="ifig" data-fig="name"></div>` mounts a figure from
  `assets/figures.js`. A TikZ figure whose file name matches a figure there (e.g. `brdf.tex`)
  is replaced by its interactive version when JS runs.

The index page lists every post newest first, with section and tag filters (`/?section=maths`, `/?tag=…`).

Pushing to `main` deploys via `.github/workflows/docs.yml`.



## TODO Posts

I want to write on the following:
 - Discrete Differential Geometry series
     - Pt 1 - Curves maybe?
     - Pt 2 - Intrinsic vs Extrinsic properties?
     - Pt 3 - Laplace-Beltrami Operator
     - Pt 4 - Geodesics (Smooth + Discrete Surfaces)
 - Applied Differential Geometry (Paper Explorations)
     - Pt 1 - Heat Method & Vector Heat Method
     - Pt 2 - Differentiability of Exp Map (Parallelised DSGs)
     - Pt 3 - Locality-Aware Automatic Differentiation on the GPU for Mesh-Based Computations (https://arxiv.org/pdf/2509.00406)
     - Pt 4 - Flow Matching (Generative Methods)
 - Inverse Rendering
     - Interesting techniques

 - Numerical Stability & Convergence Analyses for Methods?
    - https://people.csail.mit.edu/jsolomon/share/book/numerical_book.pdf
 - Mathematical analysis of these domains


