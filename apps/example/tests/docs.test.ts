/**
 * Every ```ts or ```tsx block of the docs is type-checked against the packages' source (SD1, X8b), but one that says
 * ```ts no-check (a fragment): each is written to a file of a temporary project and run through `tsc`. A snippet that no
 * longer compiles names its page and line
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..', '..', '..')
const DOCS = join(ROOT, 'docs')
const WORK = join(__dirname, '..', '.docs-check')

interface Snippet {
	page: string
	/** The line of the page the block starts on (the first line of code) */
	line: number
	code: string
	file: string
	/** After another block of the page: the names it uses may be that one's */
	continues: boolean
}

const pagesUnder = (dir: string): string[] =>
	readdirSync(dir).flatMap((name) => {
		const path = join(dir, name)
		if (name === 'api' || name === 'public' || name === 'node_modules') return []
		return statSync(path).isDirectory() ? pagesUnder(path) : name.endsWith('.md') ? [path] : []
	})

/**
 * Every `ts` and `tsx` block of every page, but those that say `no-check` after the language (a fragment, a shape
 * written out, a line of a longer whole): a block in a list or a step, indented, is read as it is shown
 */
export function snippetsOf(): Snippet[] {
	const found: Snippet[] = []
	for (const path of pagesUnder(DOCS)) {
		const lines = readFileSync(path, 'utf8').split('\n')
		// a page that shows how a page is written has blocks in a fence of four backticks: not its own
		let shown = false
		for (let i = 0; i < lines.length; i++) {
			if (lines[i].startsWith('````')) shown = !shown
			if (shown) continue
			const fence = /^(\s*)```(tsx?)(\s+no-check)?\s*$/.exec(lines[i])
			if (!fence) continue
			const [, indent, kind, skipped] = fence
			const start = i + 1
			let end = start
			while (end < lines.length && !/^\s*```/.test(lines[end])) end++
			i = end
			if (skipped) continue
			const page = relative(ROOT, path)
			const continues = found.some((each) => each.page === page)
			const code = lines.slice(start, end).map((line) => (line.startsWith(indent) ? line.slice(indent.length) : line))
			found.push({ page, line: start + 1, code: code.join('\n'), file: `s${found.length}.${kind}`, continues })
		}
	}
	return found
}

/** Every public name of the packages' reports (the `api` folder of each package), as the words they are written in */
function reportedNames(): Set<string> {
	const names = new Set<string>()
	for (const package_ of readdirSync(join(ROOT, 'packages'))) {
		const dir = join(ROOT, 'packages', package_, 'api')
		let files: string[] = []
		try {
			files = readdirSync(dir).filter((name) => name.endsWith('.api.md'))
		} catch {
			continue
		}
		for (const file of files) for (const word of readFileSync(join(dir, file), 'utf8').match(/[A-Za-z_$][\w$]*/g) ?? []) names.add(word)
	}
	return names
}

/**
 * Names that are written in backticks in the docs and are not in a report, and why: a game's own names in an example, a
 * name of the DOM or a library, a field of a file, a name that is the docs' own word. A name that went from the packages
 * is not added here, it is taken out of the page
 */
const NOT_REPORTED = new Set<string>([
	// the web platform, JavaScript, a library or a tool's own setting (Babylon, React, Electron, Kubernetes, npm)
	// Babylon's, as the rendering pages name them: its classes, a node material's blocks and inputs, what its tools save
	'AnimationGroupMask',
	'BonesBlock',
	'Color3',
	'Color4',
	'FogBlock',
	'HighlightLayer',
	'InstancesBlock',
	'LightBlock',
	'NodeParticleSystemSet',
	'ParticleSystem',
	'SelectionOutlineLayer',
	// a bone's name, as a rig has it
	'Spine',
	'Time',
	'TransformBlock',
	'encodedGui',
	'isGPU',
	'nodeParticle',
	'textureName',
	'Array',
	'AudioContext',
	'Data',
	'Forest',
	'GPUParticleSystem',
	'Infinity',
	'KeyQ',
	'KeyZ',
	'Math',
	'NaN',
	'PlainColorPlugin',
	'_evaluateActiveMeshes',
	'_renderForShadowMap',
	'VideoTexture',
	'acquireTarget',
	'createMediaElementSource',
	'decodeAudioData',
	'clientX',
	'clientY',
	'deepCopier',
	'listOf',
	'localStorage',
	'node_modules',
	'oldSampler',
	'orElse',
	'packageManager',
	'productName',
	'recordOf',
	'requestAnimationFrame',
	'setPointerCapture',
	'setTimeout',
	'structuredClone',
	'terminationGracePeriodSeconds',
	'textureSampler',
	'useSyncExternalStore',
	// the server's metrics (`/metrics`), by their Prometheus names
	'vg_bytes_sent',
	'vg_connections',
	'vg_games_played_total',
	'vg_games_running',
	'vg_last_tick_seconds',
	'vg_memory_bytes',
	'vg_players',
	'vg_protocol_version',
	'vg_send_seconds_total',
	'vg_sends_total',
	'vg_tick_seconds_total',
	'vg_ticks_total',
	'vg_watching',
	// names the pages make up for their examples, the engine's rules, settings, messages, tags and hooks, and the
	// example's own, which are not exported (a rule's field is read through `RuleSettings`, not named in a report)
	'EscortInit',
	'FieldCamps',
	'FieldFx',
	'FieldIds',
	'FieldLights',
	'FieldNames',
	'FieldPaths',
	'FieldPoints',
	'FieldRegions',
	'PanelError',
	'abilitiesCast',
	'aboveBottomBar',
	'aboveCard',
	'asData',
	'autosaveOnClose',
	'bossName',
	'bottomBar',
	'bottomBarEdge',
	'buildingsBuilt',
	'buildingsLost',
	'buildingsRazed',
	'cellValue',
	'checkForUpdate',
	'checkMeleeMap',
	'clampStats',
	'clickEmpty',
	'cardFrame',
	'clusterPill',
	'consoleWidth',
	'cornerWidth',
	'creepsKilled',
	'damageDealt',
	'fileStore',
	'gameFullscreen',
	'requestFullscreen',
	// Electron's, and the desktop layer's main process, on the desktop page
	'setSimpleFullScreen',
	'setKiosk',
	'autoUpdater',
	'contextIsolation',
	'contentPolicy',
	'setOver',
	'gameSpeed',
	'gatherHint',
	'giveUpChase',
	'heroesKilled',
	'heroesLost',
	'hideItems',
	'highestHeroLevel',
	'hitsAir',
	'holyFire',
	'impactSize',
	'inShell',
	'isChanged',
	'itemsObtained',
	'keepClearingsFree',
	'keepHero',
	'keepOffline',
	'keepPointer',
	'keptRecord',
	'keptScreenEvents',
	'keptSnapshots',
	'keyIsForEditor',
	'lanesMap',
	'lanesOn',
	'largestArmy',
	'lifeLost',
	'lightSandbox',
	'mapNamed',
	'mapPathsClear',
	'maxJitter',
	'maxKB',
	'minimapWidth',
	'missChance',
	'moveHint',
	'mustTargetUnit',
	'nextWave',
	'nextWavePanel',
	'onTarget',
	'pingCommand',
	'pingEvery',
	'playerName',
	'raiderComes',
	'resourceAt',
	'RoadData',
	'screenShake',
	// the player's settings, by id (`shakeStrength`, `hitStop`: the Settings menu's)
	'shakeStrength',
	'battleLine',
	'sellPrice',
	'setTeam',
	'shareVision',
	'startMission',
	'theChoice',
	'towerKills',
	'tradedIn',
	'tradedOut',
	'turnRight',
	'unitsKilled',
	'unitsLost',
	'unitsProduced',
	'waveBeaten',
	'waveComes',
	'waveComing',
	'waveLane',
	'warlordCarry'
])

/** Names in backticks in the prose of a page (outside code fences): a call or a camelCase or PascalCase word, no dots */
export function proseNames(text: string): { name: string; line: number }[] {
	const found: { name: string; line: number }[] = []
	let fenced = false
	text.split('\n').forEach((line, index) => {
		if (/^\s*(```|~~~)/.test(line)) fenced = !fenced
		if (fenced) return
		for (const match of line.matchAll(/`([A-Za-z_$][\w$]*)(?:\(\))?`/g)) {
			const name = match[1]
			if (/^[a-z][a-z0-9]*$/.test(name) || /^[A-Z0-9_]+$/.test(name)) continue
			found.push({ name, line: index + 1 })
		}
	})
	return found
}

describe('the docs’ prose', () => {
	it('names only what the packages report (or what the allow-list says is not theirs)', () => {
		const reported = reportedNames()
		expect(reported.size).toBeGreaterThan(1000)
		const missing: string[] = []
		// a folder of design notes (docs/design/, kept off the site) would name on purpose what is not ours
		for (const path of pagesUnder(DOCS).filter((page) => !relative(DOCS, page).startsWith(`design${sep}`))) {
			for (const { name, line } of proseNames(readFileSync(path, 'utf8'))) {
				if (!reported.has(name) && !NOT_REPORTED.has(name)) missing.push(`${relative(ROOT, path)}:${line}: \`${name}\``)
			}
		}
		expect(missing).toEqual([])
	})

	it('names only test files that exist', () => {
		const missing: string[] = []
		for (const path of pagesUnder(DOCS)) {
			readFileSync(path, 'utf8')
				.split('\n')
				.forEach((line, index) => {
					for (const match of line.matchAll(/`((?:apps|packages)\/[\w./-]+\.test\.tsx?)`/g)) {
						try {
							statSync(join(ROOT, match[1]))
						} catch {
							missing.push(`${relative(ROOT, path)}:${index + 1}: ${match[1]}`)
						}
					}
				})
		}
		expect(missing).toEqual([])
	})
})

describe('the docs’ snippets', () => {
	it('compile against the packages, but those that say no-check', () => {
		const snippets = snippetsOf()
		expect(snippets.length).toBeGreaterThan(0)
		rmSync(WORK, { recursive: true, force: true })
		mkdirSync(WORK, { recursive: true })
		try {
			for (const snippet of snippets) writeFileSync(join(WORK, snippet.file), `export {}\n${snippet.code}\n`)
			writeFileSync(
				join(WORK, 'tsconfig.json'),
				JSON.stringify({
					extends: '../tsconfig.json',
					compilerOptions: { noUnusedLocals: false, noUnusedParameters: false, noEmit: true, types: ['vite/client', 'node'] },
					include: ['./*.ts', './*.tsx'],
					exclude: []
				})
			)
			let output = ''
			try {
				execFileSync('npx', ['tsc', '-p', join(WORK, 'tsconfig.json'), '--pretty', 'false'], {
					cwd: join(__dirname, '..'),
					encoding: 'utf8',
					stdio: 'pipe'
				})
			} catch (error) {
				output = String((error as { stdout?: string }).stdout ?? error)
			}
			const failures: string[] = []
			for (const text of output.split('\n')) {
				const match = /^(s\d+\.tsx?)\((\d+),\d+\): error (TS\d+): (.*)$/.exec(text.trim().replace(/^.*\.docs-check\//, ''))
				if (!match) continue
				// the project's own files (`./rules`, `../src/maps`) are not in the check: what a snippet imports from them is any
				if (match[3] === 'TS2307' && /module '\.\.?\//.test(match[4])) continue
				const snippet = snippets.find((each) => each.file === match[1])!
				// a block that goes on from an earlier one of its page uses what that one made (`world`, `rules`)
				if (snippet.continues && ['TS2304', 'TS2552', 'TS18004'].includes(match[3])) continue
				// one line down for the `export {}` that makes the file a module
				failures.push(`${snippet.page}:${snippet.line + Number(match[2]) - 2}: ${match[3]} ${match[4]}`)
			}
			expect(failures).toEqual([])
		} finally {
			rmSync(WORK, { recursive: true, force: true })
		}
	}, 180_000)
})
