/**
 * The joint of a model that aims (`lite/units/aiming.ts`, `AimLook`): its turn from frame to frame, and a tower of a real
 * game: its gun comes round to whom it shoots at, up and down too, and is there as the shot leaves, the rest of it stands
 * the way it was put up, near the camera and among the copies far off, and it goes home after
 */
import { angleDiff, type Entity, LocalSession } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { GameState } from '#client/client/GameState'
import type { AimLook, ModelDef } from '#client/client/looks'
import { aimAt, aimAtRest, aimOf, isAiming, stepAim } from '#client/lite/units/aiming'
import type { UnitVisual } from '#client/lite/units/looks'
import { UnitsView } from '#client/lite/units/UnitsView'
import { ENEMY, PLAYER, testWorld } from './helpers'
import { keptRenderer } from './liteUnitsStage'

const FRAME = 1 / 60

describe('the turn of a joint that aims', () => {
	const look = aimOf({ joint: 'gun', speed: 4, pitch: 0.5, hold: 1 })!

	it('is on its foe by the blow, however far round that is, with no jump on the way', () => {
		const aim = aimAtRest(0)
		aimAt(aim, look, undefined, 3, 0.3)
		let last = 0
		for (let time = 0; time < 0.3; time += FRAME) {
			stepAim(aim, look, 0, FRAME)
			expect(Math.abs(aim.yaw - last)).toBeLessThan(0.6)
			last = aim.yaw
		}
		expect(aim.yaw).toBeCloseTo(3, 2)
	})

	it('goes the short way round, no faster than its look says when there is time, and tips no further than it may', () => {
		const aim = aimAtRest(0)
		aimAt(aim, look, undefined, -2, 5)
		aim.toPitch = 1
		for (let time = 0; time < 1; time += FRAME) {
			// (it points 2 from the world's ahead as it rests: 2.28 the other way is nearer than 4 back)
			stepAim(aim, look, 2, FRAME)
			expect(aim.rate).toBeLessThanOrEqual(4 + 1e-9)
			expect(aim.yaw).toBeGreaterThan(0)
		}
		expect(aim.yaw).toBeCloseTo(Math.PI * 2 - 4, 2)
		expect(aim.pitch).toBeCloseTo(0.5, 2)
	})

	it('goes home a while after, and is then done', () => {
		const aim = aimAtRest(0)
		aimAt(aim, look, undefined, 1, 0.3)
		for (let time = 0; time < 1.2; time += FRAME) stepAim(aim, look, 0, FRAME)
		expect(aim.yaw).toBeCloseTo(1, 2)
		for (let time = 0; time < 3; time += FRAME) stepAim(aim, look, 0, FRAME)
		expect(aim).toMatchObject({ yaw: 0, pitch: 0 })
		expect(isAiming(aim)).toBe(false)
	})
})

/** A knight for a tower: its chest the gun, a mouth a cell ahead of it. It stands in its idle as it shoots */
const GUN: ModelDef = {
	src: 'characters/knight.glb',
	animationsFrom: 'characters/rig_medium_clips.glb',
	scale: 1,
	turn: Math.PI,
	animations: { attack: 'Idle_A' },
	points: { launch: { at: 'chest', offset: [0, 0, 1] } }
} as ModelDef

type Drawn = { stands?: number; place: { yaw: number }; body: { kind: string } }

async function tower(aim: AimLook, options: { facing?: number; baked?: UnitVisual['baked']; altitude?: number } = {}) {
	const world = await testWorld()
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const looks: Record<string, UnitVisual> = {
		tower: { height: 2, shapes: [], model: GUN, aim, baked: options.baked },
		soldier: { height: 1.8, shapes: [], altitude: options.altitude }
	}
	const view = new UnitsView(keptRenderer().renderer, {
		ground: session.terrain,
		state,
		visualOf: (entity) => looks[entity.def.id],
		assets: { modelUrl: (src) => src },
		aspect: () => 1.5
	})
	const tick = () => {
		for (const taken of session.update(1 / 20)) view.sync(state.apply(taken))
		for (let i = 0; i < 3; i++) view.frame(session.alpha, FRAME)
	}
	const one = world.spawn('tower', PLAYER, { x: 24, z: 24 }, { facing: options.facing ?? 0 })
	tick()
	await view.prepare([GUN])
	tick()
	const record = () => (view as unknown as { records: Map<number, Drawn> }).records.get(one.id)!
	/** The way its mouth points now: from its gun to it */
	const mouth = () => {
		const [from, to] = [{ ...view.point(one.id, 'chest')! }, { ...view.point(one.id, 'launch')! }]
		return { yaw: Math.atan2(to.x - from.x, to.z - from.z), up: (to.y - from.y) / Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) }
	}
	/** Goes on until a shot of it is in the air */
	const shoots = (at: Entity) => {
		session.send({ type: 'order', entities: [one.id], order: { type: 'attack', target: at.id }, queue: false })
		for (let i = 0; i < 60 && !state.projectiles.size; i++) tick()
		expect(state.projectiles.size).toBeGreaterThan(0)
	}
	return { world, view, one, tick, record, mouth, shoots }
}

const WAYS = { north: [0, 5], east: [5, 0], south: [0, -5], west: [-5, 0] } as const

describe('a tower whose gun aims', () => {
	for (const [way, [dx, dz]] of Object.entries(WAYS))
		for (const baked of [false, { near: 0 }] as const)
			it(`shoots ${way} out of a mouth turned there, itself standing as it was put up${baked ? ', a copy far off' : ''}`, async () => {
				const { world, one, tick, record, mouth, shoots } = await tower({ joint: 'chest' }, { baked })
				const kind = baked ? 'crowd' : 'skeleton'
				expect(record().body.kind).toBe(kind)
				const home = mouth().yaw
				const foe = world.spawn('soldier', ENEMY, { x: one.pos.x + dx, z: one.pos.z + dz })
				shoots(foe)
				const to = Math.atan2(foe.pos.x - one.pos.x, foe.pos.z - one.pos.z)
				expect(Math.abs(angleDiff(mouth().yaw, to))).toBeLessThan(0.15)
				expect(record().place.yaw).toBe(0)
				// and home again, drawn as it was before
				world.kill(foe)
				for (let i = 0; i < 200; i++) tick()
				expect(Math.abs(angleDiff(mouth().yaw, home))).toBeLessThan(0.15)
				expect(record().body.kind).toBe(kind)
			})

	it('tips up to a flyer where its look lets it, and not where it does not', async () => {
		const up: number[] = []
		for (const pitch of [undefined, 1]) {
			const { world, one, mouth, shoots } = await tower({ joint: 'chest', pitch }, { altitude: 4 })
			const before = mouth().up
			shoots(world.spawn('soldier', ENEMY, { x: one.pos.x + 5, z: one.pos.z }))
			up.push(mouth().up - before)
		}
		expect(Math.abs(up[0])).toBeLessThan(0.1)
		expect(up[1]).toBeGreaterThan(0.35)
	})

	it('stands the way it was first seen to, one put up turned as well, or the way its look says', async () => {
		const turned = await tower({ joint: 'chest' }, { facing: Math.PI })
		turned.shoots(turned.world.spawn('soldier', ENEMY, { x: turned.one.pos.x + 5, z: turned.one.pos.z }))
		expect(turned.record().place.yaw).toBeCloseTo(Math.PI, 5)
		expect(Math.abs(angleDiff(turned.mouth().yaw, Math.PI / 2))).toBeLessThan(0.15)
		// one that names no joint stands too, and nothing of it turns
		const whole = await tower({})
		const before = whole.mouth().yaw
		whole.shoots(whole.world.spawn('soldier', ENEMY, { x: whole.one.pos.x + 5, z: whole.one.pos.z }))
		expect(whole.record().place.yaw).toBe(0)
		expect(Math.abs(angleDiff(whole.mouth().yaw, before))).toBeLessThan(0.15)
		const said = await tower({ joint: 'chest', stands: (faced) => Math.round(faced) }, { facing: 1.2 })
		expect(said.record().place.yaw).toBe(1)
	})
})
