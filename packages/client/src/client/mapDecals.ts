import type { ParticleTexture } from './fx/types'
import type { MapDecal } from '#client/client/maps/looks'
import type { Rgb } from '#client/client/render/kit'

/*
 * The marks laid on the ground of a map (EQ16, `MapEnvironment.decals`): scorches, blood, a road's ruts, runes, each a
 * picture over a patch of the ground that follows it up and down, turned, sized, tinted and faded. Drawn alike in a game
 * and in the editor, from the map every player has; nothing of them is the rules'. Every decal of one picture is in one
 * mesh, made again as they or the ground under them change: one draw a picture, however many there are.
 */

/**
 * A kind of mark a game lays on its maps' ground (`GameView.ground.decals`, by id): its picture, and how a new one is
 * tinted and sized. The editor's Decals palette offers each; `presetDecals` has ready-made ones
 *
 * @beta
 */
export interface DecalLook {
	/** What the editor calls it: its id when left out */
	name?: string
	/**
	 * Its picture: by its path in `textures/` (`fx/scorch.png`), or one the client draws (`stain`, `crack`, `ring` and the
	 * rest of `ParticleTexture`). White and see-through where it is not drawn: the tint colours it
	 */
	texture: string
	/** What it is drawn with where `texture`'s file is not there: one the client draws */
	fallback?: ParticleTexture
	/** The colour its picture is multiplied by: as it is (white) when left out. A decal's own tint goes over it */
	tint?: Rgb
	/** How much it shows, 0 to 1: all of it when left out */
	opacity?: number
	/** How wide one is, in cells, where a decal does not say: 2 when left out */
	size?: number
	/**
	 * How it is laid over the ground: as paint, lit as the ground is (`normal`, when left out), or added to it as light,
	 * unlit, glowing by night as by day (`add`: a rune, a glyph, embers)
	 */
	blend?: 'normal' | 'add'
}

/** The ready-made decal looks (`presetDecals`), over the shared art's pictures (`@v12-engine/assets`' fx) and the client's own */
const PRESET_DECALS: Readonly<Record<string, DecalLook>> = {
	scorch: { name: 'Scorch', texture: 'fx/scorch.png', fallback: 'stain', tint: [0.08, 0.06, 0.05], opacity: 0.85, size: 3 },
	blood: { name: 'Blood', texture: 'stain', tint: [0.4, 0.02, 0.03], opacity: 0.9, size: 1.5 },
	crack: { name: 'Crack', texture: 'crack', tint: [0.14, 0.11, 0.09], opacity: 0.8, size: 3 },
	ruts: { name: 'Road marks', texture: 'fx/dirt.png', fallback: 'stain', tint: [0.3, 0.22, 0.14], opacity: 0.7, size: 2.5 },
	rune: { name: 'Rune', texture: 'fx/rune.png', fallback: 'ring', tint: [0.45, 0.75, 1], size: 2.5, blend: 'add' },
	glyph: { name: 'Glyph', texture: 'fx/glyph.png', fallback: 'ring', tint: [1, 0.7, 0.3], size: 2, blend: 'add' }
}

/**
 * Ready-made decal looks, for a game to take into its view (`GameView.ground.decals`): a scorch, blood, a crack, road
 * marks, a rune and a glyph, or those named, with the game's own over them (`{ ...presetDecals(), moss }`). The scorch,
 * the ruts and the runes draw the shared art's pictures (`@v12-engine/assets`' fx), the client's own where it is not there.
 * Nothing is offered or drawn of a look the view does not have: the client has none of its own
 *
 * @beta
 */
export function presetDecals(kinds: readonly string[] = Object.keys(PRESET_DECALS)): Record<string, DecalLook> {
	return Object.fromEntries(kinds.filter((kind) => PRESET_DECALS[kind]).map((kind) => [kind, { ...PRESET_DECALS[kind]! }]))
}

/** A decal's size where neither it nor its look says, in cells */
const SIZE = 2

/** What a decal is drawn with: its picture, and its colour and how much it shows from its look and its own */
interface DrawnDecal {
	texture: string
	fallback?: ParticleTexture
	/** Added to the ground as light, unlit (`DecalLook.blend`) */
	add: boolean
	color: Rgb
	alpha: number
	size: number
}

/**
 * What a decal of the map is drawn with: its look of the game's (`GameView.ground.decals`), else its `look` as a
 * picture, with its tint over the look's and its fade under the look's opacity
 *
 * @internal
 */
export function decalDrawn(decal: MapDecal, looks: Readonly<Record<string, DecalLook>> | undefined): DrawnDecal {
	const look = looks?.[decal.look] ?? { texture: decal.look }
	const tint = look.tint ?? [1, 1, 1]
	const own = decal.tint ?? [1, 1, 1]
	const fade = Math.min(Math.max(decal.fade ?? 0, 0), 1)
	return {
		texture: look.texture,
		fallback: look.fallback,
		add: look.blend === 'add',
		color: [tint[0] * own[0], tint[1] * own[1], tint[2] * own[2]],
		alpha: Math.min(Math.max(look.opacity ?? 1, 0), 1) * (1 - fade),
		size: Math.max(decal.size ?? look.size ?? SIZE, 0.05)
	}
}
