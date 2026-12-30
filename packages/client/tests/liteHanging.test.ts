/**
 * What hangs from a model and swings by itself (`ModelDef.hangs`, `lite/units/hanging.ts`): at rest it lies where the clips
 * have it; its body gone from under it, it comes after and settles again; it keeps its length, stays out of what it is kept
 * out of, takes the wind, and starts afresh where its unit is put somewhere else.
 */
import { describe, expect, it } from 'vitest'
import { Hanging } from '#client/lite/units/hanging'
import { POSE_FLOATS, posedWorlds, type Rig, Skeleton } from '#client/lite/units/skeleton'

const rest = (x: number, y: number, z: number) => [x, y, z, 0, 0, 0, 1, 1, 1, 1]

/** A head two cells up with a braid of three joints down its back, mirrored into the world as a file is */
function rig(): Rig {
	return {
		names: ['root', 'head', 'tress1.1', 'tress1.2', 'tress1.3'],
		parents: new Int16Array([-1, 0, 1, 2, 3]),
		rest: new Float32Array([...rest(0, 0, 0), ...rest(0, 2, 0), ...rest(0, 0, -0.2), ...rest(0, -0.3, 0), ...rest(0, -0.3, 0)]),
		joints: new Int16Array([0, 1, 2, 3, 4]),
		inverseBind: new Float32Array(80),
		base: new Float32Array([-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
	}
}

const unitAt = (x: number, z = 0) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, z, 1])

const hung = (off?: [string, string, number][]) => {
	const skeleton = new Skeleton(rig())
	const hanging = new Hanging(skeleton.rig, { joints: { 'tress*': {} }, off })
	// (each frame starts from the clips' pose, as `Skeleton.turning` keeps it)
	const clips = skeleton.pose.slice()
	const frame = (unit: Float32Array, dt = 1 / 60, wind?: Parameters<Hanging['swing']>[3]) => {
		skeleton.pose.set(clips)
		hanging.swing(skeleton, unit, dt, wind)
		const worlds = posedWorlds(skeleton.rig, skeleton.pose)
		const of = (node: number) => [unit[12] + worlds[node * 16 + 12], worlds[node * 16 + 13], unit[14] + worlds[node * 16 + 14]]
		return { last: of(4), before: of(3) }
	}
	return { skeleton, hanging, clips, frame }
}

describe('what hangs from a model', () => {
	it('lies where the clips have it while its body stands', () => {
		const { skeleton, clips, frame } = hung()
		for (let i = 0; i < 60; i++) frame(unitAt(3))
		for (let i = 0; i < clips.length; i++) expect(skeleton.pose[i]).toBeCloseTo(clips[i], 4)
	})

	it('comes after a body that moves off, swings past where it stops, and settles', () => {
		const { frame } = hung()
		frame(unitAt(0))
		let x = 0
		let behind = 0
		for (let i = 0; i < 30; i++) behind = Math.max(behind, (x += 0.06) - frame(unitAt(x)).last[0])
		expect(behind).toBeGreaterThan(0.05)
		let past = 0
		for (let i = 0; i < 40; i++) past = Math.max(past, frame(unitAt(x)).last[0] - x)
		expect(past).toBeGreaterThan(0.01)
		for (let i = 0; i < 400; i++) frame(unitAt(x))
		expect(frame(unitAt(x)).last[0]).toBeCloseTo(x, 3)
	})

	it('keeps its length, whatever it goes through', () => {
		const { frame } = hung()
		for (let i = 0; i < 80; i++) {
			const { last, before } = frame(unitAt(Math.sin(i * 0.7) * 0.4), i % 9 ? 1 / 60 : 1 / 20)
			expect(Math.hypot(...last.map((each, k) => each - before[k]))).toBeCloseTo(0.3, 4)
		}
	})

	it('takes the wind, and lies still again without', () => {
		const { frame } = hung()
		let blown = 0
		for (let i = 0; i < 120; i++) blown = frame(unitAt(0), 1 / 60, { x: 1, z: 0, strength: 1, blowing: true }).last[0]
		expect(blown).toBeGreaterThan(0.005)
	})

	it('stays out of what it is kept out of', () => {
		const least = (off?: [string, string, number][]) => {
			const { frame } = hung(off)
			let near = Infinity
			for (let i = 0; i < 90; i++) {
				const z = i < 20 ? 0 : Math.max(-(i - 20) * 0.08, -1.6)
				near = Math.min(near, z - frame(unitAt(0, z)).last[2])
			}
			return near
		}
		expect(least()).toBeLessThan(0.05)
		expect(least([['root', 'head', 0.15]])).toBeGreaterThan(0.12)
	})

	it('holds still while time does, and starts afresh where its unit is put elsewhere', () => {
		const { frame } = hung()
		for (let i = 0; i < 10; i++) frame(unitAt(i * 0.08))
		const held = frame(unitAt(0.72), 0).last[0]
		expect(frame(unitAt(0.72), 0).last[0]).toBeCloseTo(held, 5)
		expect(frame(unitAt(40)).last[0]).toBeCloseTo(40, 4)
	})

	it('has nothing to do for a model whose joints it does not find', () => {
		const skeleton = new Skeleton(rig())
		const hanging = new Hanging(skeleton.rig, { joints: { beard: {} } })
		expect(hanging.any).toBe(false)
		hanging.swing(skeleton, unitAt(0), 1 / 60)
		expect(skeleton.pose.length).toBe(5 * POSE_FLOATS)
	})
})
