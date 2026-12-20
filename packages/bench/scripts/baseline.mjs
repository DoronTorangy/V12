/**
 * The benches' baseline (RV75): the medians of `tick.bench.ts`, `client-frame.bench.ts` and `net.bench.ts` that the
 * repository was last measured at (`baseline.json`, beside `package.json`), and the check that a run is not slower
 * than them past a tolerance. The benches only print; with `BENCH_RECORD` they also write their numbers
 * (`bench/record.ts`), which this reads.
 *
 *     npm run baseline -w bench               the benches run, compared: exits 1 where one is slower past its tolerance
 *     npm run baseline -w bench -- --update   the benches run, and their numbers written as the new baseline
 *     npm run baseline -w bench -- --from <file>   compares a file of numbers already recorded, running nothing
 *     npm run baseline -w bench -- --frames [--port 3000 --mygame-port 3100]   also the frames on the real card (PF8): the
 *         sandbox and the Moot measured by `scripts/frames/run.mjs baseline` (both dev servers up) and judged against `frames`
 *
 * A baseline is only worth something on the machine it was measured on, under the same load: the nightly that checks
 * it writes it again (`--update`) on its own machine first. Faster past the tolerance is said, not failed: the
 * baseline is then out of date.
 */
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { readFile, rm, writeFile } from 'node:fs/promises'
import { loadavg, cpus, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const bench = fileURLToPath(new URL('..', import.meta.url))
export const BASELINE = join(bench, 'baseline.json')

/**
 * The benches run for the baseline, and the cases of each: the plain tick and the 1000 actors, the client's frame, net
 * at 4 seats of 500, and grass and bushes (GRASS-PLAN GR19: the meadow laid whole and after 100 cells, its frame with 200
 * walkers, the grass grown from tiles, the fire's tick with about 2,000 cells burning), so that a change that slows the
 * grass fails the check
 */
export const RUN = {
	files: ['bench/tick.bench.ts', 'bench/client-frame.bench.ts', 'bench/net.bench.ts', 'bench/foliage.bench.ts', 'bench/foliageRules.bench.ts'],
	tests:
		'^(a tick of the simulation|a tick of the simulation, 1000 actors|client frame|snapshot networking, by seats and units \\(A2\\)' +
		'|foliage: laying the meadow whole, again after 100 cells changed, and a frame with 200 walkers|foliage: auto, grass grown from the ground’s tiles|foliage: the fire tick with 2,000 cells burning)$',
	env: { NET: '4x500' }
}

/**
 * The numbers that move more than their unit's tolerance says from run to run whatever the code (a few hundred bytes a
 * frame, the worst of many ticks), and how much they may: kept with them as they are written (`baselineOf`)
 */
export const OWN_TOLERANCE = {
	'foliage frame, meadow 200 walkers, allocated': 0.5,
	'foliage frame, auto still, allocated': 0.5,
	'foliage fire tick, 2000 burning, worst': 1
}

/** How much slower than the baseline a number may be, as a fraction: times move with the machine's load, sizes do not */
export const TOLERANCE = { ms: 0.3, KB: 0.05 }

/** The numbers of a `BENCH_RECORD` file (a line of JSON each), by name; a name recorded twice keeps its last */
export function readRecorded(text) {
	const numbers = {}
	for (const line of text.split('\n')) {
		if (!line.trim()) continue
		const { name, value, unit } = JSON.parse(line)
		numbers[name] = { value, unit }
	}
	return numbers
}

/**
 * `measured` against `baseline.medians`: a line for each, and whether one is slower (or larger) than its baseline
 * past its tolerance (its own `tolerance`, else the unit's in `baseline.tolerance`, else `TOLERANCE`), or missing
 */
export function compare(baseline, measured) {
	const lines = []
	let failed = false
	for (const [name, { value, unit, tolerance }] of Object.entries(baseline.medians)) {
		const allowed = tolerance ?? baseline.tolerance?.[unit] ?? TOLERANCE[unit] ?? 0
		const now = measured[name]
		if (!now) {
			failed = true
			lines.push(`✗ ${name}: not measured (the baseline has ${value} ${unit})`)
			continue
		}
		const change = value ? (now.value - value) / value : 0
		const said = `${name}: ${now.value.toFixed(4)} ${unit}, baseline ${value.toFixed(4)} (${change >= 0 ? '+' : ''}${(change * 100).toFixed(1)}%, ±${(allowed * 100).toFixed(0)}%)`
		if (change > allowed) {
			failed = true
			lines.push(`✗ ${said}: slower than the baseline`)
		} else if (change < -allowed) lines.push(`↓ ${said}: faster, the baseline is out of date (--update)`)
		else lines.push(`✓ ${said}`)
	}
	for (const name of Object.keys(measured))
		if (!baseline.medians[name]) lines.push(`· ${name}: ${measured[name].value.toFixed(4)} ${measured[name].unit}, not in the baseline`)
	return { lines, failed }
}

/** What a frame case's metrics are, and how much slower a median may be (a fraction) before its own spread is counted */
export const FRAME_METRICS = {
	frame: { unit: 'ms', slack: 0.1 },
	cpu: { unit: 'ms', slack: 0.1 },
	gpu: { unit: 'ms', slack: 0.1 },
	draws: { unit: 'draws', slack: 0.02 }
}
/** The fewest runs a comparison is judged on: with fewer, the median is not trusted against a spread of 8 to 12 ms */
export const FRAME_MIN_RUNS = 5

const middle = (values) => {
	const sorted = [...values].sort((a, b) => a - b)
	const half = sorted.length >> 1
	return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2
}

/**
 * The `frames` of a baseline from the runs of each case: `runs[case]` is a list of `{ usual, out, load }` (the numbers of
 * a run at the game's zoom and zoomed out, and the load average then). Each metric keeps its median, its lowest and its
 * highest over the runs, and the load the runs were made at
 */
export function framesOf(runs, meta = {}) {
	const cases = {}
	for (const [name, list] of Object.entries(runs))
		for (const zoom of ['usual', 'out']) {
			const metrics = {}
			for (const metric of Object.keys(FRAME_METRICS)) {
				const values = list.map((run) => run[zoom][metric]).filter((value) => typeof value === 'number' && !Number.isNaN(value))
				if (!values.length) continue
				metrics[metric] = { median: middle(values), min: Math.min(...values), max: Math.max(...values) }
			}
			const loads = list.map((run) => run.load)
			cases[`${name} ${zoom === 'out' ? 'zoomed out' : 'usual zoom'}`] = {
				runs: list.length,
				metrics,
				load: { median: middle(loads), min: Math.min(...loads), max: Math.max(...loads) }
			}
		}
	const [first] = Object.values(runs)
	return {
		measured: { ...meta, runs: first?.length, machine: `${cpus().length} x ${cpus()[0]?.model ?? 'a CPU'}, Node ${process.version}` },
		how: 'Medians of whole runs (a fresh headed Chromium on the real GPU, the fog and the AI off, the camera fixed). A later set of at least 5 runs of a case is slower when its median is past the baseline median by max(slack, half of the baseline spread (highest - lowest) / median), the slack being 10% for times and 2% for draws; it is only said to be inconclusive when the machine was busier (median load above the baseline highest load) than it was. Faster past the same margin says the baseline is out of date. Draws do not move with load: a change in them is real.',
		cases
	}
}

/**
 * The later `frames` against the baseline's: a line for each metric, and whether one is slower past its margin with the
 * machine no busier. `metrics` and `minRuns` for another scenario's cases (the grass's, `frames/scenarios/grass.mjs`):
 * a metric `exact` (counts: draws, triangles) is judged on its slack alone, never on the spread or the load
 */
export function compareFrames(base, now, { metrics = FRAME_METRICS, minRuns = FRAME_MIN_RUNS } = {}) {
	const lines = []
	let failed = false
	if (!base) return { lines: ['✗ the baseline has no `frames` (node scripts/frames/run.mjs baseline --update)'], failed: true }
	for (const [name, before] of Object.entries(base.cases)) {
		const after = now.cases[name]
		if (!after) {
			failed = true
			lines.push(`✗ ${name}: not measured`)
			continue
		}
		const busier = after.load.median > before.load.max
		for (const [metric, { unit, slack, exact = unit === 'draws' }] of Object.entries(metrics)) {
			const b = before.metrics[metric]
			const a = after.metrics[metric]
			if (!b || !a) continue
			const spread = b.median ? (b.max - b.min) / b.median : 0
			const margin = Math.max(slack, exact ? 0 : spread / 2)
			const change = b.median ? (a.median - b.median) / b.median : 0
			const said = `${name}, ${metric}: ${a.median.toFixed(2)} ${unit} [${a.min.toFixed(2)}, ${a.max.toFixed(2)}] of ${after.runs}, baseline ${b.median.toFixed(2)} [${b.min.toFixed(2)}, ${b.max.toFixed(2)}] of ${before.runs} (${change >= 0 ? '+' : ''}${(change * 100).toFixed(1)}%, margin ${(margin * 100).toFixed(0)}%, load ${after.load.median.toFixed(1)} against ${before.load.min.toFixed(1)}-${before.load.max.toFixed(1)})`
			if (after.runs < minRuns) lines.push(`? ${said}: ${after.runs} runs, fewer than ${minRuns}, not judged`)
			else if (change > margin && busier && !exact)
				lines.push(`? ${said}: slower, but the machine was busier than the baseline's: measure again when it is quiet`)
			else if (change > margin) {
				failed = true
				lines.push(`✗ ${said}: slower than the baseline`)
			} else if (change < -margin) lines.push(`↓ ${said}: faster, the baseline is out of date`)
			else lines.push(`✓ ${said}`)
		}
	}
	return { lines, failed }
}

/** The baseline to write from `measured`: every number, and where and when it was measured */
export function baselineOf(measured, { commit, date, machine } = {}) {
	return {
		about:
			'The medians the benches were last measured at (RV75): `npm run baseline -w bench` checks a run against them, `-- --update` writes them again. Only worth something on the machine and load they were measured at.',
		measured: { commit, date, machine },
		tolerance: TOLERANCE,
		medians: Object.fromEntries(
			Object.entries(measured).map(([name, { value, unit }]) => [
				name,
				{ value: Number(value.toFixed(4)), unit, ...(OWN_TOLERANCE[name] !== undefined && { tolerance: OWN_TOLERANCE[name] }) }
			])
		)
	}
}

/** Runs the benches of `RUN`, and returns what they recorded */
async function runBenches() {
	const file = join(tmpdir(), `bench-record-${process.pid}.jsonl`)
	try {
		execFileSync('npx', ['vitest', 'run', '--project', 'bench', ...RUN.files, '-t', RUN.tests], {
			cwd: bench,
			stdio: 'inherit',
			env: { ...process.env, ...RUN.env, BENCH_RECORD: file }
		})
		return existsSync(file) ? await readFile(file, 'utf8') : ''
	} finally {
		await rm(file, { force: true })
	}
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const from = process.argv.indexOf('--from')
	const measured = readRecorded(from >= 0 ? await readFile(process.argv[from + 1], 'utf8') : await runBenches())
	if (process.argv.includes('--update')) {
		const commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: bench, encoding: 'utf8' }).trim()
		const machine = `${cpus().length} × ${cpus()[0]?.model ?? 'a CPU'}, load ${loadavg()[0].toFixed(2)}, Node ${process.version}`
		// (the frames of the real card are measured by their own script and kept)
		const frames = existsSync(BASELINE) ? JSON.parse(await readFile(BASELINE, 'utf8')).frames : undefined
		const written = baselineOf(measured, { commit, date: new Date().toISOString().slice(0, 10), machine })
		await writeFile(BASELINE, `${JSON.stringify(frames ? { ...written, frames } : written, null, '\t')}\n`)
		console.log(`${BASELINE}: ${Object.keys(measured).length} numbers written`)
	} else {
		const { lines, failed } = compare(JSON.parse(await readFile(BASELINE, 'utf8')), measured)
		console.log(`\nBASELINE (load ${loadavg()[0].toFixed(2)})\n${lines.join('\n')}`)
		if (failed) process.exitCode = 1
	}
	// PF8: the real card's frames, judged by their own script (the dev servers up; its exit code is this one's)
	if (process.argv.includes('--frames') && !process.argv.includes('--update')) {
		const passed = ['--port', '--mygame-port', '--runs'].flatMap((name) => {
			const at = process.argv.indexOf(name)
			return at < 0 ? [] : [name, process.argv[at + 1]]
		})
		try {
			execFileSync('node', ['scripts/frames/run.mjs', 'baseline', '--compare', ...passed], { cwd: bench, stdio: 'inherit' })
		} catch {
			process.exitCode = 1
		}
	}
}
