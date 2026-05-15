# Picture-in-Picture (with subtitles) — Stremio Enhanced plugin

Cross-platform Picture-in-Picture plugin for [Stremio Enhanced](https://github.com/REVENGE977/stremio-enhanced). Burns the active subtitle into the PiP video stream — both Stremio's HTML overlay subtitles and native embedded TextTrack cues (MKV/SRT) are rendered into the floating window.

## Features

- **Subtitles inside PiP.** Renders both Stremio's HTML subtitle overlay and native `TextTrack` cues onto the PiP stream, so subtitles follow you out of the main player.
- **Skip ±10s + scrubber.** Adds MediaSession action handlers so the PiP window shows the standard skip buttons and a draggable scrubber, all operating on the source video.
- **Auto play/pause sync.** Pausing in either window pauses the other; exiting PiP cleans up automatically when the source video resets.
- **Per-property style override.** Every subtitle property (font size, text color, background, vertical position, outline) can either follow Stremio's computed style or use a custom value.
- **Cross-platform.** Pure browser APIs — `requestPictureInPicture`, `canvas.captureStream`, `navigator.mediaSession`. Works in the Electron runtime on macOS, Windows, and Linux.

## Installation

1. Download the plugin file:

   ```
   https://raw.githubusercontent.com/minhdevtree/stremio-pip-with-subtitles/main/pip_with_subtitles.plugin.js
   ```

2. Drop it into your Stremio Enhanced plugins folder:

   | OS | Path |
   |---|---|
   | macOS | `~/Library/Application Support/stremio-enhanced/plugins/` |
   | Windows | `%APPDATA%\stremio-enhanced\plugins\` |
   | Linux | `~/.config/stremio-enhanced/plugins/` |

3. Restart Stremio Enhanced. A PiP button appears in the bottom-right of the player.

## Settings

Open the Stremio Enhanced settings panel → **Plugins** → **Picture-in-Picture (with subtitles)**.

| Setting | Modes | What it does |
|---|---|---|
| Show subtitles in PiP | toggle | Master switch for subtitle burn-in. |
| Font size | Follow Stremio · Custom multiplier (%) | Scales Stremio's font size, or applies a percentage multiplier. |
| Text color | Follow Stremio · Custom hex | Override the subtitle color. |
| Background | Follow Stremio · Custom hex + opacity % | Override the subtitle background fill. |
| Vertical position | Follow Stremio · Custom % from bottom | Place the subtitle at a fixed % from the PiP window's bottom. |
| Outline | Follow Stremio's text-shadow · Custom thickness % · None | Outline / glow rendered around the text. |

Each property defaults to **Follow Stremio**, so the PiP subtitle matches the main player out of the box.

## Console API

A small fallback API is exposed on `window.pipSubtitle` for power users:

```js
window.pipSubtitle.get()              // current settings object
window.pipSubtitle.set('enabled', true)
window.pipSubtitle.set('fontSizeMode', 'custom')
window.pipSubtitle.set('fontSizeMultiplier', 150)
window.pipSubtitle.reset()            // reset every setting to defaults
```

Useful if a saved value gets into a bad state — `reset()` wipes everything back to defaults.

## How it works

The plugin doesn't use the browser's native PiP on the source `<video>` (which wouldn't include subtitles). Instead, on each animation frame it:

1. Draws the source video frame onto an offscreen `<canvas>`.
2. Finds the active subtitle — either by walking the video's parent DOM siblings for an inline-styled subtitle DIV, or by reading `video.textTracks[].activeCues` for native embedded cues.
3. Renders the subtitle text onto the canvas, mirroring Stremio's computed font/color/text-shadow when in "Follow Stremio" mode.
4. Pipes the canvas through `captureStream(30)` into a hidden `<video>` element and calls `requestPictureInPicture` on that.

Letterbox math accounts for `object-fit: contain` so subtitles that Stremio renders inside its letterbox area get clamped back onto the canvas frame.

## Registry submission

Entry for `registry.json` in [stremio-enhanced-registry](https://github.com/REVENGE977/stremio-enhanced-registry):

```json
{
  "name": "Picture-in-Picture (with subtitles)",
  "author": "Minhdevtree",
  "description": "Cross-platform PiP for Stremio Enhanced that burns subtitles (HTML overlay or native TextTrack cues) into the PiP stream, with MediaSession skip ±10s and a scrubber. Subtitle styling is configurable per-property.",
  "version": "1.8.1",
  "repo": "https://github.com/minhdevtree/stremio-pip-with-subtitles",
  "download": "https://raw.githubusercontent.com/minhdevtree/stremio-pip-with-subtitles/v1.8.1/pip_with_subtitles.plugin.js"
}
```

Pin the `download` URL to a tag (`v1.8.1`), not `main`, so the registry always serves the reviewed version.

## Author

Minhdevtree
