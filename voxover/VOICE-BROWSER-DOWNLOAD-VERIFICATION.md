# All browser download verification - November 14, 2026

## Scope and findings
- Existing user voice exports were already present in Voices. Server-side persistence was not failing.
- The original voice callback produced two automatic browser downloads per successful save in clean Chrome. Repeated Gradio change events were responsible.
- WAV output links and Audio toolbar links still navigated directly to Gradio file URLs. Native gr.DownloadButton uses a button which creates and clicks a temporary anchor directly under document.body; it has no persistent anchor in its own component. That separate mechanism is now covered too.
- Native reference-audio markup can supply download="true". The browser treated that as the filename (true.wav); the new handler uses the actual source filename instead.
- The user's exact browser-profile no-download symptom was not reproduced in clean Chrome. Download-manager/profile interference is not established as the cause. The repaired transport avoids raw file-route navigation, fixes verified duplicate events and filenames, and exposes fetch failures with a retry message.

## Implementation
- One startup-installed shared Blob downloader handles same-origin /gradio_api/file= exports: persistent links within the app, native DownloadButton's temporary body-level links, and successful voice-file updates.
- Voice automatic change notifications are deduplicated by successful artifact URL. Manual repeated downloads of the same file remain supported; only simultaneous in-flight duplicates are suppressed.
- Failed fetches do not produce empty or HTML downloads. They show an accessible visible error and permit retry. Saved artifacts are unchanged.
- Uploaded voice input metadata, external URLs, regular navigation, modifier clicks, disabled links, and pre-existing Blob links are not hijacked. No auto-download occurs merely on audio generation.
- Existing download controls/layout and Voices/Outputs persistence are retained.

## Verified browser matrix
The actual full app UI on an isolated localhost:8027 server was used, with synthetic inference only. Each positive check captured exactly one real browser download, checked its name, and compared its bytes with the source served by the app (and original Voices files for generated .pt outputs).

21 passing export checks:
1. Design Listen WAV.
2. Repeat download of the same Listen WAV.
3. Design native Audio download icon.
4. Design Download voice save/export.
5. Manual designed .pt file link.
6. Listen Save audition as voice .pt (correction enabled).
7. Another Design voice save/export.
8. Listen WAV retry after an intercepted network failure; visible error confirmed first.
9. Reference WAV Audio icon, preserving qa-reference.wav rather than true.wav.
10. Clone Listen WAV from a fresh Clone output.
11. Clone Audio icon.
12. Clone voice save/export.
13. Generate Listen WAV from a fresh Generate output.
14. Generate Audio icon.
15-18. Both generated clips' actual Download buttons and Audio icons.
19. Actual Download all (ZIP) button.
20. Actual Download combined WAV button.
21. Combined Audio icon.

Generation in each mode required a fresh WAV URL or newly completed batch metadata. No generation triggered an unsolicited download. Browser page errors: none. Repeated save generated a distinct persisted .pt. Explicit 0:05 timeline combined both clips successfully.

Format checks passed for all 21 downloaded results: actual Qwen prompt reader, SoundFile WAV parsing, ZIP integrity and complete two-clip manifest. The combined 360044-byte WAV exactly matched the original persisted combined file. Reports/hashes were written under the isolated QA output directory as all-downloads-report.json and all-downloads-artifacts.json.

## Regression commands
- `node test_voice_download.cjs`: passed. Includes automatic duplicate suppression, manual repeated and in-flight clicks, native temporary anchors, scope exclusions, boolean filenames, failed-fetch retry and Blob URL cleanup.
- `python -B -m unittest discover -p 'test_*.py'`: 245 tests passed (root independently ran the final Python suite).
- All 21 `test_*.cjs` suites passed against the final JavaScript.
- `git diff --check`: passed.

Portable browser reproduction, from the voxover directory with its Python environment:

```powershell
python -B download_browser_fixture.py --port 8027 --output-root "$env:TEMP\voxover-download-qa"
# In a separate shell, use an already installed Playwright and Chromium:
$env:PLAYWRIGHT_MODULE = '<installed playwright module path>'
$env:CHROME_PATH = '<chrome executable path>'
$env:VOXOVER_DOWNLOAD_QA_ROOT = "$env:TEMP\voxover-download-qa"
$env:VOXOVER_DOWNLOAD_QA_URL = 'http://127.0.0.1:8027'
node test_all_downloads.browser.js
```

Do not target the live server or user media folders. The fixture generates synthetic audio/prompts, but uses real UI events, persistence, batch ZIP creation and timeline combining. Inference and voice quality are not tested here.

## Limits and activation
- The current UI does not expose a separate manual Listen .pt file link after Save; it was not forced visible. The real Save button's automatic download was verified. Legacy hidden controls were not exposed just for QA; visible file links share the same handler.
- The existing batch editor overlaps the main Generate button in the fixture at both tested desktop resolutions. Batch preparation used normal focus + Enter; all download controls were tested with real pointer clicks. No unrelated layout modification was made.
- Existing optional SoX/flash-attn warnings were emitted and did not fail the synthetic tests.
- No commit, push, package upgrade or deployment. Live port 8003 was left untouched during investigation; the coordinating root owns the user-approved restart to load the new embedded JavaScript.
