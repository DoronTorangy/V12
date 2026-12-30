/**
 * The rest of the lite twin of `fxParticles.test.ts` (every preset played from a seed: `liteParticles`): a
 * `ParticleDef` made into the lite system as it says (`lite/fx/run.ts` `ParticleRun`), and effects kept to what they
 * cost (`FxView`, over the test renderer). As many as its rate, bursts and lifetime need, a part at a lower quality;
 * every field put on the system at the scale it is played; its knobs read again without being made again; darker at
 * night where it is lit; bursts on time, then its rate; emitters on its particles, and lying flat facing up. Systems
 * taken from the store by size and put on one reused with nothing of the one before kept; none stepped nor drawn off
 * the screen or out of range, back as they come into view; a burst out of view makes nothing, a stream waits there;
 * fewer far off, as the detail and the effect say; decided in code (`pick`); past the budget the least important and
 * farthest go first; an effect with a seed the same every time, the page's random left as it was.
 *
 * Obsolete on lite: a system on the GPU or the CPU (`onGpu`, `ParticleRun.gpu`): the renderer's particles are worked out
 * on the CPU, one stream for all.
 *
 * An effect's model part (`model`): a copy of the model (the units' view's prop, `host.model`) where the part is,
 * turned and spun, sized by its curve times the effect's size, faded in, faded or sunk at its end, its clip played,
 * put away for the next and taken again; refused by name where nothing draws models.
 */
import { describe, expect, it } from 'vitest'
import type { FxDef, ParticleDef } from '#client/client/fx/index'
import { pooledCapacity } from '#client/client/fx/pool'
import type { FxModelCopy } from '#client/lite/fx/FxView'
import { BLEND, FACING, type ParticleSystem } from '#client/lite/fx/particles'
import { capacityOf, ParticleRun } from '#client/lite/fx/run'
import { burst, run, stream, system } from './liteFxFixture'

const play = { scale: 1, rotation: 0, random: Math.random }

/** A run of particles on the effects' own host, the wind blowing along x, at a quality and a light of the test's */
function particles(def: ParticleDef, params = {}, options: { amount?: number; light?: () => number; scale?: number } = {}) {
	const { fx } = system({ wind: () => ({ x: 1, z: 0, strength: 1, blowing: true }), amount: () => options.amount ?? 1, light: options.light })
	const made = new ParticleRun(def, params, fx.particleHost as never, { ...play, scale: options.scale ?? 1 }, { x: 1, y: 2, z: 3 })
	return made
}

/** The word a particle of a def is drawn with (`ParticleSystem.write`) */
function wordOf(def: ParticleDef, scale?: number): number {
	const made = particles({ ...def, bursts: [{ at: 0, count: 1 }], lifetime: 1 }, {}, { scale })
	made.frame(0.1)
	const floats = new Float32Array(16)
	const words = new Uint32Array(floats.buffer)
	made.system.write(floats, words, 0, 1)
	made.dispose()
	return words[13]
}

describe('particles as a def says (fxParticles.test.ts)', () => {
	it('holds as many as its rate, bursts and lifetime need, a part of them at a lower quality', () => {
		expect(capacityOf({ rate: 100, lifetime: [1, 2] }, {})).toBe(251)
		expect(
			capacityOf(
				{
					bursts: [
						{ at: 0, count: 50 },
						{ at: 1, count: 30 }
					]
				},
				{}
			)
		).toBe(81)
		expect(capacityOf({ rate: 100, lifetime: 2 }, {}, 0.5)).toBe(126)
		expect(capacityOf({ capacity: 64, rate: 1000 }, {})).toBe(64)
	})

	it('is the system with every field put on it, at the scale it is played', () => {
		const def: ParticleDef = {
			shape: { type: 'sphere', radius: 0.5 },
			rate: 40,
			lifetime: [0.5, 1.5],
			speed: [1, 2],
			gravity: 2,
			size: [0.2, 1],
			color: [
				[0, '#ffffff'],
				[1, '#ff000080']
			],
			alpha: [1, 0.5],
			angle: [0, 6],
			rotation: 2,
			velocity: [1, 0.2],
			drag: 0.4,
			blend: 'alpha',
			billboard: 'stretched',
			stretch: [2, 3],
			wind: 1
		}
		const made = particles(def, {}, { amount: 0.5, scale: 2 })
		made.frame(0)
		const s = made.system
		expect(s.rate).toBe(20)
		expect([s.minLife, s.maxLife]).toEqual([0.5, 1.5])
		expect([s.minPower, s.maxPower]).toEqual([2, 4])
		expect(Array.from(s.sizeKeys!)).toEqual([0, 0.4, 0.4, 1, 2, 2])
		expect(Array.from(s.colourTimes)).toEqual([0, 1])
		expect(s.colours[4]).toBe(1)
		expect(s.colours[7]).toBeCloseTo(0.5 * 0.5, 2)
		expect([s.minAngle, s.maxAngle]).toEqual([0, 6])
		expect([s.minSpin, s.maxSpin]).toEqual([2, 2])
		expect(s.velocityKeys!.length / 3).toBe(2)
		expect(s.dragKeys!.length / 3).toBe(2)
		expect(s.blend).toBe(BLEND.alpha)
		expect(s.facing).toBe(FACING.stretched)
		expect([s.minScaleY, s.maxScaleY]).toEqual([2, 3])
		// pulled down, and along the wind
		expect(s.gy).toBe(-4)
		expect(s.gx).toBeGreaterThan(0)
		expect([s.ex, s.ey, s.ez]).toEqual([1, 2, 3])
		made.dispose()
	})

	it('is eaten away in place of fading where it says so, and only there', () => {
		expect(wordOf({ erode: true }) & 8192).toBe(8192)
		expect(wordOf({}) & 8192).toBe(0)
	})

	it('is tested so many cells nearer to the eye where it says so, more as the effect is larger, and no more than there is room for', () => {
		const front = (cells?: number, scale?: number) => (wordOf({ front: cells }, scale) >>> 14) / 16
		expect(front()).toBe(0)
		expect(front(1.5)).toBe(1.5)
		expect(front(1.5, 2)).toBe(3)
		expect(front(400)).toBe(255 / 16)
	})

	it('reads its knobs, and again when they change, without being made again', () => {
		const made = particles({ rate: (p) => p.rate as number, color: (p) => p.color as string }, { rate: 5, color: '#00ff00' })
		const s = made.system
		expect(s.colours[1]).toBe(1)
		made.set({ rate: 9, color: '#0000ff' })
		expect(made.system).toBe(s)
		expect(s.rate).toBe(9)
		expect([s.colours[1], s.colours[2]]).toEqual([0, 1])
	})

	it('is darker at night when it is lit, as the light changes', () => {
		let light = 1
		const made = particles({ rate: 1, lit: true, color: '#ffffff' }, {}, { light: () => light })
		made.frame(0.1)
		expect(made.system.level).toBe(1)
		light = 0
		made.frame(0.1)
		expect(made.system.level).toBeCloseTo(0.55)
	})

	it('bursts on time, then goes on at its rate', () => {
		const made = particles({
			rate: 10,
			bursts: [
				{ at: 0, count: 30 },
				{ at: 0.5, count: 10 }
			]
		})
		const s = made.system
		const manual: number[] = []
		const step = s.step.bind(s)
		s.step = ((...args: Parameters<typeof s.step>) => (manual.push(s.manual), step(...args))) as typeof s.step
		made.frame(0.01)
		made.frame(0.1)
		made.frame(0.5)
		expect(manual).toEqual([30, -1, 10])
	})

	it('starts particles off its own when it says so, and lies flat facing up', () => {
		const made = particles({ rate: 4, sub: [{ on: 'death', particles: burst }] })
		expect(made.system.subs).toHaveLength(1)
		const flat = particles({ rate: 4, billboard: 'flat', shape: 'ring', gravity: 1, wind: 1 })
		expect(flat.system.facing).toBe(FACING.flat)
		// facing up: they go up or down only, whatever the wind
		expect([Array.from(flat.system.way1), Array.from(flat.system.way2)]).toEqual([
			[0, 1, 0],
			[0, 1, 0]
		])
		expect([flat.system.gx, flat.system.gz]).toEqual([0, 0])
	})
})

describe('effects kept to what they cost (fxParticles.test.ts, A2)', () => {
	it('take their systems from the store, by size, rather than making them again', () => {
		const { fx } = system()
		for (let i = 0; i < 5; i++) {
			const each = fx.play({ parts: [{ particles: stream }, { particles: { ...burst } }] }, { at: { x: 0, z: 0 } })
			each.stop({ mode: 'at-once' })
		}
		expect([fx.store.made, fx.store.reused]).toEqual([2, 8])
		expect(pooledCapacity(13)).toBe(16)
		expect(pooledCapacity(130)).toBe(256)
	})

	it('is put on a reused system with nothing of the one before kept', () => {
		const { fx } = system()
		const first = fx.play({ parts: [{ particles: { rate: 5, rotation: 3, prewarm: 1, size: 0.5, blend: 'alpha' } }] }, { at: { x: 0, z: 0 } })
		const was = fx.store.live[0]
		first.stop({ mode: 'at-once' })
		fx.play({ parts: [{ particles: { rate: 7 } }] }, { at: { x: 0, z: 0 } })
		const made = fx.store.live[0]
		expect(made).toBe(was)
		expect([made.rate, made.minSpin, made.maxSpin, made.blend, made.count, made.stopped]).toEqual([7, 0, 0, BLEND.add, 0, false])
	})

	it('are not stepped nor drawn off the screen or out of range, and come back as they come into view', () => {
		const { fx, renderer } = system({ focus: () => ({ x: 0, z: 0 }) })
		Object.assign(renderer.camera, { position: [0, 10, -10], target: [0, 0, 0] })
		renderer.frame()
		fx.play({ parts: [{ particles: stream }] }, { at: { x: 0, z: 0 } })
		fx.play({ parts: [{ particles: stream }] }, { at: { x: 0, z: -40 } })
		const far = fx.play({ range: 20, parts: [{ particles: stream }] }, { at: { x: 0, z: 30 } })
		run(fx, 0.5)
		const systems = [...fx.store.live] as ParticleSystem[]
		expect(systems.map((made) => made.count > 0)).toEqual([true, false, false])
		expect(systems.map((made) => made.visible)).toEqual([true, false, false])
		far.move({ at: { x: 0, z: 5 } })
		run(fx, 0.5)
		expect(systems[2].count).toBeGreaterThan(0)
		expect(systems[2].visible).toBe(true)
	})

	it('make nothing of a burst that goes off out of view, and what keeps coming waits there', () => {
		const { fx, renderer } = system()
		renderer.frame()
		const behind = { x: 0, y: 10, z: -60 }
		fx.play({ parts: [{ particles: burst }] }, { at: behind })
		fx.play({ parts: [{ particles: stream }] }, { at: behind })
		run(fx, 0.5)
		expect(fx.store.live.map((made) => made.count)).toEqual(fx.store.live.map(() => 0))
		expect(fx.list()[1].alive).toBe(true)
	})

	it('make fewer particles far from the camera, down to the least, as the detail and the effect say', () => {
		const { fx, renderer } = system()
		Object.assign(renderer.camera, { position: [0, 0, 0], target: [0, 0, 1] })
		renderer.frame()
		fx.detail = { full: 10, far: 50, least: 0.2, range: 1000 }
		const rate = (z: number, def: FxDef = { parts: [{ particles: { rate: 100 } }] }) => {
			const playing = fx.play(def, { at: { x: 0, y: 0, z } })
			run(fx, 0.05)
			const made = fx.store.live.find((each) => each.ez === z)!
			const emit = made.rate
			playing.stop({ mode: 'at-once' })
			return emit
		}
		expect(rate(5)).toBe(100)
		expect(rate(30)).toBeCloseTo(60)
		expect(rate(80)).toBeCloseTo(20)
		// the effect's own over the system's, and the quality's detail over both
		expect(rate(30, { detail: { full: 40 }, parts: [{ particles: { rate: 100 } }] })).toBe(100)
		fx.detailScale = () => 0.5
		expect(rate(30)).toBeCloseTo(20)
	})

	it('are decided in code by distance where the game says (`pick`), none for not played', () => {
		const { fx, renderer } = system()
		renderer.frame()
		fx.pick = (_effect, context) => (context.distance > 5 ? 0 : 0.5)
		fx.play({ parts: [{ particles: { rate: 100 } }] }, { at: { x: 0, y: 10, z: -10 } })
		run(fx, 0.05)
		const made = fx.store.live[0]
		expect(made.rate).toBe(50)
		fx.list()[0].move({ at: { x: 50, y: 0, z: 50 } })
		run(fx, 0.05)
		const count = made.count
		run(fx, 0.5)
		expect([made.visible, made.count]).toEqual([false, count])
	})

	it('past the budget, the least important and farthest go first', () => {
		const { fx, renderer } = system()
		renderer.frame()
		fx.budget = { particles: 1e6, systems: 1e6, lights: 2, effects: 1e6 }
		const kept = fx.play({ priority: 1, parts: [{ light: {} }] }, { at: { x: 100, y: 0, z: 100 } })
		const near = fx.play({ parts: [{ light: {} }] }, { at: { x: 0, y: 10, z: -9 } })
		const farther = fx.play({ parts: [{ light: {} }] }, { at: { x: 20, y: 0, z: 20 } })
		run(fx, 0.05)
		expect([kept.alive, near.alive, farther.alive]).toEqual([true, true, false])
		expect(fx.dropped).toBe(1)
	})
})

describe('an effect’s model part (fxParticles.test.ts)', () => {
	/** Copies as the units' view's props are, each with what was done to it */
	const copies = () => {
		const made: (FxModelCopy & { src: string; at: { x: number; z: number; facing?: number }; played: string[]; removed: boolean })[] = []
		const model = async (src: string) => {
			const copy = {
				src,
				at: { x: 0, z: 0 } as { x: number; z: number; facing?: number },
				played: [] as string[],
				removed: false,
				root: { position: { y: 0 } },
				under: 0,
				scale: 1,
				alpha: 1,
				visible: true,
				tall: 2,
				place: (at: { x: number; z: number }, facing?: number) => void (copy.at = { ...at, facing }),
				play: (clip: string, loop?: boolean) => (copy.played.push(`${clip}${loop ? ' loop' : ''}`), true),
				remove: () => void (copy.removed = true)
			}
			made.push(copy)
			return copy
		}
		return { made, model }
	}
	const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

	it('places a copy of the model with the part, sized, spun and faded in, its clip played, faded out at its end and put away for the next', async () => {
		const { made, model } = copies()
		const { fx } = system({ model })
		const def: FxDef = { parts: [{ model: { src: 'props/ruin.glb', clip: 'Rise', scale: [1, 3], fadeIn: 1, fade: 2, turn: 0.5, spin: 1 }, for: 4 }] }
		const effect = fx.play(def, { at: { x: 3, z: 4 }, scale: 2 })
		await settle()
		fx.update(0.5)
		expect(made).toHaveLength(1)
		const [copy] = made
		expect(copy.played).toEqual(['Rise'])
		expect(copy.at.x).toBeCloseTo(3)
		expect(copy.at.z).toBeCloseTo(4)
		expect(copy.at.facing).toBeCloseTo(0.5 + 0.5)
		// half way into its fade in, an eighth of its life: its size along its curve, times the effect's
		expect(copy.alpha).toBeCloseTo(0.5)
		expect(copy.scale).toBeCloseTo((1 + 2 * (0.5 / 4)) * 2)
		fx.update(3.5)
		expect(copy.alpha).toBeCloseTo(1)
		// its end: faded out over its own seconds, then put away (hidden), not taken away
		fx.update(1)
		expect(copy.alpha).toBeCloseTo(0.5)
		fx.update(1.5)
		fx.update(0.1)
		expect(effect.alive).toBe(false)
		expect([copy.visible, copy.removed]).toEqual([false, false])
		// the next takes it again
		fx.play(def, { at: { x: 0, z: 0 } })
		await settle()
		fx.update(0.1)
		expect(made).toHaveLength(1)
		expect(copy.visible).toBe(true)
		expect(copy.played).toEqual(['Rise', 'Rise'])
		fx.dispose()
		expect(copy.removed).toBe(true)
	})

	it('points a copy the way what carries it goes, turned and tipped, and tumbles it from there', async () => {
		const { made, model } = copies()
		const { fx } = system({ model })
		const flying = { at: { x: 0, y: 5, z: 0 }, rotation: 1, pitch: -0.5 }
		const arrow = fx.play({ parts: [{ model: { src: 'arrow.glb', turn: 0 }, for: 9 }] }, flying)
		fx.play({ parts: [{ model: { src: 'keg.glb', turn: 0, tumble: 2 }, for: 9 }] }, flying)
		await settle()
		fx.update(0.5)
		const [shaft, keg] = made
		expect([shaft.at.facing, shaft.tip]).toEqual([1, -0.5])
		expect(keg.tip).toBeCloseTo(-0.5 + 2 * 0.5)
		// over the top of its arc and down
		arrow.move({ at: { x: 1, y: 4, z: 0 }, rotation: 1.2, pitch: 0.6 })
		fx.update(0.1)
		expect([shaft.at.x, shaft.at.facing, shaft.tip]).toEqual([1, 1.2, 0.6])
	})

	it('sinks a copy into the ground by its height at its end, where it says so', async () => {
		const { made, model } = copies()
		const { fx } = system({ model, groundAt: () => 1 })
		fx.play({ parts: [{ model: { src: 'props/rubble.glb', sink: true, fade: 2 }, for: 1 }] }, { at: { x: 0, z: 0 } })
		await settle()
		fx.update(0.5)
		const [copy] = made
		const ground = copy.root.position.y
		for (let i = 0; i < 15; i++) fx.update(0.1)
		expect(copy.alpha).toBe(1)
		// (stopped within a step of its second: half of its fade gone, half of its height under where it stands)
		expect(copy.root.position.y).toBe(ground)
		expect(Math.abs(copy.under - 0.5 * 2)).toBeLessThan(0.15)
	})

	it('is refused by name where nothing draws models, the rest of the effect played', () => {
		const refused: string[] = []
		const { fx } = system({ refused: (message) => void refused.push(message) })
		const effect = fx.play({ parts: [{ model: { src: 'props/ruin.glb' } }, { particles: { rate: 5 } }] }, { at: { x: 0, z: 0 } })
		fx.update(0.1)
		expect(refused).toEqual(['An effect\'s model part ("props/ruin.glb") is not drawn: nothing draws models here'])
		expect(effect.alive).toBe(true)
	})
})

describe('an effect with a seed (fxParticles.test.ts, AU2)', () => {
	const sparks: ParticleDef = { shape: 'sphere', bursts: [{ at: 0, count: 12 }], lifetime: [0.5, 1.5], speed: [1, 4], size: [0.1, 0.4] }
	/** Where its particles are, how long each lives and how big, after a few steps */
	const played = (def: FxDef, seed?: number): number[] => {
		const { fx } = system()
		fx.play(def, { at: { x: 0, y: 1, z: 0 }, seed })
		for (let i = 0; i < 5; i++) fx.update(1 / 60)
		const made = fx.store.live[0]
		return Array.from({ length: made.count }, (_, i) => [made.px[i], made.py[i], made.pz[i], made.life[i], made.size[i]]).flat()
	}

	it('plays its particles the same every time, its own seed or the play’s, and each play its own without one', () => {
		const seededDef: FxDef = { seed: 7, parts: [{ particles: sparks }] }
		const first = played(seededDef)
		expect(first.length).toBe(12 * 5)
		expect(played(seededDef)).toEqual(first)
		expect(played(seededDef, 8)).not.toEqual(first)
		expect(played({ parts: [{ particles: sparks }] }, 7)).toEqual(first)
		expect(played({ parts: [{ particles: sparks }] })).not.toEqual(played({ parts: [{ particles: sparks }] }))
		const nested: FxDef = { seed: 3, parts: [{ fx: { parts: [{ particles: sparks }] } }] }
		expect(played(nested)).toEqual(played(nested))
	})

	it('leaves the page’s random as it was, and a system taken again by one without a seed random again', () => {
		const random = Math.random
		const { fx } = system()
		const seededOne = fx.play({ seed: 1, parts: [{ particles: sparks }] }, { at: { x: 0, z: 0 } })
		fx.update(1 / 60)
		const made = fx.store.live[0]
		expect(Math.random).toBe(random)
		seededOne.stop({ mode: 'at-once' })
		fx.play({ parts: [{ particles: sparks }] }, { at: { x: 0, z: 0 } })
		expect(fx.store.live[0]).toBe(made)
		expect(made.random).toBe(Math.random)
	})
})
