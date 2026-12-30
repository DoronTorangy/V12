/*
 * What a map looks like beyond its ground (design review E8c): the client's, as it is what draws it. The engine carries
 * a map's environment and reads none of it but its tiles' ids: the fields are added here to its open interfaces
 * (`MapEnvironment`, `MapTile`, `MapDoodadLight`), so that whoever imports the client sees them on every map
 */
import type { AreaRef, MapDetail, MapTile } from '@v12-engine/engine'
import type { MapBushes } from './mapBushes'
import type { CliffShape } from '../groundCliffShape'
import type { Rgb } from '#client/client/render/kit'

/**
 * What the water of a map looks like. The client's when left out
 *
 * @beta
 */
export interface WaterLook {
	/** The colour of shallows, and of deep water */
	shallow?: [number, number, number]
	/** The colour of deep water, red, green, blue (0..1); a darker shade than the shallows when left out */
	deep?: [number, number, number]
	/** How much of what is under it shows through, 0..1: 0 is clear, 1 is not at all. 0.78 when left out */
	opacity?: number
	/** How fast the water moves, cells a second. 0 is still. 0.25 when left out */
	flow?: number
	/** How deep the water is before it is as thick as it gets, from the shore: a soft edge, in height. 0.4 when left out */
	shore?: number
	/**
	 * The waves (`WaterWaves`): rolling in to the shore of a sea or a lake and breaking in foam on it, running down a
	 * river. As `WATER_WAVES` has them when left out; `{ on: false }` for none
	 */
	waves?: WaterWaves
	/**
	 * The waterfalls (`WaterFalls`): found where the water spills over a cliff, down a ramp or over a step of the ground,
	 * and those placed by hand (`MapEnvironment.waterfalls`). As `WATER_FALLS` has them when left out; `{ on: false }`
	 * for none
	 */
	falls?: WaterFalls
}

/**
 * How a map's waterfalls look and where they are found (WT2). A fall is found wherever water spills from one level to
 * a lower one (over a cliff, or down a ramp between them), or its surface drops by `least` or more between two cells
 * of water (a step of the ground); those placed by hand (`MapEnvironment.waterfalls`) fall wherever they stand. Each
 * is a sheet of water down the drop with streaks running down it, foam where it lands, mist at its foot (not at the
 * low quality's effects) and, where the look names one, a sound
 *
 * @beta
 */
export interface WaterFalls {
	/** Whether there are waterfalls at all, found or placed: on when left out */
	on?: boolean
	/** Whether they are found from the ground and the water by themselves (`false`: only those placed). On when left out */
	auto?: boolean
	/** How much of the edge the water spills over a found fall covers, 0.2..1: rock either side of it where less. 0.9 when left out */
	width?: number
	/** Cells a second the water runs down them. 2.5 when left out */
	speed?: number
	/** How much mist and spray rises at their foot, 0..1: 0 none. 0.6 when left out */
	mist?: number
	/** The colour of the falling water. A pale blue-white when left out */
	color?: Rgb
	/** The colour of the foam where they land. Nearly white when left out */
	foam?: Rgb
	/** The least drop of the water's surface between two cells, in height, that is a fall where no cliff or ramp is. 1 when left out */
	least?: number
	/** What they sound like: a sound by its name in the game's folder or the shared one, a file made to loop. None when left out */
	sound?: string
	/** How loud that is at a fall of a cliff's height, 0..1 (a lower fall softer, a wider one heard further). 0.6 when left out */
	volume?: number
}

/**
 * The waterfalls where a map and the game say nothing of them (`WaterFalls`): no sound, as the client has no file of one
 *
 * @beta
 */
export const WATER_FALLS: Readonly<Required<Omit<WaterFalls, 'sound'>>> = Object.freeze({
	on: true,
	auto: true,
	width: 0.9,
	speed: 2.5,
	mist: 0.6,
	color: [0.82, 0.9, 0.94] as Rgb,
	foam: [0.95, 0.97, 0.98] as Rgb,
	least: 1,
	volume: 0.6
})

/**
 * A waterfall put on the map by hand (WT2): water falling from its lip the way it faces, wherever it is, whatever the
 * ground does there (a spring out of a cliff's face, a fall the ground alone does not make). How far it falls and where
 * it lands are found from the ground and the water ahead of it, unless it says. It looks as the map's falls do
 * (`WaterLook.falls`), and is drawn while those are on, found ones or not
 *
 * @beta
 */
export interface MapWaterfall {
	/** Its id among the map's of its kind: what the editor finds it by, kept as it is moved and as others come and go */
	id: number
	/** What the editor and its search call it, where it is given a name */
	name?: string
	/** The middle of its lip, where the water goes over */
	x: number
	/** The waterfall's z position in cells */
	z: number
	/** The way it falls, turned around the up axis in radians as facings turn (0 toward +z) */
	facing: number
	/** How wide it is across, in cells. 2 when left out */
	width?: number
	/** How far it falls, in height: down to the ground or the water ahead of it when left out */
	drop?: number
	/** Stopped: not drawn (`false`); drawn when left out */
	on?: boolean
}

/**
 * The waves of a map's water (WT1). Away from rivers, bands of crests lie along the shore and roll in to it, growing as
 * they come and breaking in foam on the bank, washing up it in time with them. Water narrow enough to be a river (up to
 * seven cells across), or whose surface falls, runs instead: ripples go downstream, foam streaks along its banks, the
 * way its surface falls, else one way along all of it. Where the shore is, is worked out from the ground and the water
 * when a map is shown and again where the editor (or the rules) change either. Not drawn at the low quality's effects
 *
 * @beta
 */
export interface WaterWaves {
	/** Whether there are waves at all: on when left out */
	on?: boolean
	/** How much they show, 0..1: their crests' light and their foam. 0.6 when left out */
	strength?: number
	/** Cells from one crest to the next. 3 when left out */
	length?: number
	/** Cells a second they come in at, and a river runs at. 1.2 when left out */
	speed?: number
	/** How far out from the shore they are seen, in cells, up to 24. 10 when left out */
	reach?: number
	/** The colour of their foam. Nearly white when left out */
	foam?: Rgb
}

/**
 * The waves where a map and the game say nothing of them (`WaterWaves`)
 *
 * @beta
 */
export const WATER_WAVES: Readonly<Required<WaterWaves>> = Object.freeze({
	on: true,
	strength: 0.6,
	length: 3,
	speed: 1.2,
	reach: 10,
	foam: [0.93, 0.96, 0.96] as Rgb
})

/**
 * The light of a map, under what the time of day does to it and over it what the game sets (`GameView.world.lighting`).
 * Intensities about 0..2, colours 0..1
 *
 * @beta
 */
export interface MapLight {
	/** How bright the light from all around is, and its colour */
	ambient?: number
	/** The colour of the light from all around; the client's when left out */
	ambientColor?: Rgb
	/** The colour of the light from below */
	ground?: Rgb
	/** How bright the sun is, and its colour */
	sun?: number
	/** The colour of the sun's light; the client's when left out */
	sunColor?: Rgb
	/** Where the sun is: degrees around from north (towards -z), clockwise seen from above, and degrees up from the horizon */
	sunAround?: number
	/** Degrees of the sun above the horizon; `SUN_UP` when left out */
	sunUp?: number
	/**
	 * The light at night, for a game with a day: the moon (`sun`), the light from all around, their colours. The client's
	 * moonlight where left out (`sun` 0.55, `ambient` 0.42: enough to play by). Lower makes lamps and torches stand out
	 */
	night?: Pick<MapLight, 'ambient' | 'ambientColor' | 'ground' | 'sun' | 'sunColor'>
	/**
	 * The colour the low sun lays over the light at dawn and dusk, for a game with a day: a warm orange when left out,
	 * `false` for none (the sky's and the mist's are `GameView.world.daylight`'s)
	 */
	glow?: Rgb | false
}

/**
 * Mist that thickens with distance from the camera
 *
 * @beta
 */
export interface MapFog {
	/** The sky's when left out */
	color?: Rgb
	/** How far from the camera it starts, and where nothing is seen through it, in cells */
	start: number
	/** Distance in cells from the camera where nothing is seen through the mist */
	end: number
}

/**
 * Mist that lies on the ground: thickest at `base`, thinning to nothing at `top` (heights of the map, as the ground's),
 * everywhere the ground is low enough. Seen through as far as it is thin: a valley full of it, hills above it
 *
 * @beta
 */
export interface MapGroundMist {
	/** The height where the mist is thickest, in the map's ground heights */
	base: number
	/** The height where the mist has thinned out to nothing */
	top: number
	/** How thick, 0 to 1: how much of what is behind a cell of it, at its thickest, is hidden */
	density: number
	/** The mist's (`MapFog.color`), or the sky's, when left out */
	color?: Rgb
}

/**
 * Mist in a place: a shape of its own or a region of the map by name, between two heights, its own colour and
 * thickness, soft at its edge, drifting
 *
 * @beta
 */
export interface MapMistArea {
	/** Its id among the map's of its kind: what the editor finds it by, kept as it is moved and as others come and go */
	id: number
	/** What the editor and its search call it, where it is given a name */
	name?: string
	/** The place the mist lies in: a shape of its own or a region of the map by name */
	shape: AreaRef
	/** The heights it lies between: the ground's level (0) up to 3 when left out */
	base?: number
	/** The upper height of the mist; 3 when left out */
	top?: number
	/** How thick, 0 to 1 (see `MapGroundMist.density`) */
	density: number
	/** The ground mist's, or the mist's, or the sky's, when left out */
	color?: Rgb
	/** How far its edge fades, in cells: a cell when left out. 0 for a sharp edge */
	softness?: number
	/** Drifts in wisps this way, in cells a second: still, and even, when left out */
	drift?: { x: number; z: number }
}

/**
 * Mist with a place on the map, past the mist by distance (`MapFog`): on the ground below a height, and in areas. Drawn
 * by every material of the scene, after the light and the distance mist
 *
 * @beta
 */
export interface MapMist {
	/** The mist that lies on the ground below a height; none when left out */
	ground?: MapGroundMist
	/** As many as the client draws (`MIST_AREAS`, 8): the rest are left out */
	areas?: MapMistArea[]
}

/**
 * What lies beyond the part of the map play happens in (`GameMap.bounds`), as the fog of war draws it: as dim as ground
 * explored once, whatever is seen there, and fading from the bounds towards the map's edges into a colour. Scenery around
 * the play, going off into the dark or the mist
 *
 * @beta
 */
export interface MapBeyond {
	/**
	 * The colour it fades into at the map's edges: where the map has mist (`MapEnvironment.mist`), the mist's colour (its
	 * ground mist's, its fog's or its sky's, as the mist itself is coloured); black where it has none. `false` for no fade:
	 * the scenery goes on as it is to the map's edge, for a game that draws a land of its own past it (`GameView.world.sky`)
	 */
	color?: Rgb | false
	/** How bright it is drawn at the bounds, 0..1: as explored ground (0.42) when left out */
	brightness?: number
	/** How many cells before the map's edge the fade starts: all the way from the bounds when left out */
	fade?: number
}

/**
 * The wind over the map: one value for everything that moves with it. The grass sways with it, rain slants and snow
 * drifts with it, mist in places drifts with it where it says nothing of its own; each may say its own instead
 *
 * @beta
 */
export interface MapWind {
	/** Where it blows towards: degrees around from north (towards -z), clockwise seen from above, as the sun's */
	around: number
	/** How strong, 0 (still) to 1 (a gale) */
	strength: number
	/** How much it comes and goes, 0 (steady) to 1 (in gusts): a little when left out */
	gusts?: number
}

/**
 * Which way weather falls: degrees around towards which it slants (as the wind's), and how far from straight down
 *
 * @beta
 */
export interface WeatherDirection {
	/** Degrees the weather slants towards, as the wind's do, measured around from north */
	around: number
	/** Degrees from straight down: 0 falls straight, 45 as far across as down */
	tilt: number
}

/**
 * Rain or snow falling over the map. What it says goes over its kind's look (`WeatherLook`, the client's or the
 * game's): what it leaves out is the look's
 *
 * @beta
 */
export interface MapWeather {
	/** Rain, snow, or a kind of the game's own, which its view draws (`GameView.world.weather`) */
	kind: string
	/** How much falls, 0..1 */
	amount: number
	/** Which way it falls: with the wind (`MapWind`) when left out */
	direction?: WeatherDirection
	/** Its colour, and how much it shows, 0 to 1: the look's when left out */
	color?: Rgb
	/** How much of what is behind shows through, 0 to 1; the look's when left out */
	opacity?: number
	/** How big the drops or flakes are, and how fast they fall, as a factor on the look's: 1 when left out */
	size?: number
	/** How fast it falls, as a factor on the look's: 1 when left out */
	speed?: number
	/** Small splashes where drops meet the ground, 0 (none) to 1: the look's when left out. At medium quality and up */
	splashes?: number
	/** A sound that loops while it falls, by its name (a file made to loop), and how loud at its most: louder the more falls */
	sound?: string
	/** How loud the sound is at its most, 0..1 */
	volume?: number
	/** How much each swings side to side as it falls, 0 (straight) to 1: snow's flutter. The look's when left out */
	swing?: number
	/** How white it leaves the ground, 0 (none) to 1, the more the more falls: the look's when left out */
	settle?: number
	/** Where it falls: in these places only (it rains over the swamp, not the hills). All over the map when left out */
	areas?: MapWeatherArea[]
}

/**
 * A place weather falls in (`MapWeather.areas`): a shape of its own or a region by name, and how much falls there, as
 * a part of the weather's amount
 *
 * @beta
 */
export interface MapWeatherArea {
	/** Its id among the map's of its kind: what the editor finds it by, kept as it is moved and as others come and go */
	id: number
	/** What the editor and its search call it, where it is given a name */
	name?: string
	/** The place the weather falls in: a shape of its own or a region of the map by name */
	shape: AreaRef
	/** 0 to 1, of the weather's amount: all of it when left out */
	amount?: number
}

/**
 * A sound that keeps playing at a place of the map: a waterfall, a forge. Heard by where the camera looks
 *
 * @beta
 */
export interface MapEmitter {
	/** Its id among the map's of its kind: what the editor finds it by, kept as it is moved and as others come and go */
	id: number
	/** What the editor and its search call it, where it is given a name */
	name?: string
	/** The sound, by its name in the game's folder or the shared one: a file made to loop */
	sound: string
	/** The emitter's x position in cells */
	x: number
	/** The emitter's z position in cells */
	z: number
	/** How far it is heard, in cells: loudest at the middle, nothing at the edge */
	reach: number
	/** How loud it is at the middle, 0..1 */
	volume: number
}

/**
 * A mark laid on the ground at a place of the map: a scorch, blood, the ruts of a road, a rune. A picture projected on
 * the ground as it is there, up and down its slopes, turned, sized, tinted and faded. Only drawn: nothing of it reaches
 * the rules
 *
 * @beta
 */
export interface MapDecal {
	/** Its id among the map's of its kind: what the editor finds it by, kept as it is moved and as others come and go */
	id: number
	/** What the editor and its search call it, where it is given a name */
	name?: string
	/**
	 * What it is: a decal look of the game's by its id (`GameView.ground.decals`), or a picture by its path in `textures/`
	 * (the map's own files first, see `Assets`), drawn as it is
	 */
	look: string
	/** The decal's x position in cells */
	x: number
	/** The decal's z position in cells */
	z: number
	/** Turned around the up axis, in radians, the way facings turn: not at all when left out */
	facing?: number
	/** How wide it is, in cells: its look's (2) when left out */
	size?: number
	/** A colour its picture is multiplied by, over its look's: as it is (white) when left out */
	tint?: Rgb
	/** How faded it is, 0 (as drawn) to 1 (gone): an old scorch, a worn rune. 0 when left out */
	fade?: number
}

/**
 * How every light besides the sun goes on a map: the map's own, the models', the game's (`MapEnvironment.lamps`)
 *
 * @beta
 */
export interface MapLamps {
	/** All of them brighter or dimmer: 1 as they say (when left out) */
	brightness?: number
	/** How dark it is, 0..1, when a light that is on at night starts to come up (0.25), and when it is fully on (0.75) */
	from?: number
	/** How dark it is, 0..1, when lights fully come on; 0.75 when left out */
	full?: number
}

/**
 * How the picture is finished, after the scene is drawn (`MapPicture`): its tone, exposure, contrast and colours, a
 * bloom where it is bright, a vignette, sharpening. What is left out is as the game says, and the game's as the
 * client's: nothing done to the picture
 *
 * @beta
 */
export interface MapPictureLook {
	/**
	 * How bright colours are brought into what a screen shows: `none` cut off (as it always was), `standard`, `aces` (a
	 * film's: rich, soft highlights), `neutral` (Khronos's PBR neutral: colours as they are)
	 */
	tone?: 'none' | 'standard' | 'aces' | 'neutral'
	/** How much light the picture takes in: 1 as drawn, 2 twice as bright */
	exposure?: number
	/** 1 as drawn, more apart, less flat */
	contrast?: number
	/** How strong the colours are: 1 as drawn, 0 grey, 2 twice as strong */
	saturation?: number
	/** The whole picture leaning to a colour, 0..1 each, and how much (0..1): a cold night, a warm dusk */
	tint?: [number, number, number]
	/** How much the tint leans the picture to its colour, 0..1; as 1 when left out */
	tintAmount?: number
	/** A colour grade: a look-up table of the game's or the map's files (`.3dl`, or a picture of one, `.png`), and how much of it (1) */
	grade?: string
	/** How much of the colour grade is used, 0..1; 1 when left out */
	gradeAmount?: number
	/** What is brighter than `threshold` (0..1, 0.9) bleeding light around it: how much (0 none), and how far (1) */
	bloom?: number
	/** The brightness above which bloom starts, 0..1; 0.9 when left out */
	bloomThreshold?: number
	/** How far the bloom spreads; 1 when left out */
	bloomSpread?: number
	/** The edges of the picture darker: how much (0 none, 1 a lot), and in what colour (black) */
	vignette?: number
	/** The vignette's colour as red, green, blue (0..1); black when left out */
	vignetteColor?: [number, number, number]
	/** The picture's edges made crisper: 0 none, 1 a lot */
	sharpen?: number
	/**
	 * Ambient occlusion: creases and the feet of what stands darker, where light from around reaches less: how much (0
	 * none, 1 as much as it gets), and how far around each point it looks, in cells (2). Drawn only where the quality's
	 * `occlusion` is on, which no preset turns on: it costs
	 */
	occlusion?: number
	/** How far around each point occlusion looks, in cells; 2 when left out */
	occlusionRadius?: number
}

/**
 * How the picture is finished on a map (`MapEnvironment.picture`): its look by day, and at night, as dark as the
 * lights are fully on, blended between as the lamps come up (`MapLamps`). Over the game's (`GameView.world.picture`)
 *
 * @beta
 */
export interface MapPicture extends MapPictureLook {
	/** What changes at night: a cold blue grade, more contrast. What it leaves out is as by day */
	night?: MapPictureLook
}

/**
 * A part of the map with a look of its own (`MapEnvironment.pictureZones`): a swamp greener and murkier, a cursed wood
 * darker and cold, a lava field warm and blooming. Its picture over the map's, and its mist by distance and a lean of
 * the light if it says, blended in as what the camera looks at goes into it: none at its edge, all of it `blend` cells
 * in. Where the camera looks into none, nothing of any is drawn, nor worked out
 *
 * @beta
 */
export interface MapPictureZone {
	/** Its id among the map's zones: what the editor finds it by, kept as it is moved and as others come and go */
	id: number
	/** What the editor and its search call it, where it is given a name */
	name?: string
	/** The place it covers: a shape of its own or a region of the map by name */
	shape: AreaRef
	/** How far in from its edge its look is all there, in cells: 8 when left out (`PICTURE_ZONE_BLEND`), 0 for at once */
	blend?: number
	/** Its picture (`MapPicture`), over the map's: what it leaves out is as the map has it. By day, and at night if it says */
	look?: MapPicture
	/** Its mist by distance (`MapFog`), over the map's field by field: grown from none where the map has none */
	fog?: Partial<MapFog>
	/** The light (the sun's, and from all around) leaning to a colour in it: the colour, and how much (0..1; 1 when left out) */
	light?: { tint: Rgb; amount?: number }
}

/**
 * How far in from a picture zone's edge its look is all there, in cells, where it does not say (`MapPictureZone.blend`)
 *
 * @beta
 */
export const PICTURE_ZONE_BLEND = 8

/**
 * How what is emissive glows past its edges on a map (`MapEnvironment.glow`): a lamp's glass, a rune, magic. The
 * game's models say what glows and how much (`ModelDef.glow`); this is all of it on this map
 *
 * @beta
 */
export interface MapGlow {
	/** How bright the glow is by day: 1 as the game says (when left out), 0 none */
	strength?: number
	/** How bright it is at night, as dark as the lights are fully on (`MapLamps.full`): as by day when left out */
	night?: number
	/** How far it spreads past its edges: 1 as the game says (when left out), 2 twice as far */
	spread?: number
	/** What stands before a thing that glows hides its glow: as the game says when left out, and where that says nothing it does not (a lit window shows through the roof before it) */
	hidden?: boolean
}

/**
 * Which things cast the sun's shadow on a map: small things far from the camera do not, as a shadow a few pixels
 * across is not seen and each thing costs a draw in every part of the shadows it falls in. The game says so too
 * (`GameView.world.shadows`, where its code may decide thing by thing); this is the map's, over the game's
 *
 * @beta
 */
export interface MapShadows {
	/** Small things far from the camera cast no shadow: yes when left out; no draws every shadow at any distance */
	cull?: boolean
	/** How big a thing is at most to be small: the longest side of what it is drawn in, in cells. 2 when left out */
	small?: number
	/** How far from the camera a small thing still casts its shadow, in cells. 70 when left out */
	near?: number
	/**
	 * Over how many cells before `near` small things stop casting, one by one, not all along a line. 10 when left out; 0 all at `near`
	 *
	 * @beta
	 */
	smallFade?: number
	/**
	 * How many parts (cascades) a unit's or building's shadow is drawn into at most, of those it falls in by how far it
	 * is from the camera, the nearest first: 2 when left out, a shadow across a seam of two showing in both; 1 is fewer
	 * draws and cuts a shadow across a seam; 0 every part it falls in
	 *
	 * @beta
	 */
	unitsCascades?: number
	/**
	 * How far from the camera the sun's shadows are drawn, in cells: 0 (when left out) as far as the camera sees ground,
	 * and what stands past it and throws its shadow in, so the shadows' parts are spent on what is on the screen; a
	 * number for that far whatever the camera sees
	 */
	distance?: number
	/**
	 * How many parts (cascades) the shadows are split into at most, 1 to 4: fewer is fewer draws, each part covering
	 * more and so blurrier. 0 (when left out) as many as the quality says (`high` 3, `medium` and `low` 2)
	 *
	 * @beta
	 */
	cascades?: number
	/**
	 * Over how many cells before their far edge the sun's shadows ease to none, so that they do not end in a line. 12
	 * when left out; 0 they cut
	 *
	 * @beta
	 */
	fade?: number
}

/**
 * Trees and scenery seen through where they stand between the camera and units: faded (a pattern of their pixels left
 * out, so nothing has to be sorted) or a hole cut through them around each unit, eased in and out. The game says so
 * (`GameView.world.seeThrough`, where its code may decide which units and which things); this is the map's, over the game's
 *
 * @beta
 */
export interface MapSeeThrough {
	/** Whether anything is seen through: yes once the game or the map says anything of it, no when neither does */
	on?: boolean
	/** Whose units it is done for: the player's own (when left out), those selected, the player's and allies', every unit seen */
	who?: 'own' | 'selected' | 'allies' | 'all'
	/**
	 * How: `fade` (when left out) fades all of what stands in the way, `cutout` cuts a round hole through it around each
	 * unit, `none` draws nothing (code reads what is in the way, `client.seeThrough.occluders`, and shows it its own way)
	 */
	style?: 'fade' | 'cutout' | 'none'
	/** How much of what is in the way is still drawn, 0 (none of it) to 1 (all of it, as if not seen through): 0.3 when left out */
	opacity?: number
	/** Seconds it takes to fade out, and back in once nothing is behind it: 0.25 when left out */
	fade?: number
	/** How far around a unit the hole is cut (`cutout`), in cells: 1.6 when left out */
	radius?: number
	/** What is seen through: trees and mines (and every resource drawn that way; yes), scenery (`MapDoodad`; yes), buildings (no) */
	trees?: boolean
	/** Scenery (`MapDoodad`) is seen through: yes when left out */
	doodads?: boolean
	/** Buildings are seen through: no when left out */
	buildings?: boolean
	/**
	 * What stands this near the camera is not drawn, whatever is behind it (`cutout`): a share of the way from the camera to
	 * the ground it looks at, 0 to 1; a tall tree or a roof at the foot of the picture thins away from there up. Nothing when
	 * left out. Not while a film has the camera
	 */
	near?: number
	/** A hole round the ground under the pointer too, this far around it, in cells (`cutout`): none when left out */
	pointer?: number
	/**
	 * Where a unit it is done for is still hidden, by a building, a cliff or what is left of a tree, its shape is drawn over
	 * that in its owner's colour, this strong, 0 to 1: not when left out. What is no bigger than the unit (reeds, a fence)
	 * hides nobody
	 */
	silhouettes?: number
}

/**
 * A light that stands at a place of the map: a lamp with no model, a glowing rune, the light of a cave's mouth, a
 * campfire's glow. Only drawn (the client's `WorldLights`): the rules do not see it. `MapLight` is the map's sunlight
 *
 * @beta
 */
export interface MapLightSource {
	/** Its own, among the map's lights: what the editor and the map's names know it by */
	id: number
	/** What it is called: code finds it by it (`client.lights`, the map's names) */
	name?: string
	/** The light's x position in cells */
	x: number
	/** The light's z position in cells */
	z: number
	/** How high over the ground (1.5 when left out) */
	height?: number
	/** All around it, or a cone (`spot`, with `direction`, `angle` and `focus`) */
	kind?: 'point' | 'spot'
	/** Its colour, 0..1 (a warm white when left out) */
	color?: [number, number, number]
	/** How bright, about 0..3 (1) */
	intensity?: number
	/** How far it reaches, in cells (8) */
	range?: number
	/** For a spot: which way it shines (down), how wide its cone is in radians (0.8), how its light falls to the cone's edge (2) */
	direction?: [number, number, number]
	/** How wide a spot's cone is, in radians; 0.8 when left out */
	angle?: number
	/** How its light falls from the cone's middle to its edge; 2 when left out */
	focus?: number
	/** How much it shines on what is smooth, 0..1 (0.25) */
	specular?: number
	/** When it is on: at night (the default), always, or between two hours of the day (`{ from: 20, to: 6 }`) */
	when?: 'night' | 'always' | { from: number; to: number }
	/** Put out: drawn by nothing until it is put on (`false`); on when left out */
	on?: boolean
	/** How much it flickers, 0..1, and how fast (a fire: 0.3) */
	flicker?: number | { amount: number; speed?: number }
	/** Which are drawn first where not all are: higher first, then the nearest */
	priority?: number
	/** A glowing ball where it is, in its colour, this wide in cells: the light itself seen, by day too. None when left out */
	halo?: number
}

/**
 * An effect that plays at a place of the map for as long as the map is played (effects plan F3): a campfire, a
 * chimney's smoke, a waterfall's mist. One of the game's effects by name (`GameView.fx.defs`), with knobs of its own. Only
 * drawn: the rules do not see it, and every player has it with the map
 *
 * @beta
 */
export interface MapFx {
	/** Its own, among the map's effects: what the editor and the map's names know it by */
	id: number
	/** What it is called: code finds it by it (`client.mapFx.named`, the map's names) */
	name?: string
	/** The game's effect it plays, by name (`GameView.fx.defs`) */
	fx: string
	/** The effect's x position in cells */
	x: number
	/** The effect's z position in cells */
	z: number
	/** How high over the ground, in cells: on it when left out */
	height?: number
	/** Its knobs, over the effect's own (`FxDef.params`) */
	params?: Record<string, unknown>
	/** How much bigger: sizes, speeds, reaches. 1 when left out */
	scale?: number
	/** Turned around the up axis, in radians: what goes one way goes that way */
	turn?: number
	/** When it plays: always (the default), at night, by day, or between two hours of the day (`{ from: 20, to: 6 }`) */
	when?: 'always' | 'night' | 'day' | { from: number; to: number }
	/** Stopped: plays nothing until it is put on (`false`); on when left out */
	on?: boolean
	/** The least quality it plays at (the quality's `effects`): a waterfall's mist only from `medium`. Every quality when left out */
	quality?: 'low' | 'medium' | 'high'
}

/**
 * A texture drawn along the border where two tiles meet: grass next to sand gets a sandy edge of grass, not a blur
 * of one into the other. Only where a map or a game says so: other borders blend
 *
 * @beta
 */
export interface MapTransition {
	/** The two tiles, by id, either way round. '' is the ground where nothing is painted, '~water' is water */
	between: [string, string]
	/** A picture of it, by its path in `textures/` (see `Assets`): drawn as it is, and where it is see-through, not at all */
	texture?: string
	/** What it is made of in code, where there is no picture: a pattern of the client's (`GroundPattern`) or of the game's own by id. Dirt when left out */
	pattern?: string
	/** The colour a pattern is made in. Between the two tiles' when left out */
	color?: Rgb
	/** How far from the border it reaches into the cells either side, 0..1 of the way to their middles. 0.6 when left out */
	width?: number
	/** How many cells its picture covers across, and its turn in degrees, as a ground's (`MapTile.scale`, `turn`) */
	scale?: number
	/** Its picture turned, in degrees */
	turn?: number
	/** Its picture changed as it is drawn, and made to repeat without a seam, as a ground's (`MapTile.adjust`, `seamless`) */
	adjust?: MapTile['adjust']
	/** Whether the picture is made to repeat without a seam, as a ground's `seamless` */
	seamless?: MapTile['seamless']
}

/**
 * The faces of a map's cliffs, over the game's rock (`MapEnvironment.cliff`): a picture in `textures/` or a pattern made
 * in code in a colour, as large, adjusted and seamless as a ground can be
 *
 * @beta
 */
export interface MapCliff {
	/** A picture of the cliff face by its path in `textures/` */
	texture?: string
	/** A pattern of the client's or the game's own by id that makes the face in code, where there is no picture */
	pattern?: string
	/** The colour a pattern is made in; the client's when left out */
	color?: Rgb
	/** How many cells the picture covers across */
	scale?: number
	/** How the picture is changed as it is drawn (`MapTile.adjust`) */
	adjust?: MapTile['adjust']
	/** Whether the picture is made to repeat without a seam (`MapTile.seamless`) */
	seamless?: MapTile['seamless']
	/**
	 * The walls of the cliffs whose top is painted with a tile, by its id (the game's or the map's own), field by field
	 * over the tile's own (`TileLook.cliff`) or over these: rock under grass, ice under snow
	 */
	tiles?: Record<string, Omit<MapCliff, 'tiles' | 'looks'>>
	/**
	 * How this map's walls of cliffs are shaped, over the game's (`GameView.ground.cliffShape`, field by field: its style
	 * and the style's parameters, how deep, how fine, its rocks); `false` draws them the grid's way here (smooth, where
	 * some walls have a shape of their own). The game's when left out. A tile's own (`tiles`, `TileLook.cliffShape`) goes
	 * over it under that tile, and a look painted on the walls (`looks`) over both
	 */
	shape?: CliffShape | false
	/**
	 * Looks of the walls of their own, painted where they are (`MapCliffLook`): the walls of the cells whose value in the
	 * map's layer `CLIFF_LOOKS_LAYER` (`GameMap.cells.cliffLooks`) is a look's `id` are shaped as it says
	 */
	looks?: MapCliffLook[]
}

/**
 * A look of the walls of cliffs of its own, painted on the cells of the walls it is for (`MapCliff.looks`): the north
 * face in strata, a canyon eroded. Two looks side by side blend over a cell, so the walls meet with no gap
 *
 * @beta
 */
export interface MapCliffLook {
	/** What the map's layer `CLIFF_LOOKS_LAYER` holds where it is painted: 1 to 255 */
	id: number
	/** What it is called in the editor */
	name: string
	/**
	 * Its shape, over the map's (`MapCliff.shape`) field by field: its style, the style's parameters, how deep, its seed
	 * and rocks. How fine a cell is cut (`detail`) and its corners (`round`) are the map's, the same for all its walls.
	 * `false` smooth, with no rocks
	 */
	shape: CliffShape | false
	/**
	 * Its own picture of rock, over the walls' (the map's, or their top tile's) field by field: a texture, or a pattern
	 * made in code in a colour, as large, adjusted and seamless as it says. The walls' own where it says none. As many as
	 * 15 looks of a map have one
	 */
	rock?: Pick<MapCliff, 'texture' | 'pattern' | 'color' | 'scale' | 'adjust' | 'seamless'>
}

/**
 * A layer of a ground (`MapTile.layers`, `TileLook.layers`): a pattern made in code or a picture, laid over what is
 * under it as it says, as much as it says, where its mask says
 *
 * @beta
 */
export interface MapGroundLayer {
	/** Made in code: a pattern of the client's or of the game's own by id, in a colour, with a seed and its parameters */
	pattern?: { kind: string; color: Rgb; seed?: number; params?: Record<string, number> }
	/** Or a picture, by its path in `textures/` (the map's own files first, see `Assets`) */
	texture?: string
	/**
	 * How it is laid over what is under it: as it is (`over`, when left out), multiplied (`multiply`: darker, its own
	 * light and dark over the colour under it), added (`add`: lighter), or the lighter or darker of the two at each pixel
	 */
	blend?: 'over' | 'multiply' | 'add' | 'lighten' | 'darken'
	/** How much of it, 0..1: all of it when left out */
	amount?: number
	/**
	 * Where it is laid: everywhere (when left out); in patches of a noise, as a mix has them (`patches`: how much of the
	 * picture, how soft their edges, about how many across, another way of them); or where what is under it is between
	 * two lightnesses, 0..1 (`shade`: in the dark of cobbles' seams, on the light of their tops)
	 */
	mask?:
		| { kind: 'everywhere' }
		| { kind: 'patches'; seed?: number; balance?: number; softness?: number; patches?: number }
		| { kind: 'shade'; from: number; to: number }
	/** How many times its picture repeats across the ground's: 1 when left out, more for a finer layer */
	repeat?: number
}

/**
 * Clouds in the sky of a map (`MapEnvironment.clouds`)
 *
 * @beta
 */
export interface MapClouds {
	/** How much of the sky they cover, 0..1. Half when left out */
	cover?: number
	/** How fast they drift, 1 the usual. Still at 0 */
	speed?: number
	/** Their colour. White when left out */
	color?: Rgb
}

/**
 * A place the cloud layer covers (`MapCloudLayer.patches`): a shape of its own or a region by name, how much of it is
 * cloud there, and how soft its edge is
 *
 * @beta
 */
export interface MapCloudPatch {
	/** Its id among the map's of its kind: what the editor finds it by, kept as it is moved and as others come and go */
	id: number
	/** What the editor and its search call it, where it is given a name */
	name?: string
	/** The place the clouds are in: a shape of its own or a region of the map by name */
	shape: AreaRef
	/** How much of it is cloud, 0 to 1: the layer's when left out */
	cover?: number
	/** How far its edge fades, in cells: 4 when left out */
	softness?: number
}

/**
 * Clouds that are somewhere: a layer at a height over the map, drifting, over all of it or in patches, casting shadows
 * on what is under it. Seen from the camera as it looks down, faded out as the camera comes near it
 *
 * @beta
 */
export interface MapCloudLayer {
	/** How high it floats, in cells over the ground's level: 20 when left out */
	height?: number
	/** How big a cloud is, in cells: 24 when left out */
	scale?: number
	/** How much of it is cloud, 0 to 1: 0.5 when left out */
	cover?: number
	/** Where it is: in these places only (with soft edges), all over the map when left out */
	patches?: MapCloudPatch[]
	/** Which way it drifts, in cells a second: with the wind (`MapWind`) when left out */
	drift?: { x: number; z: number }
	/** A slow back and forth on top of the drift: how far, in cells, and how long one takes, in seconds */
	swing?: { amount: number; seconds: number }
	/** Its colour: white when left out */
	color?: Rgb
	/** How much it shows, 0 to 1: 0.6 when left out */
	opacity?: number
	/** How dark its shadows are on what is under it, 0 to 1: none when left out. At medium quality and up */
	shadows?: number
	/**
	 * Drawn as a volume the camera looks into, `thickness` cells tall from `height` up, lit by the sun, with sides and
	 * tops: at high quality (`effects` high) on WebGL 2 and WebGPU; the flat layer, with the same clouds, otherwise
	 */
	volumetric?: boolean
	/** How tall the clouds are, in cells, where `volumetric`: 5 when left out */
	thickness?: number
}

/**
 * The id that stands for the unpainted ground in a `MapTransition`
 *
 * @beta
 */
export const UNPAINTED = ''

/**
 * The id that stands for water in a `MapTransition`: a shore, whatever is painted under it
 *
 * @beta
 */
export const WATER_EDGE = '~water'

declare module '@v12-engine/engine' {
	/** What the client draws a map by: its water, light, sky, clouds, fog, mist, wind, weather, sounds, lights, effects, decals and the rest */
	interface MapEnvironment {
		water?: WaterLook
		light?: MapLight
		/** The colour behind everything, where there is no ground */
		sky?: Rgb
		/** A sky with clouds over the map, in the colour of `sky`: none, only the colour behind everything, when left out */
		clouds?: MapClouds
		fog?: MapFog
		/** Mist that lies on the ground and in places (`MapMist`), past the mist by distance */
		mist?: MapMist
		/** The wind (`MapWind`): still when left out, the grass swaying a little as it always has */
		wind?: MapWind
		/** Clouds that are somewhere: a layer over the map, its patches and its shadows (`MapCloudLayer`). Apart from the sky's clouds */
		cloudLayer?: MapCloudLayer
		weather?: MapWeather
		/** Sounds that keep playing at places of the map */
		sounds?: MapEmitter[]
		/** Lights standing at places of the map (`MapLightSource`): drawn besides the sun, on at night unless they say otherwise */
		lights?: MapLightSource[]
		/** Effects playing at places of the map (`MapFx`): a campfire, a chimney's smoke, a waterfall's mist */
		fx?: MapFx[]
		/** Waterfalls put down by hand (`MapWaterfall`), besides those found where the water spills over (`WaterLook.falls`) */
		waterfalls?: MapWaterfall[]
		/** Marks laid on the ground at places of the map (`MapDecal`): scorches, blood, a road's ruts, runes */
		decals?: MapDecal[]
		/** How every light besides the sun goes on this map (`MapLamps`): brighter or dimmer, coming up earlier or later */
		lamps?: MapLamps
		/** How what is emissive glows past its edges on this map (`MapGlow`): brighter, further, more at night */
		glow?: MapGlow
		/** Which things cast the sun's shadow on this map (`MapShadows`): small things far from the camera do not */
		shadows?: MapShadows
		/** Trees and scenery seen through where they hide units on this map (`MapSeeThrough`): faded, or a hole cut through them */
		seeThrough?: MapSeeThrough
		/**
		 * How the bushes over the game's layers of cells look on this map, by layer (`MapBushes`, or `false` for none drawn):
		 * field by field over the game's (its view's code, with its `cellLayers.json` over it). What the editor's Terrain
		 * panel sets for this map
		 */
		bushes?: Record<string, MapBushes | false>
		/** How much detail things are drawn with by their distance on this map (`MapDetail`): levels, a scale, nothing past a distance */
		detail?: MapDetail
		/** How the picture is finished on this map (`MapPicture`): its tone, exposure, colours, bloom, by day and at night */
		picture?: MapPicture
		/** Parts of the map with a picture of their own (`MapPictureZone`), blended in as the camera looks into them: in order, the later over the earlier */
		pictureZones?: MapPictureZone[]
		/** The tracks played one after the other, over and over, by name in `sounds/music/`. The game's when left out */
		music?: string[]
		/** Textures along the borders of tiles (see `MapTransition`), over the game's for the same two */
		transitions?: MapTransition[]
		/** Its cliffs' faces, over the game's rock (`MapCliff`) */
		cliff?: MapCliff
		/**
		 * What lies beyond the part of the map play happens in (`GameMap.bounds`, `MapBeyond`): dim as explored ground,
		 * fading towards the map's edges into black, or into the mist where the map has mist
		 */
		beyond?: MapBeyond
	}

	/** A map's own ground as the client draws it: its picture, colour, pattern, layers */
	interface MapTile {
		/** Its picture, repeated over the ground, by its path in `textures/` (the map's own files first, see `Assets`) */
		texture?: string
		/** Its colour: what the minimap draws it with, and the ground where its picture is not there */
		color: Rgb
		/** How many cells its picture covers across before it repeats: the client's (4) when left out */
		scale?: number
		/** How its picture is turned on the ground, in degrees: not at all when left out */
		turn?: number
		/**
		 * How deep its edge with another ground blends by the pictures' heights, 0..1: small, a crisp, ragged edge, the
		 * higher picture over the lower (grass tufts over dirt); 1, a soft fade. The client's (0.2, `BLEND_DEPTH`) when left out
		 */
		blendDepth?: number
		/**
		 * A picture of how high its `texture` stands at each point, by its path in `textures/`: light is high, dark low. How
		 * light the texture itself is when left out
		 */
		height?: string
		/**
		 * How its picture is changed as it is drawn, the file kept as it was: a tint it is multiplied by, and brightness,
		 * contrast and saturation from -1 to 1 (0 as it is)
		 */
		adjust?: { tint?: Rgb; brightness?: number; contrast?: number; saturation?: number }
		/**
		 * Its picture made to repeat without a seam, where its edges do not meet: `blend` (its edges faded into the picture
		 * shifted by half) or `mirror` (half as large, mirrored into four). As it is when left out
		 */
		seamless?: 'blend' | 'mirror'
		/**
		 * Made in code, where there is no picture (`texture`): a pattern of the client's (`grass`, `gravel`, `rock`, `cobbles`,
		 * `planks`, `ice`, `lava` and the rest of `PATTERNS`) or of the game's own by id (`GameView.ground.patterns`) in its `color`, with a seed (another way
		 * of it), a second colour in patches, how strong its light and dark are (1 as it is), how many specks (0..1), how
		 * fine its noise is (1 as it is), and the pattern's own parameters by id (`params`, each at its default where not
		 * said)
		 */
		pattern?: { kind: string; seed?: number; second?: Rgb; strength?: number; speckles?: number; fineness?: number; params?: Record<string, number> }
		/**
		 * Mixed of two other grounds, by id (the game's tiles or the map's own), in patches of a noise: rocky grass, mud
		 * with puddles. With a seed, how much of the second (`balance`, 0..1), how soft the patches' edges are (0..1) and
		 * about how many patches across a picture
		 */
		mix?: { first: string; second: string; seed?: number; balance?: number; softness?: number; patches?: number }
		/**
		 * Layers laid over its picture, in order (`MapGroundLayer`): moss in patches over rock, gravel in the dark of cobbles,
		 * a second grass finer. Its look's adjustments (`adjust`) go over them all. None when left out
		 */
		layers?: MapGroundLayer[]
	}

	/** The light a doodad carries: a light of the map's (`MapLightSource`), less where it stands and its name */
	interface MapDoodadLight extends Partial<Omit<MapLightSource, 'id' | 'x' | 'z' | 'height' | 'name'>> {}
}
