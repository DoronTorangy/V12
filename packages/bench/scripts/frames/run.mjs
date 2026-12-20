// The frames of the example's page measured in a real browser on the real card (frames-plan.md F1, E2E-PLAN PF8): one
// entry, a scenario a module of `scenarios/` (each says its options in its header), what they share in `common.mjs`.
// Run from packages/bench with the example's dev server up (`npx vite --port 3000` in apps/example):
//
//   node scripts/frames/run.mjs <scenario> [options]
//   npm run frames -w bench -- <scenario> [options]
//
// A profile a scenario writes is read by `node scripts/profile.mjs <file> [--hitches]`. The one-off measures of single
// rows (pictures, level fades, far shadows, cliffs, the minimap, ...) were taken out by CL1: git's history has them.
const SCENARIOS = {
	measure: 'a game as the user sees it: idle, fog off, zooming, panning, the intro, the fight; a CPU profile a phase',
	ab: 'a fresh page per configuration (presets, knobs, viewport, pixel ratio), the same picture: frames, CPU and GPU',
	costs: 'what each knob of the quality and each part of the environment costs, paired on one page',
	knobs: 'whether a knob turned off and back on leaves the frame slower (a leak)',
	steady: 'the game left running: whether the frame gets slower with time; the heap and what it keeps',
	ticks: "the simulation's ticks on the page's thread: a histogram, the longest, the frames they broke",
	baseline: "PF8's frame-time baseline: the sandbox and the Moot, headed; --update writes it, --compare judges a run",
	waves: "WT1's water: pictures of a shore and a river frame by frame for a gif, or --measure the waves' cost",
	waterfalls: "WT2's waterfalls: pictures of one over a cliff, one down a ramp and one put down, or --measure their cost",
	migration: 'the three scenes the migration to the renderer of our own was judged by (the Oathbound, the Moot, the sandbox): vsync and uncapped; --update, --compare',
	grass: "GR2's grass and bushes: --scene meadow|mixed|walkers, a fixed camera path, the layout's times; --update, --compare"
}

const name = process.argv[2]
if (!name || !(name in SCENARIOS)) {
	if (name && name !== '--help') console.error(`no scenario "${name}"`)
	console.log('usage: node scripts/frames/run.mjs <scenario> [options]\n')
	for (const [key, about] of Object.entries(SCENARIOS)) console.log(`  ${key.padEnd(9)} ${about}`)
	process.exit(name && name !== '--help' ? 1 : 0)
}
await import(`./scenarios/${name}.mjs`)
