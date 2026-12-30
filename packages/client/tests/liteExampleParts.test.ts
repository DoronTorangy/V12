/**
 * What the example app's move onto the renderer added to the lite client, where it is pure: the portraits' figures
 * (their bounds, heads and nod, their framing), what attacks send on their way (their flight frame by frame, pinned
 * where it was checked against the old client's, their looks), a look of several models, and the ready-made looks
 */
import type { SideView } from '@v12-engine/render'
import { describe, expect, it } from 'vitest'
import { attackShotOf as clientShotOf, shotWhileBuffed as clientWhileBuffed } from '#client/client/attackLooks'
import { framePortrait, type PortraitSubject } from '#client/client/cinematics/portrait'
import type { EntityView, ProjectileView } from '#client/client/GameState'
import type { ShapeDef, UnitLook } from '#client/client/looks'
import { presetDecals } from '#client/client/mapDecals'
import { chance as clientChance } from '#client/client/render/kit'
import { SHARP_GROUND, TILE_LOOKS } from '#client/client/groundLooks'
import { chance, variantOf, variedInto, visualsOf } from '#client/lite/client/modelUnits'
import { LITE_PRESET_DECALS, LITE_SHARP_GROUND, LITE_TILE_LOOKS } from '#client/lite/client/presets'
import type { LiteRenderKit } from '#client/lite/kit/kit'
import { frameFigure } from '#client/lite/previews/PortraitStage'
import { headOfParts, NOD, nodAt, nodInto, partsBounds, unitFigures } from '#client/lite/previews/unitFigures'
import { LiteProjectiles } from '#client/lite/projectiles/Projectiles'
import { attackShotOf, shotWhileBuffed } from '#client/lite/projectiles/shotLooks'
import { parseSkinnedGlb } from '#client/lite/units/gltfSkin'
import type { Placement, UnitVisual } from '#client/lite/units/looks'
import { keptRenderer, model } from './liteUnitsStage'
import { Quat } from '#client/lite/maths/index'
import { posedWorlds } from '#client/lite/units/skeleton'

const PEASANT: ShapeDef[] = [
	{ shape: 'cylinder', size: [0.5, 0.8, 0.5], offset: [0, 0.4, 0], color: 'team' },
	{ shape: 'sphere', size: [0.38, 0.38, 0.38], offset: [0, 0.98, 0], color: [0.87, 0.68, 0.53] },
	{ shape: 'cone', size: [0.5, 0.22, 0.5], offset: [0, 1.22, 0], color: [0.8, 0.66, 0.32] },
	{ shape: 'box', size: [0.08, 0.08, 0.6], offset: [0.3, 0.6, 0.15], color: [0.45, 0.31, 0.18], tilt: -0.6 }
]

describe('the portraits’ figures', () => {
	it('a type of parts: the head and what sits on it, and its box', () => {
		const found = headOfParts(PEASANT)!
		// the head is the sphere, the hat sits on it, the body and the tool do not
		expect(found.head).toBe(PEASANT[1])
		expect(found.on).toEqual([false, true, true, false])
		// each solid's unit box under its part: from the body's foot to the hat's tip, the tool tilted out to the side
		const ours = partsBounds(PEASANT, 1)
		expect(ours.min[1]).toBeCloseTo(0, 5)
		expect(ours.max[1]).toBeCloseTo(1.22 + 0.11, 5)
		expect(ours.max[0]).toBeGreaterThan(0.3)
		expect(ours.min[0]).toBeCloseTo(-0.25, 5)
	})

	it('a nod: the head’s turn times a yaw and a pitch of the moment', () => {
		const rest = Quat.RotationYawPitchRoll(0.3, -0.2, 0.1)
		for (const time of [0, 0.13, 0.5, 2.7]) {
			const t = time * 9
			const nod = Quat.RotationYawPitchRoll(Math.sin(t * 0.37) * NOD * 0.5, Math.sin(t) * NOD, 0)
			const theirs = rest.multiply(nod)
			const at = nodAt(time)
			const pose = new Float32Array(4)
			nodInto(pose, 0, new Float32Array([rest.x, rest.y, rest.z, rest.w]), at.yaw, at.pitch)
			expect(pose[0]).toBeCloseTo(theirs.x, 6)
			expect(pose[1]).toBeCloseTo(theirs.y, 6)
			expect(pose[2]).toBeCloseTo(theirs.z, 6)
			expect(pose[3]).toBeCloseTo(theirs.w, 6)
		}
	})

	it('a model stands with its skeleton: its head is its head bone’s, its box its file’s, and it is framed as a portrait is', async () => {
		const { renderer, batches, pictures } = keptRenderer()
		const figures = unitFigures(renderer, { modelUrl: (src) => src })
		const def = { src: 'characters/knight.glb', scale: 0.7 }
		const subject: PortraitSubject = { key: 'knight', model: def, framing: {}, zoom: 1, kind: 'unit' }
		const figure = await figures.stand(subject, {} as SideView)
		// a batch a piece, each one copy carrying its row of the stage's poses
		expect(batches.length).toBeGreaterThan(0)
		expect(batches.every((batch) => batch.count === 1 && batch.material.kind.name === batches[0].material.kind.name && batch.options.view !== undefined)).toBe(true)
		// the head: the rig's head node at rest, under the mirroring root and the unit's size (the idle's first pose is near its rest)
		const file = parseSkinnedGlb(model(def.src))
		const node = file.rig.names.findIndex((name) => /head/i.test(name))
		const world = posedWorlds(file.rig, file.rig.rest).subarray(node * 16, node * 16 + 16)
		const theirs = { x: world[12], y: world[13], z: world[14] }
		const head = figure.head!()!
		expect(Math.abs(head[0] - theirs.x * def.scale)).toBeLessThan(0.08)
		expect(Math.abs(head[1] - theirs.y * def.scale)).toBeLessThan(0.08)
		expect(Math.abs(head[2] - theirs.z * def.scale)).toBeLessThan(0.08)
		// its box: the file's at rest, as big as the unit
		const bounds = figure.bounds()
		expect(bounds.min[1]).toBeCloseTo(file.min[1] * def.scale, 5)
		expect(bounds.max[1]).toBeCloseTo(file.max[1] * def.scale, 5)
		expect(bounds.max[0] - bounds.min[0]).toBeCloseTo((file.max[0] - file.min[0]) * def.scale, 5)
		// framed on its head and shoulders, as a portrait of a model with a head is
		const framed = frameFigure(subject, bounds, head)
		expect(framed).toEqual(framePortrait(bounds, head, {}, 1, 'unit'))
		expect(framed.target[1]).toBeGreaterThan(head[1])
		// it talks with no talk clip: its head nods, and its row is written again
		figure.talk!(true)
		figure.update!(0.1)
		figure.dispose()
		expect(batches.every((batch) => batch.gone)).toBe(true)
		figures.dispose()
		// the pictures made for its models (the file's, the plain white) freed with them on the card
		await Promise.resolve()
		expect(pictures.length).toBeGreaterThan(0)
		expect(pictures.every((picture) => picture.gone)).toBe(true)
	})
})

describe('what attacks send on their way', () => {
	const ground = (x: number, z: number) => Math.sin(x * 0.3) * 0.8 + z * 0.05
	const look: UnitLook = { height: 2.2, altitude: 0.5, shapes: [], shot: { color: [1, 0, 0], size: 0.3, arc: 0.5 } }
	const targetLook: UnitLook = { height: 1.6, shapes: [] }
	const shooter = { id: 1, def: { id: 'archer' }, state: { buffs: [] } } as unknown as EntityView
	const target = { id: 2, def: { id: 'grunt' }, state: { buffs: [] } } as unknown as EntityView
	const places = new Map([
		[1, { x: 3, y: ground(3, 4) + 0.5, z: 4 }],
		[2, { x: 14, y: ground(14, 9), z: 9 }]
	])
	const launchPoint = { x: 3.4, y: ground(3, 4) + 2.1, z: 4.3 }

	/** A flight: where the shot is drawn at every frame */
	function fly(projectile: ProjectileView, steps: { x: number; z: number }[], point: boolean): { ours: number[][] } {
		const projectiles = new Map<number, ProjectileView>([[projectile.id, projectile]])
		const entities = new Map([
			[1, shooter],
			[2, target]
		])
		const state = { projectiles, get: (id: number) => entities.get(id), entities }
		const copy = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }
		const kit = {
			state,
			terrain: { heightAt: ground },
			draw: { shape: () => ({ add: () => ({ set: (place: typeof copy) => Object.assign(copy, place), paint() {}, remove() {} }) }) },
			drawn: (id: number) => {
				const at = places.get(id)
				return at && { ...at, visible: true }
			},
			log: { warn() {} }
		} as unknown as LiteRenderKit
		const lite = new LiteProjectiles(kit, {
			visualOf: (entity) => (entity.id === 1 ? look : targetLook) as UnitVisual,
			lookOf: () => look as UnitVisual,
			point: (id, name) => (point && id === 1 && name === 'launch' ? launchPoint : undefined)
		})
		const ours: number[][] = []
		for (const step of steps) {
			projectile.prevX = projectile.x
			projectile.prevZ = projectile.z
			projectile.x = step.x
			projectile.z = step.z
			for (const alpha of [0.25, 0.75, 1]) {
				lite.frame(alpha)
				ours.push([copy.x, copy.y, copy.z, copy.yaw, copy.pitch].map((value) => Math.round(value * 1e5) / 1e5))
			}
		}
		return { ours }
	}
	/** It points where it flies, from its first frame to its last: its heading and its pitch lie between the ways to the frames before and after */
	function pointsWhereItFlies(ours: number[][]): void {
		const between = (value: number, a: number, b: number) => {
			expect(value).toBeGreaterThan(Math.min(a, b) - 0.02)
			expect(value).toBeLessThan(Math.max(a, b) + 0.02)
		}
		const ways = ours.slice(1).map(([x, y, z], i) => {
			const [dx, dy, dz] = [x - ours[i][0], y - ours[i][1], z - ours[i][2]]
			return { yaw: Math.atan2(dx, dz), pitch: -Math.atan2(dy, Math.hypot(dx, dz)) }
		})
		for (let i = 1; i < ways.length; i++) {
			between(ours[i][3], ways[i - 1].yaw, ways[i].yaw)
			between(ours[i][4], ways[i - 1].pitch, ways[i].pitch)
		}
		// up as it leaves, a little steeper than its first stretch; down as it strikes
		expect(ours[0][3]).toBeCloseTo(ways[0].yaw, 2)
		expect(ours[0][4]).toBeLessThan(ways[0].pitch + 0.02)
		expect(ours.at(-1)![4]).toBeGreaterThan(ways.at(-1)!.pitch - 0.02)
	}
	const way = (from: { x: number; z: number }, to: { x: number; z: number }, count: number) =>
		Array.from({ length: count }, (_, i) => ({ x: from.x + ((to.x - from.x) * (i + 1)) / count, z: from.z + ((to.z - from.z) * (i + 1)) / count }))
	const shotOf = (more: Partial<ProjectileView>): ProjectileView =>
		({ id: 7, x: 3, z: 4, prevX: 3, prevZ: 4, source: 1, kind: 'archer', owner: 1, crit: false, damageType: 'physical', seen: 0, ...more }) as ProjectileView

	it('a shot after someone flies from its shooter’s hands to its target’s middle', () => {
		const { ours } = fly(shotOf({ target: 2 }), way({ x: 3, z: 4 }, { x: 14, z: 9 }, 8), false)
		expect(ours.length).toBe(24)
		// at its target's middle as it lands
		expect(ours[23][0]).toBeCloseTo(14, 4)
		expect(ours[23][2]).toBeCloseTo(9, 4)
		pointsWhereItFlies(ours)
		expect(ours).toMatchSnapshot()
	})

	it('from a point of its shooter’s model, straight on to its target from there', () => {
		const { ours } = fly(shotOf({ target: 2 }), way({ x: 3, z: 4 }, { x: 14, z: 9 }, 8), true)
		expect(ours[0].slice(0, 3)).toEqual([launchPoint.x, launchPoint.y, launchPoint.z].map((value) => Math.round(value * 1e5) / 1e5))
		// the same way round all along, from its first frame
		for (const at of ours) expect(at[3]).toBeCloseTo(Math.atan2(14 - launchPoint.x, 9 - launchPoint.z), 4)
		pointsWhereItFlies(ours)
		expect(ours).toMatchSnapshot()
	})

	it('lobbed at a spot, it rises over the way and comes down on the ground there', () => {
		const from = { x: 3, z: 4 }
		const to = { x: 20, z: 2 }
		const { ours } = fly(shotOf({ from, to }), way(from, to, 10), false)
		pointsWhereItFlies(ours)
		expect(ours).toMatchSnapshot()
		expect(Math.max(...ours.map((at) => at[1]))).toBeGreaterThan(ground(11, 3) + 5)
	})

	it('a shot’s look is the client’s: its attack’s over its own, each as a buff changes it', () => {
		const visual: Pick<UnitLook, 'attacks' | 'shot'> = {
			shot: { color: [1, 1, 1], size: 0.2, whileBuff: { burning: { color: [1, 0.4, 0], trail: { color: [1, 0.5, 0], count: 20 } } } },
			attacks: [{ clip: 'a' }, { clip: 'b', shot: { size: 0.5, arc: 0.6 }, whileBuff: { frenzy: { shot: { size: 0.9 } } } }]
		}
		for (const weapon of [0, 1, 2])
			for (const buffs of [[], ['burning'], ['frenzy'], ['frenzy', 'burning']]) {
				expect(attackShotOf(visual, weapon, buffs)).toEqual(clientShotOf(visual, weapon, buffs))
				expect(shotWhileBuffed(visual.shot, buffs)).toEqual(clientWhileBuffed(visual.shot, buffs))
			}
	})
})

describe('the lite client’s own', () => {
	it('a look of several models is one look a model, the same model for the same entity as the client picks', () => {
		const looks = { a: { src: 'trees/a.glb', scale: 1 }, b: { src: 'trees/b.glb', scale: 0.6 }, c: { src: 'trees/c.glb', scale: 1 } }
		const tree = { height: 3, shapes: [], looks, mix: ['a', 'b'], vary: { scale: 0.25, lean: 0.07 } } as unknown as UnitVisual
		const visualOf = visualsOf({ tree, plain: { height: 1, shapes: [] } })
		const entity = (id: number, look?: string) => ({ id, look, scale: 1, def: { id: 'tree' } }) as unknown as EntityView
		for (const id of [1, 2, 3, 50, 977, 4096]) {
			expect(chance(id, 5)).toBe(clientChance(id, 5))
			const mix = ['a', 'b']
			const picked = mix[Math.floor(clientChance(id, 5) * mix.length) % mix.length]
			expect(variantOf(tree as never, entity(id))).toBe(picked)
			expect(visualOf(entity(id))!.model).toBe(looks[picked as 'a'])
			// (one look a model: the units' view keeps its batches by it)
			expect(visualOf(entity(id))).toBe(visualOf(entity(id + 4096 * 0)))
		}
		expect(visualOf(entity(9, 'c'))!.model).toBe(looks.c)
		expect(visualOf({ id: 1, def: { id: 'plain' } } as unknown as EntityView)!.model).toBeUndefined()
		// it stands as the client's statics stand it: turned by its id, leaning, wider or taller than the next
		const place = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, sx: 1, sy: 1, sz: 1 } as Placement
		variedInto({ id: 977, scale: 1 }, { scale: 0.25, lean: 0.07 }, place)
		const width = 1 + (clientChance(977, 1) * 2 - 1) * 0.25
		expect(place.sx).toBeCloseTo(width, 10)
		expect(place.sy).toBeCloseTo(width * (1 + (clientChance(977, 4) * 2 - 1) * 0.25 * 0.6), 10)
		expect(place.yaw).toBeCloseTo(clientChance(977, 2) * Math.PI * 2, 10)
		expect(place.pitch).toBeCloseTo(clientChance(977, 3) * 0.07, 10)
	})

	it('the ready-made looks are the client’s: the tiles, the sharper ground, the marks on the ground', () => {
		expect(LITE_TILE_LOOKS).toEqual(TILE_LOOKS)
		expect(LITE_SHARP_GROUND).toEqual(SHARP_GROUND)
		expect(LITE_PRESET_DECALS).toEqual(presetDecals())
	})
})
