/**
 * What the units keep for the renderer's layers (`lite/units`): a copy's matrix of the frame before and its
 * outline's mark going with it from place to place and from batch to batch, a baked copy's row of the frame before,
 * and a unit's outline on every copy it is drawn with, through a part that leaves, a skeleton given and taken
 */
import { LocalSession } from '@v12-engine/engine'
import type { Outline, Renderer } from '@v12-engine/render'
import { describe, expect, it } from 'vitest'
import { GameState } from '#client/client/GameState'
import type { SeeThroughEntity, SeeThroughSources, SeeThroughThing } from '#client/client/seeThrough'
import type { ModelDef } from '#client/client/looks'
import { glowAmount, glowColour } from '#client/lite/scenery/glow'
import { parseGlb } from '#client/lite/scenery/gltf'
import { Copies } from '#client/lite/units/copies'
import { parseSkinnedGlb } from '#client/lite/units/gltfSkin'
import type { UnitVisual } from '#client/lite/units/looks'
import { SEE_HOLE_FLOATS, SeeThrough, type SeeThroughHost, sharedAt } from '#client/lite/units/seeThrough'
import { MODEL_HOLES_AT, quantizedSkin, UNIT_MODEL, UNIT_PARTS } from '#client/lite/units/shaders'
import { UnitsView } from '#client/lite/units/UnitsView'
import { PLAYER, testWorld } from './helpers'
import { art, type KeptBatch, keptRenderer } from './liteUnitsStage'

const style = (at: number): Outline => ({ colour: [1, 1, 1], width: 2, through: false, glow: false, behind: false, at, remove() {} })
const GOLD = style(0)
const WHITE = style(1)

describe('a batch’s copies and what the layers keep by their place', () => {
	const made = (capacity = 4) => {
		const kept = keptRenderer()
		const material = (kept.renderer as unknown as { kindMaterial(kind: unknown, options: unknown): never }).kindMaterial(UNIT_PARTS, { flags: '' })
		const copies = new Copies(kept.renderer, {} as never, material, capacity, { moving: true })
		const live = (): KeptBatch => kept.batches.filter((batch) => !batch.gone)[0]
		const write = (handle: number, value: number): void => {
			copies.matrices.fill(value, copies.place(handle) * 16, copies.place(handle) * 16 + 16)
			copies.touched()
		}
		const before = (handle: number): number => live().previous![copies.place(handle) * 16]
		return { copies, live, write, before }
	}

	it('takes a copy just added to have been where it is first written, or where it is said to have been', () => {
		const { copies, live, write, before } = made()
		// (a place another copy stood in once: what it left there is not the next one's past)
		live().previous!.fill(99)
		const a = copies.add()
		const b = copies.add()
		write(a, 1)
		write(b, 2)
		copies.past(b, new Float32Array(16).fill(7))
		copies.flush()
		expect([before(a), before(b)]).toEqual([1, 7])
	})

	it('moves a copy’s matrix of the frame before with it into the place of one that left', () => {
		const { copies, live, write, before } = made()
		const [a, b, c] = [copies.add(), copies.add(), copies.add()]
		;[a, b, c].forEach((handle, index) => write(handle, index + 1))
		copies.flush()
		// (as the renderer copies them after a frame the batch moved in)
		live().previous!.set(copies.matrices)
		write(c, 30)
		copies.remove(a)
		expect(copies.place(c)).toBe(0)
		expect(before(c)).toBe(3)
		expect(before(b)).toBe(2)
	})

	it('marks an outlined copy again wherever it is moved, takes the mark of one that left, and carries all of it into the batch made again larger', () => {
		const { copies, live, write, before } = made(4)
		const [a, b, c] = [copies.add(), copies.add(), copies.add()]
		;[a, b, c].forEach((handle, index) => write(handle, index + 1))
		copies.flush()
		copies.outline(c, GOLD, 12)
		copies.outline(a, WHITE, 10)
		expect([...live().outlined]).toEqual([
			[2, { style: GOLD, thing: 12 }],
			[0, { style: WHITE, thing: 10 }]
		])
		// the first leaves: its mark is gone, the last copy's is at the place it took
		copies.remove(a)
		expect([...live().outlined]).toEqual([[0, { style: GOLD, thing: 12 }]])
		expect(copies.outlines).toBe(1)
		// the middle one leaves, whose place nobody outlined takes: nothing changes
		const d = copies.add()
		write(d, 4)
		copies.remove(d)
		expect([...live().outlined]).toEqual([[0, { style: GOLD, thing: 12 }]])
		// made again larger: the marks, the past and the glow on the new batch
		copies.glow([1, 0.5, 0])
		copies.flush()
		live().previous!.set(copies.matrices)
		const first = live()
		const more = [copies.add(), copies.add(), copies.add()]
		more.forEach((handle) => write(handle, 9))
		expect(copies.grown).toBe(1)
		expect(live()).not.toBe(first)
		expect([...live().outlined]).toEqual([[0, { style: GOLD, thing: 12 }]])
		expect(live().glow).toEqual([1, 0.5, 0])
		expect(before(c)).toBe(3)
		// no longer outlined
		copies.outline(c, undefined)
		expect(live().outlined.size).toBe(0)
	})

	it('says a pose changed where no copy moved, and not where one did', () => {
		const { copies, live, write } = made()
		const a = copies.add()
		write(a, 1)
		copies.posedChanged()
		copies.flush()
		expect(live().animated).toBe(0)
		copies.posedChanged()
		copies.flush()
		expect(live().animated).toBe(1)
	})
})

const KNIGHT: ModelDef = { src: 'characters/knight.glb', scale: 0.7 }
const PARTS: UnitVisual = {
	height: 1.8,
	shapes: [
		{ shape: 'cylinder', size: [0.5, 1.2, 0.5], offset: [0, 0.6, 0], color: 'team' },
		{ shape: 'sphere', size: [0.4, 0.4, 0.4], offset: [0, 1.5, 0], color: [1, 0.8, 0.6] }
	]
}

async function stage(looks: Record<string, UnitVisual>, options: Partial<ConstructorParameters<typeof UnitsView>[1]> = {}) {
	const world = await testWorld()
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const kept = keptRenderer()
	const view = new UnitsView(kept.renderer, { ground: session.terrain, state, visualOf: (entity) => looks[entity.def.id], assets: { modelUrl: (src) => src }, aspect: () => 1.5, baked: false, ...options })
	const tick = (dt = 1 / 20) => {
		for (const taken of session.update(dt)) view.sync(state.apply(taken))
		view.frame(session.alpha, dt)
	}
	const camera = (kept.renderer as unknown as { camera: { position: number[]; target: number[] } }).camera
	/** Every mark on a copy that stands, as `thing:kind flags` */
	const marks = () =>
		kept.batches
			.filter((batch) => !batch.gone && batch.count > 0)
			.flatMap((batch) => [...batch.outlined].filter(([copy]) => copy < batch.count).map(([, mark]) => `${mark.thing}:${batch.material.kind.name} ${batch.material.flags}`.trim()))
			.sort()
	return { world, session, state, view, kept, tick, camera, marks }
}

describe('a unit outlined', () => {
	it('marks every part of a unit of parts as one thing, through other units leaving their places, until it is no longer', async () => {
		const { world, view, tick, marks, kept } = await stage({ soldier: PARTS })
		const first = world.spawn('soldier', PLAYER, { x: 20, z: 22 })
		const outlined = world.spawn('soldier', PLAYER, { x: 22, z: 22 })
		const last = world.spawn('soldier', PLAYER, { x: 24, z: 22 })
		tick()
		view.outline(outlined.id, GOLD)
		expect(view.outlineOf(outlined.id)).toBe(GOLD)
		expect(marks()).toEqual([`${outlined.id}:unit parts`, `${outlined.id}:unit parts`])
		// the first unit's copies leave: the last one's move into their places, the outlined one's marks stay its own
		world.kill(first)
		for (let i = 0; i < 20; i++) tick()
		world.kill(last)
		for (let i = 0; i < 20; i++) tick()
		const standing = kept.batches.filter((batch) => !batch.gone && batch.count > 0)
		expect(standing.map((batch) => batch.count)).toEqual([1, 1])
		expect(standing.map((batch) => [...batch.outlined.keys()])).toEqual([[0], [0]])
		// another style: the same copies, marked anew
		view.outline(outlined.id, WHITE)
		expect(standing.every((batch) => batch.outlined.get(0)?.style === WHITE)).toBe(true)
		view.outline(outlined.id, undefined)
		expect(marks()).toEqual([])
	})

	it('goes into the batches of another variant with its unit (half there), and back', async () => {
		const { world, view, tick, marks } = await stage({ soldier: PARTS })
		const unit = world.spawn('soldier', PLAYER, { x: 22, z: 22 })
		tick()
		view.outline(unit.id, GOLD)
		view.setAlpha(unit.id, 0.5)
		tick()
		expect(marks()).toEqual([`${unit.id}:unit parts dither`, `${unit.id}:unit parts dither`])
		view.setAlpha(unit.id, 1)
		tick()
		expect(marks()).toEqual([`${unit.id}:unit parts`, `${unit.id}:unit parts`])
	})

	it('marks a model’s copies once its files are read, as a skeleton and as a baked copy, with no skeleton lent for the line', async () => {
		const { world, view, tick, marks, camera, kept } = await stage({ soldier: { ...PARTS, model: KNIGHT } }, { baked: { near: 20 } })
		const unit = world.spawn('soldier', PLAYER, { x: 24, z: 24 })
		const from = (distance: number) => {
			camera.position = [24, distance * 0.8, 24 - distance * 0.6]
			camera.target = [24, 0, 24]
		}
		from(10)
		tick()
		// outlined while it is still its parts
		view.outline(unit.id, GOLD)
		expect(marks()).toEqual([`${unit.id}:unit parts`, `${unit.id}:unit parts`])
		await view.prepare([KNIGHT])
		tick()
		tick()
		const bodies = () => (view.stats as { bodies: { skeletons: number; copies: number } }).bodies
		expect(bodies()).toMatchObject({ skeletons: 1, copies: 0 })
		expect(marks()).toEqual([`${unit.id}:unit model`])
		// far off: a baked copy, outlined as it is
		from(60)
		for (let i = 0; i < 60; i++) tick(0.05)
		expect(bodies()).toMatchObject({ skeletons: 0, copies: 1 })
		expect(marks()).toEqual([`${unit.id}:unit model baked`])
		// near again: its skeleton back, its mark with it; the batch it left keeps none
		from(10)
		tick()
		tick()
		expect(bodies()).toMatchObject({ skeletons: 1, copies: 0 })
		expect(marks()).toEqual([`${unit.id}:unit model`])
		expect(kept.batches.filter((batch) => batch.material.kind === UNIT_MODEL).reduce((sum, batch) => sum + batch.outlined.size, 0)).toBe(1)
		// gone from the game: its outline with it
		world.kill(unit)
		for (let i = 0; i < 3; i++) tick()
		expect(marks()).toEqual([])
		expect(view.outlineOf(unit.id)).toBeUndefined()
	})
})

describe('a baked copy’s row of the frame before', () => {
	it('is the row it showed a frame ago while its clip plays, and the row it shows once it stops changing', async () => {
		const { world, view, tick, kept, camera } = await stage({ soldier: { ...PARTS, model: KNIGHT, baked: true } })
		world.spawn('soldier', PLAYER, { x: 24, z: 24 })
		camera.position = [24, 8, 16]
		camera.target = [24, 0, 24]
		tick()
		await view.prepare([KNIGHT])
		tick()
		const batch = kept.batches.find((each) => !each.gone && each.count > 0 && each.material.flags.includes('baked'))!
		const row = () => [batch.extra![0], batch.extra![1]]
		// just stood: it was nowhere else
		expect(row()[1]).toBe(row()[0])
		let before = row()[0]
		let moved = 0
		for (let i = 0; i < 6; i++) {
			tick(1 / 30)
			const [now, was] = row()
			if (now !== before) {
				expect(was).toBe(before)
				moved++
			} else expect(was).toBe(now)
			before = now
		}
		expect(moved).toBeGreaterThan(2)
		// held still: the frame after, it was where it is
		view.unitsStand = 'still'
		tick(1 / 30)
		tick(1 / 30)
		expect(row()[1]).toBe(row()[0])
		expect((kept.renderer as Renderer) && batch.animated).toBeGreaterThan(0)
	})
})

describe('what a model glows with', () => {
	it('is its emissive colour times its look\'s say, by day and by night, in the look\'s own colour; nothing where it does not shine', () => {
		expect(glowAmount(undefined, 0.5)).toBe(1)
		expect(glowAmount(0.5, 1)).toBe(0.5)
		expect(glowAmount(false, 1)).toBe(0)
		expect(glowAmount({ day: 0, night: 1 }, 0.25)).toBe(0.25)
		expect(glowAmount({ day: 0.5 }, 1)).toBe(0.5)
		expect(glowColour([0, 0, 0], undefined, 0)).toBeUndefined()
		expect(glowColour([1, 0.5, 0], false, 0)).toBeUndefined()
		expect(glowColour([1, 0.5, 0], { day: 0, night: 1 }, 0)).toBeUndefined()
		expect(glowColour([1, 0.5, 0.25], { day: 0, night: 2, color: [1, 0.5, 0] }, 0.5)).toEqual([1, 0.25, 0])
	})

	it('reads a material\'s emissive colour and its picture of where it shines from a file', () => {
		const mage = parseGlb(art('characters/models/characters/skeleton_mage.glb'))
		const shining = mage.pieces.filter((piece) => piece.material.emissive.some((value) => value > 0))
		expect(shining.map((piece) => piece.material.name)).toEqual(['Glow'])
		const blade = parseGlb(art('weapons/models/weapons/devils_sword.glb'))
		expect(blade.pieces.some((piece) => piece.material.emissiveImage !== undefined)).toBe(true)
	})

	it('gives the batches of a material that shines their glow, again as the night comes, and none to the rest', async () => {
		const MAGE: ModelDef = { src: 'characters/skeleton_mage.glb', scale: 0.7, glow: { day: 0.5, night: 1 } }
		const { world, view, tick, kept } = await stage({ soldier: { ...PARTS, model: MAGE } })
		world.spawn('soldier', PLAYER, { x: 24, z: 24 })
		tick()
		await view.prepare([MAGE])
		tick()
		const drawn = kept.batches.filter((batch) => !batch.gone && batch.count > 0 && batch.material.kind === UNIT_MODEL)
		expect(drawn.length).toBeGreaterThan(1)
		const glowing = drawn.filter((batch) => batch.glow)
		expect(glowing.length).toBe(1)
		const day = [...glowing[0].glow!]
		view.night = 1
		expect(glowing[0].glow!.map((value) => +value.toFixed(4))).toEqual(day.map((value) => +(value * 2).toFixed(4)))
	})

	it('is put out with its picture of where it shines, where its look says it shines black', async () => {
		const flagsOf = async (material?: ModelDef['material']) => {
			const model: ModelDef = { src: 'weapons/devils_sword.glb', scale: 1, ...(material && { material }) }
			const { world, view, tick, kept } = await stage({ soldier: { ...PARTS, model } })
			world.spawn('soldier', PLAYER, { x: 24, z: 24 })
			tick()
			await view.prepare([model])
			tick()
			const drawn = kept.batches.filter((batch) => !batch.gone && batch.count > 0 && batch.material.kind === UNIT_MODEL)
			expect(drawn.length).toBeGreaterThan(0)
			return { shining: drawn.some((batch) => batch.material.flags.includes('shine')), glowing: drawn.some((batch) => batch.glow) }
		}
		expect(await flagsOf()).toEqual({ shining: true, glowing: true })
		expect(await flagsOf({ '*': { emissive: [0, 0, 0] } })).toEqual({ shining: false, glowing: false })
	})
})

describe('what is seen through, beside the client\'s', () => {
	/** A camp of buildings and trees with units walking among them, from a seed */
	const camp = (seed: number) => {
		let state = seed
		const random = (): number => ((state = (state * 1664525 + 1013904223) >>> 0) / 2 ** 32)
		const entities: (SeeThroughEntity & { pos: { x: number; z: number }; size: { radius: number; top: number } })[] = []
		for (let i = 0; i < 90; i++) {
			const kind = i < 30 ? 'unit' : i < 60 ? 'building' : 'tree'
			entities.push({
				id: i + 1,
				owner: i % 3 === 0 ? 2 : 1,
				isUnit: kind === 'unit',
				isBuilding: kind === 'building',
				isResource: kind === 'tree',
				hidden: i === 7,
				inSight: true,
				own: i % 3 !== 0,
				pos: { x: 20 + random() * 30, z: 20 + random() * 30 },
				size: { radius: 0.6 + random() * 2, top: 2 + random() * 5 }
			})
		}
		const eye = { x: 35, y: 26, z: 4 }
		const sources = (): SeeThroughSources => ({
			eye: () => eye,
			entities: () => entities,
			selected: () => new Set([1, 2, 4]),
			friend: (entity) => entity.owner === 1,
			place: (entity, out) => Object.assign(out, { x: entity.pos.x, y: 0.5, z: entity.pos.z, height: 1.8, radius: 0.5 }),
			inView: (x) => x < 46,
			size: (entity) => (entity as (typeof entities)[number]).size,
			ground: () => 0.5
		})
		return { entities, eye, sources, random }
	}

	it('finds the things in the way of the units and eases each, frame for frame (pinned where it was the client’s)', () => {
		for (const [seed, look] of [
			[1, { buildings: true }],
			[2, { buildings: true, trees: false, who: 'allies' as const, fade: 0.5 }],
			[3, { buildings: true, who: 'selected' as const, opacity: 0.1 }],
			[4, {}]
		] as const) {
			const { entities, eye, sources, random } = camp(seed)
			const ours = new SeeThrough()
			ours.look = look
			const shown = new Map<string, number>()
			const host: SeeThroughHost = { ...sources(), show: (thing, share) => void shown.set(`${thing.kind} ${thing.id}`, share) }
			ours.attach(host)
			const faded = (things: readonly SeeThroughThing[]) => things.map((thing) => `${thing.kind} ${thing.id} ${thing.fade.toFixed(5)}`).sort()
			let most = 0
			const frames: string[][] = []
			for (let frame = 0; frame < 40; frame++) {
				// the units walk, the camera slides: things come into the way and leave it
				for (const entity of entities) if (entity.isUnit) entity.pos.x += (random() - 0.5) * 1.5
				eye.x += 0.4
				ours.frame(1 / 30)
				frames.push(faded(ours.occluders))
				most = Math.max(most, ours.occluders.length)
				// each is told how much of it is left: all of it less the fade's share of what the look leaves out
				for (const thing of ours.occluders) expect(shown.get(`${thing.kind} ${thing.id}`)).toBeCloseTo(sharedAt(thing.fade, ours.settings.opacity), 6)
			}
			expect(most).toBeGreaterThan(seed === 4 ? 0 : 2)
			expect({ frames, settings: ours.settings }).toMatchSnapshot()
			// let go of: everything whole again
			ours.dispose()
			expect([...shown.values()].every((share) => share === 1)).toBe(true)
		}
	})

	it('draws a building told it is in the way in the variant that leaves pixels out, and whole again by the plain one', async () => {
		const { world, view, tick, kept } = await stage({ barracks: { ...PARTS, height: 3 } })
		const building = world.spawn('barracks', PLAYER, { x: 24, z: 24 })
		tick()
		const flags = () => [...new Set(kept.batches.filter((batch) => !batch.gone && batch.count > 0).map((batch) => batch.material.flags))]
		expect(flags()).toEqual([''])
		view.seeThrough(building.id, sharedAt(1, 0.3))
		tick()
		expect(flags()).toEqual(['dither'])
		const batch = kept.batches.find((each) => !each.gone && each.count > 0)!
		expect(batch.extra![3]).toBeCloseTo(0.3, 6)
		view.seeThrough(building.id, 1)
		tick()
		expect(flags()).toEqual([''])
	})

	it('cuts holes round the units, frame for frame (pinned where they were the client’s), and tells what is in front to draw them (cutout)', () => {
		for (const [seed, look] of [
			[5, { style: 'cutout' as const, buildings: true }],
			[6, { style: 'cutout' as const, buildings: true, radius: 2.5, opacity: 0.1, fade: 0.5, who: 'allies' as const }]
		] as const) {
			const { entities, eye, sources, random } = camp(seed)
			const ours = new SeeThrough()
			ours.look = look
			const holed = new Map<string, boolean>()
			const holes = { data: new Float32Array(SEE_HOLE_FLOATS), written: 0, write: () => holes.written++ }
			const host: SeeThroughHost = { ...sources(), holes, show: (thing, share, hole) => void holed.set(`${thing.kind} ${thing.id}`, !!hole && share === 1) }
			ours.attach(host)
			let most = 0
			const blocks: number[][] = []
			for (let frame = 0; frame < 40; frame++) {
				for (const entity of entities) if (entity.isUnit) entity.pos.x += (random() - 0.5) * 1.5
				eye.x += 0.4
				ours.frame(1 / 30)
				// the block the shaders read: the share left out, how many, each unit's middle and its hole's radius as eased
				const count = holes.data[1]
				blocks.push(Array.from(holes.data.subarray(0, 4 + count * 4), (value) => Math.round(value * 1e5) / 1e5))
				most = Math.max(most, count)
				// what is in front of them told to draw itself with the holes cut through it, whole
				for (const thing of ours.occluders) expect(holed.get(`${thing.kind} ${thing.id}`)).toBe(thing.fade > 0)
			}
			expect(most).toBeGreaterThan(1)
			expect(holes.written).toBeGreaterThan(0)
			expect(blocks).toMatchSnapshot()
			ours.dispose()
			expect([...holed.values()].every((hole) => !hole)).toBe(true)
		}
	})

	it('draws a building in front of a unit cut round in the variant that binds the holes, and plain again after', async () => {
		const holes = { resource: { holes: true } }
		const { world, view, tick, kept } = await stage({ barracks: { ...PARTS, height: 3 } }, { holes: holes.resource })
		const building = world.spawn('barracks', PLAYER, { x: 24, z: 24 })
		tick()
		const live = () => kept.batches.filter((batch) => !batch.gone && batch.count > 0)
		view.seeThrough(building.id, 1, true)
		tick()
		expect([...new Set(live().map((batch) => batch.material.flags))]).toEqual(['dither hole'])
		expect(live().every((batch) => batch.material.resources?.seeHoles === holes.resource)).toBe(true)
		// its share whole: the pattern leaves out only what the holes say
		expect(live()[0].extra![3]).toBe(1)
		const source = UNIT_PARTS.view('dither hole')
		expect(source).toContain('holeShare(in.world)')
		expect(UNIT_MODEL.view('dither hole')).toContain(`@group(1) @binding(${MODEL_HOLES_AT}) var<uniform> seeHoles`)
		view.seeThrough(building.id, 1)
		tick()
		expect([...new Set(live().map((batch) => batch.material.flags))]).toEqual([''])
	})
})

describe('a skin\'s joints and weights in bytes', () => {
	it('keeps every vertex of the knight moved by a whole matrix (its four weights 255 in all), each share within a part in 255 of what it was', () => {
		const knight = parseSkinnedGlb(art('characters/models/characters/knight.glb'))
		let vertices = 0
		for (const piece of knight.pieces) {
			const { joints, weights } = quantizedSkin(piece.joints, piece.weights)
			expect(joints.length).toBe(piece.joints.length)
			for (let at = 0; at < weights.length; at += 4) {
				expect(weights[at] + weights[at + 1] + weights[at + 2] + weights[at + 3]).toBe(255)
				const sum = piece.weights[at] + piece.weights[at + 1] + piece.weights[at + 2] + piece.weights[at + 3]
				for (let k = at; k < at + 4; k++) {
					expect(joints[k]).toBe(piece.joints[k])
					expect(Math.abs(weights[k] / 255 - piece.weights[k] / sum)).toBeLessThan(1 / 255)
				}
				vertices++
			}
		}
		expect(vertices).toBeGreaterThan(500)
	})
})
