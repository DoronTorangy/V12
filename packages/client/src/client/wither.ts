/**
 * Land that dies, as a game says it looks (`GameView.world.wither`): a layer of cells of the game's (`defineCellLayer`)
 * says how dead each cell is, and everything of the world shows it. What spreads it, and what it does to those who
 * stand on it, is the game's rules'.
 */
import type { Rgb } from './render/kit'

/**
 * How the land looks where a layer of the game's cells says it is dead: the ground turns to another in veins that run
 * ahead of the rest, leaves turn and fall, grass and bushes shrivel, colours drain away and a low mist creeps over it.
 * Units keep their colours. What is left out is the client's own
 *
 * @beta
 */
export interface WitherLook {
	/** The layer of cells it is read from (`CellLayerDef.id`) */
	layer: string
	/** How dead a value of the layer is, 0 alive to 1 dead: `value / 255` when left out */
	dead?: (value: number) => number
	/** How much of a dead cell is fed still, 0 to 1: its front glows and its mist moves; the rest is a scar, its ground `scar`. All of it when left out */
	fed?: (value: number) => number
	/** The tile dead ground is drawn as (`defineTile`'s id): the ground keeps its own, drained, when left out */
	ground?: string
	/** The tile of dead ground nothing feeds any more: as `ground` when left out */
	scar?: string
	/**
	 * The light left on what is dead, and how much of its colour is gone, 0 to 1. `of`: another for some of the scenery, by
	 * what it is made of (a name of `GameView.world.surfaces`: wood dark and wet, iron rusty) or by its model's path (one
	 * that ends in `*` for all that begin so). A light over 1 counts as 1: nothing is lighter dead than it was alive
	 */
	drain?: WitherDrain & { of?: Readonly<Record<string, WitherDrain>> }
	/** How much of that comes over the whole picture, units too, as the camera is over dead land, 0 to 1 */
	mood?: number
	/** The colour leaves and grass turn before they are gone, as a share of how bright they were */
	leaf?: Readonly<Rgb>
	/** What glows along the veins of its front, and how strongly: nothing with `much` 0 */
	edge?: { color?: Readonly<Rgb>; much?: number }
	/**
	 * The mist over dead ground: how high it lies, in cells; how much of what is behind a cell of it is hidden, 0 to 1; its
	 * colour; how long a wisp is and how fast it drifts, in cells and cells a second. None with `false`
	 */
	mist?: { height?: number; density?: number; color?: Readonly<Rgb>; wisp?: number; drift?: number } | false
	/** The model each model of the scenery is once it is dead, by the living one's path: a tree with bare boughs, which
	 * stands in its place as its leaves go. `false`: nothing is left of it (a flower, a fern). A model not here keeps
	 * standing, without its leaves */
	scenery?: Readonly<Record<string, string | false>>
	/** Over how many seconds a cell's look follows its value */
	ease?: number
	/**
	 * How it lies on the minimap: dead ground, the scar nothing feeds any more, the line of its front, and how much of the
	 * living ground they cover, 0 to 1. The map as it was with `false`
	 */
	map?: { dead?: Readonly<Rgb>; scar?: Readonly<Rgb>; edge?: Readonly<Rgb>; much?: number } | false
}

/**
 * How what is dead is drained: the light left on it, each colour's share, and how much of its own colour is gone, 0 to 1
 *
 * @beta
 */
export interface WitherDrain {
	/** The light left on it, a share of each colour, 0 to 1 */
	light?: Readonly<Rgb>
	/** How much of its own colour is gone, 0 to 1 */
	much?: number
}

/**
 * What a look says of a surface or of a model by itself (`WitherLook.drain.of`), as the scenery's materials are given it:
 * the light left and how much of its colour is gone, nothing where it is drained as everything is. A model's whole path
 * goes before one that ends in `*`, and the longer of two of those before the shorter
 */
export function witherDrainOf(drain: WitherLook['drain'], name: string): [number, number, number, number] | undefined {
	const of = drain?.of
	if (!of) return undefined
	let said: WitherDrain | undefined = of[name]
	if (!said) {
		let longest = -1
		for (const [each, one] of Object.entries(of))
			if (each.endsWith('*') && each.length > longest && name.startsWith(each.slice(0, -1))) [longest, said] = [each.length, one]
	}
	if (!said) return undefined
	const share = (value: number) => Math.min(Math.max(value, 0), 1)
	const light = said.light ?? drain?.light ?? WITHER.light
	return [share(light[0]), share(light[1]), share(light[2]), share(said.much ?? drain?.much ?? WITHER.drained)]
}

/** Dead land as the minimap draws it: how dead and how fed each cell is as it is shown now, `moved` another number each time that changed */
export interface WitherDrawn {
	dead: ArrayLike<number>
	fed: ArrayLike<number>
	moved: number
	look: Required<Exclude<WitherLook['map'], false | undefined>>
}

/**
 * The minimap's picture of dead land, a pixel a cell and its far side at the top as the map's own: laid over the ground,
 * black where it is dead, its front a line of embers
 */
export function paintWither(drawn: WitherDrawn, width: number, depth: number, pixels: Uint8ClampedArray): void {
	const { dead, fed, look } = drawn
	for (let z = 0, cell = 0; z < depth; z++) {
		let at = (depth - 1 - z) * width * 4
		for (let x = 0; x < width; x++, cell++, at += 4) {
			const gone = dead[cell]
			if (gone < 0.02) {
				pixels[at + 3] = 0
				continue
			}
			const feeds = fed[cell]
			// (the front: dead by half, and fed)
			const front = Math.max(0, 1 - Math.abs(gone - 0.45) / 0.4) * feeds
			for (let i = 0; i < 3; i++) {
				const ground = look.scar[i] + (look.dead[i] - look.scar[i]) * feeds
				pixels[at + i] = (ground + (look.edge[i] - ground) * front) * 255
			}
			pixels[at + 3] = Math.min(1, gone * 1.6) * look.much * 255
		}
	}
}

/** What a look leaves out */
export const WITHER = {
	light: [0.5, 0.5, 0.54] as Readonly<Rgb>,
	drained: 0.8,
	mood: 0.3,
	leaf: [0.92, 0.74, 0.42] as Readonly<Rgb>,
	edge: [1, 0.42, 0.1] as Readonly<Rgb>,
	glow: 0.9,
	mist: { height: 1.5, density: 0.2, color: [0.3, 0.32, 0.36] as Readonly<Rgb>, wisp: 7, drift: 0.35 },
	ease: 1.5,
	map: {
		dead: [0.055, 0.045, 0.06] as Readonly<Rgb>,
		scar: [0.17, 0.16, 0.17] as Readonly<Rgb>,
		edge: [0.78, 0.25, 0.07] as Readonly<Rgb>,
		much: 0.9
	}
} as const
