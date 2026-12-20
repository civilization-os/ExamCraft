# Third-Party Notices

This repository includes source code from the following open-source project under the MIT License.

---

## OpenMAIC (`services/openmaic`)

- **Project**: [THU-MAIC/OpenMAIC](https://github.com/THU-MAIC/OpenMAIC)
- **Pinned Version / Commit**: `v1.7.0` (`e381647`)
- **License**: MIT License
- **Location**: `services/openmaic/` (original `LICENSE` preserved at `services/openmaic/LICENSE`)
- **Integration**: Deployed as an independent companion service alongside ExamCraft, sharing a single PostgreSQL database instance (`ec_kv_store` for ExamCraft, OpenMAIC schema tables in the same database). ExamCraft embeds only the classroom player route (`/classroom/:id?embed=1`) and proxies generation/progress/scene endpoints under `/api/openmaic/*`.
- **Modifications in this repository**:
  - `components/stage/page-rail.tsx`: hides back-to-home logo when rendered inside an embedded iframe (`?embed=1` or `window.self !== window.top`).
  - `components/stage.tsx`: disables workspace/create-course navigation shortcuts when embedded.
  - `components/edit/PlaybackChromeRoot.tsx`: guards `exitMobileClassroom` and omits `onMobileBack` when embedded so users cannot accidentally navigate to OpenMAIC home inside ExamCraft.
  - `components/canvas/canvas-area.tsx`: renders the compact/mobile back button only when `onMobileBack` is provided.
  - `components/edit/EditShell/CommandBar.tsx`: hides the desktop wide-mode back button when embedded inside ExamCraft.
  - `components/header.tsx`: hides the desktop playback header `classroom-exit` back button when embedded inside ExamCraft.
  - `next.config.ts`: sets `devIndicators: false` to avoid overlapping playback controls.

```text
MIT License

Copyright (c) 2026 THU-MAIC

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
