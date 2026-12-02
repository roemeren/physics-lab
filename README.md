# Physics Lab

**[Open Physics Lab on GitHub Pages](https://roemeren.github.io/physics-lab/)**

Physics Lab is a personal project for learning physics and math through interactive simulations. The physics simulations are inspired in part by MITx courses. Explore each model by adjusting its parameters, inspecting live quantities, and reading the explanation. The site uses vanilla HTML, CSS, and JavaScript and runs entirely in the browser.

## Run locally

From the repository root, run:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000/` in a browser. Python is only needed for this optional local preview. The site has no build step or runtime dependencies.

## Featured simulations

Try these examples, or browse all simulations on the [Physics Lab homepage](https://roemeren.github.io/physics-lab/).

- [Kart recoil & capture](https://roemeren.github.io/physics-lab/mechanics/kart-recoil.html) lets you adjust the kart and bowling ball parameters, then compare how throwing and catching a ball can produce the same final kart speed.
- [Taylor Series & Euler's Formula](https://roemeren.github.io/physics-lab/math/taylor-series/) lets you build a series term by term, compare its graph with the exact function, and trace the complex approximation toward the unit circle.

## Publish on GitHub Pages

In the repository's Pages settings, deploy from the desired branch and select its root folder. Relative links support hosting under the repository's path. No build or server configuration is required.

See [AGENTS.md](AGENTS.md) for conventions when adding simulations.
