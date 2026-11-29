# Physics Lab conventions

- Use vanilla HTML, CSS, and JavaScript. Keep the site static, dependency-free, and compatible with GitHub Pages.
- List simulations by topic in `index.html`. Put each mechanics simulation under `mechanics/` as its own HTML page with its own JavaScript. Use relative paths so pages work under a repository URL.
- Reuse the shared layout, colors, and theme control in `styles.css` and `theme.js`. Use semantic HTML, labeled keyboard-operable controls, and text readouts for quantities represented visually. Check both themes and narrow screens.
- Keep physical calculations separate from animation and rendering. Use SI units internally. Explain the sign convention, equations, assumptions, and any approximations on the simulation page. Label units and disclose vector scaling.
- Prefer short, readable functions. Comment why a physical or browser behavior needs special handling.
- Preview from the repository root with `python3 -m http.server 8000 --bind 127.0.0.1`. Exercise controls, phase boundaries, representative parameter extremes, and the final state in a browser before review.
