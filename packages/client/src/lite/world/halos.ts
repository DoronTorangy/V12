/**
 * The lights' glowing balls (`LightDef.halo`): the client's `WorldLights.haloOf` on the renderer. A ball a cell
 * across scaled to the halo's width, of the light's colour lit by nothing (Babylon's `disableLighting` with that
 * emissive colour), one batch a colour (the client's one source mesh a colour) given to the glow layer in that
 * colour, so that it glows past its edges as the client's did (`WorldGlow.add`). How big each is a frame is the
 * lamps' to say (`WorldLamps.frame`): none where its light is out.
 */
import type { Geometry, Material, Renderer } from '@v12-engine/render'
import { KIT_SHAPES } from '../kit/draw'
import { Copies } from '../units/copies'
import { composeInto } from '../units/place'
import { solid } from '../units/solids'

/** A ball of the halos': which batch, and its handle there */
export interface Halo {
	readonly copies: Copies
	readonly handle: number
}

export class LampHalos {
	private geometry?: Geometry
	private material?: Material
	private readonly sets = new Map<string, Copies>()

	constructor(private readonly renderer: Pick<Renderer, 'geometry' | 'kindMaterial' | 'batch'>) {}

	/** A ball of a colour, out of sight until it is placed */
	add(colour: readonly number[]): Halo {
		const key = colour.map((c) => Math.round(Math.min(1, Math.max(0, c)) * 255)).join(',')
		let copies = this.sets.get(key)
		if (!copies) {
			this.geometry ??= this.renderer.geometry(solid('sphere'))
			this.material ??= this.renderer.kindMaterial(KIT_SHAPES, { flags: 'unlit', bindings: [], resources: {}, backFaceCulling: true })
			copies = new Copies(this.renderer as Renderer, this.geometry, this.material, 8, { castsShadows: false, moving: true, velocity: false })
			copies.glow([colour[0], colour[1], colour[2]])
			this.sets.set(key, copies)
		}
		const handle = copies.add()
		const at = copies.place(handle) * copies.floats
		copies.extra.fill(0, at, at + copies.floats)
		copies.extra[at] = colour[0]
		copies.extra[at + 1] = colour[1]
		copies.extra[at + 2] = colour[2]
		copies.extra[at + 3] = 1
		copies.carriedChanged()
		const halo = { copies, handle }
		this.place(halo, 0, 0, 0, 0)
		return halo
	}

	/** Where a ball is and how wide: 0 hides it */
	place(halo: Halo, x: number, y: number, z: number, size: number): void {
		const { copies, handle } = halo
		const at = copies.place(handle)
		if (at < 0) return
		composeInto(copies.matrices, at * 16, x, y, z, 0, 0, 0, size, size, size)
		copies.touched()
	}

	remove(halo: Halo): void {
		halo.copies.remove(halo.handle)
	}

	/** Once a frame, after every ball is placed */
	flush(): void {
		for (const copies of this.sets.values()) copies.flush()
	}

	dispose(): void {
		for (const copies of this.sets.values()) copies.dispose()
		this.sets.clear()
		this.geometry?.dispose()
		this.geometry = undefined
	}
}
