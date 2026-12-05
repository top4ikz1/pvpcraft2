# Stage 2 speed numbers (section 4)

Spec section 4 asks for "steady 60 FPS on Low" on a weak school Chromebook, "playable load on slow Wi-Fi" and a
"small initial download". Section 45 says: "60 FPS on Low on the target Chromebook, or report the real number."

There is no Chromebook here. Everything below was measured on this PC (AMD Ryzen 5 7600X, Radeon RX 7800 XT) in
Chrome with its CPU throttling, which slows the page's CPU 4x or 6x. Only the CPU is slowed: the graphics card is
still this PC's desktop card. So these numbers are a stand-in, not the Chromebook result.

Measured 2026-12-05. Another heavy program was running on this PC during every run (`victory`, about 1.5 of 12
cores); it was left alone.

## Frame time in a match

`node tests/perf/fps.mjs`: a bot duel on the Low preset at 1366x768, 25 seconds per run, the player steered from
inside the page (walk in, aim, swing at full charge). "Page work" is everything the page does for one frame: the
game, the 3D drawing, then layout and paint. 60 FPS needs it under 16.7 ms on every frame.

| CPU slowed | Page work, median | 95% of frames under | 99% of frames under | Frames over 16.7 ms |
|---|---|---|---|---|
| 1x (this PC) | 0.8 ms | 4.0 ms | 7.1 ms | 0.0% |
| 4x | 4.4 ms | 24.1 ms | 27.6 ms | 17.3% |
| 6x | 4.5 ms | 26.3 ms | 43.4 ms | 8.8% |

Graphics load in every run: 16 draw calls and about 8,900 triangles per frame. The Low preset drew at 1092x614 (80%
of the window), so the frame-rate governor did not need to lower anything.

### Where the slow frames come from

The slow frames at 4x and 6x were checked three ways:

1. **Control page** (`node tests/perf/control.mjs`): a blank page doing the same fixed 0.8 ms of work every frame,
   measured the same way. Its work never changes, yet it got slow frames of the same size:

   | CPU slowed | Work, median | 95% under | 99% under | Frames over 16.7 ms |
   |---|---|---|---|---|
   | 1x | 1.4 ms | 16.2 ms | 34.8 ms | 4.4% |
   | 4x | 5.7 ms | 20.0 ms | 22.4 ms | 8.4% |
   | 6x | 7.0 ms | 39.4 ms | 61.1 ms | 22.3% |

2. **Timing inside the game's frame** at 4x: the game's own code and 3D drawing take 1.9 ms per frame in the median.
   The slow frames (30 to 50 ms) land at random, sometimes in the game code and sometimes in the drawing, which is
   what a paused thread looks like rather than a slow part of the game.
3. **Nothing builds up during play**: the number of shaders (10), meshes (14) and textures (5) stayed the same for the
   whole match, so no shader compiles or new objects cause hitches. Garbage collection did not show in the CPU
   profile.

So the slow frames come from this PC and from how Chrome emulates a slow CPU (it pauses the page in chunks), not from
the game. A real slow CPU slows the work evenly.

**What this means:** with the CPU slowed 4x to 6x, a match frame needs about 4.5 ms of page work in the median, about
a quarter of what 60 FPS allows. That leaves room, but it is not proof of 60 FPS on a Chromebook: its integrated
graphics, heat throttling and ChromeOS are not tested here.

**The real number** needs a run on a real Chromebook: Settings, Video, Advanced, "Show frame rate", then play a bot
duel on Low. If it shows under 60, "Keep the frame rate steady" (on by default) lowers sharpness by 10% steps
down to 55%, and halves particles below 80%.

## First download and slow Wi-Fi

`npm run build` gives one script file of 689 kB (192 kB gzip) and one style sheet of 53 kB (12 kB gzip). The whole
build is 1.3 MB, but sounds and most images load only when they are needed.

`node tests/perf/load.mjs`: the production build served the way Cloudflare Pages serves it (brotli-compressed text,
`tools/serve-dist.mjs`), an empty cache, the CPU slowed 4x, and Chrome's own network presets.

| Connection | Log in screen shows | Home shows (logged in) | Everything loaded | Downloaded | Requests |
|---|---|---|---|---|---|
| No throttling | 1.9 s | 1.7 s | 2.3 s | 323 kB | 37 |
| Fast 4G (9 Mbps, 170 ms delay) | 1.4 s | 1.7 s | 2.6 s | 323 kB | 37 |
| Slow 4G (1.6 Mbps, 563 ms delay) | 2.8 s | 3.8 s | 6.1 s | 323 kB | 37 |

The same test on the live site (`node tests/perf/load.mjs https://pvpcraft2-final.trybanme.workers.dev
https://pvpcraft2-api.trybanme.workers.dev`), from this PC, 2026-12-05:

| Connection | Log in screen shows | Home shows (logged in) | Everything loaded | Downloaded | Requests |
|---|---|---|---|---|---|
| No throttling | 0.5 s | 0.9 s | 1.4 s | 373 kB | 37 |
| Fast 4G (9 Mbps, 170 ms delay) | 1.1 s | 1.2 s | 2.1 s | 373 kB | 37 |
| Slow 4G (1.6 Mbps, 563 ms delay) | 3.0 s | 3.7 s | 5.8 s | 373 kB | 37 |

The first visit downloads 373 kB from the live site (Cloudflare compresses a little less than the local test
server). On the slow connection Home is usable after 3.7 s. The production build has no development hooks and showed
no page errors.

## Free-plan budget

The live server counts its own use. On 2026-12-05, after the test matches, it measured about 3,660 requests and 461
GB-seconds per hour of one running match, which leaves about 27 match-hours a day under the free plan's 100,000
requests and 13,000 GB-seconds. That is measured from only a few minutes of test matches, so treat it as a first
estimate. The current figure is `hoursLeft` at https://pvpcraft2-api.trybanme.workers.dev/api/status.
