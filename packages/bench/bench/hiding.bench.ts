/**
 * What hiding in grass costs: the dev sandbox's fight with a third of the map in bushes and 500 units standing in them,
 * hidden by `concealmentPack` alone and by `foliagePack` (styles and state over the same patches), each a tick of the
 * whole simulation and the `visible` hook alone (`world.isVisibleTo` for every unit and team); and how long the patches
 * of a 256 by 256 map take to work out again after a change. Run with `npm run bench -- hiding --silent=false`
 */
import { it } from 'vitest'
import { type CellLayerDef, defineCellLayer, FOLIAGE_STATE, foliagePack, foliageStateLayer, patchAt, type Rules, type World } from '@v12-engine/engine'
import { setDebugChecks } from '@v12-engine/engine/debug'
import { fixtureGame, flatTerrain, testWorld } from '@v12-engine/engine/testing'
import { melee } from 'example/src/games/melee'
import { fight } from './fight'
import { record } from './record'

const TICKS = 600
const UNITS = 500
const ROUNDS = 5

/** Melee with its bushes hidden in by the foliage pack: one style, which conceals, in the place of `concealmentPack` */
function withFoliage(game: Rules): Rules | undefined {
	let pack
	try {
		pack = foliagePack({ layer: 'bush' })
	} catch {
		// a build where the pack is not built yet: nothing to measure
		return undefined
	}
	return {
		...game,
		cellLayers: game.cellLayers?.map((layer) =>
			layer.id === 'bush' ? { ...layer, values: [{ value: 1, name: layer.name, foliage: { conceals: true } }] } : layer
		),
		packs: game.packs?.map((each) => (each.id === 'concealment' ? pack : each))
	}
}

/** Footmen of both sides, idle, on cells of bush: as many as `count`, the same every time */
function standInBushes(world: World, count: number): void {
	const { width, depth } = world.terrain
	const bush = world.terrain.cells.bush
	let seed = 4242
	const next = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
	for (let placed = 0, i = 0; placed < count && i < count * 50; i++) {
		const x = next() * width
		const z = next() * depth
		if (!bush[Math.floor(z) * width + Math.floor(x)]) continue
		world.spawn('footman', 1 + (placed % 2), { x, z })
		placed++
	}
}

/** The middle of the sorted rounds */
const middle = (rounds: number[]) => [...rounds].sort((a, b) => a - b)[Math.floor(rounds.length / 2)]

/** A round of one game: milliseconds a tick, and nanoseconds an ask of the `visible` hook */
async function round(rules: Rules): Promise<{ tick: number; ask: number }> {
	const world = await fight({ bushes: true, game: rules })
	standInBushes(world, UNITS)
	for (let i = 0; i < 300; i++) world.step()
	let start = performance.now()
	for (let i = 0; i < TICKS; i++) world.step()
	const tick = (performance.now() - start) / TICKS
	// the hook alone: every unit, to both teams, many times over
	const units = [...world.units.values()]
	let seen = 0
	start = performance.now()
	for (let again = 0; again < 200; again++) for (const unit of units) for (let team = 1; team <= 2; team++) if (world.isVisibleTo(unit, team)) seen++
	const ask = ((performance.now() - start) / (200 * units.length * 2)) * 1e6
	if (!seen) throw new Error('nothing seen')
	world.dispose()
	return { tick, ask }
}

// the two one after the other, round by round (the order turned each round), so that what else the machine does
// weighs on both alike; judged by the middle of the rounds and of each round's ratio
it(
	'a tick in bushes, 500 units in them: concealmentPack alone, and the foliage pack',
	async () => {
		setDebugChecks(false)
		const foliage = withFoliage(melee)
		const rounds = { concealment: [] as { tick: number; ask: number }[], foliage: [] as { tick: number; ask: number }[] }
		for (let i = 0; i < ROUNDS * 2; i++) {
			const order = i % 2 ? (['foliage', 'concealment'] as const) : (['concealment', 'foliage'] as const)
			for (const which of order) {
				if (which === 'foliage' && !foliage) continue
				rounds[which].push(await round(which === 'foliage' ? foliage! : melee))
			}
		}
		for (const [which, each] of Object.entries(rounds)) {
			if (!each.length) {
				process.stdout.write(`bushes, 500 in them, ${which}: not built here\n`)
				continue
			}
			record(`tick, bushes, 500 in them, ${which}`, middle(each.map((r) => r.tick)), 'ms')
			process.stdout.write(
				`bushes, 500 in them, ${which}: ${middle(each.map((r) => r.tick)).toFixed(4)} ms a tick (${each.map((r) => r.tick.toFixed(3)).join(', ')}); ` +
					`isVisibleTo ${middle(each.map((r) => r.ask)).toFixed(1)} ns an ask (${each.map((r) => r.ask.toFixed(0)).join(', ')})\n`
			)
		}
		if (rounds.foliage.length) {
			const ratio = (key: 'tick' | 'ask') => middle(rounds.foliage.map((r, i) => r[key] / rounds.concealment[i][key]))
			process.stdout.write(`foliage / concealment, the middle of the rounds' ratios: tick ${ratio('tick').toFixed(3)}, isVisibleTo ${ratio('ask').toFixed(3)}\n`)
		}
	},
	1200000
)

/**
 * Melee with its bushes in the foliage pack, crushed under who walks in them or not (`trample`), and the 500 in them
 * sent walking about in them, back and forth over the patches (a patrol each, to a point of bush): what trampling adds
 * to the hiding count's pass over the units. With `crush` the bushes are worn flat as they go, and the patches with them
 */
async function walkingRound(trample: 'none' | 'crush'): Promise<{ tick: number; flattened: number }> {
	const base = withFoliage(melee)!
	const rules: Rules = {
		...base,
		cellLayers: base.cellLayers?.map((layer) =>
			layer.id === 'bush' ? { ...layer, values: [{ value: 1, name: layer.name, foliage: { conceals: true, trample } }] } : layer
		)
	}
	const world = await fight({ bushes: true, game: rules })
	standInBushes(world, UNITS)
	const { width, depth } = world.terrain
	const bush = world.terrain.cells.bush
	let seed = 777
	const next = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
	const point = () => {
		for (let i = 0; i < 200; i++) {
			const x = next() * width
			const z = next() * depth
			if (bush[Math.floor(z) * width + Math.floor(x)]) return { x, z }
		}
		return { x: width / 2, z: depth / 2 }
	}
	for (const unit of world.units.values())
		if (unit.def.id === 'footman') world.issue({ type: 'order', player: unit.owner, entities: [unit.id], order: { type: 'patrol', point: point() } })
	for (let i = 0; i < 300; i++) world.step()
	const start = performance.now()
	for (let i = 0; i < TICKS; i++) world.step()
	const tick = (performance.now() - start) / TICKS
	const states = world.terrain.cells[foliageStateLayer('bush')]
	const flattened = states ? states.reduce((sum, value) => sum + (value === FOLIAGE_STATE.flattened ? 1 : 0), 0) : 0
	world.dispose()
	return { tick, flattened }
}

it(
	'a tick in bushes, 500 walking in them: the foliage pack, trampling them flat or not',
	async () => {
		setDebugChecks(false)
		const rounds = { none: [] as { tick: number; flattened: number }[], crush: [] as { tick: number; flattened: number }[] }
		for (let i = 0; i < ROUNDS * 2; i++)
			for (const which of i % 2 ? (['crush', 'none'] as const) : (['none', 'crush'] as const)) rounds[which].push(await walkingRound(which))
		for (const [which, each] of Object.entries(rounds)) {
			record(`tick, bushes, 500 walking in them, trample ${which}`, middle(each.map((r) => r.tick)), 'ms')
			process.stdout.write(
				`bushes, 500 walking in them, trample ${which}: ${middle(each.map((r) => r.tick)).toFixed(4)} ms a tick (${each.map((r) => r.tick.toFixed(3)).join(', ')}); ` +
					`${middle(each.map((r) => r.flattened))} cells flattened by the end\n`
			)
		}
		const ratio = middle(rounds.crush.map((r, i) => r.tick / rounds.none[i].tick))
		process.stdout.write(`crush / none, the middle of the rounds' ratios: tick ${ratio.toFixed(3)}\n`)
	},
	1200000
)

/** The patches of a 256 by 256 map, 60% grass in patches, worked out again after one cell of it changed */
const labelling = (label: string, foliage: boolean) => async () => {
	const fixture = fixtureGame()
	const grass: CellLayerDef = defineCellLayer({ id: 'grass', name: 'Grass', values: [{ value: 1, name: 'Tall', foliage: { conceals: true } }] })
	let pack
	try {
		pack = foliage ? foliagePack({ layer: 'grass' }) : (await import('@v12-engine/engine')).concealmentPack({ layer: 'grass' })
	} catch {
		return void process.stdout.write(`${label}: not built here\n`)
	}
	const world = await testWorld({ ...fixture, cellLayers: [grass], packs: [...fixture.packs!, pack] }, { terrain: flatTerrain(256) })
	let seed = 99
	const next = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
	const cells = world.terrain.cellLayer('grass')
	while (cells.reduce((sum, value) => sum + value, 0) < 256 * 256 * 0.6)
		world.setCells('grass', { kind: 'circle', x: next() * 256, z: next() * 256, radius: 2 + next() * 6 }, 1)
	const state = foliageStateLayer('grass')
	const times: number[] = []
	for (let i = 0; i < 40; i++) {
		// a change of the state (the foliage pack follows it) or of the layer (both do)
		if (foliage) world.setCells(state, [i * 997], i % 2 ? FOLIAGE_STATE.whole : FOLIAGE_STATE.burnt)
		else world.setCells('grass', [i * 997], i % 2 ? 1 : 0)
		const start = performance.now()
		patchAt(world, 'grass', 128, 128)
		times.push(performance.now() - start)
	}
	world.dispose()
	record(`label 256, ${label}`, middle(times), 'ms')
	process.stdout.write(`${label}: ${middle(times).toFixed(3)} ms to work the patches out again (worst ${Math.max(...times).toFixed(3)})\n`)
}

it('the patches of a 256 map worked out again: concealmentPack alone', labelling('patches 256, concealment', false), 600000)
it('the patches of a 256 map worked out again: the foliage pack', labelling('patches 256, foliage', true), 600000)
