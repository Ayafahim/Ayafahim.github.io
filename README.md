# Under the Aurora ✦

My personal portfolio: an explorable night sky built with [Three.js](https://threejs.org).
Projects are constellations, the moon opens my about page, and the sky follows the real
time, weather and moon phase in Copenhagen.

**Live:** https://ayafahim.github.io

## Things to try
- Hover over the constellations, and click one to open a project
- Click the moon to read about me
- Scroll up to look higher into the sky
- Catch fireflies, and look for the little forest spirits in the grass
- Turn on rain, ambient sound and the lo-fi track
- Click the moon five times quickly, or type `domain`

## Running it locally
No build step and no dependencies. You only need Python:

```
python serve.py
```

Then open http://localhost:5173.

## Editing
All the text, projects and links live in [`content.js`](content.js).

| File | What it does |
|---|---|
| `scene.js` | sky, aurora, moon, hills, grass, trees, rain |
| `constellations.js` | project constellations and the hover energy |
| `creatures.js` | fireflies and forest spirits |
| `live.js` | Copenhagen time, moon phase and weather |
| `domain.js` | the Domain Expansion easter egg |
| `music.js` | the lo-fi track, generated in code |
| `ui.js` | panels and ambient sound |
| `main.js` | connects everything |
