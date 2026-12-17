<div align="center">

# 🌸 Infinite Bloom

**An endless, interactive nocturnal flower meadow built with HTML5 Canvas, procedural noise, and Web Audio.**

[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-6ee7b7?style=for-the-badge&logo=github)](https://abhrajo.github.io/infinite-bloom/)
![Zero Dependencies](https://img.shields.io/badge/Dependencies-Zero-a78bfa?style=for-the-badge)
![Pure ES Modules](https://img.shields.io/badge/JavaScript-ES%20Modules-38bdf8?style=for-the-badge)

Wander infinitely in any direction through bioluminescent wildflowers, drifting petals, shifting meadow breezes, and curious fireflies that swirl around your cursor—or weave themselves into any word you whisper.

<br />

![Infinite Bloom Demo](assets/preview.gif)

</div>

---

## ✨ Highlights

- **Infinite Procedural Meadow** — Deterministic `440px` spatial chunks generated on the fly with 2D fractal Brownian motion (`fbm2D`) so distinct biomes, swaying grass tufts, dew motes, and wildflowers unfold seamlessly in every direction and stay consistent when you walk back.
- **7 Distinct Botanical Species** — Procedural Starlight Lilies, Cosmos Daisies, Velvet Peonies, Lantern Lotuses, Lavender Spires, Bellflowers, and rare iridescent Celestial Prisms across 9 glowing palettes.
- **Living Wind & Breeze Physics** — A unified dynamic breeze smoothly changes direction and swells between calm lulls and rolling gusts, driving petal drift speed, tumbling spin, grass bend, and flower sway together.
- **Interactive Fireflies & Petals** — Sweep your cursor to bend grass, scatter petals, awaken buds into full bloom, and draw fireflies into glowing orbits around your pointer. Click anywhere to plant new flower clusters and send out a shimmering bloom ripple.
- **Word Bloom Calligraphy & GIF Export** — Enter any word and watch hundreds of fireflies and colorful petals swirl across the meadow to form it organically in *Merienda* lettering—while surrounding fireflies and petals keep drifting around the field. Click **Release** to watch the word disintegrate smoothly back into the wind, or click **GIF** to record and download the transformation via a pure client-side GIF89a LZW encoder.
- **4 Atmospheric Moods** — Switch seamlessly between **Twilight**, **Aurora**, **Golden**, and **Moonlit** palettes.
- **Directional Stereo Meadow Audio** — Toggle **Chimes** for a zero-hum procedural Web Audio soundscape featuring multi-directional pink-noise meadow breezes, cursor air gusts, and stereo-panned pentatonic bloom chimes.
- **Desktop & Mobile Ready** — Full keyboard, mouse, trackpad wheel, and single-finger touch roaming with responsive HUD scaling.

---

## 🎮 Controls

| Action | Desktop | Mobile / Touch |
| :--- | :--- | :--- |
| **Awaken flowers & guide fireflies** | Move mouse cursor | Drag finger across meadow |
| **Plant flowers & bloom ripple** | Left-click | Tap |
| **Wander infinitely** | `WASD`, Arrow keys (`Shift` to glide faster), click-and-drag, or trackpad scroll | Drag anywhere |
| **Meadow bloom wave** | `Space` | — |
| **Form a word / Download GIF** | Type in the word bar → **Form**, **Release**, or **GIF** | Tap word bar → **Form**, **Release**, or **GIF** |
| **Hide / Show HUD** | Press `H` or click the eye icon | Tap the eye icon |

---

## 🗂️ Project Structure

```text
infinite-bloom/
├── index.html          # Viewport canvas & glassmorphic HUD
├── styles.css          # Responsive frosted-glass UI & atmospheric vignette
├── assets/
│   └── preview.gif     # Live capture of meadow interaction & word morphing
└── src/
    ├── main.js         # Camera roaming, render loop, wind simulation & GIF capture
    ├── world.js        # Infinite chunking, biome noise & swaying grass renderer
    ├── flowers.js      # 7 procedural flower species & color palettes
    ├── particles.js    # Fireflies, windborne petals, sparks & word disintegration
    ├── wordMorph.js    # Contour-guided particle sampling & mobile auto-fitting
    ├── gifEncoder.js   # Zero-dependency GIF89a median-cut + LZW encoder
    ├── audio.js        # Directional stereo breeze noise & pentatonic bloom chimes
    ├── moods.js        # Twilight, Aurora, Golden, and Moonlit palettes
    └── math.js         # Spatial hashing, Mulberry32 PRNG, fBm noise & easing
```

---

## 🚀 Run Locally

Because the app uses native ES modules, serve it over HTTP rather than opening `index.html` directly via `file://`:

```bash
git clone https://github.com/abhrajo/infinite-bloom.git
cd infinite-bloom
python -m http.server 4173
```

Then open **http://localhost:4173** in your browser.
