/**
 * The lite twins of `formationGhosts.test.ts` and `placementPreview.dom.test.ts`: the hands' marks on the kit of the
 * renderer of our own (`lite/client/marks.ts`), drawn by the test renderer (`@v12-engine/render/testing`). The rings of
 * a right-click dragged, one the size of each unit where it would stand, as many as there are places and the copies
 * made once; the ghost of a building being placed, in the colour of whether it fits and the game's colours, over its
 * cells or cell by cell, and a wall's line of pieces.
 */
import { createRegistry, type Terrain } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { createTestRenderer, type TestBatch } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { LocalSession, siteOf } from '@v12-engine/engine'
import { GameState } from '#client/client/GameState'
import { type GhostModelHost, LiteFormationRings, LitePlacementGhost } from '#client/lite/client/marks'
import { createKitDraw, KIT_FLOATS } from '#client/lite/kit/index'
import { UnitsView } from '#client/lite/units/UnitsView'
import { flatTerrain, PLAYER, testWorld } from './helpers'
import { keptRenderer } from './liteUnitsStage'

function stage() {
	const renderer = createTestRenderer()
	Object.assign(renderer.camera, { position: [10, 30, -10], target: [10, 0, 10] })
	const draw = createKitDraw(renderer)
	/** The kit's copies sent, as a frame's end sends them, and the frame */
	const frame = () => {
		draw.flush()
		renderer.frame()
	}
	return { renderer, draw, frame }
}

/** A copy of a batch: where it stands, its size along x, y and z, and what it carries (colour and alpha, glow) */
function copiesOf(batch: TestBatch) {
	return Array.from({ length: batch.count }, (_, i) => {
		const m = batch.matrices.subarray(i * 16, i * 16 + 16)
		const at = i * KIT_FLOATS
		return {
			position: [m[12], m[13], m[14]],
			scaling: [Math.hypot(m[0], m[1], m[2]), Math.hypot(m[4], m[5], m[6]), Math.hypot(m[8], m[9], m[10])],
			colour: Array.from(batch.extra!.subarray(at, at + 3)),
			alpha: batch.extra![at + 3]
		}
	})
}

/** The height of a batch's shape */
const tallness = (batch: TestBatch) => {
	const { positions } = (batch.geometry as unknown as { data: { positions: Float32Array } }).data
	let low = Infinity
	let high = -Infinity
	for (let i = 1; i < positions.length; i += 3) [low, high] = [Math.min(low, positions[i]), Math.max(high, positions[i])]
	return high - low
}

describe('formation ghosts on the kit (formationGhosts.test.ts)', () => {
	const terrain = { heightAt: (x: number) => x / 10 } as unknown as Terrain

	it('draws a ring at each place, the size of its unit, on the ground there', () => {
		const { renderer, draw, frame } = stage()
		const ghosts = new LiteFormationRings(draw, terrain)
		ghosts.show([
			{ at: { x: 10, z: 4 }, radius: 0.5 },
			{ at: { x: 20, z: 6 }, radius: 1 }
		])
		frame()
		expect(ghosts.shown).toBe(2)
		const [rings] = renderer.live((batch) => batch.count > 0)
		const [a, b] = copiesOf(rings)
		expect(a.position[0]).toBe(10)
		expect(a.position[1]).toBeGreaterThan(1)
		expect(a.position[1]).toBeLessThan(1.5)
		expect(a.scaling[0]).toBeCloseTo(1)
		expect(b.position[2]).toBe(6)
		expect(b.scaling[0]).toBeCloseTo(2)
	})

	it('shows fewer when the group is smaller, makes no more copies than were ever wanted, and none puts them away', () => {
		const { renderer, draw, frame } = stage()
		const ghosts = new LiteFormationRings(draw, terrain)
		const place = (i: number) => ({ at: { x: i, z: 0 }, radius: 0.5 })
		ghosts.show([0, 1, 2, 3].map(place))
		frame()
		const made = { batches: renderer.recorded.batches.length, geometries: renderer.recorded.geometries.length }
		ghosts.show([0, 1].map(place))
		frame()
		expect(renderer.copies()).toBe(2)
		ghosts.show([0, 1, 2, 3].map(place))
		frame()
		expect({ batches: renderer.recorded.batches.length, geometries: renderer.recorded.geometries.length }).toEqual(made)
		expect(renderer.copies()).toBe(4)
		ghosts.show(undefined)
		frame()
		expect(ghosts.shown).toBe(0)
		expect(renderer.copies()).toBe(0)
	})

	it('disposes of what it made: no ring is left drawn', () => {
		const { renderer, draw, frame } = stage()
		const ghosts = new LiteFormationRings(draw, terrain)
		ghosts.show([{ at: { x: 1, z: 1 }, radius: 0.5 }])
		frame()
		ghosts.dispose()
		frame()
		expect(renderer.copies()).toBe(0)
	})
})

const barracks = createRegistry(fixtureGame()).unit('barracks')

/** The ghost's three shapes: the building (lit), its ground whole (unlit, a box a cell), its cells one by one (unlit, flat) */
function ghostOf(look: ConstructorParameters<typeof LitePlacementGhost>[3] = {}) {
	const made = stage()
	// no model in yet: the box of its height
	const ghost = new LitePlacementGhost(made.draw, flatTerrain(32), () => 3, look)
	const shapes = () => {
		made.frame()
		const all = made.renderer.recorded.batches.filter((batch) => !batch.disposed)
		const unlit = all.filter((batch) => batch.material.flags.includes('unlit'))
		return {
			box: all.find((batch) => !batch.material.flags.includes('unlit')),
			cells: unlit.find((batch) => tallness(batch) > 0.5),
			cell: unlit.find((batch) => tallness(batch) < 0.5)
		}
	}
	const shown = (batch: TestBatch | undefined) => (batch ? batch.count : 0)
	return { ...made, ghost, shapes, shown }
}

describe('the placement preview on the kit (placementPreview.dom.test.ts)', () => {
	it('shows a building where it would go, in the colour of whether it fits, over its cells; in the game’s colours', () => {
		const { ghost, shapes, shown } = ghostOf({ fits: [0, 0, 1], blocked: [1, 1, 0] })
		ghost.show(barracks, { x: 10, z: 10 }, true)
		let { box, cells } = shapes()
		expect(shown(box)).toBe(1)
		expect(shown(cells)).toBe(1)
		expect(copiesOf(box!)[0].scaling[0]).toBeCloseTo(barracks.footprint!.w)
		expect(copiesOf(cells!)[0].colour).toEqual([0, 0, 1])
		ghost.show(barracks, { x: 10, z: 10 }, false)
		;({ box, cells } = shapes())
		expect(copiesOf(cells!)[0].colour).toEqual([1, 1, 0])
		ghost.hide()
		;({ box, cells } = shapes())
		expect(shown(box)).toBe(0)
		expect(shown(cells)).toBe(0)
		ghost.dispose()
	})

	it('leaves out the cells where the game says', () => {
		const { ghost, shapes, shown } = ghostOf({ cells: false })
		ghost.show(barracks, { x: 10, z: 10 }, true)
		const { box, cells, cell } = shapes()
		expect(shown(box)).toBe(1)
		expect(shown(cells) + shown(cell)).toBe(0)
	})

	it('draws its cells one by one where the session says which are in the way: those in red, the rest as the whole (RV88)', () => {
		const { ghost, shapes, shown } = ghostOf()
		const { w, d } = barracks.footprint!
		const laid = (red: boolean) => {
			const { cell } = shapes()
			return cell ? copiesOf(cell).filter((copy) => (copy.colour[0] > 0.5) === red).length : 0
		}
		// one cell in the way, the first: it alone in red, the others fit (they are not why)
		ghost.show(
			barracks,
			{ x: 10, z: 10 },
			false,
			Array.from({ length: w * d }, (_, i) => i === 0)
		)
		expect(laid(true)).toBe(1)
		expect(laid(false)).toBe(w * d - 1)
		expect(shown(shapes().cells)).toBe(0)
		// none in the way, and it does not fit all the same (the game's own say): all of them in red
		ghost.show(
			barracks,
			{ x: 10, z: 10 },
			false,
			Array.from({ length: w * d }, () => false)
		)
		expect(laid(true)).toBe(w * d)
		expect(laid(false)).toBe(0)
		// without the cells said: the one flat box, as before
		ghost.show(barracks, { x: 10, z: 10 }, true)
		expect(laid(true) + laid(false)).toBe(0)
		expect(shown(shapes().cells)).toBe(1)
		ghost.hide()
	})

	it('draws a wall being dragged as its line of pieces, each in the colour of whether it fits (RV88)', () => {
		const { ghost, shapes, shown } = ghostOf()
		const piece = { ...barracks, footprint: { w: 1, d: 1 } }
		ghost.showLine(piece, [
			{ point: { x: 4.5, z: 4.5 }, fits: true },
			{ point: { x: 5.5, z: 4.5 }, fits: true },
			{ point: { x: 6.5, z: 4.5 }, fits: false }
		])
		const { box, cell } = shapes()
		const pieces = copiesOf(cell!)
		expect(pieces.filter((copy) => copy.colour[0] < 0.5).map((copy) => copy.position[0])).toEqual([4.5, 5.5])
		expect(pieces.filter((copy) => copy.colour[0] > 0.5).map((copy) => copy.position[0])).toEqual([6.5])
		expect(shown(box)).toBe(0)
		ghost.hide()
		expect(shown(shapes().cell)).toBe(0)
	})
})

describe('the placement preview’s own model (placement.spec.ts: PlacementLook.model)', () => {
	/** A host of props that come in when `arrive` says, and what it was asked */
	function host(models: Record<string, { src: string; scale: number }>) {
		const said: string[] = []
		const waiting: (() => void)[] = []
		const made: GhostModelHost = {
			modelOf: (type) => models[type],
			prop: (model, at) =>
				new Promise((done) =>
					waiting.push(() => {
						const id = -(said.length + 1)
						said.push(`made ${model.src} at ${at.x},${at.z} alpha ${(model.material as Record<string, { alpha: number }>)['*'].alpha}`)
						done({ id, place: (to) => void said.push(`placed ${id} at ${to.x},${to.z}`), remove: () => void said.push(`removed ${id}`) })
					})
				),
			tint: (id, colour) => void said.push(`tinted ${id} ${colour.join(',')}`),
			hide: (id, hidden) => void said.push(`${hidden ? 'hid' : 'showed'} ${id}`)
		}
		const arrive = async () => {
			for (const each of waiting.splice(0)) each()
			await Promise.resolve()
			await Promise.resolve()
		}
		return { made, said, arrive }
	}

	it('draws a building as its own model seen through in the colour of whether it fits, the box while it loads and for none', async () => {
		const made = stage()
		const { made: models, said, arrive } = host({ barracks: { src: 'buildings/barracks.glb', scale: 1 } })
		const ghost = new LitePlacementGhost(made.draw, flatTerrain(32), () => 3, { fits: [0, 0, 1], blocked: [1, 0, 0], opacity: 0.5 }, models)
		const site = (x: number) => {
			const { x: sx, z: sz } = siteOf(barracks, { x, z: 10 })
			return `${sx},${sz}`
		}
		const boxes = () => {
			made.frame()
			return made.renderer.recorded.batches.filter((batch) => !batch.disposed && !batch.material.flags.includes('unlit')).reduce((sum, batch) => sum + batch.count, 0)
		}
		// its model on its way: the box meanwhile
		ghost.show(barracks, { x: 10, z: 10 }, true)
		expect(boxes()).toBe(1)
		await arrive()
		expect(said[0]).toBe(`made buildings/barracks.glb at ${site(10)} alpha 0.5`)
		// in: its model where the building would go, in the colour of fitting, the box gone; the cells as they were
		ghost.show(barracks, { x: 11, z: 10 }, true)
		expect(boxes()).toBe(0)
		expect(ghost.shown).toBeGreaterThan(1)
		expect(said.slice(1)).toEqual(['hid -1', `placed -1 at ${site(11)}`, 'showed -1', 'tinted -1 0,0,1'])
		// moved, still fitting: placed, not tinted again; not fitting: the other colour
		said.length = 0
		ghost.show(barracks, { x: 12, z: 10 }, true)
		ghost.show(barracks, { x: 12, z: 10 }, false)
		expect(said).toEqual([`placed -1 at ${site(12)}`, `placed -1 at ${site(12)}`, 'tinted -1 1,0,0'])
		// a wall's line, hidden, a type with no model: no model shown
		said.length = 0
		ghost.showLine(barracks, [{ point: { x: 4, z: 4 }, fits: true }])
		expect(said).toEqual(['hid -1'])
		const farm = { ...barracks, id: 'farm' }
		ghost.show(farm, { x: 10, z: 10 }, true)
		expect(boxes()).toBe(1)
		// a unit's type put down (the editor's): the box, its model a character's
		ghost.show({ ...barracks, kind: 'unit' }, { x: 10, z: 10 }, true)
		expect(boxes()).toBe(1)
		ghost.dispose()
		expect(said).toContain('removed -1')
	})

	it('draws no model where the look says not (model: false)', async () => {
		const made = stage()
		const { made: models, said } = host({ barracks: { src: 'buildings/barracks.glb', scale: 1 } })
		const ghost = new LitePlacementGhost(made.draw, flatTerrain(32), () => 3, { model: false }, models)
		ghost.show(barracks, { x: 10, z: 10 }, true)
		expect(said).toEqual([])
		ghost.dispose()
	})

	it('is a prop of the units’ view: its model blended, its colour laid over it whole, hidden as it is put away', async () => {
		keptRenderer()
		const world = await testWorld()
		const session = new LocalSession(world, PLAYER)
		const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
		state.apply(session.snapshot())
		const renderer = createTestRenderer()
		Object.assign(renderer.camera, { position: [24, 8, 16], target: [24, 0, 24] })
		const units = new UnitsView(renderer, { ground: session.terrain, state, visualOf: () => undefined, assets: { modelUrl: (src) => src }, aspect: () => renderer.aspect, baked: false })
		const draw = createKitDraw(renderer)
		const ghost = new LitePlacementGhost(draw, session.terrain, () => 3, {}, {
			modelOf: () => ({ src: 'characters/knight.glb', scale: 0.7 }),
			prop: (model, at) => units.prop(model, at),
			tint: (id, colour) => units.tint(id, [...colour], 1),
			hide: (id, hidden) => units.hide(id, hidden)
		})
		const frame = () => {
			units.frame(1, 1 / 60)
			renderer.frame(16)
		}
		ghost.show(barracks, { x: 24, z: 24 }, true)
		for (let i = 0; i < 40 && !renderer.live((batch) => batch.material.blend && batch.count > 0).length; i++) {
			await new Promise((resolve) => setTimeout(resolve, 5))
			ghost.show(barracks, { x: 24, z: 24 }, true)
			frame()
		}
		const blended = () => renderer.live((batch) => batch.material.kind.name === 'unit model' && batch.count > 0)
		expect(blended().length).toBeGreaterThan(0)
		expect(blended().every((batch) => batch.material.blend)).toBe(true)
		ghost.hide()
		frame()
		expect(blended()).toEqual([])
		ghost.dispose()
		units.dispose()
	})
})
