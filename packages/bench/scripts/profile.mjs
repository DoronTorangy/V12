/**
 * Reads a profile written by a measure, three ways:
 *
 * - a `.cpuprofile` (Node `--cpu-prof`, `bench/profile.bench.ts`, Chrome's profiler, `frames/run.mjs measure`): the
 *   functions that took the most time themselves and with what they call (`--rows 35`, `--self` or `--incl` for one
 *   list alone);
 * - a `.cpuprofile` with `--hitches`: every stretch of busy samples longer than `--min` ms (30), a long frame, with the
 *   `--top` (4) functions that filled it, Babylon's generic frames left out (with `--self`, each function's own time):
 *   how every hitch of frames-plan.md was found. The stretch at 0.0 s of a profile is the profiler starting, not the game;
 * - a heap sampling profile (`HeapProfiler.stopSampling`'s JSON, known by its `head`): where the live memory was
 *   allocated, by function.
 *
 *     node scripts/profile.mjs out/fight1000.cpuprofile --rows 35 --self
 *     node scripts/profile.mjs frames-out/zoom-dpr2.cpuprofile --hitches --min 30 --top 4
 *     node scripts/profile.mjs heap.json
 */
import { readFileSync } from 'node:fs'

const arg = (name, fallback) => {
	const at = process.argv.indexOf(`--${name}`)
	return at < 0 ? fallback : process.argv[at + 1]
}
const flag = (name) => process.argv.includes(`--${name}`)
const file = process.argv[2]
if (!file || file.startsWith('--')) {
	console.error('usage: node scripts/profile.mjs <file.cpuprofile | heap.json> [--hitches] [--rows n] [--self | --incl] [--min ms] [--top n]')
	process.exit(1)
}
const profile = JSON.parse(readFileSync(file, 'utf8'))

/** A url from its package (the checkout's folder is any name, a worktree's too), node_modules shortened */
const short = (url) =>
	url
		.replace(/^.*node_modules\//, 'nm/')
		.replace(/^.*?\/((packages|apps)\/)/, '$1')
		.replace(/\?.*$/, '')
		.replace(/nm\/\.vite\/deps\//, '')

if (profile.head && !profile.nodes) heap()
else if (flag('hitches')) hitches()
else functions()

/** The CPU profile's functions by their own time and with what they call */
function functions() {
	const rows = Number(arg('rows', 35))
	const nodes = new Map(profile.nodes.map((n) => [n.id, n]))
	const parent = new Map()
	for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id)
	const self = new Map()
	let total = 0
	for (let i = 0; i < profile.samples.length; i++) {
		const dt = profile.timeDeltas[i] ?? 0
		self.set(profile.samples[i], (self.get(profile.samples[i]) ?? 0) + dt)
		total += dt
	}
	const key = (n) => `${n.callFrame.functionName || '(anon)'} ${short(n.callFrame.url)}:${n.callFrame.lineNumber + 1}`
	const selfBy = new Map()
	const inclBy = new Map()
	for (const [id, t] of self) {
		const n = nodes.get(id)
		selfBy.set(key(n), (selfBy.get(key(n)) ?? 0) + t)
		const seen = new Set()
		for (let at = id; at !== undefined; at = parent.get(at)) {
			const k = key(nodes.get(at))
			if (seen.has(k)) continue
			seen.add(k)
			inclBy.set(k, (inclBy.get(k) ?? 0) + t)
		}
	}
	const show = (title, map) => {
		console.log(`\n== ${title} (total ${(total / 1000).toFixed(0)} ms)`)
		for (const [k, t] of [...map].sort((a, b) => b[1] - a[1]).slice(0, rows)) console.log(`${((t / total) * 100).toFixed(1).padStart(5)}%  ${k}`)
	}
	if (!flag('incl')) show('self', selfBy)
	if (!flag('self')) show('inclusive', inclBy)
}

/** The CPU profile's busy stretches over `--min` ms, each with what filled it */
function hitches() {
	const MIN = Number(arg('min', 30)) * 1000
	const TOP = Number(arg('top', 4))
	const SELF = flag('self')
	const nodes = new Map(profile.nodes.map((n) => [n.id, n]))
	const parent = new Map()
	for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id)
	const name = (n) => `${n.callFrame.functionName || '(anon)'} ${short(n.callFrame.url)}:${n.callFrame.lineNumber + 1}`
	const isIdle = (id) => {
		const f = nodes.get(id).callFrame.functionName
		return f === '(idle)' || f === '(root)'
	}
	const GENERIC =
		/^(\(root\)|\(program\)|_renderLoop|_boundRenderFunction|_processFrame|_renderFrame|loop |frame packages\/client\/src\/client\/GameClient|render scene|_renderForCamera|_processSubCameras|render renderingManager|_RenderSorted|_renderOpaqueSorted|render renderTargetTexture|_render renderTargetTexture|_renderToTarget|_renderForShadowMap|customRenderFunction|render mesh|_processRendering|render subMesh|_draw |drawElementsType|_renderSubMeshForShadowMap|_evaluateActiveMeshes|_renderWithInstances|_renderWithThinInstances|_prepareRenderingManager|update packages\/client\/src\/client\/EntityRenderer)/
	let i = 0
	const runs = []
	while (i < profile.samples.length) {
		if (isIdle(profile.samples[i])) {
			i++
			continue
		}
		let t = 0
		const start = i
		const incl = new Map()
		while (i < profile.samples.length && !isIdle(profile.samples[i])) {
			const dt = profile.timeDeltas[i] ?? 0
			t += dt
			// `--self`: each function's own time, what it spent outside what it called
			if (SELF) {
				const key = name(nodes.get(profile.samples[i]))
				incl.set(key, (incl.get(key) ?? 0) + dt)
				i++
				continue
			}
			const seen = new Set()
			for (let at = profile.samples[i]; at !== undefined; at = parent.get(at)) {
				const key = name(nodes.get(at))
				if (seen.has(key)) continue
				seen.add(key)
				incl.set(key, (incl.get(key) ?? 0) + dt)
			}
			i++
		}
		if (t >= MIN) runs.push({ at: profile.timeDeltas.slice(0, start).reduce((a, b) => a + b, 0) / 1000, ms: t / 1000, incl })
	}
	console.log(`${runs.length} busy stretches of ${MIN / 1000} ms or more in ${short(file)}`)
	for (const run of runs) {
		const top = [...run.incl.entries()]
			.filter(([k]) => !GENERIC.test(k) && !/^\(program\)|^\(garbage/.test(k))
			.sort((a, b) => b[1] - a[1])
			.slice(0, TOP)
			.map(([k, v]) => `${k} ${(v / 1000).toFixed(0)}ms`)
		const gc = run.incl.get('(garbage collector) :0')
		const program = run.incl.get('(program) :0')
		console.log(
			`  at ${(run.at / 1000).toFixed(1)}s: ${run.ms.toFixed(0)} ms${gc ? ` (gc ${(gc / 1000).toFixed(0)})` : ''}${program ? ` (program ${(program / 1000).toFixed(0)})` : ''}\n      ${top.join('\n      ')}`
		)
	}
}

/** The heap sampling profile's live memory by the function that allocated it */
function heap() {
	const self = new Map()
	const incl = new Map()
	let total = 0
	const key = (n) =>
		`${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber + 1}:${n.callFrame.columnNumber}`
	const walk = (node, stack) => {
		const k = key(node)
		const mine = node.selfSize
		total += mine
		self.set(k, (self.get(k) ?? 0) + mine)
		const next = stack.includes(k) ? stack : [...stack, k]
		for (const s of next) incl.set(s, (incl.get(s) ?? 0) + mine)
		for (const child of node.children ?? []) walk(child, next)
	}
	walk(profile.head, [])
	const show = (title, map, n) => {
		console.log(`\n== ${title} (live, sampled: ${(total / 1e6).toFixed(0)} MB)`)
		for (const [k, v] of [...map].sort((a, b) => b[1] - a[1]).slice(0, n)) console.log(`${(v / 1e6).toFixed(1).padStart(7)} MB  ${k}`)
	}
	show('self', self, 25)
	show('inclusive', incl, 45)
}
