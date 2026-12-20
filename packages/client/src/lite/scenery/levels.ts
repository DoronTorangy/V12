/**
 * The levels of detail of scenery, worked out without a scene: which level a thing is drawn at by its distance
 * (the client's `WorldDetail.picked`, with its hold), which its shadow is drawn at (`shadowAt`), which file a level
 * is drawn from (`DetailModels.levelFile`), and how a fade between two levels is told to the card (`levelFade.ts`).
 *
 * A level here is a map's (`MapDetailLevel`), or the game's (`DetailLevel`, whose `when` is code): it applies by its
 * distance (`from`), by how many pixels tall the thing is on the screen (`under`), by the regions the camera is over
 * (`region`, `!region` for those it is not) or by code (`when`), as the client's picker has it (`pickLevelIn`).
 */
import type { MapDetailLevel } from '@v12-engine/engine'
import type { DetailContext, DetailLevel } from '#client/client/WorldDetail'

/**
 * A lighter level made in the page is drawn from a file of this name: its model's, this, and the part it keeps (the client's `MADE_HERE`)
 *
 * @beta
 */
export const MADE_HERE = '#lod@'

/** A level it is at or past holds until this much nearer (the client's `DETAIL_HYSTERESIS`) */
export const DETAIL_HOLD = 0.8

/** What a level is drawn from: the model's own file (`''`), another file, its picture, or nothing */
export const PICTURE = '#impostor'
export type LevelFile = string | null

/** The part of the triangles the n-th made level keeps where its file does not say (`DetailModels`) */
const DEFAULT_RATIOS = [0.4, 0.15]

const FULL: readonly MapDetailLevel[] = [{}]

export const isNone = (level: MapDetailLevel | undefined): boolean => level?.draw === 'none'

/** A thing's levels as everything says: its own, the map's for its model, the game's for it, the map's, the game's; and nothing past `cull` */
export function resolveLevels(
	said: { own?: readonly MapDetailLevel[]; mapModel?: readonly MapDetailLevel[]; gameModel?: readonly MapDetailLevel[]; map?: readonly MapDetailLevel[]; game?: readonly MapDetailLevel[] },
	cull?: number
): readonly MapDetailLevel[] {
	const levels = said.own ?? said.mapModel ?? said.gameModel ?? said.map ?? said.game ?? FULL
	const resolved = [...(levels.length ? levels : FULL)]
	if (cull !== undefined) {
		// nothing past it, unless it is nothing nearer already
		const sooner = resolved.some((level, index) => index > 0 && isNone(level) && level.from !== undefined && level.from <= cull)
		if (!sooner) resolved.push({ draw: 'none', from: cull })
	}
	return resolved
}

/**
 * The last level that applies at a distance, with the hold: `scale` multiplies every `from` (the quality's, the map's)
 *
 * @beta
 */
export function pickLevel(levels: readonly MapDetailLevel[], current: number, distance: number, scale = 1): number {
	for (let index = levels.length - 1; index > 0; index--) {
		const level = levels[index]
		const held = index <= current
		if (level.from !== undefined && distance >= level.from * scale * (held ? DETAIL_HOLD : 1)) return index
	}
	return 0
}

/**
 * The last level that applies, held as `pickLevel` holds it: by distance (times `context.scale`), by the pixels a
 * thing is tall on the screen (`under`), by the regions the camera is over (`region`) or by code (`when`, given
 * `context`): the client's `WorldDetail.picked`, line for line
 */
export function pickLevelIn(levels: readonly (MapDetailLevel | DetailLevel)[], current: number, context: DetailContext): number {
	for (let index = levels.length - 1; index > 0; index--) {
		const level = levels[index] as DetailLevel
		const held = index <= current
		if (level.from !== undefined && context.distance >= level.from * context.scale * (held ? DETAIL_HOLD : 1)) return index
		if (level.under !== undefined && context.pixels <= level.under / (held ? DETAIL_HOLD : 1)) return index
		if (level.region !== undefined) {
			const not = level.region.startsWith('!')
			if (context.regions.includes(not ? level.region.slice(1) : level.region) !== not) return index
		}
		if (typeof level.when === 'function' && level.when(context)) return index
	}
	return 0
}

/**
 * The level a thing's shadow is drawn at, drawn at `level`: as the level says, else as many coarser as the bias,
 * never nothing nor a picture by the bias. -1 for none. A picture casts its own card's
 *
 * @beta
 */
export function shadowLevel(levels: readonly MapDetailLevel[], level: number, bias = 0): number {
	if (isNone(levels[level])) return -1
	const said = levels[level].shadow
	if (said !== undefined) {
		const at = Math.max(0, Math.min(levels.length - 1, Math.floor(said)))
		return isNone(levels[at]) ? -1 : at
	}
	if (levels[level].draw === 'impostor') return level
	let at = Math.min(levels.length - 1, level + Math.max(0, Math.floor(bias)))
	while (at > level && (isNone(levels[at]) || levels[at].draw === 'impostor')) at--
	return at
}

/**
 * The file each level of a model is drawn from: `made` are the lighter levels made beside the model
 * (`Assets.levelsOf`: by their files, and the part of the triangles each keeps where known). A level by a ratio
 * takes the nearest of them in what it keeps; with none said, the n-th level by a ratio is `<model>.lod<n>.glb`;
 * with none made, the model's own file. Where the game says so (`simplify`: `DetailLook.simplify`), a level by a ratio
 * of a model none is made of is one made in the page (`<model>#lod@<ratio>`: `SceneryModels`)
 */
export function levelFiles(
	model: string,
	levels: readonly MapDetailLevel[],
	made: readonly { src: string; ratio?: number }[] | undefined,
	simplify = false
): LevelFile[] {
	return levels.map((level, index) => {
		if (index === 0) return ''
		if (level.draw === 'none') return null
		if (level.draw === 'impostor') return PICTURE
		if (level.model !== undefined) return level.model === model ? '' : level.model
		if (level.ratio === undefined) return ''
		if (simplify && !made?.length) return `${model}${MADE_HERE}${level.ratio}`
		if (made) {
			if (!made.length) return ''
			let best = made[0]
			let off = Infinity
			made.forEach((each, i) => {
				const away = Math.abs((each.ratio ?? DEFAULT_RATIOS[i] ?? 0) - level.ratio!)
				if (away < off) {
					off = away
					best = each
				}
			})
			return best.src
		}
		let n = 0
		for (let i = 1; i <= index; i++) if (levels[i]?.ratio !== undefined && !levels[i].draw && levels[i].model === undefined) n++
		return model.replace(/\.glb$/i, `.lod${n}.glb`)
	})
}

/**
 * How much of a copy that fades is there, as its copy carries it (the alpha of its tint): 1 whole; under 1 fading
 * in, that share of its pixels drawn; over 1 fading out, the share over 1 of its pixels left out. The copy fading
 * out and the one fading in are never drawn on the same pixel (`fadeKeeps`)
 */
export const fadeIn = (done: number): number => Math.min(Math.max(done, 0), 0.999)
export const fadeOut = (done: number): number => 1 + Math.min(Math.max(done, 0), 1)

/** The dither's value at a pixel, 0 to 1: the 8 by 8 ordered pattern of the shader (`levelFadeAt`), for tests */
export function ditherAt(x: number, y: number, turn = 0): number {
	const px = Math.floor(x) & 7
	const py = Math.floor(y) & 7
	const e = px ^ py
	const v = ((e & 1) << 5) | ((py & 1) << 4) | ((e & 2) << 2) | ((py & 2) << 1) | ((e & 4) >> 1) | ((py & 4) >> 2)
	const value = (v + 0.5) / 64 + turn
	return value - Math.floor(value)
}

/** Whether a pixel of a copy carrying `share` is drawn where the dither is `here`: what the shader's `discard` leaves */
export const fadeKeeps = (share: number, here: number): boolean => (share <= 1 ? here < share : here >= share - 1)

/** Whether a pixel of a merged chunk fading through the window `from` to `to` is drawn */
export const windowKeeps = (from: number, to: number, here: number): boolean => here >= from && here < to
