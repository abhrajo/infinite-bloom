<div align="center">

# 🌸 Infinite Bloom

**An endless, interactive nocturnal flower meadow built with HTML5 Canvas, procedural noise, and Web Audio.**

[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-6ee7b7?style=for-the-badge&logo=github)](https://abhrajo.github.io/infinite-bloom/)
![Zero Dependencies](https://img.shields.io/badge/Dependencies-Zero-a78bfa?style=for-the-badge)
![Pure ES Modules](https://img.shields.io/badge/JavaScript-ES%20Modules-38bdf8?style=for-the-badge)

Wander infinitely in any direction through bioluminescent wildflowers, drifting petals, shifting meadow breezes, butterflies, and rare landmarks—or watch fireflies and petals weave themselves into any word or phrase you enter.

<br />

![Infinite Bloom Demo](assets/preview.gif)

</div>

---

## ✨ Highlights

- **Infinite Procedural Meadow** — Deterministic `440px` spatial chunks generated on the fly with 2D fractal Brownian motion (`fbm2D`) so distinct biomes, swaying grass tufts across three height tiers, dew motes, and wildflowers unfold seamlessly in every direction.
- **12 Botanical Species & Natural Scale Tiers** — Procedural Starlight Lilies, Cosmos Daisies, Velvet Peonies, Lantern Lotuses, Lavender Spires, Bellflowers, Celestial Prisms, Sunflowers, Tulips, Sakura Clusters, Glowing Dandelions, and Moon Orchids across 12 palettes and small/medium/tall sizes.
- **Tactile Meadow Life & Landmarks** — Flower stems physically bend away from cursor sweeps and spring back; brushing past dandelions releases drifting seed puffs; luminous butterflies perch on open blooms; and rare **Dew Pools**, **Mushroom Fairy Rings**, and **Lantern Shrines** react with water ripples, spores, and leaning spirit wisps (with a subtle Wayfinder hint in the header).
- **Living Wind & Breeze Physics** — A unified dynamic breeze smoothly changes direction and swells between calm lulls and rolling gusts, driving petal drift speed, tumbling spin, dandelion seeds, grass bend, and flower sway together.
- **Multi-Line Word Bloom, PNG & GIF Export** — Enter any word or phrase (1–2 lines) and watch fireflies and colorful petals swirl across the meadow to form it organically in *Merienda* lettering—while surrounding fireflies and petals keep drifting around the field. Click **Release** to watch it disintegrate smoothly back into the wind, **PNG** for a snapshot, or **GIF** to export the transformation via a pure client-side GIF89a LZW encoder.
- **4 Atmospheric Moods & Shooting Stars** — Switch seamlessly between **Twilight**, **Aurora**, **Golden** (with warm sunbeams), and **Moonlit** (with low mist) palettes, with occasional shooting stars overhead.
- **Directional Stereo Meadow Audio** — Toggle **Chimes** for a zero-hum procedural Web Audio soundscape featuring multi-directional pink-noise breezes, panning travel swells, water-drop tones over Dew Pools, and mood-matched pentatonic scales.
- **Garden Persistence & Shareable Coordinates** — Click the **Infinite Bloom** header pill to copy a shareable `#x=...&y=...&mood=...` link; planted flowers and counts persist locally via `localStorage`.

---

## 🎮 Controls

| Action | Desktop | Mobile / Touch |
| :--- | :--- | :--- |
| **Awaken/bend flowers, guide fireflies & landmarks** | Move mouse cursor | Drag finger across meadow |
| **Choose flower brush & plant** | Cycle brush (`Wildflower`…`Orchid`) → Left-click | Tap brush button → Tap meadow |
| **Wander infinitely** | `WASD`, Arrow keys (`Shift` to glide faster), click-and-drag, or trackpad scroll | Drag anywhere |
| **Meadow bloom wave** | `Space` | — |
| **Form phrase / Save PNG or GIF** | Type in the word bar → **Form**, **Release**, **PNG**, or **GIF** | Tap word bar → **Form**, **Release**, **PNG**, or **GIF** |
| **Copy shareable meadow link** | Click top-left **Infinite Bloom** pill | Tap top-left **Infinite Bloom** pill |
| **Hide / Show HUD** | Press `H` or click the eye icon | Tap the eye icon |

---

## 🗂️ Project Structure

```text
infinite-bloom/
├── index.html          # Viewport canvas & glassmorphic HUD
├── styles.css          # Responsive frosted-glass UI & equal-width control pills
├── assets/
│   └── preview.gif     # Live capture of meadow interaction & word morphing
└── src/
    ├── main.js         # Camera roaming, render loop, landmarks, persistence & GIF/PNG export
    ├── glowCache.js    # Pre-baked 128×128 radial glow sprite atlas for smooth rendering
    ├── world.js        # Infinite chunking, multi-tier grass, landmarks & species planting
    ├── flowers.js      # 12 procedural flower species, two-tone petals & batched glow pass
    ├── particles.js    # Fireflies, windborne petals, dandelion seeds, butterflies & disintegration
    ├── wordMorph.js    # Contour-guided multi-line sampling & mobile auto-fitting
    ├── gifEncoder.js   # Zero-dependency GIF89a median-cut + LZW encoder
    ├── audio.js        # Directional stereo breeze noise, water drops & mood-matched chimes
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
