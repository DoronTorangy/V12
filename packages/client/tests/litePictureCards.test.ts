/**
 * The lite twin of `pictureCards.test.ts`, in part: where a picture's card stands and which way it faces
 * (`lite/scenery/place.ts`: `placeCard`, `cardView`, `lookOf`, what `SceneryView` writes a copy of a picture with).
 * The card's own placing: at its model's middle, as big as its model, facing the camera tipped as the views were
 * taken (flat seen from above), carrying the way its thing faces, and the card that casts its shadow flat to the sun.
 * Then the cards of entities drawn at a picture's level (`PictureCards` on Babylon, trees as entities; on lite
 * `UnitsView` with `lite/units/cards.ts`' `EntityCards`, the scenery's own pictures): a card each, one batch for a
 * picture, the finer level till the picture is made, the model again up close, a card gone with its entity, its
 * shadow's card flat to the sun, and the entity still picked by its box.
 */
import { LocalSession } from '@v12-engine/engine'
import { createTestRenderer } from '@v12-engine/render/testing'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GameState } from '#client/client/GameState'
import { PickIndex } from '#client/lite/picking/PickIndex'
import type { UnitVisual } from '#client/lite/units/looks'
import { UnitsView } from '#client/lite/units/UnitsView'
import { PLAYER, testWorld } from './helpers'
import { type DrawnImpostor, SceneryModels } from '#client/lite/scenery/models'
import { IMPOSTOR, IMPOSTOR_ABOVE } from '#client/lite/scenery/shaders'
import { cardView, lookOf, placeCard } from '#client/lite/scenery/place'

const normal = (v: number[]) => {
	const length = Math.hypot(v[0], v[1], v[2])
	return v.map((each) => each / length)
}
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/** A card's face (its +z) and its middle, from its matrix */
const faceOf = (m: Float32Array, at = 0) => normal([m[at + 8], m[at + 9], m[at + 10]])
const middleOf = (m: Float32Array, at = 0) => [m[at + 12], m[at + 13], m[at + 14]]
const sizeOf = (m: Float32Array, at = 0) => Math.hypot(m[at], m[at + 1], m[at + 2])

/** The camera's way of looking from a place to the middle of the world */
const looking = (from: number[]) => normal([-from[0], -from[1], -from[2]])

describe('a picture’s card (pictureCards.test.ts)', () => {
	const pine = { size: 4, middle: 2 }

	it('stands at its middle above its foot, as big as its model drawn, and carries the way its thing faces', () => {
		const out = new Float32Array(32)
		const look = lookOf(looking([0, 30, -30]))
		placeCard({ x: 0, z: 0, yaw: 0, scale: [1, 1, 1] }, 0, pine.size, pine.middle, look, undefined, out, 0)
		placeCard({ x: 10, y: 1, z: 0, yaw: Math.PI, scale: [0.5, 0.5, 0.5] }, 0, pine.size, pine.middle, look, undefined, out, 16)
		expect(middleOf(out, 0)[1]).toBeCloseTo(2)
		expect(middleOf(out, 16)[1]).toBeCloseTo(1 + 2 * 0.5)
		expect(middleOf(out, 16)[0]).toBeCloseTo(10)
		expect(sizeOf(out, 0)).toBeCloseTo(4)
		expect(sizeOf(out, 16)).toBeCloseTo(2)
		// (the views it shows are worked out from the way it faces, as it is drawn)
		expect(cardView(look.pitch, 0)).toBeCloseTo(0)
		expect(cardView(look.pitch, Math.PI)).toBeCloseTo(Math.PI)
		expect(cardView(look.pitch, -Math.PI / 2)).toBeCloseTo((3 * Math.PI) / 2)
	})

	it('stands on the ground for a camera near it, as tall as its model is seen from there', () => {
		// a tree 8 tall and 2 wide, by the sphere around it
		const tall = 8
		const tree = { size: Math.hypot(tall, 2, 2), middle: tall / 2 }
		const taken = (50 * Math.PI) / 180
		const shown = (degrees: number) => {
			const down = (degrees * Math.PI) / 180
			const out = new Float32Array(16)
			placeCard({ x: 0, z: 0, yaw: 0, scale: [1, 1, 1] }, 0, tree.size, tree.middle, { yaw: 0, pitch: down }, undefined, out)
			const stretched = Math.hypot(out[4], out[5], out[6]) / tree.size
			// the model's foot and its top in the picture, from its middle: where they are along the card, and how high the camera sees them
			const half = (tall / 2) * Math.cos(taken) * stretched
			return { stretched, foot: middleOf(out)[1] - half / Math.cos(down), top: middleOf(out)[1] + half / Math.cos(down), facing: faceOf(out)[1] }
		}
		for (const degrees of [0, 5, 10, 25, 40]) {
			const { foot, top, facing } = shown(degrees)
			expect(foot).toBeCloseTo(0)
			expect(top).toBeGreaterThan(tall * 0.9)
			expect(top).toBeLessThan(tall * 1.01)
			// (it faces the camera, tipped as that looks down)
			expect(Math.abs(facing)).toBeCloseTo(Math.sin((degrees * Math.PI) / 180))
		}
		// from where a game is played it is as it was made
		expect(shown(50).stretched).toBeCloseTo(1)
		expect(shown(56).stretched).toBeCloseTo(1, 6)
		// and between the two nothing jumps
		expect(shown(49.9).stretched).toBeCloseTo(1, 1)
	})

	it('casts a card of its own flat to the sun, turned as the sun moves; the view’s card goes by the camera', () => {
		const out = new Float32Array(16)
		const look = lookOf(looking([0, 30, -30]))
		const sun = normal([1, -1, 0])
		placeCard({ x: 0, z: 0, yaw: 0, scale: [1, 1, 1] }, 0, pine.size, pine.middle, look, sun, out)
		// the card's +z, its face, towards the sun
		expect(dot(faceOf(out), sun)).toBeCloseTo(-1)
		const turned = normal([-1, -1, 0])
		placeCard({ x: 0, z: 0, yaw: 0, scale: [1, 1, 1] }, 0, pine.size, pine.middle, look, turned, out)
		expect(dot(faceOf(out), turned)).toBeCloseTo(-1)
		placeCard({ x: 0, z: 0, yaw: 0, scale: [1, 1, 1] }, 0, pine.size, pine.middle, look, undefined, out)
		expect(Math.abs(dot(faceOf(out), turned))).toBeLessThan(0.9)
	})

	it('faces the camera again once it turns, the way its thing faces kept; looking straight down, the view from above, flat', () => {
		const out = new Float32Array(16)
		const thing = { x: 0, z: 0, yaw: 0.5, scale: [1, 1, 1] }
		for (const from of [
			[0, 30, -30],
			[0, 30, 30]
		]) {
			const forward = looking(from)
			const look = lookOf(forward)
			placeCard(thing, 0, pine.size, pine.middle, look, undefined, out)
			expect(dot(faceOf(out), forward)).toBeLessThan(-0.99)
			expect(cardView(look.pitch, thing.yaw)).toBeCloseTo(0.5)
		}
		const down = lookOf(looking([0, 30, 0.01]))
		placeCard(thing, 0, pine.size, pine.middle, down, undefined, out)
		expect(cardView(down.pitch, thing.yaw)).toBeCloseTo(0.5 + IMPOSTOR_ABOVE)
		expect(cardView(down.pitch, thing.yaw)).toBeGreaterThan(32)
		expect(Math.abs(faceOf(out)[1])).toBeGreaterThan(0.99)
	})

})

/** A unit's world on the test renderer, its models read from the shared art (`forest/common_tree_4.glb`) */
async function treesAsEntities(levels: readonly object[]) {
	const renderer = createTestRenderer()
	vi.stubGlobal('fetch', async (url: string) => {
		const path = url.split('?')[0]
		const bytes = readFileSync(fileURLToPath(new URL(`../../assets/groups/${path.slice(0, path.indexOf('/'))}/models/${path}`, import.meta.url)))
		return { ok: true, status: 200, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }
	})
	vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1, close() {} }))
	vi.stubGlobal(
		'ImageData',
		class {
			constructor(
				readonly data: Uint8ClampedArray,
				readonly width: number,
				readonly height: number
			) {}
		}
	)
	// the picture of a model as baked (the test renderer bakes none: it has no card): a square card, the model's size
	const pictures = new Map<string, DrawnImpostor>()
	vi.spyOn(SceneryModels.prototype, 'impostorNow').mockImplementation((src) => pictures.get(src))
	vi.spyOn(SceneryModels.prototype, 'impostor').mockImplementation(async function (this: SceneryModels, model) {
		const made = {
			card: renderer.geometry({ positions: new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), uvs: new Float32Array(8), indices: new Uint32Array([0, 1, 2, 0, 2, 3]) }),
			material: renderer.kindMaterial(IMPOSTOR, { flags: '', bindings: [], resources: {}, backFaceCulling: false }),
			size: Math.max(...model.size),
			middle: model.size[1] / 2,
			baked: { dispose() {} }
		} as unknown as DrawnImpostor
		pictures.set(model.src, made)
		return made
	})
	const world = await testWorld()
	world.fog.setRevealed(PLAYER, true)
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const picks = new PickIndex()
	const look: UnitVisual = { height: 4, shapes: [{ shape: 'cylinder', size: [0.5, 3, 0.5], offset: [0, 1.5, 0], color: [0.3, 0.6, 0.2] }], model: { src: 'forest/common_tree_4.glb', scale: 1 }, detail: levels as UnitVisual['detail'] }
	const units = new UnitsView(renderer, { ground: session.terrain, state, visualOf: (entity) => (entity.def.id === 'soldier' ? look : undefined), assets: { modelUrl: (src) => src, levelsOf: () => [] }, aspect: () => renderer.aspect, picks })
	const from = (distance: number) => Object.assign(renderer.camera, { position: [24, distance * 0.8, 24 - distance * 0.6], target: [24, 0, 24] })
	const tick = () => {
		for (const taken of session.update(1 / 20)) units.sync(state.apply(taken))
		units.frame(session.alpha, 1 / 20)
		renderer.frame(50)
	}
	const settle = async () => {
		for (let i = 0; i < 30; i++) await new Promise((resolve) => setTimeout(resolve, 0))
	}
	const cards = (seen: boolean) => renderer.live((batch) => batch.material.kind.name === 'impostor' && batch.count > 0 && batch.options.seen !== false === seen)
	const models = () => renderer.live((batch) => batch.material.kind.name === 'unit model' && batch.count > 0)
	return { world, units, picks, renderer, from, tick, settle, cards, models }
}

describe('entities at a picture’s level drawn as its cards (pictureCards.test.ts: PictureCards)', () => {
	afterEach(() => {
		vi.unstubAllGlobals()
		vi.restoreAllMocks()
	})
	const LEVELS = [{}, { draw: 'impostor', from: 40 }]

	it('draws a card for each far off among its picture’s, the finer level till the picture is made; its model again up close', async () => {
		const { world, units, from, tick, settle, cards, models } = await treesAsEntities(LEVELS)
		const a = world.spawn('soldier', PLAYER, { x: 24, z: 24 })
		const b = world.spawn('soldier', PLAYER, { x: 28, z: 24 })
		from(10)
		tick()
		await units.prepare([{ src: 'forest/common_tree_4.glb', scale: 1 }])
		tick()
		expect(models().length).toBeGreaterThan(0)
		expect(cards(true)).toEqual([])
		// far off: the finer level while its picture is baked, then its card
		from(80)
		tick()
		expect(models().length).toBeGreaterThan(0)
		await settle()
		tick()
		tick()
		const [view] = cards(true)
		expect(view).toBeDefined()
		// one batch for both, the models out of theirs
		expect(view.count).toBe(2)
		expect(models()).toEqual([])
		expect((units.stats.cards as { cards: number }).cards).toBe(2)
		// each standing at its middle above its foot, the way its thing faces carried (the view it shows: `cardView`)
		const middleY = view.matrices[13]
		expect(middleY).toBeGreaterThan(0.5)
		expect([view.matrices[12], view.matrices[16 + 12]].sort((p, q) => p - q)).toEqual([expect.closeTo(24, 0), expect.closeTo(28, 0)])
		// near again: its model, its card gone
		from(10)
		tick()
		expect(models().length).toBeGreaterThan(0)
		expect(cards(true)).toEqual([])
		// a card goes with its entity
		from(80)
		tick()
		expect(cards(true)[0]?.count).toBe(2)
		world.kill(a)
		for (let i = 0; i < 40; i++) tick()
		expect(cards(true)[0]?.count).toBe(1)
		expect(units.drawn(b.id)).toBeDefined()
	})

	it('casts a card of its own into the shadows alone, flat to the sun, turned as the sun moves', async () => {
		const { world, units, from, tick, settle, cards, renderer } = await treesAsEntities(LEVELS)
		world.spawn('soldier', PLAYER, { x: 24, z: 24 })
		from(80)
		tick()
		await units.prepare([{ src: 'forest/common_tree_4.glb', scale: 1 }])
		tick()
		await settle()
		tick()
		const [cast] = cards(false)
		expect(cast).toBeDefined()
		expect(cast.options).toMatchObject({ seen: false, castsShadows: true })
		expect(cards(true)[0].options).toMatchObject({ castsShadows: false })
		const face = () => normal([cast.matrices[8], cast.matrices[9], cast.matrices[10]])
		const sun = () => normal([...renderer.sun.direction])
		expect(dot(face(), sun())).toBeCloseTo(-1)
		renderer.sun.direction = [-0.6, -0.5, 0.3]
		tick()
		expect(dot(face(), sun())).toBeCloseTo(-1)
	})

	it('is picked as the entity it is: its box stays in the pick index while it is a card', async () => {
		const { world, units, picks, from, tick, settle, cards } = await treesAsEntities(LEVELS)
		const tree = world.spawn('soldier', PLAYER, { x: 24, z: 24 })
		from(10)
		tick()
		await units.prepare([{ src: 'forest/common_tree_4.glb', scale: 1 }])
		tick()
		from(80)
		tick()
		await settle()
		tick()
		tick()
		expect(cards(true).length).toBe(1)
		// a ray down onto it, from above
		const hit = picks.rayHit({ origin: { x: 24, y: 50, z: 24 }, direction: { x: 0, y: -1, z: 0 } }, { kinds: ['unit'], boxes: true })
		expect(hit?.id).toBe(tree.id)
	})
})
