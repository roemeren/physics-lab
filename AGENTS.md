# Physics Lab conventions

## Start from current main

Before editing the repository, inspect the working tree with `git status --short --branch` and refresh the remote branch with `git fetch origin main`. Read the current conventions with `git show origin/main:AGENTS.md`, especially when the checkout was created earlier.

Use the fetched `origin/main` as the base for new work unless the task targets a specific revision. Check the current base with `git merge-base --is-ancestor origin/main HEAD`. If the branch is clean and only behind, update it with `git merge --ff-only origin/main`. Preserve existing work on a dirty or divergent branch and use a separate worktree based on `origin/main` when needed. If the fetch fails, report which local revision you can verify and that the remote version is unverified.

## Consistent and reusable design

Use the [bouncing mass simulation](mechanics/bounce.html) as the primary visual and interaction reference for future simulations. Adapt the visualization and layout to the physical problem. Follow these patterns where they help explain the motion or make the simulation easier to use.

- Match the site's layout, typography, spacing, and colour palette. Reuse the shared styles in `styles.css` and the theme control in `theme.js`. Support responsive layouts and both light and dark modes.
- Use **STIX Two Math** for new or revised equation blocks. Reuse the [bundled webfont](mechanics/fonts/stix-two-math.woff2) and follow [From Kart to Rocket](mechanics/kart-to-rocket.html#model) for native MathML and wrapping long equations on narrow screens.
- Use consistent colours and labels for force, velocity, and acceleration vectors. Label physical dimensions and units, disclose vector scaling, and use coordinate axes and dashed reference lines where they clarify the motion.
- Use familiar playback controls, including play, pause, **Reset timeline**, playback speed, and a time slider. Resetting the timeline pauses playback and returns to the start with the current experiment parameters. For motion with distinct phases, use a colour-coded timeline and identify the current phase.
- In new or revised animations with adjustable parameters, provide a separate **Reset parameters** button beside the parameter controls. Restore the experiment defaults and keep the current simulation time within the updated timeline.
- Provide adjustable simulation parameters and live readouts of relevant instantaneous quantities. Use semantic HTML, labelled keyboard-operable controls, and text readouts for quantities represented visually.
- Include a mathematical explanation and document the modelling assumptions on the simulation page.
- Where appropriate, use native `<details>` and `<summary>` elements with the shared `model-assumptions` style for modelling assumptions and limitations. Keep essential equations and explanations visible, and summarize key limitations outside the disclosure so readers see them while it is collapsed.

Reuse existing components where practical. Avoid unnecessary duplication and introduce frameworks or architectural abstractions only when they offer a clear benefit.

## Physical accuracy and educational value

- Prioritize physical accuracy and intuitive visualization.
- Prefer analytical solutions where practical and use appropriate numerical methods where necessary. Keep physical calculations separate from animation and rendering.
- Use SI units internally. State the equations, initial conditions, units, sign conventions, assumptions, and approximations. Explain how approximations affect what the user sees.
- Validate equations, boundary conditions, phase transitions, and conservation laws where applicable.

## Educational and explanatory style

- Treat simulations as interactive learning experiments. Connect the explanation to what readers can observe, and suggest parameter changes that reveal something specific.
- Write for technically educated readers revisiting fundamental concepts. Use an approachable tutoring tone and maintain scientific rigor.
- Start from physical or mathematical intuition where practical, then introduce the formal equations. Build from simpler cases toward the general model.
- Explain why an equation, mathematical operation, or modelling choice fits the problem. Interpret important derivation steps, cancellations, relationships, and results.
- Highlight genuinely interesting or counterintuitive observations. Use a short thought experiment, limiting case, question, or concrete example when it helps readers see the idea.
- Develop one coherent explanation with clear headings. Match its length and depth to the topic’s scope and complexity. Keep it concise while giving difficult ideas enough room to make sense. Use equations alongside prose that guides the reader through them, in a natural and measured tone.

Apply these conventions to all new simulations. For an existing explanation, apply them only when its revision is explicitly requested.

## Copyright and academic integrity

Physics Lab is an independent, non-commercial personal learning project inspired by the study of physics, including MIT and MITx courses.

- Create original simulations, illustrations, problem descriptions, and mathematical explanations.
- Do not reproduce copyrighted course materials, assignment questions, official solutions, lecture slides, or course diagrams.
- Use standard scientific principles, mathematical equations, and independently developed derivations freely. Link to external educational resources for context where useful.
- Respect third-party licences and attribution requirements.
- Do not use institutional logos or branding or imply affiliation with or endorsement by MIT or any other educational institution.

## General engineering principles

- Keep the site static, lightweight, readable, and maintainable. Use vanilla HTML, CSS, and JavaScript. Maintain GitHub Pages compatibility and avoid unnecessary dependencies, build tools, and backend infrastructure.
- Update `index.html` whenever a simulation is added and list it under its topic. Put each simulation in its topic directory, such as `mechanics/`, as its own HTML page with its own JavaScript. Add topic directories as simulations are developed. Use relative paths so pages work under a repository URL.
- Review `README.md` after adding a new application. When reviewing recent commits or changes to existing applications, check whether the project description or featured examples need updating. Keep the examples representative, verify their current names and links, and point readers to the published homepage for the full catalog.
- Prefer short, readable functions. Comment why a physical or browser behaviour needs special handling.
- Test new simulations and modifications before submitting changes. Preview from the repository root with `python3 -m http.server 8000 --bind 127.0.0.1`. Exercise controls, phase boundaries, representative parameter extremes, and the final state in a browser. Check both themes and narrow screens.
- After each iteration, proactively offer the user a preview of the current site or simulation. Open the preview when the user asks to see it.
- When a new application or an update is ready for review before publication, invite the user to try the preview and suggest edits. Open a pull request when the user asks for one after review. Always include a short description of the changes in the pull request.
