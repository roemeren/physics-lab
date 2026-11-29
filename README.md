# Physics Lab

**[Open Physics Lab on GitHub Pages](https://roemeren.github.io/physics-lab/)**

Physics Lab is a collection of interactive simulations for studying physics. Explore each model by adjusting its parameters, inspecting live quantities, and reading the explanation. The site uses vanilla HTML, CSS, and JavaScript and runs entirely in the browser.

## Run locally

From the repository root, run:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000/` in a browser. Python is only needed for this optional local preview. The site has no build step or runtime dependencies.

## Simulations

### Classical mechanics

- [Falling and bouncing](mechanics/bounce.html) explores free fall, contact impulse, and rebound. Adjust the heights, mass, and contact duration, then play or scrub through the motion. The page explains the contact approximation and the sign convention used in the live readings.

## Publish on GitHub Pages

In the repository's Pages settings, deploy from the desired branch and select its root folder. Relative links support hosting under the repository's path. No build or server configuration is required.

See [AGENTS.md](AGENTS.md) for conventions when adding simulations.

## Affiliation

Physics Lab is an independent, non-commercial personal learning project inspired by the study of physics, including MIT and MITx courses. It has no affiliation with, sponsorship from, or endorsement by MIT or MITx.
