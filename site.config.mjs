// Site-wide settings and per-post metadata.
//
// Post files in posts/ are never modified by the build. Anything that is not
// in the markdown itself (publish date, a one-line summary, draft status)
// lives here, keyed by the post's path relative to posts/ without ".md".
//
//   title       -> `title` below, else the post's first "# H1", else the file name
//   date        -> `date` below, else the first git commit of the file,
//                  else the file's mtime (untracked files)
//   description -> `description` below (optional)
//   draft       -> drafts are built by `npm run dev` but not by `npm run build`
//   tags        -> list of tag names, used for filtering on the index pages
//   aliases     -> other names [[wiki links]] may use for this post
//
// Sections are the top-level folders of posts/ (posts/<section>/...). Each gets
// a page at /<section>/; `sections` below sets their display names and order.

export default {
  title: "Emir Hurturk",
  description: "Emir Hurturk's blog on systems, compilers, mathematics and computer graphics.",
  author: "Emir Hurturk",
  url: "https://ehurturk.github.io",
  github: "https://github.com/ehurturk",

  sections: {
    maths: { title: "Mathematics" },
    graphics: { title: "Computer Graphics" },
    systems: { title: "Systems" },
    compilers: { title: "Compilers" },
  },

  posts: {
    "compilers/wacc-compiler": {
      title: "Writing a Compiler for WACC in Scala 3",
      date: "2026-03-19",
      description:
        "Notes on building a WACC compiler frontend in Scala 3 for Imperial's second-year group project: parsing, renaming, typechecking.",
    },
    "systems/nvme-driver": {
      date: "2026-07-12",
      description:
        "Tracing the Linux kernel's NVMe PCI driver from module init through nvme_probe(), PCI BAR mapping, and admin queue setup.",
    },
    "systems/lea": {
      date: "2026-10-20",
      description:
        "Starting with integer addition, then why compilers prefer lea, and then going through different microprocessors on how they execute lea.",
    },
    "systems/nvme/page-pooling": {
      date: "2026-11-15",
      description: "Start of the NVMe series. Walkthrough of implementing a really simple page allocator."
    },
    "maths/differentiable-geometry": {
      title: "Manifolds - Differentiable Geometry",
      date: "2026-11-21",
    },
    "graphics/path-replay-backpropagation": {
      title: "Paper Notes - Path Replay Backpropagation",
      date: "2026-12-02",
      tags: ["Paper Review & Notes"],
    },
    "graphics/radiometry": {
      title: "Introduction to Radiometry & Surface Reflection",
      date: "2026-12-15",
    },
    "maths/monte-carlo-integration": {
      title: "Notes on Monte Carlo Integration",
      date: "2026-12-19",
      aliases: ["Monte Carlo Integration & (Differentiable) Rendering"],
    },
    "graphics/rendering-equation": {
      title: "Rendering Equation & Convergence Analysis",
      date: "2026-12-21",
    },
    "graphics/ray-tracing-vs-path-tracing": {
      title: "Ray Tracing vs Path Tracing",
      date: "2026-12-21",
    },
    "maths/geodesics-on-smooth-surfaces": {
      title: "Geodesics on Smooth Surfaces - Discrete Differential Geometry",
      date: "2026-12-29",
    },
    "maths/geodesics-in-discrete-surfaces": {
      title: "Geodesics in Discrete Surfaces - Discrete Differential Geometry",
      date: "2026-12-29",
      draft: true,
    },
  },
};
