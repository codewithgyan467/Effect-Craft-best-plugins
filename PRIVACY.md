# Privacy & Network Architecture

EffectCraft Studio Suite runs locally first. All core video shaders, presets, SFX assets, LUTs, textures, ScriptUI panels, and all 13 MCP Director tools execute on your own machine with **zero analytics, zero telemetry, zero user accounts, and zero credential harvesting**.

## What Stays Strictly Local (`127.0.0.1` & Local Filesystem)

- **Visual Studio Browser & Gateway Server:** Runs locally at `http://127.0.0.1:47321` (`STUDIO_BROWSER_PORT`).
- **EffectCraft Control Bridge:** Communicates exclusively over loopback TCP at `127.0.0.1:9877` (stable) or `127.0.0.1:9878` (canary), reading any host-generated local auth token from `%APPDATA%/EffectCraft/control/<port>.token` without transmitting it off-machine.
- **Native MCP Bridge (`effectcraft_mcp_call`) & Director Tools:** Executes inside a local `effectcraft-cli` stdio subprocess or against `127.0.0.1`. All 13 MCP Director tools are local-only (`openWorldHint: false`).
- **Bundled Offline Assets:** All WebAssembly shaders (`0` external WASM imports), ScriptUI presets, procedural CC0 SFX `.wav` files, `.cube` LUTs, and editorial textures run offline with no external network requests.
- **Optional Local AI Workers & Settings:** Temporary AI outputs stay in `temp/jobs/`, downloaded weights stay in `assets/ai-models/`, browser preferences (Brand Kit, Favorites, Experience Tier) stay in browser `localStorage`, and optional Co-Director / AI Generator settings default to offline heuristics or local Ollama (`http://127.0.0.1:11434/v1/chat/completions`) in gitignored `config/*.local.json` files. If you manually configure a third-party OpenAI-compatible URL and API key in `config/director.local.json`, prompts are sent only to that user-configured endpoint.

## External Public Endpoints (Opt-In User Actions Only)

External HTTPS requests happen **only** when you explicitly trigger online stock search, asset download, or optional open-weight model downloads:

- **`https://api.openverse.org`:** Queried only when searching CC0 / Public Domain stock images in the Visual Browser Media Board (`/api/media/search`) or running `scripts/fetch-starter-media.mjs`.
- **`https://commons.wikimedia.org`:** Queried only when searching CC0 / Public Domain video or audio clips in Media Board or Sound Effects (`/api/media/search`, `/api/sfx/online`).
- **`https://archive.org`:** Queried only when searching or importing Public Domain audio/video in Media Board or Sound Effects, or running `scripts/fetch-starter-media.mjs`.
- **`https://github.com` & `https://huggingface.co`:** Referenced in repository metadata (`package.json`, `README.md`) and contacted only if you explicitly click **Download** in the optional AI Model Manager (`modules/ai-sidecar/models.json`, `modules/ai-generator/models.json`) or click download links. HTTP requests use a generic static `User-Agent` (`EffectCraftStudioSuite/2.0 (https://github.com/local)`) with no tracking identifiers.

## Data Collection Policy

- **Personal Data Collected:** None.
- **User Credentials Collected:** None.
- **Telemetry / Usage Tracking:** None.
