/**
 * The rest of the lite twin of `portraitFraming.test.ts` (`litePreviews` and `liteExampleParts` have a head, a building
 * and a figure of parts framed on the lite stage, and the parts' head): what a portrait on lite goes by. The lite
 * portraits are the client's own (`lite/previews/portraits.ts` makes the client's `Portraits` over the lite stage:
 * its boxes, what a spec shows, `subjectOf`) and the lite stage frames by the client's `framePortrait` and
 * `portraitShot` (`PortraitStage.ts` `frameFigure`) and plays the clips `portraitClips` names (`unitFigures.ts`). So:
 * the shot by kind then size (B53), a building whole from three quarters above its right, every corner just inside
 * the round box, the look's own over it, a unit's head and shoulders kept, and the lite stage's `frameFigure` so for
 * a building; a portrait's clips; who a portrait shows (a unit by its name, as drawn now, a type, a model of its own,
 * none for a still or no model, the same key for the same someone, a type's kind); a type with no model as its parts
 * but what it carries, keyed as parts, stood on the lite stage a batch a part, the team's colour on its team part;
 * a type's portrait in looks.json; a cinematic line's face.
 */
import { describe, expect, it } from 'vitest'
import { framePortrait, portraitClips, portraitShot, subjectOf, WHOLE_ANGLE, WHOLE_FILL, WHOLE_PITCH } from '#client/client/cinematics/portrait'
import { layLooks, layPicturesAndSounds, readLooksEntry } from '#client/client/looksFile'
import { readCinematic } from '#client/client/cinematics/def'
import { BUILT_IN_LANES } from '#client/client/cinematics/lanes/index'
import type { ShapeDef } from '#client/client/looks'
import { createTestRenderer } from '@v12-engine/render/testing'
import { frameFigure } from '#client/lite/previews/PortraitStage'
import { unitFigures } from '#client/lite/previews/unitFigures'

const close = (a: readonly number[], b: readonly number[]) => a.every((value, i) => Math.abs(value - b[i]!) < 1e-6)

describe('a portrait’s framing on lite (portraitFraming.test.ts)', () => {
	const man = { min: [-0.4, 0, -0.3] as [number, number, number], max: [0.4, 2, 0.3] as [number, number, number] }

	/** Where a point falls in the picture, -1..1 across the round box's radius, as the camera framed sees it */
	const inBox = (framed: ReturnType<typeof framePortrait>, point: readonly number[]) => {
		const forward = framed.target.map((value, i) => value - framed.eye[i]!)
		const length = Math.hypot(...forward)
		const f = forward.map((value) => value / length)
		const off = point.map((value, i) => value - framed.eye[i]!)
		const depth = off.reduce((sum, value, i) => sum + value * f[i]!, 0)
		const side = Math.hypot(...off.map((value, i) => value - depth * f[i]!))
		return side / depth / Math.tan(framed.fov / 2)
	}
	const corners = (box: { min: number[]; max: number[] }) =>
		[box.min[0]!, box.max[0]!].flatMap((x) => [box.min[1]!, box.max[1]!].flatMap((y) => [box.min[2]!, box.max[2]!].map((z) => [x, y, z])))

	it('picks its shot by its kind, then its size: a building whole however tall, a unit by its head (B53)', () => {
		// a town hall taller than wide, a tower on it: by its size a figure's, by its kind a building's
		const tall = { min: [-2, 0, -2] as [number, number, number], max: [2, 4.5, 2] as [number, number, number] }
		expect(portraitShot(tall, undefined)).toBe('head')
		expect(portraitShot(tall, undefined, 'building')).toBe('whole')
		expect(portraitShot(tall, undefined, 'resource')).toBe('whole')
		expect(portraitShot(man, [0, 1.7, 0], 'unit')).toBe('head')
		// a wagon: a unit with no head, wider than tall
		expect(portraitShot({ min: [-1.5, 0, -1], max: [1.5, 1.2, 1] }, undefined, 'unit')).toBe('whole')
		// of parts, a catapult (its stone its highest ball) about as wide as tall: whole; a peasant of parts: its figure
		const catapult = { min: [-0.7, 0, -1.25] as [number, number, number], max: [0.7, 2.15, 0.95] as [number, number, number] }
		expect(portraitShot(catapult, [0, 1.95, -1.05], 'unit')).toBe('head')
		expect(portraitShot(catapult, [0, 1.95, -1.05], 'unit', true)).toBe('whole')
		expect(portraitShot({ min: [-0.25, 0, -0.25], max: [0.25, 1.45, 0.25] }, [0, 1.25, 0], 'unit', true)).toBe('head')
	})

	it('frames a building whole, three quarters from above and its right, its every corner just inside the round box (B53)', () => {
		for (const hall of [
			{ min: [-2, 0, -2] as [number, number, number], max: [2, 4.5, 2] as [number, number, number] },
			{ min: [-3, 0, -2] as [number, number, number], max: [3, 2, 2] as [number, number, number] },
			{ min: [-0.5, 0, -0.5] as [number, number, number], max: [0.5, 6, 0.5] as [number, number, number] }
		]) {
			const framed = framePortrait(hall, undefined, {}, 1, 'building')
			expect(framed.angle).toBe(WHOLE_ANGLE)
			// on the middle of its bounds; from in front (+Z), its right (+X) and above
			expect(close(framed.target, [(hall.min[0] + hall.max[0]) / 2, (hall.min[1] + hall.max[1]) / 2, (hall.min[2] + hall.max[2]) / 2])).toBe(true)
			expect(framed.eye[0]).toBeGreaterThan(framed.target[0])
			expect(framed.eye[2]).toBeGreaterThan(framed.target[2])
			const down = Math.atan2(framed.eye[1] - framed.target[1], Math.hypot(framed.eye[0] - framed.target[0], framed.eye[2] - framed.target[2]))
			expect(down).toBeCloseTo(WHOLE_PITCH, 6)
			// every corner in the circle, the farthest at its fill: whole, and filling it
			const reach = corners(hall).map((corner) => inBox(framed, corner))
			expect(Math.max(...reach)).toBeCloseTo(WHOLE_FILL, 4)
		}
		// a head-height camera on the front wall no more: a building's tall front is not cut
		const tall = { min: [-2, 0, -2] as [number, number, number], max: [2, 4.5, 2] as [number, number, number] }
		const asFigure = framePortrait(tall, undefined)
		expect(Math.max(...corners(tall).map((corner) => inBox(asFigure, corner)))).toBeGreaterThan(1)
		// the look's own over it: its side, level, half as near again
		const own = framePortrait(tall, undefined, { angle: 0, pitch: 0, frame: 0.5 }, 1, 'building')
		expect(own.eye[0]).toBeCloseTo(0, 6)
		expect(own.eye[1]).toBeCloseTo(own.target[1], 6)
		const fitted = framePortrait(tall, undefined, { angle: 0, pitch: 0 }, 1, 'building')
		const far = (framed: ReturnType<typeof framePortrait>) => Math.hypot(...framed.eye.map((value, i) => value - framed.target[i]!))
		expect(far(own)).toBeCloseTo(far(fitted) * 0.5, 6)
		expect(far(framePortrait(tall, undefined, { distance: 9 }, 1, 'building'))).toBeCloseTo(9, 6)
		// a unit keeps its head and shoulders
		expect(framePortrait(man, [0, 1.7, 0.05], {}, 1, 'unit')).toEqual(framePortrait(man, [0, 1.7, 0.05]))
	})

	it('is the lite stage’s for a building: whole, from three quarters above its right', () => {
		const hall = { min: [-2, 0, -2] as [number, number, number], max: [2, 4.5, 2] as [number, number, number] }
		const framed = frameFigure({ key: 'hall', framing: {}, kind: 'building', model: { src: 'hall.glb', scale: 1 } } as never, hall, undefined)
		expect(framed).toEqual(framePortrait(hall, undefined, {}, undefined, 'building'))
		expect(framed.angle).toBe(WHOLE_ANGLE)
	})
})

describe('a portrait’s clips (portraitFraming.test.ts)', () => {
	it('stands in its portrait clip, talks in the line’s mood, its talk, or nods', () => {
		const clips = ['Idle', 'Portrait', 'Portrait Talk', 'talk angry', 'Walk']
		expect(portraitClips(clips)).toEqual({ idle: 'Portrait', talk: 'Portrait Talk', nod: false })
		expect(portraitClips(clips, {}, 'angry').talk).toBe('talk angry')
		expect(portraitClips(clips, { moods: { sad: 'Walk' } }, 'sad').talk).toBe('Walk')
		expect(portraitClips(clips, { idle: 'idle', talk: 'walk' })).toEqual({ idle: 'Idle', talk: 'Walk', nod: false })
		// a file that names its clips after a prefix
		expect(portraitClips(['Armature|Talk']).talk).toBe('Armature|Talk')
		// none to talk with: its idle, its head nodding; or still, where the look says so
		expect(portraitClips(['Idle_A'])).toEqual({ idle: undefined, nod: true })
		expect(portraitClips(clips, { talk: false })).toEqual({ idle: 'Portrait', nod: false })
	})
})

const PEASANT_BODY: ShapeDef = { shape: 'cylinder', size: [0.5, 0.9, 0.5], offset: [0, 0.6, 0], color: 'team' }
const PEASANT_HEAD: ShapeDef = { shape: 'sphere', size: [0.35, 0.35, 0.35], offset: [0, 1.25, 0], color: [0.9, 0.7, 0.6] }
const SACK: ShapeDef = { shape: 'box', size: [0.3, 0.3, 0.2], offset: [0, 0.85, -0.3], color: [0.5, 0.4, 0.3], carrying: 'gold' }

describe('who a portrait shows', () => {
	const host = {
		resolve: (unit: string | number) => (unit === 'hero' ? 7 : typeof unit === 'number' ? unit : undefined),
		typeOf: (id: number) => (id === 7 ? 'archmage' : id === 8 ? 'footman' : undefined),
		modelOf: (id: number) => (id === 8 ? { src: 'sheep.glb', scale: 0.5 } : undefined),
		colorOf: () => [1, 0, 0] as [number, number, number],
		look: (type: string) =>
			type === 'archmage'
				? { model: { src: 'archmage.glb', scale: 1 }, portrait: { distance: 2, talk: 'speak', model: { src: 'archmage_portrait.glb', scale: 1 } } }
				: type === 'footman'
					? { model: { src: 'footman.glb', scale: 1 } }
					: type === 'giant'
						? { model: { src: 'giant.glb', scale: 2 } }
						: type === 'peasant'
							? { shapes: [PEASANT_BODY, PEASANT_HEAD, SACK] }
							: type === 'wisp'
								? { shapes: [] }
								: undefined
	}

	it('a unit by its name: its type’s portrait model, framed as its type says and as the spec says over that', () => {
		const { subject, type } = subjectOf(host, { unit: 'hero', angle: 0.3, zoom: 1.5 })
		expect(type).toBe('archmage')
		expect(subject?.model?.src).toBe('archmage_portrait.glb')
		expect(subject?.framing).toEqual({ distance: 2, talk: 'speak', angle: 0.3 })
		expect(subject?.zoom).toBe(1.5)
		expect(subject?.color).toEqual([1, 0, 0])
	})

	it('a unit as it is drawn now, a type not on the map, a model of its own; none for a still or no model', () => {
		expect(subjectOf(host, { unit: 8 }).subject?.model?.src).toBe('sheep.glb')
		expect(subjectOf(host, { type: 'giant' }).subject?.model).toEqual({ src: 'giant.glb', scale: 2 })
		expect(subjectOf(host, { model: 'herald.glb' }).subject?.model).toEqual({ src: 'herald.glb', scale: 1 })
		expect(subjectOf(host, { unit: 8, mode: 'still' })).toEqual({ type: 'footman' })
		// no model, nor parts: nothing live
		expect(subjectOf(host, { type: 'wisp' })).toEqual({ type: 'wisp' })
		// the same someone, the same key; framed otherwise, another
		expect(subjectOf(host, { type: 'giant' }).subject?.key).toBe(subjectOf(host, { type: 'giant' }).subject?.key)
		expect(subjectOf(host, { type: 'giant', zoom: 2 }).subject?.key).not.toBe(subjectOf(host, { type: 'giant' }).subject?.key)
	})

	it('a type’s kind, where the host knows it (B53)', () => {
		const kinds = { ...host, kindOf: (type: string) => (type === 'giant' ? 'building' : type === 'footman' ? 'unit' : undefined) }
		expect(subjectOf(kinds, { type: 'giant' }).subject?.kind).toBe('building')
		expect(subjectOf(kinds, { unit: 8 }).subject?.kind).toBe('unit')
		expect(subjectOf(host, { type: 'giant' }).subject?.kind).toBeUndefined()
	})
})

describe('a type with no model', () => {
	it('stands as its parts, but what it carries now and then, its head its highest sphere (DL2)', async () => {
		const look = { shapes: [PEASANT_BODY, PEASANT_HEAD, SACK] }
		const { subject } = subjectOf(
			{ resolve: () => 3, typeOf: () => 'peasant', colorOf: () => [0, 0, 1], look: () => look },
			{ unit: 3, type: 'peasant' }
		)
		expect(subject?.model).toBeUndefined()
		expect(subject?.shapes).toEqual([PEASANT_BODY, PEASANT_HEAD])
		expect(subject?.color).toEqual([0, 0, 1])
		expect(subject?.key).toMatch(/^parts:peasant\|3\|/)
		// stood on the lite stage: a batch a part, the team's colour on its team part, the head's its own
		const renderer = createTestRenderer()
		const view = await renderer.view()
		const figure = await unitFigures(renderer, { modelUrl: (src) => src }).stand(subject!, view)
		const batches = renderer.live((batch) => batch.view === view)
		expect(batches).toHaveLength(2)
		expect(batches.map((batch) => Array.from(batch.extra!.subarray(0, 3)).map((value) => Math.round(value * 100) / 100))).toEqual([
			[0, 0, 1],
			[0.9, 0.7, 0.6]
		])
		expect(figure.head?.()).toEqual([0, 1.25, 0])
		figure.dispose()
	})
})

describe('a type’s portrait in looks.json', () => {
	it('is read and checked, laid over the code’s field by field, its picture the HUD’s', () => {
		const entry = readLooksEntry({
			portrait: {
				picture: 'archmage.png',
				model: { src: 'archmage_portrait.glb', scale: 1.2 },
				distance: 1.6,
				light: { color: [1, 0.9, 0.8], intensity: 1.4 },
				background: '#123',
				talk: 'Talk',
				moods: { angry: 'Talk Angry' }
			}
		})
		expect(entry.portrait).toMatchObject({ picture: 'archmage.png', model: { src: 'archmage_portrait.glb', scale: 1.2 }, distance: 1.6 })
		expect(() => readLooksEntry({ portrait: { zoom: 2 } })).toThrow(/portrait.zoom: there is no such field/)
		expect(() => readLooksEntry({ portrait: { light: { color: [1, 2] } } })).toThrow(/light.color is three numbers/)
		expect(() => readLooksEntry({ portrait: { distance: 'far' } })).toThrow(/distance/)
		const looks = layLooks({ archmage: { height: 2, shapes: [], portrait: { angle: 0.4, distance: 3 } } }, { archmage: entry })
		expect(looks.archmage!.portrait).toEqual({
			angle: 0.4,
			distance: 1.6,
			model: { src: 'archmage_portrait.glb', scale: 1.2 },
			light: { color: [1, 0.9, 0.8], intensity: 1.4 },
			background: '#123',
			talk: 'Talk',
			moods: { angry: 'Talk Angry' }
		})
		expect(layPicturesAndSounds({}, { archmage: entry }).hud?.icons?.portraits).toEqual({ archmage: 'archmage.png' })
	})
})

describe('a cinematic line’s face', () => {
	const line = (portrait: unknown) =>
		readCinematic(
			{ id: 'c', lanes: [{ id: 'dialog', kind: 'dialog', items: [{ at: 0, speaker: 'giant', text: 'Who goes?', portrait }] }], markers: [] },
			{ lanes: BUILT_IN_LANES }
		).lanes[0]!.items[0] as { portrait?: unknown }

	it('is a unit, a unit type for someone not on the map, or a model of their own, with their framing; nobody is refused', () => {
		expect(line({ unit: 'hero', talk: 'Roar' }).portrait).toEqual({ unit: 'hero', talk: 'Roar' })
		expect(line({ type: 'giant', zoom: 1.3, emotion: undefined }).portrait).toMatchObject({ type: 'giant', zoom: 1.3 })
		expect(line({ model: 'herald.glb' }).portrait).toEqual({ model: 'herald.glb' })
		expect(line('giant.png').portrait).toBe('giant.png')
		expect(() => line({ zoom: 2 })).toThrow(/someone’s face|someone's face/)
		expect(() => line({ unit: true })).toThrow(/portrait.unit/)
	})
})
