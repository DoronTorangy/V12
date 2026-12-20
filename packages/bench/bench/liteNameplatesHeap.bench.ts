// @vitest-environment happy-dom
/**
 * The rest of the lite twin of `nameplates.bench.ts` (the rest: `liteNameplates.bench.ts`, `liteGuiPlates.test.ts`):
 * a plate of every widget there is on every unit and building of the fight, as the lite client has them (a unit's
 * height its lite visual's, `GameView.lite.visuals` of melee's lite view): its time a frame, and what the plates alone
 * leave to be collected a frame (V8's sampling heap profile, what is collected counted, the client's own code). The
 * plates are the client's `UnitHudLayer` on both paths. Run with `npm run bench -- liteNameplatesHeap`.
 */
import { Session } from 'node:inspector/promises'
import { expect, it } from 'vitest'
import { LocalSession } from '@v12-engine/engine'
import { setDebugChecks } from '@v12-engine/engine/debug'
import type { GameView } from '@v12-engine/client'
import { meleeView } from 'example/src/games/melee/view/index'
import type { UnitHudPlate } from '../../client/src/client/game/unitHud'
import { UnitHudLayer } from '../../client/src/client/game/unitHud'
import { GameState } from '../../client/src/client/GameState'
import { fight, PLAYER } from './fight'

const FRAME = 1 / 60
const FRAMES = 1200

/** A unit's height as the lite client has it: its lite visual's, by its type */
const visuals = (meleeView as GameView & { lite?: { visuals?: Record<string, { height?: number } | undefined> } }).lite?.visuals ?? {}
const heightOf = (state: GameState) => (id: number) => visuals[state.entities.get(id)?.def.id ?? '']?.height ?? 2

/** Every widget there is, on one plate (`nameplates.bench.ts`' own) */
const FULL: UnitHudPlate = {
	show: 'always',
	items: [
		{ text: (entity) => entity.def.name, size: 12, color: 'owner' },
		{
			row: [
				{ badge: (entity) => entity.level ?? 1, size: 16, border: 'owner' },
				{
					column: [
						{ bar: 'health', width: 80, height: 8, ghost: { seconds: 0.6 }, smooth: 0.2, segments: 4, label: 'value' },
						{ bar: 'mana', width: 80, height: 3 }
					],
					gap: 1
				},
				{
					stack: [
						{ ring: 'health', size: 22 },
						{ portrait: true, size: 16 }
					]
				}
			]
		},
		{ abilities: 'own', size: 12 },
		{ buffs: 'all', size: 10, dots: true }
	]
}

const projectTo = (x: number, _y: number, z: number, out: { x: number; y: number }) => {
	out.x = x * 8
	out.y = z * 8
	return true
}

it('nameplates of every widget, on every unit, what they leave to be collected, on lite', async () => {
	setDebugChecks(false)
	const world = await fight()
	// everything in sight: a plate over every unit and building
	world.fog.setRevealed(world.player(PLAYER).team, true)
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	let time = 0
	const plates = new UnitHudLayer(state, session.terrain, heightOf(state), { game: FULL, measure: (_font, text) => text.length * 7, now: () => time })
	const frame = () => {
		for (const snapshot of session.update(FRAME)) state.apply(snapshot)
		time += FRAME
		return plates.collect(session.alpha, new Set(), undefined, true, projectTo).count
	}
	for (let i = 0; i < 300; i++) frame()
	let ms = 0
	let ops = 0
	const plated = [...state.entities.values()].filter((entity) => !entity.hidden && !entity.isResource && entity.inSight).length
	for (let i = 0; i < FRAMES; i++) {
		for (const snapshot of session.update(FRAME)) state.apply(snapshot)
		time += FRAME
		const start = performance.now()
		ops += plates.collect(session.alpha, new Set(), undefined, true, projectTo).count
		ms += performance.now() - start
	}
	// what the plates alone leave to be collected, a frame, the simulation's own left out
	const inspector = new Session()
	inspector.connect()
	await inspector.post('HeapProfiler.startSampling', {
		samplingInterval: 128,
		includeObjectsCollectedByMajorGC: true,
		includeObjectsCollectedByMinorGC: true
	})
	for (let i = 0; i < 300; i++) {
		time += FRAME
		plates.collect(session.alpha, new Set(), undefined, true, projectTo)
	}
	const { profile } = await inspector.post('HeapProfiler.stopSampling')
	inspector.disconnect()
	let bytes = 0
	const walk = (node: { selfSize: number; callFrame: { url: string }; children: unknown[] }) => {
		if (/packages\/client/.test(node.callFrame.url)) bytes += node.selfSize
		for (const child of node.children) walk(child as typeof node)
	}
	walk(profile.head as never)
	if (process.env.PLATES_WHO) {
		const by = new Map<string, number>()
		const each = (node: { selfSize: number; callFrame: { url: string; functionName: string; lineNumber: number }; children: unknown[] }) => {
			if (/packages\/client/.test(node.callFrame.url)) {
				const key = `${node.callFrame.functionName} :${node.callFrame.lineNumber}`
				by.set(key, (by.get(key) ?? 0) + node.selfSize)
			}
			for (const child of node.children) each(child as typeof node)
		}
		each(profile.head as never)
		for (const [key, size] of [...by].sort((a, b) => b[1] - a[1]).slice(0, 10))
			process.stdout.write(`  ${(size / 300 / 1024).toFixed(1)} KB ${key}\n`)
	}
	expect(ops).toBeGreaterThan(0)
	world.dispose()
	process.stdout.write(
		`LITE NAMEPLATES, every widget on every unit: ${plated} plates, ${(ms / FRAMES).toFixed(4)} ms a frame, ${Math.round(ops / FRAMES)} ops, ${(bytes / 300 / 1024).toFixed(1)} KB left to collect a frame\n`
	)
}, 600000)
