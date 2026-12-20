/**
 * The lite twin of `fx.test.ts`: the effects on the renderer (`lite/fx`, `FxView`) over the test renderer. Effects by
 * name and what they extend, how long they last, a timeline of parts started and ended on time, played on an entity
 * and followed, hidden where the player does not see, knobs read by the parts as they change, the game's own in code,
 * flashes and shakes, lamps given to the renderer and put out over their fade, marks on the ground, the count and the
 * clearing, an effect's offset, an emitter over its part's time (`ParticleDef.over`). Where the old file read
 * Babylon's `ParticleSystem` (its `emitRate`, `layerMask`, `paused`, gradients), this reads the lite system the effect
 * owns in the store (`rate`, `visible`, its count while held, `tint`).
 */
import { describe, expect, it } from 'vitest'
import { type FxDef, fx as helpers } from '#client/client/fx/index'
import { capacityOf, fxLength, liteMake, partLife } from '#client/lite/fx/index'
import type { ParticleSystem } from '#client/lite/fx/particles'
import { burst, run, stream, system } from './liteFxFixture'

const positionOf = (effect: unknown) => {
	const { x, y, z } = (effect as { position: { x: number; y: number; z: number } }).position
	return [x, y, z]
}

describe('effects by name (fx.test.ts)', () => {
	it('are the code’s over the defined over the declared, and what one extends is worked in, its knobs merged deep', () => {
		const { fx } = system()
		fx.defs = {
			fire: { params: { size: 1, color: '#ff8030', smoke: { darkness: 0.4, rate: 5 } }, parts: [{ particles: stream }], tags: ['fire'] },
			'orc.burning': helpers.extend('fire', { size: 1.4, smoke: { darkness: 0.8 } }) as FxDef
		}
		const burning = fx.get('orc.burning')!
		expect(burning.parts).toBe(fx.get('fire')!.parts)
		expect(burning.params).toEqual({ size: 1.4, color: '#ff8030', smoke: { darkness: 0.8, rate: 5 } })
		expect(burning.extends).toBeUndefined()
		fx.define('fire', { params: { size: 3 } })
		expect(fx.get('orc.burning')!.params!.size).toBe(1.4)
		expect(fx.get('orc.burning')!.params!.color).toBeUndefined()
		fx.for = (id) => (id === 'fire' ? { params: { size: 9 }, parts: [] } : undefined)
		expect(fx.get('fire')!.params!.size).toBe(9)
		fx.undefine('fire')
		expect(fx.names()).toEqual(['fire', 'orc.burning'])
	})

	it('does not go round in circles, and one there is none of plays nothing and is over', async () => {
		const { fx } = system()
		fx.defs = { a: { extends: 'b' }, b: { extends: 'a' } }
		expect(fx.get('a')).toBeDefined()
		const nothing = fx.play('nowhere', { at: { x: 1, z: 1 } })
		run(fx, 0.1)
		expect(nothing.alive).toBe(false)
		await nothing.done
	})
})

describe('how long an effect lasts (fx.test.ts)', () => {
	const resolve = () => undefined
	it('is its length, else its parts that end by themselves, for ever once one never does', () => {
		expect(fxLength({ length: 3, parts: [{ particles: stream }] }, {}, resolve)).toBe(3)
		expect(fxLength({ parts: [{ particles: burst, at: 0.4 }, { sound: 'boom' }] }, {}, resolve)).toBeCloseTo(0.9)
		expect(fxLength({ parts: [{ particles: stream }] }, {}, resolve)).toBe(Infinity)
		expect(fxLength({ parts: [{ particles: stream, for: 2, at: 1 }] }, {}, resolve)).toBe(3)
		expect(fxLength({ parts: [{ particles: { rate: (p) => p.rate } }] }, { rate: 0 }, resolve)).toBe(Infinity)
		expect(fxLength({ parts: [{ particles: { rate: 0, lifetime: 1 } }] }, {}, resolve)).toBe(1)
		expect(fxLength({ parts: [{ shake: { strength: 1, time: 0.6 } }] }, {}, resolve)).toBe(0.6)
		expect(fxLength({ parts: [{ light: {} }] }, {}, resolve)).toBe(Infinity)
	})
})

describe('an effect playing (fx.test.ts)', () => {
	it('starts its parts at their moment, and is over once they are', async () => {
		const { fx, calls } = system()
		const blast = fx.play({ parts: [{ shake: 0.5 }, { at: 0.3, sound: { name: 'boom', volume: 0.8 } }] }, { at: { x: 4, z: 5 }, scale: 2 })
		expect(calls.shakes).toEqual([1])
		run(fx, 0.2)
		expect(calls.sounds).toEqual([])
		run(fx, 0.2)
		expect(calls.sounds).toEqual([{ name: 'boom', at: { x: 4, z: 5 }, volume: 0.8 }])
		run(fx, 0.1)
		expect(blast.alive).toBe(false)
		await blast.done
	})

	it('held stands where it is, its time and its particles, with the effects it is made of', () => {
		const { fx, calls } = system()
		fx.defs = { spark: { parts: [{ particles: stream }] } }
		const blast = fx.play({ parts: [{ fx: 'spark' }, { at: 0.3, sound: 'boom' }], length: 0.5 }, { at: { x: 4, z: 5 } })
		expect(blast.length).toBe(0.5)
		run(fx, 0.2)
		blast.hold(true)
		run(fx, 1 / 60)
		expect(blast.held).toBe(true)
		// the spark's, an effect it is made of: not stepped (its particles as they were), still drawn
		const spark = fx.store.live[0]
		const count = spark.count
		expect(count).toBeGreaterThan(0)
		run(fx, 1)
		expect(spark.count).toBe(count)
		expect(spark.visible).toBe(true)
		expect(calls.sounds).toEqual([])
		expect(blast.alive).toBe(true)
		blast.hold(false)
		run(fx, 0.25)
		expect(calls.sounds).toHaveLength(1)
	})

	it('held, then let go, goes on: its particles stepped again', () => {
		const { fx } = system()
		const fire = fx.play({ parts: [{ particles: stream }], length: 5 }, { at: { x: 4, z: 5 } })
		run(fx, 0.2)
		fire.hold(true)
		run(fx, 1 / 60)
		const own = fx.store.live[0]
		const count = own.count
		run(fx, 0.5)
		expect(own.count).toBe(count)
		fire.hold(false)
		run(fx, 0.25)
		expect(own.count).toBeGreaterThan(count)
	})

	it('held, then let go, goes on with the effects it is made of: their particles stepped again', () => {
		const { fx } = system()
		fx.defs = { spark: { parts: [{ particles: stream }] } }
		const blast = fx.play({ parts: [{ fx: 'spark' }], length: 5 }, { at: { x: 4, z: 5 } })
		run(fx, 0.2)
		blast.hold(true)
		run(fx, 1 / 60)
		const spark = fx.store.live[0]
		const count = spark.count
		run(fx, 0.5)
		expect(spark.count).toBe(count)
		blast.hold(false)
		expect(blast.held).toBe(false)
		run(fx, 0.25)
		expect(spark.count).toBeGreaterThan(count)
	})

	it('plays a part only when its knobs say so', () => {
		const { fx, calls } = system()
		const def: FxDef = { params: { size: 1 }, parts: [{ sound: 'small' }, { sound: 'big', when: (p) => p.size > 1.5 }] }
		fx.play(def, { at: { x: 0, z: 0 } })
		fx.play(def, { at: { x: 0, z: 0 }, params: { size: 2 } })
		expect(calls.sounds.map((sound) => sound.name)).toEqual(['small', 'small', 'big'])
	})

	it('plays over and over with `loop`, until it is stopped', () => {
		const { fx, calls } = system()
		const looping = fx.play({ loop: true, length: 0.5, parts: [{ sound: 'tick' }] }, { at: { x: 0, z: 0 } })
		run(fx, 1.6)
		expect(calls.sounds.length).toBe(4)
		looping.stop()
		run(fx, 0.1)
		expect(looping.alive).toBe(false)
	})

	it('follows its entity, and ends with it, or goes on where it was with `stay`', () => {
		const { fx, entities } = system()
		entities.set(7, { x: 1, y: 0, z: 1, visible: true })
		entities.set(8, { x: 1, y: 0, z: 1, visible: true })
		const going = fx.play({ parts: [{ particles: stream }] }, { on: 7, offset: [0, 2, 0] })
		const staying = fx.play({ parts: [{ particles: stream }] }, { on: 8, stay: true })
		entities.set(7, { x: 5, y: 1, z: 6, visible: true })
		run(fx, 0.1)
		expect(positionOf(going)).toEqual([5, 3, 6])
		entities.delete(7)
		entities.delete(8)
		run(fx, 0.2)
		expect(going.alive).toBe(false)
		expect(staying.alive).toBe(true)
		expect(fx.list()).toEqual([staying])
	})

	it('on an entity not drawn yet (made in the same tick, B43), waits for it and starts there; one never drawn is over after a while', () => {
		const { fx, entities, calls } = system()
		const beam = fx.play({ length: 1, parts: [{ particles: stream }, { sound: 'zap' }] }, { on: 7, offset: [0, 1, 0] })
		const never = fx.play({ parts: [{ particles: stream }] }, { on: 9 })
		run(fx, 2 / 60)
		expect(beam.alive).toBe(true)
		expect(fx.stats().systems).toBe(0)
		expect(calls.sounds).toEqual([])
		entities.set(7, { x: 3, y: 0, z: 4, visible: true })
		run(fx, 1 / 60)
		expect(positionOf(beam)).toEqual([3, 1, 4])
		expect(calls.sounds.map((sound) => sound.name)).toEqual(['zap'])
		expect(fx.stats().systems).toBe(1)
		run(fx, 0.9)
		expect(beam.alive).toBe(true)
		expect(never.alive).toBe(false)
		// (its time over, what it let go of ends as it would: real particles here, of a second's life)
		run(fx, 0.2)
		expect(fx.store.live.every((each) => each.stopped)).toBe(true)
		run(fx, 1)
		expect(beam.alive).toBe(false)
	})

	it('played where its entity was, not following it, stays there with its offset, however long; as one left behind', () => {
		const { fx, entities } = system()
		entities.set(7, { x: 1, y: 0, z: 1, visible: true })
		entities.set(8, { x: 2, y: 0, z: 2, visible: true })
		const hit = fx.play({ parts: [{ particles: stream }] }, { on: 7, offset: [0, 1.5, 0], follow: false })
		const left = fx.play({ parts: [{ particles: stream }] }, { on: 8, offset: [0, 1, 0], stay: true })
		entities.delete(8)
		run(fx, 1)
		expect(positionOf(hit)).toEqual([1, 1.5, 1])
		expect(positionOf(left)).toEqual([2, 1, 2])
	})

	it('looping with a length, ends what lasts as long as it each time: as many at once as in one round', () => {
		const { fx } = system()
		const looping = fx.play({ loop: true, length: 0.5, parts: [{ particles: stream }, { light: {} }] }, { at: { x: 0, z: 0 } })
		run(fx, 0.2)
		const once = fx.stats().systems
		// (the rounds before end as their particles do, a second's life here, where Babylon's had none to wait for)
		run(fx, 1.4)
		const settled = fx.stats().systems
		expect(settled).toBeLessThanOrEqual(once + Math.ceil(1 / 0.5))
		run(fx, 2.6)
		expect(fx.stats().systems).toBeLessThanOrEqual(settled)
		expect(fx.store.live.filter((each) => !each.stopped)).toHaveLength(1)
		looping.stop({ mode: 'at-once' })
	})

	it('does not shake the camera from where the player does not see', () => {
		const { fx, calls } = system({ sees: () => false })
		fx.play({ parts: [{ shake: 0.5 }] }, { at: { x: 4, z: 5 } })
		expect(calls.shakes).toEqual([])
	})

	it('is hidden where the player does not see, or while its entity is not seen', () => {
		let seen = false
		const { fx, entities } = system({ sees: () => seen })
		const fire = fx.play({ parts: [{ particles: stream }] }, { at: { x: 2, z: 2 } })
		run(fx, 0.05)
		const systems = () => fx.store.live
		expect(systems()[0].visible).toBe(false)
		seen = true
		run(fx, 0.05)
		expect(systems()[0].visible).toBe(true)
		fire.stop({ mode: 'at-once' })
		entities.set(3, { x: 0, y: 0, z: 0, visible: false })
		fx.play({ parts: [{ particles: stream }] }, { on: 3 })
		run(fx, 0.05)
		expect(systems()[0].visible).toBe(false)
	})

	it('says no sound where the player does not see', () => {
		const { fx, calls } = system({ sees: () => false })
		fx.play({ parts: [{ sound: 'boom' }] }, { at: { x: 1, z: 1 } })
		expect(calls.sounds).toEqual([])
	})

	it('changes as its knobs do: the parts read them again', () => {
		const { fx } = system()
		const fire = fx.play({ params: { rate: 10 }, parts: [{ particles: stream }] }, { at: { x: 0, z: 0 } })
		const made = () => fx.store.live[0]
		expect(made().rate).toBe(10)
		fire.set({ rate: 40 })
		expect(fire.params.rate).toBe(40)
		expect(made().rate).toBe(40)
	})

	it('stops at once, fading, or letting what is alive end', () => {
		const { fx } = system()
		const cut = fx.play({ parts: [{ particles: stream }] }, { at: { x: 0, z: 0 } })
		cut.stop({ mode: 'at-once' })
		expect(cut.alive).toBe(false)
		// put away, stopped, for the next
		expect(fx.store.size).toBe(1)
		const { fx: lit, lamps } = system()
		const faded = lit.play({ parts: [{ particles: stream }, { light: {} }] }, { at: { x: 0, z: 0 } })
		run(lit, 1 / 60)
		const full = lamps[0].intensity
		faded.stop({ mode: 'fade', fade: 0.3 })
		run(lit, 0.15)
		expect(faded.alive).toBe(true)
		expect(lamps[0].intensity).toBeLessThan(full * 0.6)
		run(lit, 0.2)
		expect(faded.alive).toBe(false)
	})

	it('is made of effects, which follow it, take its knobs and stop with it', () => {
		const { fx, calls } = system()
		fx.defs = { boom: { params: { volume: 1 }, parts: [{ sound: 'boom' }, { particles: stream }] } }
		const parent = fx.play({ params: { loud: 0.4 }, parts: [{ fx: 'boom', params: (p) => ({ volume: p.loud }) }] }, { at: { x: 3, z: 3 } })
		expect(calls.sounds).toEqual([{ name: 'boom', at: { x: 3, z: 3 }, volume: undefined }])
		expect(fx.stats().effects).toBe(1)
		parent.move({ at: { x: 9, z: 9 } })
		run(fx, 0.05)
		parent.stop({ mode: 'at-once' })
		run(fx, 0.05)
		expect(fx.stats()).toMatchObject({ effects: 0, systems: 0 })
	})

	it('takes the game’s own, in code, told every frame, its knobs and when to stop', () => {
		const { fx } = system()
		const told: string[] = []
		const playing = fx.play(
			{
				params: { glow: 1 },
				make: liteMake((context) => {
					told.push(`made ${context.params.glow} ${context.anchor.x}`)
					return {
						update: () => void told.push('frame'),
						set: (params) => told.push(`set ${params.glow}`),
						stop: (fade) => told.push(`stop ${fade}`),
						dispose: () => told.push('gone')
					}
				})
			},
			{ at: { x: 2, z: 0 } }
		)
		fx.update(0.1)
		playing.set({ glow: 2 })
		playing.stop({ mode: 'at-once' })
		expect(told).toEqual(['made 1 2', 'frame', 'set 2', 'stop 0', 'gone'])
	})

	it('flashes the entity it is on, and shakes less as its time goes', () => {
		const { fx, calls, entities } = system()
		entities.set(4, { x: 0, y: 0, z: 0, visible: true })
		fx.play({ parts: [{ flash: { color: '#ff0000', time: 0.1 } }, { shake: { strength: 1, time: 0.5 } }] }, { on: 4 })
		run(fx, 0.5)
		expect(calls.flashes).toEqual([{ id: 4, color: [1, 0, 0] }])
		expect(calls.shakes.length).toBeGreaterThan(3)
		expect(calls.shakes.every((strength, i) => i === 0 || strength < calls.shakes[i - 1])).toBe(true)
	})

	it('gives its lights to the renderer, riding with it, and puts them out over their fade', () => {
		const { fx, lamps } = system()
		const flare = fx.play({ parts: [{ light: { color: '#ffb060', intensity: 6, range: 8, fade: 0.5 } }] }, { at: { x: 1, z: 1 } })
		run(fx, 0.1)
		expect(lamps).toHaveLength(1)
		const [lamp] = lamps
		expect([...lamp.colour]).toEqual([1, expect.closeTo(0.69, 2), expect.closeTo(0.376, 2)])
		expect(lamp.intensity).toBeCloseTo(6)
		expect(lamp.range).toBe(8)
		expect(lamp.on).toBe(true)
		expect([lamp.position[0], lamp.position[2]]).toEqual([1, 1])
		flare.move({ at: { x: 3, z: 2 } })
		run(fx, 1 / 60)
		expect([lamp.position[0], lamp.position[2]]).toEqual([3, 2])
		flare.stop()
		run(fx, 0.25)
		expect(lamp.intensity).toBeLessThan(4)
		run(fx, 0.4)
		// out, and kept for the next effect's light
		expect(lamps).toHaveLength(1)
		expect(lamp.on).toBe(false)
		expect(flare.alive).toBe(false)
		fx.play({ parts: [{ light: { intensity: 2 } }] }, { at: { x: 1, z: 1 } })
		run(fx, 0.1)
		expect(lamps).toHaveLength(1)
		expect(lamp.on).toBe(true)
		expect(lamp.intensity).toBeCloseTo(2)
	})

	it('lays marks on the ground that stay after it, fade, and are as many and as long as the quality says', () => {
		let decals = 1
		const { fx } = system({ decals: () => decals })
		fx.play({ parts: [{ decal: { size: 3, time: 10 } }] }, { at: { x: 1, z: 1 } })
		run(fx, 0.1)
		expect(fx.stats()).toMatchObject({ effects: 0, decals: 1 })
		run(fx, 10)
		expect(fx.decals.count).toBe(0)
		decals = 0
		fx.play({ parts: [{ decal: {} }] }, { at: { x: 1, z: 1 } })
		expect(fx.decals.count).toBe(0)
	})

	it('counts what is alive, and clears everything at once', () => {
		const { fx } = system()
		fx.play({ parts: [{ particles: stream }, { particles: burst }] }, { at: { x: 0, z: 0 } })
		fx.play({ parts: [{ particles: stream }] }, { at: { x: 0, z: 0 } })
		expect(fx.stats()).toMatchObject({ effects: 2, systems: 3 })
		fx.clear()
		expect(fx.stats()).toMatchObject({ effects: 0, systems: 0 })
		expect(fx.store.size).toBe(3)
	})
})

describe("an effect's own offset (fx.test.ts)", () => {
	it('plays it that far from where it is played, turned and sized with it', () => {
		const { fx } = system({ groundAt: () => 1 })
		const playing = fx.play({ offset: [1, 0.85, 0], parts: [{ light: { intensity: 1 } }] }, { at: { x: 10, z: 10 }, scale: 2, rotation: Math.PI / 2 })
		fx.update(0.016)
		const [x, y, z] = positionOf(playing)
		expect(x).toBeCloseTo(10)
		expect(y).toBeCloseTo(1 + 1.7)
		expect(z).toBeCloseTo(8)
	})
})

describe('an emitter over its part’s time (fx.test.ts: `ParticleDef.over`)', () => {
	const seen = (fx: ReturnType<typeof system>['fx']): ParticleSystem => fx.store.live[0]
	const radius = (made: ParticleSystem) => (made.emitter as { radius: number }).radius

	it('samples its rate, size, speed and shape, each times what its field says', () => {
		const { fx } = system()
		fx.play(
			{
				parts: [
					{
						for: 2,
						particles: {
							rate: 100,
							speed: [1, 2],
							stretch: 2,
							shape: { type: 'sphere', radius: 2 },
							lifetime: 5,
							over: { rate: [1, 0], size: [1, 3], speed: [0, 2], shape: [0.5, 1.5] }
						}
					}
				]
			},
			{ at: { x: 0, z: 0 }, scale: 2 }
		)
		const made = seen(fx)
		expect(made.rate).toBeCloseTo(100)
		run(fx, 1 / 60)
		expect(made.minPower).toBeCloseTo(0, 1)
		expect(made.minScaleX).toBeCloseTo(2, 1)
		expect(radius(made)).toBeCloseTo(2 * 2 * 0.5, 1)
		run(fx, 1 - 1 / 60)
		expect(made.rate).toBeCloseTo(50, 0)
		expect(made.minPower).toBeCloseTo(1 * 2 * 1, 1)
		expect(made.maxPower).toBeCloseTo(2 * 2 * 1, 1)
		expect(made.minScaleX).toBeCloseTo(2 * 2, 1)
		expect(made.maxScaleX).toBeCloseTo(2 * 2, 1)
		expect(made.minScaleY).toBeCloseTo(2, 1)
		expect(radius(made)).toBeCloseTo(2 * 2, 1)
		run(fx, 0.5)
		expect(made.rate).toBeCloseTo(25, 0)
		expect(radius(made)).toBeCloseTo(2 * 2 * 1.25, 1)
	})

	it('goes by keys between their moments, and a key’s second number is a random between for size and speed', () => {
		const { fx } = system()
		fx.play(
			{
				parts: [
					{
						for: 1,
						particles: {
							rate: 10,
							lifetime: 5,
							over: {
								rate: [
									[0, 0],
									[0.25, 4],
									[1, 2]
								],
								speed: [
									[0, 1, 3],
									[1, 1, 3]
								]
							}
						}
					}
				]
			},
			{ at: { x: 0, z: 0 } }
		)
		const made = seen(fx)
		run(fx, 0.25)
		expect(made.rate).toBeCloseTo(40, 0)
		expect(made.minPower).toBeCloseTo(1)
		expect(made.maxPower).toBeCloseTo(3)
		run(fx, 0.375)
		expect(made.rate).toBeCloseTo(30, 0)
	})

	it('tints those let go of by its colour, times their own', () => {
		const { fx } = system()
		fx.play(
			{ parts: [{ for: 1, particles: { rate: 10, lifetime: 5, color: '#ffffff', alpha: 1, over: { color: ['#ffffff', '#ff000080'] } } }] },
			{ at: { x: 0, z: 0 } }
		)
		const made = seen(fx)
		run(fx, 1 / 60)
		expect(made.tint[1]).toBeCloseTo(1, 1)
		run(fx, 0.5 - 1 / 60)
		expect(made.tint[0]).toBeCloseTo(1)
		expect(made.tint[1]).toBeCloseTo(0.5, 1)
		expect(made.tint[3]).toBeCloseTo(0.75, 1)
		run(fx, 0.45)
		expect(made.tint[1]).toBeCloseTo(0.05, 1)
	})

	it('goes over its `for`, or from where it starts to the end of the effect; with no end it stays at its first key', () => {
		expect(partLife({ for: 2 }, 10, {})).toBe(2)
		expect(partLife({ for: (p) => p.time }, 10, { time: 3 })).toBe(3)
		expect(partLife({ at: 1 }, 4, {})).toBe(3)
		expect(partLife({}, Infinity, {})).toBe(Infinity)
		const within = system()
		within.fx.play({ length: 3, parts: [{ at: 1, particles: { rate: 100, lifetime: 5, over: { rate: [1, 0] } } }] }, { at: { x: 0, z: 0 } })
		run(within.fx, 2)
		expect(Math.abs(seen(within.fx).rate - 50)).toBeLessThan(1)
		const endless = system()
		endless.fx.play({ parts: [{ particles: { rate: 100, lifetime: 1, over: { rate: [0.5, 0] } } }] }, { at: { x: 0, z: 0 } })
		run(endless.fx, 3)
		expect(seen(endless.fx).rate).toBeCloseTo(50)
	})

	it('starts its curves again each time an effect comes round', () => {
		const { fx } = system()
		fx.play({ loop: true, length: 1, parts: [{ particles: { rate: 100, lifetime: 0.1, over: { rate: [1, 0] } } }] }, { at: { x: 0, z: 0 } })
		run(fx, 1.5)
		const now = fx.store.live.filter((each) => !each.stopped && each.rate > 0)
		expect(now).toHaveLength(1)
		expect(now[0].rate).toBeCloseTo(50, 0)
	})

	it('reads the knobs, again as they change, what its fields said kept under it', () => {
		const { fx } = system()
		const playing = fx.play(
			{ params: { end: 3 }, parts: [{ for: 1, particles: { rate: 10, lifetime: 5, speed: 2, over: { speed: (p) => [1, p.end] } } }] },
			{ at: { x: 0, z: 0 } }
		)
		const made = seen(fx)
		run(fx, 0.5)
		expect(made.minPower).toBeCloseTo(4, 1)
		playing.set({ end: 5 })
		run(fx, 1 / 60)
		expect(made.minPower).toBeCloseTo(6.1, 0)
	})

	it('holds as many as the rate comes to at its most', () => {
		expect(capacityOf({ rate: 100, lifetime: 1, over: { rate: [1, 3] } }, {})).toBe(376)
		expect(capacityOf({ rate: 100, lifetime: 1, over: { rate: [0.5, 0] } }, {})).toBe(64)
	})

	it('widens what has no shape of its own too: a ring lying flat', () => {
		const { fx } = system()
		fx.play(
			{ parts: [{ for: 1, particles: { rate: 10, lifetime: 5, billboard: 'flat', shape: { type: 'ring', radius: 2 }, over: { shape: [0, 1] } } }] },
			{ at: { x: 0, z: 0 } }
		)
		const emitter = seen(fx).emitter as { type: 'custom'; position(out: Float64Array): void }
		const out = new Float64Array(3)
		run(fx, 1 / 60)
		emitter.position(out)
		expect(Math.hypot(out[0], out[2])).toBeCloseTo(0, 1)
		run(fx, 0.5 - 1 / 60)
		emitter.position(out)
		expect(Math.hypot(out[0], out[2])).toBeCloseTo(1, 1)
	})

	it('is not an emitter’s of a sub, or one that is no part’s', () => {
		const { fx } = system()
		fx.play(
			{ parts: [{ for: 1, particles: { rate: 10, lifetime: 5, sub: [{ on: 'birth', particles: { rate: 7, lifetime: 1, over: { rate: [0, 0] } } }] } }] },
			{ at: { x: 0, z: 0 } }
		)
		run(fx, 1 / 60)
		// let go from each particle all its life at its own rate, as said: the sub's \`over\` is not what it lets go by
		expect(seen(fx).subs?.[0].count).toBe(7)
	})
})
