/**
 * The rest of the lite twin of `shotLooks.dom.test.ts` (a shot's look as the client's: `liteExampleParts`): attack shots
 * on the renderer drawn the game's way (`lite/projectiles/Projectiles.ts`, over a kit that keeps what it is asked, as
 * `liteExampleParts`' flights). A shot drawn by the game's own code (`ShotDef.draw`) is made as it leaves, told where it
 * is as it flies and disposed as it lands, and nothing of the client's drawn for it; a shot hidden draws nothing at all
 * (still flown); a weapon's own look (`UnitLook.attacks`) is drawn its way over the unit's shot, with its launch effect.
 */
import { describe, expect, it } from 'vitest'
import type { EntityView, ProjectileView } from '#client/client/GameState'
import type { ShotDrawing, UnitLook } from '#client/client/looks'
import type { LiteRenderKit } from '#client/lite/kit/index'
import { LiteProjectiles } from '#client/lite/projectiles/Projectiles'
import { shotModelsOf } from '#client/lite/projectiles/shotLooks'
import type { UnitVisual } from '#client/lite/units/looks'

const box: UnitLook = { height: 1.8, shapes: [] }

/** An archer at (10, 10) shooting at a soldier at (15, 10), drawn with this look: frames of the shot's flight, then its landing */
function shooting(archer: UnitLook) {
	const shooter = { id: 1, def: { id: 'archer' }, state: { buffs: [] }, facing: 1.5 } as unknown as EntityView
	const target = { id: 2, def: { id: 'soldier' }, state: { buffs: [] } } as unknown as EntityView
	const entities = new Map([
		[1, shooter],
		[2, target]
	])
	const places = new Map([
		[1, { x: 10, y: 0, z: 10 }],
		[2, { x: 15, y: 0, z: 10 }]
	])
	const projectiles = new Map<number, ProjectileView>()
	const state = { projectiles, get: (id: number) => entities.get(id), entities }
	const balls: unknown[] = []
	const played: string[] = []
	/** The way each effect played is turned, by its name */
	const turned: Record<string, number | undefined> = {}
	/** The way what is carried points at each move, and how each model is set (`tumble`: how far it has turned over) */
	const pointed: { rotation?: number; pitch?: number }[] = []
	const set: { yaw: number; pitch: number; tumble?: number }[] = []
	const kit = {
		state,
		terrain: { heightAt: () => 0 },
		draw: { shape: () => ({ add: () => (balls.push(1), { set() {}, paint() {}, remove: () => void balls.pop() }) }) },
		drawn: (id: number) => {
			const at = places.get(id)
			return at && { ...at, visible: true }
		},
		fx: {
			play: (fx: unknown, options?: { rotation?: number }) => (
				(turned[String(fx)] = options?.rotation),
				played.push(String(fx)),
				{ stop() {}, move: (to: object) => void pointed.push(to), params: {}, done: Promise.resolve() }
			),
			stream: () => ({ move() {} }),
			release() {}
		},
		log: { warn() {} }
	} as unknown as LiteRenderKit
	const models = {
		add: () => ({
			set: (_x: number, _y: number, _z: number, yaw: number, pitch: number, _size: number, spun?: { tumble: number }) =>
				void set.push({ yaw, pitch, tumble: spun?.tumble }),
			remove() {}
		}),
		flush() {}
	}
	const shots = new LiteProjectiles(kit, {
		visualOf: (entity) => (entity.id === 1 ? archer : box) as UnitVisual,
		lookOf: () => archer as UnitVisual,
		models: models as never
	})
	shots.sync({ added: [], removed: [], events: [{ type: 'attack', id: 1, weapon: 0 }], landed: [] } as never)
	const shot = {
		id: 7,
		x: 10,
		z: 10,
		prevX: 10,
		prevZ: 10,
		source: 1,
		target: 2,
		kind: 'archer',
		owner: 1,
		crit: false,
		damageType: 'physical',
		seen: 0
	} as unknown as ProjectileView
	projectiles.set(shot.id, shot)
	/** It flies from the archer to the soldier, then lands */
	const fly = () => {
		for (let i = 1; i <= 10; i++) {
			shot.prevX = shot.x
			shot.x = 10 + i * 0.5
			shots.frame(1, 0.1)
		}
		projectiles.delete(shot.id)
		shots.frame(1)
	}
	return { shots, fly, balls, played, turned, pointed, set }
}

describe('attack shots on the renderer (shotLooks.dom.test.ts)', () => {
	it('drawn the game’s way are made as they leave, told where they are as they fly, and disposed as they land', () => {
		const seen: { made: number; moves: { x: number; z: number }[]; disposed: number } = { made: 0, moves: [], disposed: 0 }
		const draw = (): ShotDrawing => {
			seen.made++
			return { move: (at) => void seen.moves.push({ x: at.x, z: at.z }), dispose: () => void seen.disposed++ }
		}
		const { fly, balls, shots } = shooting({ ...box, shot: { draw } })
		let most = 0
		const frame = shots.frame.bind(shots)
		shots.frame = (alpha) => {
			frame(alpha)
			most = Math.max(most, balls.length)
		}
		fly()
		expect([seen.made, seen.disposed]).toEqual([1, 1])
		// on its way from the archer to the soldier
		expect(seen.moves.length).toBeGreaterThan(1)
		expect(seen.moves.at(-1)!.x).toBeGreaterThan(seen.moves[0].x)
		// and nothing of the client's drawn for it
		expect(most).toBe(0)
		expect(shots.count).toBe(0)
	})

	it('hidden draw nothing at all, and are still flown', () => {
		const { fly, balls, shots, played } = shooting({ ...box, shot: { hidden: true, fx: 'fireball' } })
		const frame = shots.frame.bind(shots)
		let flown = 0
		shots.frame = (alpha) => {
			frame(alpha)
			flown = Math.max(flown, shots.count)
			expect(balls).toHaveLength(0)
		}
		fly()
		expect(flown).toBe(1)
		expect(played).toEqual([])
	})

	it('of a weapon’s own look (`UnitLook.attacks`) are drawn its way, over the unit’s shot, with its launch effect', () => {
		let own = 0
		let unit = 0
		const counted = (count: () => void) => (): ShotDrawing => (count(), { move() {}, dispose() {} })
		const { fly, played, turned } = shooting({
			...box,
			shot: { draw: counted(() => unit++) },
			attacks: [{ shot: { draw: counted(() => own++) }, launch: 'muzzle', from: 'launch' }]
		})
		fly()
		expect([own, unit]).toEqual([1, 0])
		expect(played).toContain('muzzle')
		// turned the way the shot goes: a flash goes ahead of the muzzle
		expect(turned.muzzle).toBeCloseTo(Math.PI / 2)
	})

	it('point along their arc, the model and the effect it carries alike: up as they leave, down as they strike', () => {
		const { fly, set, pointed } = shooting({ ...box, shot: { model: 'arrow.glb', arc: 0.4, fx: 'streak' } })
		fly()
		expect(set.every(({ yaw }) => Math.abs(yaw - Math.PI / 2) < 0.001)).toBe(true)
		expect(set[0].pitch).toBeLessThan(-0.3)
		expect(set.at(-1)!.pitch).toBeGreaterThan(0.3)
		expect(pointed.map(({ rotation, pitch }) => [rotation, pitch])).toEqual(set.map(({ yaw, pitch }) => [yaw, pitch]))
	})

	it('turn over as they fly by their `spin`, in turns a second', () => {
		const { fly, set } = shooting({ ...box, shot: { model: 'keg.glb', spin: { tumble: 0.5 } } })
		fly()
		// ten frames of a tenth of a second
		expect(set.at(-1)!.tumble).toBeCloseTo(Math.PI)
		expect(set[4].tumble).toBeCloseTo(Math.PI / 2)
	})

	it('name every model file they may fly as, to be read before the first shot', () => {
		const look: UnitLook = {
			...box,
			shot: { model: 'arrow.glb', whileBuff: { burning: { model: 'fire-arrow.glb' }, hasted: { size: 2 } } },
			attacks: [{ clip: 'Slash' }, { shot: { model: 'bolt.glb' } }, { shot: { fx: 'orb' } }]
		}
		expect(shotModelsOf(look)).toEqual(['arrow.glb', 'fire-arrow.glb', 'bolt.glb'])
		expect(shotModelsOf(undefined)).toEqual([])
	})
})
