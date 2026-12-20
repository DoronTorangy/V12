/**
 * The lite twin of `client-sync.bench.ts`: what the units' view on the renderer of our own (`lite/units/UnitsView`,
 * the lite client's in the place of `EntityRenderer`) does with each snapshot, twenty times a second: follow what
 * came, went and happened, and ask every unit's visual again what it looks like now (melee's own on lite,
 * `GameView.lite.visuals`, by the lite client's `visualsOf`). On the dev sandbox with a fight going on, and again with
 * a thousand more soldiers standing about; as a local session sends the snapshots, and as a server's client has them.
 * Then the frames between two snapshots (`UnitsView.frame`, three to a snapshot). The renderer is the test renderer
 * (no card) and the models are not loaded (no network): the walk over the units and what the looks are asked is what
 * this measures, not drawing. Reports milliseconds and bytes allocated per sync (syncs with a garbage collection in
 * between left out), and the batches and copies the view holds. Run with `npm run bench -- liteClientSync`.
 */
import { expect, it } from 'vitest'
import { applyDelta, diffFrames, LocalSession, quantize } from '@v12-engine/engine'
import { setDebugChecks } from '@v12-engine/engine/debug'
import type { Frame, Snapshot, World } from '@v12-engine/engine'
import type { GameView } from '@v12-engine/client'
import { createTestRenderer } from '@v12-engine/render/testing'
import { LiteUnitsView, visualsOf } from '@v12-engine/client/lite-views'
import { meleeView } from 'example/src/games/melee/view/index'
import { GameState } from '../../client/src/client/GameState'
import { fight, PLAYER } from './fight'

const STEP = 1 / 20

/** The units' view on the test renderer, fed as the lite client feeds it */
function stage(world: World) {
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	const renderer = createTestRenderer({ map: { width: world.terrain.width, depth: world.terrain.depth } })
	Object.assign(renderer.camera, { position: [64, 40, 20], target: [64, 0, 64] })
	const visuals = (meleeView as GameView & { lite?: { visuals?: Record<string, never> } }).lite?.visuals ?? {}
	const units = new LiteUnitsView(renderer, { ground: session.terrain, state, visualOf: visualsOf(visuals) })
	units.sync(state.apply(session.snapshot()))
	return { session, state, renderer, units }
}

/** Plays `seconds` of the world, and measures only the view's `sync` of each snapshot (`online`: as `client-sync.bench.ts`) */
function measure(world: World, seconds: number, online: boolean) {
	const { session, state, renderer, units } = stage(world)
	let frame: Frame | undefined
	const received = (snapshot: Snapshot): Snapshot => {
		if (!online) return snapshot
		const entities = snapshot.entities.map(quantize)
		const next: Frame = { snapshot: { ...snapshot, entities }, fog: { revealed: true, visible: [], explored: [] }, camps: [], team: 1 }
		frame = applyDelta(frame, { ...diffFrames(frame, next, world.registry), events: [] }, frame)
		return { ...frame.snapshot, events: snapshot.events }
	}
	let time = 0
	let allocated = 0
	let counted = 0
	let syncs = 0
	for (let i = 0; i < seconds / STEP; i++) {
		for (const snapshot of session.update(STEP)) {
			const changes = state.apply(received(snapshot))
			const heapBefore = process.memoryUsage().heapUsed
			const start = performance.now()
			units.sync(changes)
			time += performance.now() - start
			syncs++
			const grew = process.memoryUsage().heapUsed - heapBefore
			if (grew >= 0) {
				allocated += grew
				counted++
			}
		}
	}
	const drawn = [...state.entities.values()].filter((e) => !e.isResource).length
	units.dispose()
	renderer.dispose()
	return {
		line: `${(time / syncs).toFixed(4)} ms ${(allocated / Math.max(counted, 1) / 1024).toFixed(1)} KB (${state.entities.size} entities, ${drawn} drawn by the units)`,
		syncs
	}
}

it('the units’ sync, on lite', async () => {
	setDebugChecks(false)
	const results: string[] = []
	for (let round = 0; round < 3; round++) {
		for (const online of [false, true]) {
			const where = online ? 'online' : 'local'
			const alone = measure(await fight(), 15, online)
			expect(alone.syncs).toBeGreaterThan(0)
			results.push(`${where} fight ${alone.line}`)
			const crowd = await fight()
			for (let i = 0; i < 1000; i++) crowd.spawn('rifleman', PLAYER, { x: 12 + (i % 32) * 3, z: 100 + Math.floor(i / 32) * 3 })
			results.push(`${where} crowd ${measure(crowd, 15, online).line}`)
		}
	}
	process.stderr.write(`LITE units' sync:\n${results.join('\n')}\n`)
}, 600000)

/** The frames between two snapshots (`UnitsView.frame`, every frame): ms a frame, with what the renderer holds */
function measureFrames(world: World, seconds: number) {
	const { session, state, renderer, units } = stage(world)
	let time = 0
	let frames = 0
	for (let i = 0; i < seconds / STEP; i++) {
		for (const snapshot of session.update(STEP)) units.sync(state.apply(snapshot))
		// three frames to a snapshot, as 60 frames over 20 ticks a second go
		for (let frame = 1; frame <= 3; frame++) {
			const start = performance.now()
			units.frame(frame / 3, STEP / 3)
			time += performance.now() - start
			frames++
		}
	}
	const batches = renderer.live()
	const held = `${batches.length} batches, ${batches.reduce((sum, batch) => sum + batch.count, 0)} copies, ${renderer.recorded.geometries.filter((each) => !each.disposed).length} geometries`
	units.dispose()
	renderer.dispose()
	return `${(time / frames).toFixed(4)} ms a frame (${state.entities.size} entities; the renderer holds ${held})`
}

it('the units’ frame, on lite', async () => {
	setDebugChecks(false)
	const results: string[] = []
	for (let round = 0; round < 3; round++) {
		results.push(`fight ${measureFrames(await fight(), 15)}`)
		const crowd = await fight()
		for (let i = 0; i < 1000; i++) crowd.spawn('rifleman', PLAYER, { x: 12 + (i % 32) * 3, z: 100 + Math.floor(i / 32) * 3 })
		results.push(`crowd ${measureFrames(crowd, 15)}`)
	}
	process.stderr.write(`LITE units' frame:\n${results.join('\n')}\n`)
}, 600000)
