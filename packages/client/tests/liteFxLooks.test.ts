/**
 * The lite twin of `fxLooks.test.ts`: the ready-made effects (C1), the library's own looks on the effects (C2: the
 * client's `Sparks`, which the lite spells drive on `FxView`) and the detailed ones (orbits, figures, paths, trails,
 * marks), on the lite `FxView` over the test renderer. Where the old file read Babylon's systems, meshes and
 * gradients, this reads the lite systems in the store (where they let go from: `ex`, `ey`, `ez`; `rate`; `colours2`),
 * the trails the effects start (`FxTrails.start`) and the marks lying (`FxDecals`).
 *
 * Not here: the area revealed (`RevealFx`), which is `marksLooks`' (the lite `revealEdge`), and a texture that fails to
 * load drawn with the made one (the sheets' fallback: not loaded in a test).
 */
import { describe, expect, it } from 'vitest'
import { fxLength, type FxDef } from '#client/client/fx/index'
import { PRESET_FX, presetFx } from '#client/client/fx/presets'
import { Sparks, sparkParticles } from '#client/client/spells/particles'
import type { FxView } from '#client/lite/fx/FxView'
import type { TrailRun } from '#client/lite/fx/trails'
import { run, stream, system } from './liteFxFixture'

/** Every trail the effects start, as started */
function trailsOf(fx: FxView): TrailRun[] {
	const started: TrailRun[] = []
	const start = fx.trails.start.bind(fx.trails)
	fx.trails.start = (...args) => {
		const trail = start(...args)
		started.push(trail)
		return trail
	}
	return started
}
const live = (trails: TrailRun[]) => trails.filter((trail) => !trail.finished && !(trail as unknown as { disposed?: boolean }).disposed)
const at = (fx: FxView, i = 0) => {
	const made = fx.store.live[i]
	return { x: made.ex, y: made.ey, z: made.ez }
}
const vec = (x: number, y: number, z: number) => ({ x, y, z, set(a: number, b: number, c: number) { this.x = a; this.y = b; this.z = c } })

describe('ready-made effects (fxLooks.test.ts, C1)', () => {
	it('are each made of what a game can write, with every knob they read said, and play and end as they say', () => {
		for (const [name, preset] of Object.entries(PRESET_FX)) {
			const { fx } = system()
			const def = preset as FxDef
			expect(def.about, name).toBeTruthy()
			expect(def.tags?.length, name).toBeGreaterThan(0)
			for (const knob of Object.keys(def.params ?? {})) expect(def.knobs?.[knob], `${name}.${knob}`).toBeDefined()
			const playing = fx.play(def, { at: { x: 1, z: 1 } })
			run(fx, 0.5)
			playing.stop({ mode: 'at-once' })
			expect(playing.alive, name).toBe(false)
		}
	})

	it('are taken by name, with knobs of the game’s over theirs', () => {
		const taken = presetFx(['fire', 'smoke'], { fire: { color: '#7fd0ff' } })
		expect(Object.keys(taken)).toEqual(['fire', 'smoke'])
		expect(taken.fire.params!.color).toBe('#7fd0ff')
		expect(taken.fire.params!.tint).toBe(PRESET_FX.fire.params!.tint)
		expect(taken.smoke).toBe(PRESET_FX.smoke)
		expect(Object.keys(presetFx())).toHaveLength(Object.keys(PRESET_FX).length)
	})

	it('draw with the shared art by name: a layer of the sheets a frame of its flipbook, not going round', () => {
		const { fx } = system()
		fx.play(PRESET_FX.smoke, { at: { x: 0, z: 0 } })
		const made = fx.store.live[0]
		expect(made.frames).toBe(8)
		expect(made.cellLoop).toBe(false)
	})
})

describe('the library’s own looks on the effects (fxLooks.test.ts, C2)', () => {
	it('are sparks as a ParticleDef: the shape of their way, both colours, streaks as long and thin', () => {
		const def = sparkParticles({ color: [1, 0.5, 0], count: 30, way: 'up', radius: 0.5, size: [0.1, 0.2], streaks: true, solid: true })
		expect(def.shape).toEqual({ type: 'cylinder', radius: 0.5, height: 0, rim: false })
		expect(def.bursts).toEqual([{ at: 0, count: 30 }])
		expect(def.blend).toBe('alpha')
		expect(def.billboard).toBe('stretched')
		const [[when, least, most]] = def.size as [number, number, number][]
		expect([when, least, most].map((n) => Math.round(n * 1000))).toEqual([0, 35, 70])
		const [first, last] = def.color as unknown as [number, number[], number[]][]
		expect(first[1]).toEqual([1, 0.5, 0, 0.55])
		expect(first[2]).toEqual([0.75, 0.375, 0, 0.4])
		expect(last[1][3]).toBe(0)
		expect(sparkParticles({ color: [1, 1, 1], count: 5, way: 'about' }, true).rate).toBe(5)
	})

	it('take their systems from the store, and put them back when they are done', () => {
		const { fx } = system()
		const sparks = new Sparks(fx as never)
		sparks.burst(0, 0, 0, { color: [1, 1, 1], count: 10, way: 'about' })
		const streaming = sparks.stream(vec(0, 0, 0) as never, { color: [1, 1, 1], count: 10, way: 'up' })
		expect(fx.store.live).toHaveLength(2)
		sparks.release(streaming)
		sparks.dispose()
		expect(fx.store.made).toBe(2)
		expect(fx.list()).toHaveLength(0)
	})

	it('are effects of the effect system: counted in its stats, moved on by it, kept to its budget (AU2)', () => {
		const { fx } = system()
		const sparks = new Sparks(fx as never)
		const from = vec(0, 1, 0)
		const streaming = sparks.stream(from as never, { color: [1, 1, 1], count: 30, way: 'up' })
		sparks.burst(0, 0, 0, { color: [1, 1, 1], count: 20, way: 'about', over: 1 })
		run(fx, 0.5)
		const stats = fx.stats()
		expect(stats.effects).toBe(2)
		expect(stats.systems).toBe(2)
		from.set(3, 1, 0)
		run(fx, 1 / 60)
		const [first] = fx.list()
		expect(first).toBe(streaming)
		expect((streaming as unknown as { position: { x: number } }).position.x).toBe(3)
		expect(at(fx).x).toBe(3)
		fx.budget = { ...fx.budget, effects: 1 }
		run(fx, 1 / 60)
		expect(fx.stats().effects).toBe(1)
		expect(fx.dropped).toBe(1)
		fx.budget = { ...fx.budget, effects: 400 }
		sparks.release(streaming)
		run(fx, 2)
		expect(fx.list()).toHaveLength(0)
	})

	it('go off where nobody looks as nothing, stand still off the screen, and come fewer far away, as every effect (AU2)', () => {
		const { fx } = system()
		const sparks = new Sparks(fx as never)
		sparks.burst(0, 0, -400, { color: [1, 1, 1], count: 20, way: 'about' })
		expect(fx.store.live).toHaveLength(0)
		sparks.stream(vec(0, 0, -400) as never, { color: [1, 1, 1], count: 30, way: 'up' })
		run(fx, 0.1)
		const behind = fx.store.live[0]
		const count = behind.count
		run(fx, 0.5)
		// not stepped: none let go of
		expect(behind.count).toBe(count)
		sparks.dispose()
		expect(fx.list()).toHaveLength(0)
		// (where the camera looks: the client always says it, and the lite effects measure their range from it)
		const near = system({ focus: () => ({ x: 0, z: 0 }) }).fx
		const far = system({ focus: () => ({ x: 0, z: 0 }) }).fx
		new Sparks(near as never).stream(vec(0, 0, 5) as never, { color: [1, 1, 1], count: 30, way: 'up' })
		new Sparks(far as never).stream(vec(0, 0, 45) as never, { color: [1, 1, 1], count: 30, way: 'up' })
		run(near, 0.1)
		run(far, 0.1)
		expect(near.store.live[0].rate).toBe(30)
		expect(far.store.live[0].rate).toBeLessThan(25)
		expect(far.store.live[0].rate).toBeGreaterThan(10)
	})

	it('give one random of two colours a key: the first colour and a second', () => {
		const { fx } = system()
		fx.play(
			{
				parts: [
					{
						particles: {
							rate: 1,
							color: [
								[0, '#ff0000', '#0000ff'],
								[1, '#00000000']
							]
						}
					}
				]
			},
			{ at: { x: 0, z: 0 } }
		)
		const made = fx.store.live[0]
		expect([made.colours[0], made.colours2![2]]).toEqual([1, 1])
	})

	it('keep their curves as they are when knobs change that do not touch them: what is alive goes on along them', () => {
		const { fx } = system()
		const playing = fx.play({ params: { rate: 1 }, parts: [{ particles: { rate: (p) => p.rate, size: [0.2, 1], color: ['#ffffff', '#000000'] } }] }, { at: { x: 0, z: 0 } })
		const made = fx.store.live[0]
		const sizes = made.sizeKeys
		const colours = made.colours
		const times = made.colourTimes
		const before = [Array.from(sizes!), Array.from(colours), Array.from(times)]
		playing.set({ rate: 5 })
		expect(made.rate).toBe(5)
		// (laid again as they were: what is alive reads them as it draws, so it goes on along the same curves)
		expect([Array.from(made.sizeKeys!), Array.from(made.colours), Array.from(made.colourTimes)]).toEqual(before)
	})
})

describe('the detailed ones (fxLooks.test.ts, 2026-10-15)', () => {
	it('go round where the effect is (`orbit`), over the part’s life where a field is a curve', () => {
		const { fx } = system()
		fx.play({ parts: [{ for: 1, orbit: { radius: [2, 0], turns: 1, height: [0, 1] }, particles: stream }] }, { at: { x: 10, z: 10 } })
		run(fx, 0.25)
		const there = at(fx)
		expect(there.x).toBeCloseTo(10, 0)
		expect(there.z).toBeCloseTo(10 + 1.5, 0)
		expect(there.y).toBeCloseTo(0.25, 1)
	})

	it('go round a figure of eight, flattened, turning, climbing over and over (`figure`, `depth`, `spin`, `climb`)', () => {
		const { fx } = system()
		const orbit = { radius: 1, turns: 1, figure: 2, depth: 0.5, climb: 1, height: [0, 2] as const }
		fx.play({ parts: [{ for: 10, orbit, particles: stream }] }, { at: { x: 0, z: 0 } })
		run(fx, 0.125)
		expect(at(fx).x).toBeCloseTo(Math.cos(Math.PI / 4), 1)
		expect(at(fx).z).toBeCloseTo(0.5, 1)
		expect(at(fx).y).toBeCloseTo(0.25, 1)
		run(fx, 1)
		expect(at(fx).y).toBeCloseTo(0.25, 1)
		const turned = system()
		turned.fx.play({ parts: [{ for: 10, orbit: { radius: 1, turns: 0, spin: 0.25 }, particles: stream }] }, { at: { x: 0, z: 0 } })
		run(turned.fx, 1)
		expect(at(turned.fx).x).toBeCloseTo(0, 1)
		expect(at(turned.fx).z).toBeCloseTo(1, 1)
	})

	it('go any way of their own in code (`path`), sized with the effect', () => {
		const { fx } = system()
		const seen: number[] = []
		fx.play({ parts: [{ for: 2, path: (age, life) => (seen.push(life), [age, 1, 0]), particles: stream }] }, { at: { x: 5, z: 5 }, scale: 2 })
		run(fx, 0.5)
		expect(at(fx).x).toBeCloseTo(5 + 2 * 0.5, 1)
		expect(at(fx).y).toBeCloseTo(2, 1)
		expect(seen.at(-1)).toBe(2)
	})

	it('start a trail anew where it jumps farther than its `gap`, what it drew fading out (`linger`)', () => {
		const { fx } = system()
		const trails = trailsOf(fx)
		const playing = fx.play(
			{ parts: [{ for: 5, orbit: { radius: 0.3, turns: 1, climb: 1, height: [0, 2] }, trail: { gap: 1, linger: 0.5, width: 0.2 } }] },
			{ at: { x: 0, z: 0 } }
		)
		run(fx, 0.9)
		expect(trails).toHaveLength(1)
		const [trail] = trails as unknown as { left?: Float32Array; leftAt: number; age: number }[]
		expect(trail.left).toBeUndefined()
		// over the top and back at the bottom: what it drew left to fade, the trail going on from there
		run(fx, 0.2)
		expect(trail.left).toBeDefined()
		const lingering = () => Math.max(0, 1 - (trail.age - trail.leftAt) / 0.5)
		expect(lingering()).toBeGreaterThan(0)
		run(fx, 0.5)
		expect(lingering()).toBe(0)
		run(fx, 1)
		expect(trails).toHaveLength(1)
		playing.stop({ mode: 'at-once' })
		run(fx, 0.1)
		expect(live(trails)).toHaveLength(0)
	})

	it('last as long as a knob says (`for` read from the knobs)', () => {
		const def: FxDef = { params: { time: 3 }, parts: [{ for: (p) => p.time, particles: stream }] }
		expect(fxLength(def, def.params!, () => undefined)).toBe(3)
		const { fx } = system()
		const playing = fx.play(def, { at: { x: 0, z: 0 }, params: { time: 0.5 } })
		run(fx, 0.4)
		expect(playing.alive).toBe(true)
		// (and its particles' second of life after it)
		run(fx, 1.7)
		expect(playing.alive).toBe(false)
	})

	it('make fewer particles over the part’s life (`over.rate`)', () => {
		const { fx } = system()
		fx.play({ parts: [{ for: 1, particles: { rate: 100, over: { rate: [1, 0] }, lifetime: 5 } }] }, { at: { x: 0, z: 0 } })
		run(fx, 0.5)
		expect(fx.store.live[0].rate).toBeGreaterThan(40)
		expect(fx.store.live[0].rate).toBeLessThan(60)
	})

	it('lay as many marks as they say, scattered, each of a size between two', () => {
		const lyingOf = (fx: FxView) => (fx.decals as unknown as { lying: { record: Float32Array }[] }).lying.map(({ record }) => ({ x: record[0], z: record[2], size: record[3] }))
		const { fx } = system()
		fx.play({ parts: [{ decal: { count: 6, spread: 2, size: [0.5, 1], turn: 0 } }] }, { at: { x: 5, z: 5 }, seed: 3 })
		expect(fx.decals.count).toBe(6)
		const marks = lyingOf(fx)
		expect(marks).toHaveLength(6)
		for (const mark of marks) {
			expect(Math.hypot(mark.x - 5, mark.z - 5)).toBeLessThanOrEqual(2.001)
			expect(mark.size).toBeGreaterThanOrEqual(0.5)
			expect(mark.size).toBeLessThanOrEqual(1)
		}
		const again = system()
		again.fx.play({ parts: [{ decal: { count: 6, spread: 2, size: [0.5, 1], turn: 0 } }] }, { at: { x: 5, z: 5 }, seed: 3 })
		expect(lyingOf(again.fx).map((mark) => mark.x)).toEqual(marks.map((mark) => mark.x))
	})

	it('draw a soft trail added to what is behind, weakening over its life, gone with it', () => {
		const { fx } = system()
		const trails = trailsOf(fx)
		const playing = fx.play(
			{ parts: [{ for: 1, orbit: { radius: 1, turns: 1 }, trail: { color: '#80ffff', width: 0.4, soft: true, blend: 'add', strength: [1, 0] } }] },
			{ at: { x: 0, z: 0 } }
		)
		run(fx, 0.1)
		const [trail] = trails as unknown as { soft: boolean; add: boolean; radius: number }[]
		expect(trail.soft).toBe(true)
		expect(trail.add).toBe(true)
		// (Babylon's \`TrailMesh.diameter\` is how far out its sides are: the lite trail's radius)
		const wide = trail.radius
		expect(wide).toBeCloseTo(0.18, 1)
		run(fx, 0.5)
		expect(trail.radius).toBeLessThan(wide)
		run(fx, 1.5)
		expect(playing.alive).toBe(false)
		expect(live(trails)).toHaveLength(0)
	})

	it('are ready-made: an essence ends by its time, a gas cloud’s bubbles pop, a fireball names what it lands with', () => {
		const { fx } = system()
		const trails = trailsOf(fx)
		const essence = fx.play(PRESET_FX.essence, { at: { x: 0, z: 0 }, params: { time: 1 } })
		run(fx, 0.5)
		// five strands by default, each a glow, a ribbon and its heart
		expect(live(trails)).toHaveLength(15)
		// (and its sparkles' lives after it: real particles here)
		run(fx, 3)
		expect(essence.alive).toBe(false)
		fx.play(PRESET_FX['gas-cloud'], { at: { x: 0, z: 0 } })
		const bubbles = fx.store.live.find((each) => each.subs?.length)!
		expect(bubbles.subs).toHaveLength(2)
		expect((PRESET_FX.fireball as FxDef).params!.impact in PRESET_FX).toBe(true)
		for (const name of ['heal', 'impact-ring', 'fire-trail', 'essence', 'sunburst', 'gas-cloud', 'fireball', 'blood-burst', 'blood-splatter'])
			expect(PRESET_FX, name).toHaveProperty([name])
	})

	it('wind an essence’s ribbons round a flattened ring, waving up and down, as one trail each all along', () => {
		const { fx } = system()
		const trails = trailsOf(fx)
		fx.play(PRESET_FX.essence, { at: { x: 0, z: 0 }, params: { time: 30, strands: 8 } })
		const out: number[] = []
		const up: number[] = []
		for (let step = 0; step < 80; step++) {
			run(fx, 1 / 60)
			const there = at(fx)
			out.push(Math.hypot(there.x, there.z))
			up.push(there.y)
			// never started anew: the same trails, a glow, a ribbon and a heart for each of eight strands
			expect(trails).toHaveLength(24)
		}
		expect(Math.min(...out) / Math.max(...out)).toBeLessThan(0.8)
		expect(Math.max(...up) - Math.min(...up)).toBeGreaterThan(0.4)
	})
})
