/**
 * How grass and bushes over a layer of cells look, as a game says it (`foliage`, `FoliageLook`): the look of the
 * layer, and of each of its styles over it (`styles`, by the value of the cells). Types and the two functions that
 * read a look (`foliageLookParts`, `layFoliageLook`): nothing of Babylon, so the editor and the maps' data read it too.
 *
 * A look written before the styles is one still: its flat fields (`color`, `tip`, `size`, `sway`, `shake`, `tilt`,
 * `far`) mean what they meant, each the old way of saying a field of a group (`colors.foot`, `wind.sway`, `walked`).
 * What draws reads a look by its groups alone (`foliageLookParts`).
 */
import type { AreaShape, Vec2 } from '@v12-engine/engine'
import type { FoliageShake } from './bushShake'
import type { CellWalker } from './cellLayerViews'
import type { Rgb } from '#client/client/render/kit'

/**
 * Seconds a cell of a style burns where the rules say nothing (`FoliageStyleDef.burns`)
 *
 * @internal
 */
export const BURNS = 6

/**
 * A model of the game's drawn as a bush (`FoliageLook.models`): a GLB of its assets, as a `ModelDef.src` names it
 *
 * @beta
 */
export interface BushModel {
	/** The model's path, as `ModelDef.src` gives it: `forest/bush_common.glb`, or a file the map brings */
	src: string
	/** How much bigger or smaller than it was made: 1 when left out */
	scale?: number
	/** How often it is picked among the others: 1 when left out */
	weight?: number
}

/**
 * One number for all, or the least and the greatest: each tuft or bush its own between them
 *
 * @beta
 */
export type FoliageRange = number | readonly [number, number]

/**
 * Patches that come and go over the ground, for what differs from place to place (size, colour, how thick it grows):
 * how far across a patch is, in cells, and how much it changes what it is of
 *
 * @beta
 */
export interface FoliageNoise {
	/** How far across a patch is, in cells: the look's own `noise` when left out, so that size, colour and thickness agree */
	scale?: number
	/** How much it changes, 0 (not at all) to 1 */
	amount: number
}

/**
 * The shape of a tuft of grass (`FoliageLook.shape`): what one copy drawn over a cell is made of
 *
 * @beta
 */
export interface FoliageShape {
	/**
	 * What a tuft is: `tuft` (flat blades leaning out from one foot, as the grass always was; when left out), `blade`
	 * (blades that taper and curve, of `segments` parts), `cross` (two or three cards crossed, with a picture on them:
	 * `texture`), `mesh` (a model of the game's as the tuft: `src`)
	 */
	kind?: 'tuft' | 'blade' | 'cross' | 'mesh'
	/** Blades to a tuft, of a `tuft` or a `blade`: 5 when left out */
	blades?: number
	/** How wide a blade is at its foot, of a tuft a unit tall: 0.09 when left out */
	width?: number
	/** How much a `blade` narrows to its tip, 0 (as wide as its foot) to 1 (a point): 1 when left out */
	taper?: number
	/** How far the tip of a blade leans out from its foot, of a tuft a unit tall: 0.3 when left out */
	curve?: number
	/** How far the tip of a `blade` hangs down past its highest point, 0 for not at all: 0 when left out */
	droop?: number
	/** How far apart the feet of a tuft's blades stand, of a tuft a unit tall: 0, one foot, when left out */
	spread?: number
	/**
	 * Parts along a `blade`, 1 to 4: near the camera, further, far (`FoliageLevels`): a lighter blade further off. [3, 2,
	 * 1] when left out. A `tuft` and a `cross` are the same at every level
	 */
	segments?: number | readonly [number, number, number]
	/** Cards of a `cross`, 2 or 3: 2 when left out */
	cards?: 2 | 3
	/** The picture on the cards of a `cross`, by its path under the game's assets: `textures/fern.png` */
	texture?: string
	/** How see-through a pixel of the picture is before it is left out, 0 to 1: 0.5 when left out */
	alphaCutoff?: number
	/** The model a `mesh` is, as `ModelDef.src` gives it */
	src?: string
}

/**
 * How big grass and bushes are (`FoliageLook.sizes`), over their `height`
 *
 * @beta
 */
export interface FoliageSizes {
	/** How much each differs in size, the smallest and the biggest of 1: [0.8, 1.25] when left out. The old `size` */
	each?: readonly [number, number]
	/** How wide each is for its height, the narrowest and the widest of 1: [1, 1] when left out */
	width?: readonly [number, number]
	/** Bigger in places and smaller in others, by patches (`FoliageNoise`): none when left out */
	noise?: FoliageNoise
	/** Smaller towards the edge of where it grows: over `cells` cells from the edge, down to the part `to` at it. None when left out */
	edge?: { cells: number; to: number }
}

/**
 * Which way grass and bushes are turned and lean (`FoliageLook.rotation`)
 *
 * @beta
 */
export interface FoliageRotation {
	/** How it is turned about, in degrees: one way for all, or each its own between two. [0, 360] when left out */
	yaw?: FoliageRange
	/** How far it turns to face downwind, 0 (not at all) to 1: 0 when left out */
	faceWind?: number
	/** How far it leans, in degrees: at most, or between two. 0 for the grass, 6 for models, when left out. The old `tilt` */
	lean?: FoliageRange
	/** Which way it leans: each its own (`random`, when left out), downwind (`wind`), or degrees around from north as the wind's */
	leanTo?: 'random' | 'wind' | number
	/** Whether it stands upright on a slope (when left out), or at right angles to the ground under it */
	upright?: boolean
}

/**
 * A colour of grass and bushes, 0 to 1 each: red, green, blue, and how much of it is seen where a fourth is given (1
 * whole, 0 not at all: `[0.5, 0.7, 0.3, 0.6]`); whole where it is not, as every colour written before was. What is
 * partly seen is drawn by leaving out a fixed pattern of its pixels, as the see-through around the player's units is:
 * nothing sorted, nothing blended, steady as the camera moves
 *
 * @beta
 */
export type FoliageColor = Readonly<Rgb> | readonly [number, number, number, number]

/**
 * How much of a colour is seen (`FoliageColor`): its fourth, else whole
 *
 * @internal
 */
export const opacityOf = (color: FoliageColor | undefined): number => {
	const a = color?.[3]
	return a === undefined ? 1 : a < 0 ? 0 : a > 1 ? 1 : a
}

/**
 * The colours of grass (`FoliageLook.colors`), and of models where a field says so (`vary`, `tint`, `patches`)
 *
 * @beta
 */
export interface FoliageColors {
	/**
	 * The colour at the foot of the blades, 0 to 1 each: of the grass, not of models. The old `color`. How much of it is
	 * seen too where a fourth is given (`FoliageColor`): up a blade from the foot's to the tip's, as the colour goes
	 */
	foot?: FoliageColor
	/** The colour at the tips of the blades. The old `tip`. With a fourth, how much of the tips is seen: grass that fades out towards its tips */
	tip?: FoliageColor
	/** More colours up a blade, each at a height (`at`, 0 the foot to 1 the tip), between the foot's and the tip's; how much is seen there with a fourth */
	stops?: readonly { at: number; color: FoliageColor }[]
	/** How much lighter and darker each is than the next, 0 to 1: 0.12 when left out, 0 for models */
	vary?: number
	/** How much each differs in hue, 0 to 1 (all the way round): 0 when left out */
	hue?: number
	/** How much each differs in how strong its colour is, 0 to 1: 0 when left out. Of the grass, not of models */
	saturation?: number
	/**
	 * Patches of another colour over the field (dry spots), by `FoliageNoise`: towards `to`, by `amount` at most. None when
	 * left out. A fourth of `to` is how much the patches are seen, turned towards as far as the colour is: thin patches
	 */
	patches?: FoliageNoise & { to: FoliageColor }
	/** How much of the colour of the ground under it it takes, 0 to 1: 0 when left out */
	ground?: number
	/** Dried out: every colour towards `to`, by `amount` (0 to 1). What a game changes with the season (`setLook`). A fourth of `to` is turned towards too */
	dry?: { to: FoliageColor; amount: number }
	/**
	 * A colour everything is multiplied by, models too: white when left out. Its fourth is how much of the whole style
	 * is seen (`[1, 1, 1, 0.5]`: half), of the grass and of models
	 */
	tint?: FoliageColor
}

/**
 * Where grass and bushes grow in the cells of their layer (`FoliageLook.placing`), over their `density`
 *
 * @beta
 */
export interface FoliagePlacing {
	/** Thicker in places and thinner in others, by patches (`FoliageNoise`): none when left out */
	clump?: FoliageNoise
	/** Thinner towards the edge of where it grows: over `cells` cells from the edge, down to the part `to` at it. None when left out */
	edge?: { cells: number; to: number }
	/** How far from a grid they are scattered, 0 (rows) to 1 (anywhere in the cell): 0.8 when left out, 0.7 for models */
	jitter?: number
	/** The slopes it grows on, the least and the steepest, in degrees: every slope when left out */
	slope?: readonly [number, number]
	/** The tiles of the ground it grows on alone, by id: every tile when left out. Of models too */
	tiles?: readonly string[]
	/** The tiles of the ground it never grows on, by id */
	notTiles?: readonly string[]
	/**
	 * What it keeps off: water, the walls of cliffs, the ground under buildings, and under scenery that blocks (and what
	 * is kept off by hand, `GameMap.pathing`): each of these when left out, `false` for each it grows through. And the
	 * game's road (the tile `road`) where `roads` is `true`: left out, grass grows where it is painted whatever the
	 * ground's tile, a road too (`tiles` and `notTiles` say otherwise). Laid again where they come and go. Models keep
	 * off nothing unless the look says `keepOff`, as they always grew where painted
	 */
	keepOff?: { water?: boolean; cliffs?: boolean; buildings?: boolean; doodads?: boolean; roads?: boolean }
}

/**
 * How grass is lit (`FoliageLook.light`)
 *
 * @beta
 */
export interface FoliageLight {
	/** Whether shadows fall on it: no when left out, as the grass always was (a mesh of its own a chunk where styles differ) */
	shadows?: boolean
	/** Lit as if every blade faced up (`up`, soft and even: when left out), or by the way each faces (`true`: a mesh of its own) */
	normals?: 'up' | 'true'
	/** How much light comes through the tips from behind, 0 to 1: 0 when left out */
	translucency?: number
	/** How much it shines, 0 for not at all: 0 when left out */
	specular?: number
	/** How far up from the foot it fades into the ground, of its height: 0 when left out */
	footFade?: number
}

/**
 * How grass and bushes are drawn by their distance from the camera (`FoliageLook.levels`), a chunk of the map at a
 * time: every one near, fewer and lighter further off, the fewest or none far away. Models (the layer's levels) are
 * drawn by their lighter files from `mid` and from `far` (`npm run lod`), none past `cull`, and never thinned; where
 * the look says none of the three, by the game's levels of detail of the model (`GameView.world.detail`)
 *
 * @beta
 */
export interface FoliageLevels {
	/** From this far, in cells, fewer are drawn (`midKeeps`), each lighter: the old `far.from` */
	mid?: number
	/** From this far, the fewest (`farKeeps`): the old `far.to` */
	far?: number
	/** Past this far, none at all: never when left out */
	cull?: number
	/**
	 * The part drawn from `mid` to `far`, 0 to 1, faded to over `fade` cells past `mid`, and on to `farKeeps` over as many
	 * past `far`. When left out, fewer and fewer from `mid` down to `farKeeps` at `far`, as the old `far` thinned
	 */
	midKeeps?: number
	/** The part drawn from `far`, 0 to 1: 0.25 when left out. The old `far.keep` */
	farKeeps?: number
	/** Over how many cells one level fades into the next: 4 when left out */
	fade?: number
}

/**
 * How grass and bushes move in the wind (`FoliageLook.wind`): the map's (`MapWind`), and gusts (`WindGust`)
 *
 * @beta
 */
export interface FoliageWind {
	/** How much it sways, 0 for none: 1 when left out. The old `sway` */
	sway?: number
	/** How little the wind bends it, 0 (soft: a meadow) to 1 (a reed that hardly moves): 0.4 when left out */
	stiffness?: number
	/** How much it joins the waves that roll downwind over a field, 0 for not at all: 1 when left out */
	waves?: number
	/** How much its tips shiver in a strong wind, 0 for not at all: 0.3 when left out */
	flutter?: number
	/** How far it leans downwind as the wind gets up, 0 for not at all: 1 when left out */
	lean?: number
	/** How fast it sways, of 1: 1 when left out */
	speed?: number
	/** How much lighter the tips are as the blades lie over in a wave, 0 to 1: what shows wind from above. 0.3 when left out */
	sheen?: number
}

/**
 * How grass and bushes move as they are walked through (`FoliageLook.walked`), and whether the grass stays down: bent
 * away from who is in it, wobbling as a spring settles, laid flat under feet and standing up again. Bushes shake and
 * are never laid flat. On this screen alone: what the rules make of trampling is the style's (`FoliageStyleDef.trample`)
 *
 * @beta
 */
export interface FoliageWalked {
	/** How far it bends away, 1 as made, 0 for not at all: 1 when left out. The old `shake.strength` */
	bend?: number
	/** How far around one in it it is bent, in cells, or by the size of each (`size`: twice its radius and 0.6 more, at most 3.2): 1.6 when left out */
	radius?: number | 'size'
	/** How much it wobbles as it is let go, 1 as made: 1 when left out */
	wobble?: number
	/** About how many seconds the wobble takes to settle once nobody moves it: 1.2 when left out */
	settle?: number
	/** How much harder it shakes as one steps in than as one moves about in it: 2 when left out */
	entry?: number
	/**
	 * Who moves it, of the units the player sees: `all` (when left out), `friends` (the player's own and allies'),
	 * `none`, or code. A unit the player does not see never does, unless the rules tell of it
	 * (`ConcealmentOptions.rustle`)
	 */
	who?: 'all' | 'friends' | 'none' | ((walker: CellWalker) => boolean)
	/** How far grass lies down under feet, 0 (not at all) to 1 (flat): 0 when left out */
	flatten?: number
	/** Seconds laid grass takes to stand again; 0 for never, until it is grown again. 8 when left out */
	recover?: number
	/** Whether one moving through leaves a trail of laid grass behind (with `flatten`): yes when left out */
	trail?: boolean
}

/**
 * How ruined grass and bushes look (`FoliageLook.ruined`): cut, crushed, burnt (`FOLIAGE_STATE`)
 *
 * @beta
 */
export interface FoliageRuined {
	/** How tall cut grass stands, of its height: 0.15 when left out. A cut bush is a stump of that share */
	stubble?: number
	/** The colour crushed (and cut) grass turns towards: a dry brown when left out. A fourth is how much of it is seen, as far as it turns */
	crushed?: FoliageColor
	/** The colour of what is burnt: near black when left out. A fourth is how much of the charred part is seen: burnt grass that fades */
	burnt?: FoliageColor
	/** Paint on the ground under what is cut and what is burnt (mown stripes, ash), each a paint of the ground's by name; `false` for none. Ash under the burnt alone when left out */
	paint?: { cut?: string | false; burnt?: string | false }
}

/**
 * How fire in grass and bushes looks and sounds (`FoliageLook.fire`): each part changed, or `false` for none of it. A
 * style says its own (`styles[n].fire`): dry grass that burns bright, a thicket that smokes. The glow of the burning
 * edge (`color`, `bright`) and the ash (`scorch`) are the layer's; the rest is each style's
 *
 * @beta
 */
export interface FoliageFireLook {
	/**
	 * The flames along the front, an effect of the view's by name (`GameView.fx.defs`, or a ready-made one: `fire`,
	 * `burning-ground`): the client's own low flames over the ground when left out. One plays over a few burning cells
	 * together, the nearest the camera's
	 */
	flames?: string | false
	/** The smoke over it, an effect by name, leaning with the wind: the ready-made `smoke` when left out */
	smoke?: string | false
	/** Embers flying off it, an effect by name: the ready-made `embers` when left out */
	embers?: string | false
	/** Whether the front lights what is around it, and how (a few lights along it, none on low quality): yes when left out */
	light?: boolean | { color?: Readonly<Rgb>; range?: number; intensity?: number }
	/** The colour of the flames and of the glowing edge as a blade chars: orange when left out. Red, green and blue alone: a glow is light added, how strong is `bright` */
	color?: Readonly<Rgb>
	/** How big and bright it burns, 1 as made: dry grass a little over 1 */
	bright?: number
	/** How much smoke it gives, 1 as made, 0 for none: a thicket over 1 */
	smoky?: number
	/** How dark the ash left on the ground under what burnt is (`ruined.paint.burnt`), 0 to 1: 1 when left out, `false` for none */
	scorch?: number | false
	/** The sound of it burning, looped, louder the more burns near the camera, by name: the client's own crackle when left out; `false` for none */
	sound?: string | false
	/** The sound of a cell catching where the player looks, by name: the client's own when left out; `false` for none */
	catches?: string | false
}

/**
 * Flowers and small plants mixed into a style of grass (`FoliageLook.scatter`): copies of a shape of their own, a few
 * a cell, laid in the grass's chunks with it. Every style that scatters the same shape draws it in one mesh a chunk
 *
 * @beta
 */
export interface FoliageScatter {
	/** Their shape (`FoliageShape`): a short tuft of three wide blades when left out, a flower's head at its tips */
	shape?: FoliageShape
	/** A model of the game's as their shape, as `ModelDef.src` gives it: `shape: { kind: 'mesh', src }` said shorter */
	src?: string
	/** How many to a cell: a part of one is a chance of one (0.1, one in ten cells). Fewer on low graphics */
	density: number
	/** How tall they stand, in world units: half the grass's height when left out */
	height?: number
	/** The colours of their tips, each copy one of them picked at random: white when left out. Their foot is the grass's. A fourth is how much of each is seen */
	colors?: readonly FoliageColor[]
	/** How much each differs in size, the smallest and the biggest of 1: [0.8, 1.2] when left out */
	sizes?: readonly [number, number]
}

/**
 * Grass grown from the ground's paint (`FoliageLook.on`): on every cell whose tile is one of `tiles`, with nothing
 * painted on the layer there. Kept in step as the ground is painted, in the editor and in play; a cell painted with
 * the layer by hand is drawn as it is painted (a style drawn as nothing, `false`, keeps it bare). A cell's tile is the
 * one painted on it (`Terrain.tiles`, as the rules and `placing.tiles` read it), not the blend the ground is drawn with
 * at its corners. Of the screen alone: the rules see no cells of it, so it hides nobody and never burns
 * (`growOnTiles` paints them into the layer, for a game that wants the rules to see them)
 *
 * @beta
 */
export interface FoliageOnTiles {
	/** The tiles it grows on, by id: `['grass', 'darkGrass']` */
	tiles: readonly string[]
	/**
	 * The style it is drawn as, a value of the layer (1 to 255): its look, density and all. When left out, a style of
	 * its own (`FOLIAGE_TILE_STYLE`, 255): the layer's look at `density` and a shorter `height`, under what the look's
	 * `styles[255]` says
	 */
	style?: number
	/** Tufts a cell where `style` is left out: 1 when left out, a short sward that costs little over a whole map */
	density?: number
	/** How tall it stands where `style` is left out, in world units: 0.7 of the layer's when left out */
	height?: number
}

/**
 * What a look of grass and bushes says that is plain data and the same for the code's look and a file's
 * (`FoliageLook`, `MapBushes`): what is drawn, its shape, sizes, turning, colours, where it grows, how it is lit, drawn
 * far off, moves in the wind, looks ruined and burning
 *
 * @beta
 */
export interface FoliageParts {
	/** What is drawn: tall grass made in code (`grass`), or the game's own models (`models`). Models where `models` names any, else grass, when left out */
	draw?: 'grass' | 'models'
	/** The shape of a tuft of grass (`FoliageShape`): the tuft the grass always was when left out */
	shape?: FoliageShape
	/** How big each is (`FoliageSizes`), over `height` */
	sizes?: FoliageSizes
	/** Which way each is turned and leans (`FoliageRotation`) */
	rotation?: FoliageRotation
	/** The colours (`FoliageColors`) */
	colors?: FoliageColors
	/** Where it grows in its cells (`FoliagePlacing`), over `density` */
	placing?: FoliagePlacing
	/** What its layout is drawn from: the same seed lays the same field, on every screen. 0 when left out */
	seed?: number
	/** How far across the patches of `sizes.noise`, `colors.patches` and `placing.clump` are where they do not say, in cells: 8 when left out */
	noise?: number
	/** How it is lit (`FoliageLight`) */
	light?: FoliageLight
	/** How it is drawn by its distance from the camera (`FoliageLevels`) */
	levels?: FoliageLevels
	/** How it moves in the wind (`FoliageWind`) */
	wind?: FoliageWind
	/** How it looks cut, crushed and burnt (`FoliageRuined`) */
	ruined?: FoliageRuined
	/** How it burns on the screen (`FoliageFireLook`); `false` for no flames, smoke, light or sound */
	fire?: FoliageFireLook | false
	/** Whether models cast shadows: yes, no, or only near the camera (`near`: their nearest level). Grass never does. No when left out, as bushes never did */
	shadow?: boolean | 'near'
	/** Flowers and small plants mixed into the grass (`FoliageScatter`), each kind its own: none when left out. Of the grass, not of models */
	scatter?: readonly FoliageScatter[]
}

/**
 * Grass and bushes over a layer of cells (`foliage`): tall grass made in code, or the game's own models, swaying in
 * the wind, moved by who goes through them, rustling as they do, and see-through around the player's own units. The
 * look of the whole layer, and of each of its styles over it (`styles`): a patch of the layer painted with another
 * value looks its own way. Every field is data, so the editor writes it to the game's `cellLayers.json`
 * (`layCellLayers`) or to a map (`MapEnvironment.bushes`); `who` takes code too.
 *
 * `color`, `tip`, `size`, `sway`, `shake`, `tilt` and `far` are the old way of saying `colors.foot`, `colors.tip`,
 * `sizes.each`, `wind.sway`, `walked`, `rotation.lean` and `levels`: read as ever, the new place winning where one
 * look says both (`foliageLookParts`)
 *
 * @beta
 */
export interface FoliageLook extends FoliageParts {
	/**
	 * The game's own models, drawn as the bushes in place of the tall grass: one picked for each, by `weight`, turned,
	 * sized and leaned a little each its own way. Tall grass when left out or empty
	 */
	models?: BushModel[]
	/** The colour at the foot of the blades, 0 to 1 each: of the grass, not of models. `colors.foot` said the old way */
	color?: FoliageColor
	/** The colour at the tips of the blades, 0 to 1 each. `colors.tip` said the old way */
	tip?: FoliageColor
	/**
	 * How tall it stands, in world units: 0.6 when left out for the grass (`FOLIAGE_HEIGHT`: knee-high to a unit of 1.5, a
	 * sixth of a tree; tall grass that hides a unit is about 1.4). A model is sized to it where it is given, and
	 * drawn at its own size (its `scale`) where it is not
	 */
	height?: number
	/** Tufts to a cell, 3 when left out; or models to a cell, 0.7 when left out (a part of one is a chance of one). Fewer on low graphics */
	density?: number
	/** How much each differs in size, the smallest and the biggest of 1: [0.8, 1.25] when left out. `sizes.each` said the old way */
	size?: readonly [number, number]
	/** How far a model leans each its own way, at most, in degrees: 6 when left out. `rotation.lean` said the old way */
	tilt?: number
	/** How much it sways in the wind, 0 for none: 1 when left out. `wind.sway` said the old way */
	sway?: number
	/** How it is shaken by who goes into it (`FoliageShake`); `false` for not at all. `walked` said the old way */
	shake?: FoliageShake | false
	/** How it moves as it is walked through, and whether the grass stays down (`FoliageWalked`); `false` for not at all */
	walked?: FoliageWalked | false
	/** Whether it is see-through around the player's own units in it: yes when left out */
	seeThrough?: boolean
	/**
	 * The sound of moving through it, by name: none when left out (or `false`). The client's own rustle, made in code,
	 * is `'rustle'`: named, not given, since grass that rustles under every unit of an army is more than most games want
	 */
	sound?: string | false
	/** How loud it is, 1 the loudest: 0.7 when left out */
	volume?: number
	/**
	 * An effect of the view's (`GameView.fx.defs`) played where one steps into it and now and then as one moves about in it:
	 * leaves flying (the ready-made `leaves`). None when left out
	 */
	leaves?: string | false
	/**
	 * Thinned out with the distance: past `from` cells from the camera, fewer and fewer tufts are drawn, down to the part
	 * `keep` of them at `to` cells and past (0.25 when left out), the ones left a little wider to cover what was taken.
	 * Every tuft is drawn when left out. `levels` said the old way (`mid`, `far`, `farKeeps`)
	 *
	 * @beta
	 */
	far?: { from: number; to: number; keep?: number }
	/**
	 * The look of each style of the layer, by the value of its cells (1 to 255): what it says over the layer's own, field
	 * by field (a group, `colors` or `wind`, field by field too), or `false` for a style nothing is drawn of. A value with
	 * none is drawn as the layer
	 */
	styles?: Record<number, FoliageStyleLook | false>
	/**
	 * Grass grown from the ground's paint (`FoliageOnTiles`): on every cell of these tiles that nothing of the layer is
	 * painted on, of the screen alone. None when left out: grass grows where the layer is painted, nowhere else
	 */
	on?: FoliageOnTiles
}

/**
 * The value of the style grass grown from the ground's paint is drawn as where its `on` names none
 * (`FoliageOnTiles.style`): the last a layer has
 *
 * @beta
 */
export const FOLIAGE_TILE_STYLE = 255

/**
 * How tall grass stands where its look does not say (`FoliageLook.height`), in world units: knee-high to a unit, far
 * under the trees (3.5 to 4.7 as the shared forest's are made)
 *
 * @beta
 */
export const FOLIAGE_HEIGHT = 0.6

/**
 * The look of one style of a layer of grass and bushes (`FoliageLook.styles`): any of a look's fields, over the layer's
 *
 * @beta
 */
export type FoliageStyleLook = Omit<FoliageLook, 'styles' | 'on'>

/**
 * A look of grass and bushes by its groups alone, nothing in it said the old way (`foliageLookParts`): what draws it
 * and the editor read
 *
 * @beta
 */
export interface FoliageLookParts extends Omit<FoliageLook, 'color' | 'tip' | 'size' | 'sway' | 'shake' | 'tilt' | 'far' | 'styles'> {
	/** The look of each style, by the value of its cells, by its groups alone too */
	styles?: Record<number, Omit<FoliageLookParts, 'styles' | 'on'> | false>
}

/** `shake` as the `walked` it is the old way of saying */
function walkedOf(shake: FoliageShake): FoliageWalked {
	const { strength, ...rest } = shake
	return { ...rest, ...(strength !== undefined && { bend: strength }) }
}

/**
 * A look by its groups alone: each field said the old way (`color`, `tip`, `size`, `sway`, `shake`, `tilt`, `far`)
 * moved to the group it is of (`colors.foot`, `colors.tip`, `sizes.each`, `wind.sway`, `walked`, `rotation.lean`,
 * `levels`), under what the look says there already; its styles the same. Nothing is filled in: what a look does not
 * say stays unsaid. The look given is not changed
 *
 * @beta
 */
export function foliageLookParts(look: FoliageLook): FoliageLookParts {
	const { color, tip, size, sway, shake, tilt, far, styles, ...rest } = look
	const out: FoliageLookParts = { ...rest }
	if (color !== undefined || tip !== undefined)
		out.colors = { ...(color !== undefined && { foot: color }), ...(tip !== undefined && { tip }), ...rest.colors }
	if (size !== undefined) out.sizes = { each: size, ...rest.sizes }
	if (sway !== undefined) out.wind = { sway, ...rest.wind }
	if (tilt !== undefined) out.rotation = { lean: tilt, ...rest.rotation }
	// `far` whole, as it always was laid: one without `keep` has none, whatever was under it
	if (far !== undefined) out.levels = { mid: far.from, far: far.to, farKeeps: far.keep, ...rest.levels }
	if (shake !== undefined && rest.walked === undefined) out.walked = shake === false ? false : walkedOf(shake)
	else if (shake && rest.walked) out.walked = { ...walkedOf(shake), ...rest.walked }
	if (styles) {
		out.styles = {}
		for (const [value, style] of Object.entries(styles)) out.styles[Number(value)] = style === false ? false : foliageLookParts(style)
	}
	return out
}

/**
 * The groups of a look, laid field by field where two looks say the same one (`layFoliageLook`): every other field of
 * the upper look takes the place of the lower's whole
 *
 * @beta
 */
export const FOLIAGE_GROUPS = ['shape', 'sizes', 'rotation', 'colors', 'placing', 'light', 'levels', 'wind', 'walked', 'ruined', 'fire'] as const

const isGroup = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** A look over another, both by their groups: field by field, a group field by field, the styles apart */
function over<T extends Omit<FoliageLookParts, 'styles'>>(under: T, own: T): T {
	const out: Record<string, unknown> = { ...under, ...own }
	for (const group of FOLIAGE_GROUPS) {
		const below = under[group]
		const above = own[group]
		if (isGroup(below) && isGroup(above)) out[group] = { ...below, ...above }
	}
	return out as T
}

/**
 * Looks laid over each other, the later over the earlier: the game's code, then its `cellLayers.json`, then the map's
 * (`MapEnvironment.bushes`). Field by field, a group (`FOLIAGE_GROUPS`) field by field too, a style over the style of
 * the same value the same way; `false` (no bushes drawn, a group turned off, a style not drawn) takes the place of what
 * is under it, and what is laid over a `false` starts from nothing. Each is read by its groups first
 * (`foliageLookParts`), so a look that says `color` the old way still wins over one under it that says `colors.foot`.
 * None for no look at all
 *
 * @beta
 */
export function layFoliageLook(...looks: readonly (FoliageLook | false | undefined)[]): FoliageLookParts | false | undefined {
	let out: FoliageLookParts | false | undefined
	for (const look of looks) {
		if (look === undefined) continue
		if (look === false) {
			out = false
			continue
		}
		const own = foliageLookParts(look)
		if (!out) {
			out = own
			continue
		}
		const { styles: below, ...under } = out
		const { styles: above, ...rest } = own
		const laid: FoliageLookParts = over(under, rest)
		if (below || above) {
			laid.styles = { ...below }
			for (const [key, style] of Object.entries(above ?? {})) {
				const value = Number(key)
				const was = laid.styles[value]
				laid.styles[value] = style && was ? over(was, style) : style
			}
		}
		out = laid
	}
	return out
}

/**
 * The look a style of a layer is drawn with, by the value of its cells: the style's over the layer's
 * (`FoliageLook.styles`), the layer's where the style says nothing, `false` for a style not drawn
 *
 * @beta
 */
export function foliageStyleLook(look: FoliageLookParts, value: number): Omit<FoliageLookParts, 'styles'> | false {
	const { styles, ...layer } = look
	const style = styles?.[value]
	if (style === false) return false
	return style ? over(layer, style) : layer
}

/**
 * What a look draws: the game's models (`models`), or tall grass. As it says (`draw`), else models where it names any
 *
 * @beta
 */
export const foliageDraw = (look: Pick<FoliageLook, 'draw' | 'models'>): 'grass' | 'models' => look.draw ?? (look.models?.length ? 'models' : 'grass')

/**
 * What a layer's grass and bushes cost to draw and lay (`FoliageHandle.stats`)
 *
 * @beta
 */
export interface FoliageStats {
	/** The chunks of the map that have any */
	chunks: number
	/** The chunks drawn this frame: those in view */
	chunksDrawn: number
	/** Tufts and bushes laid, all together */
	instances: number
	/** Tufts and bushes drawn this frame */
	instancesDrawn: number
	/** Milliseconds the last laying took */
	layMs: number
	/** Milliseconds its last frame took on the CPU */
	frameMs: number
}

/**
 * A layer's grass and bushes as a game's code reaches them on a screen (`client.foliage(layer)`): the look read and
 * changed while the game runs, of the layer and of each style, and the grass moved by hand. Changes are this
 * screen's alone, and stay over whatever look the layer is given after (the game's file again, the rules): what every
 * player is to see is the rules' (`world.setEnvironment({ bushes })`). A change of how many there are, how big or what
 * colour lays again only the chunks of the map that hold the styles it reaches; one of what is read as they are drawn
 * (the sway, the shakes, the levels, the sound) lays nothing. Bushes drawn as models are laid again whole
 *
 * @beta
 */
export interface FoliageHandle {
	/** The layer of cells it is drawn over */
	readonly layer: string
	/** The look as drawn now: the code's, the game's file's and the map's over each other, by its groups */
	readonly look: FoliageLookParts
	/** Changes the layer's look, field by field over what it is (`layFoliageLook`) */
	setLook(change: FoliageLook): void
	/** The look a style is drawn with now, by the value of its cells: its own over the layer's; `false` for one not drawn */
	style(value: number): Omit<FoliageLookParts, 'styles'> | false
	/** Changes a style's look, field by field over what it says now; `false` for a style nothing is drawn of */
	setStyle(value: number, change: FoliageStyleLook | false): void
	/** Takes what a style says of its own away: it is drawn as the layer */
	removeStyle(value: number): void
	/** The values that have a look of their own */
	styles(): readonly number[]
	/** Shakes it at a place, as one moving through would (`strength` 1): an explosion, a deer */
	disturb(at: Vec2, strength?: number): void
	/**
	 * Lays grass flat over a shape or cells, on this screen: 1 flat (when left out), 0 standing again at once. It stands up
	 * again over its style's `walked.recover` seconds, never where that is 0. Bushes drawn as models are never laid flat
	 */
	flatten(where: AreaShape | readonly number[], amount?: number): void
	/** What it costs now (`FoliageStats`) */
	readonly stats: FoliageStats
	/** Told when its look changed, by whatever changed it. Gives back what stops it */
	onChange(listener: () => void): () => void
}
