// @vitest-environment happy-dom
/**
 * The lite twin of `nameplates.bench.ts` (PG5, indicators-plan U4): the nameplates of a battle with every bar on, as
 * the lite client has them. The plates are the client's own `UnitHudLayer` on both paths; on lite a unit's height is
 * its lite visual's (`GameView.lite.visuals`, as `LiteGameClient` asks it), the view is melee's lite one
 * (`melee/view/lite.ts`), and a plate is drawn on the canvas or as elements of the page: what `collect` costs a frame
 * and allocates, then a plate of every widget on every unit and building, as canvas and as elements (happy-dom's: the
 * client's own work of writing them). Babylon's GUI controls (`render: 'gui'`) are not on lite by design (`client.gui`
 * is none, NotOnLite 'Babylon GUI'): such a plate is drawn on the canvas from the same shapes (`liteGuiPlates.test.ts`),
 * its cost the canvas's here. Run with `npm run bench -- liteNameplates`.
 */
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

it('nameplates with every bar on, on lite', async () => {
	setDebugChecks(false)
	const results: string[] = []
	for (let round = 0; round < 6; round++) {
		const own = round % 2 === 0
		const world = await fight()
		const session = new LocalSession(world, PLAYER)
		const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
		state.apply(session.snapshot())
		const plates = new UnitHudLayer(state, session.terrain, heightOf(state), {
			game: own ? meleeView.units.hud?.def : undefined,
			ofType: own ? (entity) => meleeView.units.looks[entity.def.id]?.unitHud : undefined,
			bars: meleeView.units.hud?.bars,
			measure: (_font, text) => text.length * 7
		})
		const selected = new Set(
			[...state.entities.values()]
				.filter((entity) => state.isMine(entity) && entity.isUnit)
				.slice(0, 12)
				.map((e) => e.id)
		)
		let time = 0
		let allocated = 0
		let counted = 0
		let ops = 0
		for (let i = 0; i < FRAMES; i++) {
			for (const snapshot of session.update(FRAME)) state.apply(snapshot)
			const heapBefore = process.memoryUsage().heapUsed
			const start = performance.now()
			ops += plates.collect(session.alpha, selected, undefined, true, projectTo).count
			time += performance.now() - start
			const grew = process.memoryUsage().heapUsed - heapBefore
			if (grew >= 0) {
				allocated += grew
				counted++
			}
		}
		expect(ops).toBeGreaterThan(0)
		results.push(
			`${own ? "melee's" : "client's "} ${(time / FRAMES).toFixed(4)} ms ${(allocated / counted / 1024).toFixed(1)} KB a frame, ${Math.round(ops / FRAMES)} ops`
		)
		world.dispose()
	}
	process.stdout.write(`LITE NAMEPLATES, every bar on:\n${results.join('\n')}\n`)
}, 600000)

it('nameplates of every widget, on every unit, as canvas and elements, on lite', async () => {
	setDebugChecks(false)
	const world = await fight()
	world.fog.setRevealed(world.player(PLAYER).team, true)
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const layer = document.createElement('div')
	document.body.append(layer)
	let time = 0
	const layers = (['canvas', 'dom'] as const).map((render) => ({
		render,
		ms: 0,
		plates: new UnitHudLayer(state, session.terrain, heightOf(state), {
			game: { plates: FULL, render, fade: 0 },
			measure: (_font, text) => text.length * 7,
			now: () => time,
			layer
		})
	}))
	const frames = 600
	for (let i = 0; i < frames + 120; i++) {
		for (const snapshot of session.update(FRAME)) state.apply(snapshot)
		time += FRAME
		for (const one of i % 2 ? layers : [...layers].reverse()) {
			const start = performance.now()
			one.plates.collect(session.alpha, new Set(), undefined, true, projectTo)
			if (i >= 120) one.ms += performance.now() - start
		}
	}
	const plated = layer.querySelectorAll('.vg-hud').length
	expect(plated).toBeGreaterThan(0)
	process.stdout.write(
		`LITE NAMEPLATES by render, every widget on every unit (${plated} plates, ${layer.querySelectorAll('*').length} elements): ${layers
			.map((one) => `${one.render} ${(one.ms / frames).toFixed(4)} ms`)
			.join(', ')} a frame\n`
	)
	layer.remove()
	world.dispose()
}, 600000)

// no canvas to paint textures on: one that does nothing
HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
	const canvas = this
	return new Proxy({} as Record<string, unknown>, {
		get: (_target, key) =>
			key === 'canvas'
				? canvas
				: key === 'getImageData'
					? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h })
					: () => ({ addColorStop: () => undefined }),
		set: () => true
	})
} as never
