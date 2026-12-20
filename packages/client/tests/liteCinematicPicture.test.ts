/**
 * cinematicPicture.test.ts on lite: the picture in a cinematic on the lite world's picture (`LitePicture.cinematic`,
 * the stage's `litePictureStage`) and the renderer's chain (`PictureSettings.lens`, `pictureStages`): a grade keyed
 * from neutral to cold over 2 s on the picture lane, eased between, what no key names left as the map has it;
 * `cut.picture` easing a grade, the lens (focus on a unit, grain, aberration) and back; the director putting the map's
 * picture back when the cinematic is over; the cinematic's look over the map's and the map's given back exactly,
 * depth of field only while asked, in three steps of blur
 */
import { Logger } from '@v12-engine/engine'
import { type PictureSettings, pictureStages, PLAIN_PICTURE } from '@v12-engine/render'
import { describe, expect, it } from 'vitest'
import { Cut, nullCinematicStage, type Stage } from '#client/client/cinematic'
import { readCinematic } from '#client/client/cinematics/def'
import { type CinematicHost, CinematicPlayer } from '#client/client/cinematics/player'
import type { MapPictureLook } from '#client/client/maps/looks'
import { litePictureStage } from '#client/lite/cinematics/LiteCinematicBridge'
import { LitePicture } from '#client/lite/world/picture'


/** A stage whose picture is the lite world's (`map` its map's look), the boss 12 cells from the camera */
function staged(map: MapPictureLook = { saturation: 1.1, contrast: 1.05 }) {
	const settings: PictureSettings = { ...PLAIN_PICTURE, tint: [1, 1, 1], vignetteColour: [0, 0, 0] }
	const picture = new LitePicture(settings)
	picture.distanceTo = (at) => ('entity' in at && at.entity === 9 ? 12 : undefined)
	const stage = {
		...nullCinematicStage(),
		camera: { pose: () => ({ x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }), setPose: () => {}, shake: () => {} },
		where: () => ({ x: 0, z: 0 }),
		named: (name: string) => (name === 'boss' ? 9 : undefined),
		playClip: () => false,
		picture: litePictureStage({
			get cinematic() {
				return picture.cinematic
			},
			set cinematic(say) {
				picture.cinematic = say
			},
			get beneath() {
				return picture.beneath
			},
			finished: () => true
		})
	} as unknown as Stage
	const cut = new Cut(stage)
	// a frame of the world after each of the cut's: the picture as the renderer is given it
	const frames = (seconds: number) => {
		for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
			cut.frame(1 / 60)
			picture.frame(map, [], 0)
		}
	}
	picture.frame(map, [], 0)
	return { cut, stage, frames, picture, settings, say: () => picture.cinematic, shows: () => picture.now }
}

describe('cinematicPicture.test.ts: the picture lane on lite', () => {
	it('keys a grade from neutral to cold over 2 s, eased between, and leaves what no key names', () => {
		const { cut, frames, shows, settings } = staged()
		const def = readCinematic({
			id: 'cold',
			lanes: [
				{
					id: 'picture',
					kind: 'picture',
					items: [
						{ at: 0, value: { saturation: 1, tint: [1, 1, 1], tintAmount: 0 } },
						{ at: 2, value: { saturation: 0.6, tint: [0.6, 0.75, 1], tintAmount: 0.4 } }
					]
				}
			],
			length: 3
		})
		void cut.play(def).catch(() => {})
		frames(0.01)
		expect(shows().saturation).toBeCloseTo(1, 2)
		frames(1)
		expect(shows().saturation).toBeCloseTo(0.8, 1)
		expect(shows().tintAmount).toBeCloseTo(0.2, 1)
		frames(1.2)
		expect(shows().saturation).toBeCloseTo(0.6, 2)
		// the renderer is given it
		expect(settings.saturation).toBeCloseTo(0.6, 2)
		expect(settings.tintAmount).toBeCloseTo(0.4, 2)
		// contrast is the map's: no key names it
		expect(shows().contrast).toBe(1.05)
		expect(settings.contrast).toBe(1.05)
	})

	it('focuses on a unit by its name, and reads what is wrong', () => {
		const { cut, frames, say, settings } = staged()
		void cut
			.play(
				readCinematic({
					id: 'dof',
					lanes: [{ id: 'p', kind: 'picture', items: [{ at: 0, value: { focus: 'boss', aperture: 2, grain: 0.3 } }] }],
					length: 1
				})
			)
			.catch(() => {})
		frames(0.1)
		expect(say()?.focus).toEqual({ at: { entity: 9 }, aperture: 2 })
		expect(say()?.grain).toBe(0.3)
		// the lens as the renderer takes it: the boss's distance from the camera, the f-stop, the grain
		expect(settings.lens).toEqual({ focus: { distance: 12, aperture: 2 }, grain: 0.3, aberration: 0 })
		expect(() => readCinematic({ id: 'x', lanes: [{ id: 'p', kind: 'picture', items: [{ at: 0, value: { saturation: 'grey' } }] }] })).toThrow(
			/saturation/
		)
	})
})

describe('cinematicPicture.test.ts: cut.picture on lite', () => {
	it('eases a grade from what shows, the lens, and back to the map’s', async () => {
		const { cut, frames, shows, say, settings } = staged()
		const graded = cut.picture.grade({ saturation: 0.5 }, 1)
		frames(0.5)
		expect(shows().saturation).toBeCloseTo(0.8, 1)
		frames(0.6)
		await graded
		expect(shows().saturation).toBeCloseTo(0.5)
		void cut.picture.focus('boss', { aperture: 2, seconds: 0.2 })
		void cut.picture.grain(0.5, 0.2)
		void cut.picture.aberration(0.4, 0.2)
		frames(0.3)
		expect(say()).toMatchObject({ focus: { at: { entity: 9 }, aperture: 2 }, grain: 0.5, aberration: 0.4 })
		expect(settings.lens).toMatchObject({ focus: { distance: 12, aperture: 2 }, grain: 0.5, aberration: 0.4 })
		const back = cut.picture.reset(0.5)
		frames(0.6)
		await back
		expect(say()).toBeNull()
		// (taken away as the ease is over: the world's next frame has none of it)
		frames(1 / 60)
		expect(shows()).toEqual({ saturation: 1.1, contrast: 1.05 })
		expect(settings.lens).toBeUndefined()
	})

	it('the director puts the map’s picture back when the cinematic is over', async () => {
		const { stage, say, picture, settings } = staged()
		const host = {
			stage,
			log: new Logger({ level: 'error' }),
			entry: () => undefined,
			hold: () => () => {},
			lockInput: () => () => {},
			hideHud: () => () => {},
			frame: () => {},
			camera: { pose: () => ({ x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }), setPose: () => {}, easeTo: () => {} },
			held: () => false,
			preload: () => Promise.resolve()
		} as CinematicHost
		const playing = new CinematicPlayer(host).play(async (cut) => {
			await cut.picture.grade({ saturation: 0 }, 0)
			await cut.wait(1)
		})
		playing.cut.frame(0.1)
		await Promise.resolve()
		expect(say()?.look?.saturation).toBe(0)
		picture.frame({ saturation: 1.1, contrast: 1.05 }, [], 0)
		expect(settings.saturation).toBe(0)
		playing.stop()
		await playing.done
		expect(say()).toBeNull()
		picture.frame({ saturation: 1.1, contrast: 1.05 }, [], 0)
		expect(settings.saturation).toBeCloseTo(1.1)
	})
})

describe('cinematicPicture.test.ts: the world’s picture on lite', () => {
	it('lays a cinematic’s look over the map’s and gives the map’s back exactly; depth of field only while asked', () => {
		const { picture, settings } = staged()
		const map = { saturation: 1.2, bloom: 0.3 }
		picture.frame(map, [], 0)
		const before = JSON.stringify(picture.now)
		const written = JSON.stringify(settings)
		picture.cinematic = { look: { saturation: 0.4 }, focus: { distance: 12, aperture: 2 } }
		picture.frame(map, [], 0)
		expect(picture.now.saturation).toBe(0.4)
		expect(picture.now.bloom).toBe(0.3)
		expect(pictureStages(settings).depthOfField).toBe(true)
		expect(settings.lens?.focus).toEqual({ distance: 12, aperture: 2 })
		picture.cinematic = null
		picture.frame(map, [], 0)
		expect(JSON.stringify(picture.now)).toBe(before)
		expect(JSON.stringify(settings)).toBe(written)
		expect(pictureStages(settings).depthOfField).toBe(false)
		// grain or the colours split alone: the film after the sharpening, no depth of field
		picture.cinematic = { grain: 0.4 }
		picture.frame(map, [], 0)
		expect(pictureStages(settings)).toMatchObject({ depthOfField: false, film: 'own' })
		expect(pictureStages(settings).passes.slice(-2)).toEqual(['film', 'fxaa'])
	})

	it('blurs what is out of focus in three steps, the widest Babylon has, each at a smaller size, then merged', () => {
		const { picture, settings } = staged()
		picture.cinematic = { focus: { distance: 17, aperture: 0.15 } }
		picture.frame(undefined, [], 0)
		// the lens as asked
		expect(settings.lens?.focus).toEqual({ distance: 17, aperture: 0.15 })
		const { passes } = pictureStages(settings)
		const dof = passes.filter((pass) => pass.startsWith('depth of field'))
		expect(dof).toEqual([
			'depth of field',
			'depth of field, blur 0 down',
			'depth of field, blur 0 across',
			'depth of field, blur 1 down',
			'depth of field, blur 1 across',
			'depth of field, blur 2 down',
			'depth of field, blur 2 across',
			'depth of field, merge'
		])
		expect(dof.filter((pass) => pass.includes('blur'))).toHaveLength(6)
		// before the bloom, after the blend
		expect(passes.indexOf('depth of field, merge')).toBeGreaterThan(passes.indexOf('blend'))
	})
})
