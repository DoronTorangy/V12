/** The iron name as it is drawn: all that `title.ts` shows, made once on the renderer, and put as it is at a second by `frame` */
import type { Batch, Geometry, Material, MaterialKind, Renderer } from '@v12-engine/client/lite'
import { samplerBinding, textureBinding, uniformBinding } from '@v12-engine/render'
import type { Hanging } from '../../kit/chains'
import { clamp } from '../../kit/sums'
import { bloodInAir, drips, embers, MOST_BLOOD, MOST_STREAKS, type Pen, rain, sparks } from './air'
import { hangDef, MIDDLE } from './hung'
import type { IronFiles } from './load'
import { square, tube } from './load'
import { airKind, darkKind, ironKind, PAST_IT, streakKind, TITLE_FLOATS } from './shaders'

/** Where the cold light stands, from the word: up on the left, far behind it */
const COLD = [-5, 5.6, 27] as const

/** Links drawn beyond the far end of each chain, straight on: in the flight those ends come into the picture */
const BEYOND = 14

/** The seconds a frame is made of */
export interface Now {
	/** Seconds since the title began, as the world runs */
	world: number
	/** The world's second the word is let fly, and the one the blood comes */
	flies: number
	blood: number
	/** How much light there is, 0 to 1 */
	light: number
	/** How much the picture rushes at the lens, 0 to 1 */
	rush: number
}

/** Copies written afresh each frame, their matrices all at the title's place: only their own floats say where they are */
class Copies implements Pen {
	private readonly extra: Float32Array
	readonly batch: Batch
	private count = 0

	constructor(
		renderer: Renderer,
		geometry: Geometry,
		material: Material,
		private readonly most: number,
		floats: number,
		place: readonly number[]
	) {
		this.extra = new Float32Array(most * floats)
		const matrices = new Float32Array(most * 16)
		for (let i = 0; i < most; i++) matrices.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, ...place, 1], i * 16)
		this.batch = renderer.batch(geometry, material, matrices, 0, { extra: this.extra, moving: true, velocity: false, margin: 60 })
	}

	put(...floats: number[]): void {
		if (this.count < this.most) this.extra.set(floats, this.count++ * floats.length)
	}

	/** Draws what was put since the last time */
	show(): void {
		this.batch.touch(this.count)
		this.count = 0
	}

	dispose(): void {
		this.batch.dispose()
	}
}

export class IronName {
	private readonly gone: (() => void)[] = []
	/** The snaps that stop it: what is drawn straight for a moment on the way gives no spark */
	private readonly bites: Hanging['snaps']

	private constructor(
		private readonly renderer: Renderer,
		private readonly hung: Hanging,
		private readonly place: [number, number, number],
		private readonly drawn: { word: Batch; links: Batch; air: Copies; streaks: Copies; dark: Batch[] },
		private readonly uniforms: ReturnType<Renderer['uniforms']>,
		private readonly past: ReturnType<Renderer['post']['addPass']>
	) {
		const first = hung.snaps.find((snap) => snap.hard > 8)?.at ?? 0
		this.bites = hung.snaps.filter((snap) => snap.at >= first)
	}

	/** Makes it at a place of the world, everything on the card before it is first seen */
	static async make(renderer: Renderer, files: IronFiles, hung: Hanging, place: [number, number, number]): Promise<IronName> {
		const [grain, face, stain] = await Promise.all([
			renderer.picture(files.grain, { anisotropy: 8 }),
			renderer.picture(files.face, { wrapU: 'clamp', wrapV: 'clamp', anisotropy: 8 }),
			renderer.picture(files.stain, { wrapU: 'clamp', wrapV: 'clamp' })
		])
		const uniforms = renderer.uniforms(new Float32Array(TITLE_FLOATS))
		const material = (kind: MaterialKind, flags = '', more: { blend?: boolean; order?: 'last' | number } = {}) =>
			renderer.kindMaterial(kind, {
				flags,
				bindings: [uniformBinding('title', 0), ...(kind === ironKind ? IRON_BINDINGS : [])],
				resources: {
					title: uniforms.resource,
					...(kind === ironKind && {
						grain: grain.resource,
						grainSampler: grain.sampler,
						face: face.resource,
						stain: stain.resource,
						faceSampler: face.sampler
					})
				},
				backFaceCulling: false,
				...more
			})
		const [word, link, sheet, line, string] = [
			renderer.geometry(files.shapes.word),
			renderer.geometry(files.shapes.link),
			square(renderer),
			square(renderer, true),
			tube(renderer)
		]
		const still = { moving: true, margin: 40 }
		const words = renderer.batch(word, material(ironKind, 'word'), new Float32Array(16), 1, still)
		const links = renderer.batch(
			link,
			material(ironKind, 'link'),
			new Float32Array((hung.count + hangDef.chains.length * BEYOND) * 16),
			hung.count,
			still
		)
		const air = new Copies(renderer, string, material(airKind), MOST_BLOOD, 12, place)
		const streaks = new Copies(renderer, line, material(streakKind, '', { blend: true, order: 6 }), MOST_STREAKS, 12, place)
		const flat = (z: number, wide: number, high: number) =>
			Float32Array.of(wide, 0, 0, 0, 0, high, 0, 0, 0, 0, 1, 0, place[0], place[1], place[2] + z, 1)
		const back = renderer.batch(sheet, material(darkKind, 'back', { order: 'last' }), flat(34, 420, 260), 1, { velocity: false })
		const veils = [flat(4.5, 90, 50), flat(-2.6, 60, 40)].map((matrix, i) =>
			renderer.batch(sheet, material(darkKind, 'veil', { blend: true, order: 4 + i * 4 }), matrix, 1, { velocity: false })
		)
		const past = renderer.post.addPass('beforeTaa', PAST_IT, { name: 'iron name' })
		const made = new IronName(renderer, hung, place, { word: words, links, air, streaks, dark: [back, ...veils] }, uniforms, past)
		const all = [words, links, air, streaks, back, ...veils, word, link, sheet, line, string, uniforms, grain, face, stain]
		made.gone.push(() => past.remove(), ...all.map((each) => () => each.dispose()))
		await Promise.all([words, links, air.batch, streaks.batch, back, ...veils].map((each) => renderer.prepare(each.material)))
		made.hide()
		return made
	}

	/** Draws nothing of it until the next `frame` */
	hide(): void {
		const { word, links, air, streaks, dark } = this.drawn
		for (const each of [word, links, ...dark]) each.touch(0)
		air.show()
		streaks.show()
		this.past.enabled = false
		this.shown = false
	}
	private shown = false

	/** Puts it as it is at a second */
	frame({ world, flies, blood, light, rush }: Now): void {
		const { hung, place } = this
		const { word, links, air, streaks, dark } = this.drawn
		if (!this.shown) {
			for (const each of dark) each.touch(1)
			this.past.enabled = this.shown = true
		}
		const second = Math.max(world - flies, 0)
		const bled = world - blood

		const m = word.matrices
		hung.body(second, m)
		for (let k = 0; k < 3; k++) m[12 + k] += place[k] - m[8 + k] * MIDDLE
		word.touch(1)
		hung.links(second, links.matrices)
		const all = second < hangDef.thrown!.until + 0.1 ? links.matrices.length / 16 : hung.count
		if (all > hung.count) this.goOn(links.matrices)
		for (let i = 0; i < all; i++) for (let k = 0; k < 3; k++) links.matrices[i * 16 + 12 + k] += place[k]
		links.touch(all)

		if (bled > 0) {
			bloodInAir(air, bled, place)
			drips(air, bled, blood - flies, hung, place)
		}
		air.show()
		if (light > 0.01) {
			rain(streaks, world, place, light)
			embers(streaks, world, place, light)
			if (world > flies) sparks(streaks, second, this.bites, place)
		}
		streaks.show()

		// the brightest spark lights the iron near it
		let spark = [0, 0, 0, 0]
		for (const { at, place: from, hard } of this.bites) {
			const much = second < at ? 0 : Math.min(hard, 22) * 0.55 * Math.exp(-(second - at) * 13)
			if (much > spark[3]) spark = [from[0] + place[0], from[1] + place[1], from[2] + place[2] - 0.7, much]
		}
		const breath = 0.86 + 0.09 * Math.sin(world * 2.1) + 0.05 * Math.sin(world * 5.3 + 1)
		this.uniforms.data.set([world, bled, light, breath, ...place, 0, ...spark, ...COLD, 0, 0.1, 0, 0, 0])
		this.uniforms.write()

		const seen = this.onScreen(COLD)
		const middle = this.onScreen([0, 0.2, 8])
		this.past.values.set([seen[0], seen[1], 0.135 * light, (world * 60) % 64, middle[0], middle[1], clamp(rush) * 0.15, 0])
	}

	/** Each chain goes straight on past its far end, as its last two links lie */
	private goOn(matrices: Float32Array): void {
		let last = -1
		let to = this.hung.count
		for (const { links } of hangDef.chains) {
			last += links
			for (let n = 1; n <= BEYOND; n++, to++) {
				matrices.copyWithin(to * 16, (last - (n % 2)) * 16, (last - (n % 2)) * 16 + 16)
				for (let k = 0; k < 3; k++) {
					const way = matrices[last * 16 + k]
					matrices[to * 16 + k] = way
					matrices[to * 16 + 12 + k] = matrices[last * 16 + 12 + k] + way * hangDef.link.pitch * n
				}
			}
		}
	}

	/** Where a place about the word is on the screen, from its upper left corner */
	private onScreen(from: readonly number[]): [number, number] {
		const m = this.renderer.viewProjection
		const [x, y, z] = [0, 1, 2].map((k) => from[k] + this.place[k])
		const w = m[3] * x + m[7] * y + m[11] * z + m[15]
		return [0.5 + (0.5 * (m[0] * x + m[4] * y + m[8] * z + m[12])) / w, 0.5 - (0.5 * (m[1] * x + m[5] * y + m[9] * z + m[13])) / w]
	}

	dispose(): void {
		for (const end of this.gone.splice(0)) end()
	}
}

const IRON_BINDINGS = [
	textureBinding('grain', 1),
	samplerBinding('grainSampler', 2),
	textureBinding('face', 3),
	textureBinding('stain', 4),
	samplerBinding('faceSampler', 5)
]
