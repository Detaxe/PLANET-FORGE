# Planet Forge

A cinematic planetary world generator. Each seed and world type rebuilds the same geography, climate, and sky.

## Run

```bash
npm install
npm run dev
```

Open the local address Vite prints. `npm test` checks that a seed repeats and that world types stay distinct. `npm run build` typechecks and writes `dist/`.

## Studio

Generate makes a new world immediately. Vary keeps the world type. Unusual picks a rarer type. The type names change that characteristic and keep the seed. Shots frame the same world: wide, horizon, close, sunrise, sunset, eclipse, polar, coast, and range. Refine changes relief, oceans, climate, air, and the surrounding sky without asking for a setup first. Hold compares the current frame. Keep stores a discovery in this browser. Export still saves a high-resolution PNG.

The same seed with the same world type and the same relief, ocean, ring, and moon settings reproduces the same world.
