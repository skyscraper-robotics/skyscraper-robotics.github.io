# skyscraper-robotics.github.io

Project website for **Skyscraper** (EECS C106A/206A, Fall 2026, Team 36): a UR7e that finds
scattered blocks with a wrist camera, builds a 16-block crossed tower, then knocks it down.

Plain static HTML/CSS/JS, no build step. Served by GitHub Pages from the repo root.

| File | What it is |
|---|---|
| `index.html` | The report: demo, intro, design, implementation, results, conclusion, team |
| `stack.html` | "The Stack" tab: nodes, topics, perception, state machine, motion, calibration, testing |
| `assets/css/site.css` | All styles |
| `assets/js/site.js` | Floor-indicator nav, state-machine tabs, video chapters, and the hero tower animation |
| `assets/video/skyscraper-demo.mp4` | Demo run: H.264 720p, no audio, 24 MB (re-encoded from the 108 MB phone .MOV, which is over GitHub's 100 MB limit and is HEVC, which Chrome doesn't play) |
| `assets/img/` | Video poster, demo photo and figures from the slides |
| `assets/skyscraper-slides.pdf` | The presentation deck |

## Still to fill in

- **Team:** replace the highlighted (`class="todo"`) bio and contribution lines; photos go in the `.av` divs.
- **Numbers:** add measured results from `~/skyscraper_runs/*/summary.json` where the TODO comment in Results says.

Preview locally: `python3 -m http.server` in this folder, then open http://localhost:8000.
