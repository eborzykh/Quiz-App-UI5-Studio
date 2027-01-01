# New Repository Build Prompt

Copy `AGENTS.md`, `README.md`, `LICENSE`, the complete `docs/` folder except the contents of `docs/screenshots/`, and `webapp/testdata/demoData.json` into the new repository, preserving their paths, before using this prompt. 

Artwork under `webapp/images/` is intentionally not supplied; recreate the required original assets from the requirements and art direction in `DESIGN.md`. The specifications are the source of truth; this prompt is only a convenience for starting implementation.

Keep `docs/SCREENSHOTS.md`, create an empty `docs/screenshots/` directory, and add an empty `.gitkeep` file so Git tracks that directory. Populate it only after the build is complete. 

```text
Build the Quiz Studio application in this repository.

First read AGENTS.md, README.md, and all project specifications in docs/. Treat each document as authoritative for its assigned concern; follow its conflict rules and report unresolved gaps instead of guessing. Inspect the repository and actual OData metadata before implementing.

Follow the mockup rules in AGENTS.md.

Implement only documented behavior supported by the specified backend, except for explicitly documented demo-mode behavior. Follow the documented architecture, design, text, and setup guidance; reuse available files and dependencies. Add focused tests and run the applicable checks and build documented in README.md.

Keep changes limited to the application. Do not duplicate or rewrite the specifications. In your completion report, summarize changes, validation results, and any remaining gaps or setup required.
```
