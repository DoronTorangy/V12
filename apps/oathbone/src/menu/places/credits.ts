/**
 * The credits' place: what Ashka's fire left of the moth wood (`scripts/maps/menu-credits.ts`). Who made the game is worked
 * in violet thread on four banners of white silk, hung in a row after the fire as the Mothveil hang them for their dead; the camera
 * goes slowly along before them and back again. Sylie Palewing stands among them, in the ash
 */
import { GAME_NAME } from '../../name'
import { banner } from '../stage/banner'
import type { Shot } from '../stage/camera'
import { figure, type Habit } from '../stage/figure'
import { DARKWOOD } from '../stage/paint'
import type { PlateLine } from '../stage/plate'
import { wayBack } from '../stage/sign'
import type { Place } from '../stage/stage'

/** The silks, from west to east: each its colour at the bar and at its foot. White going to the pale violet of the Mothveil, ash in their hems */
const SILKS: [string, string][] = [
	['#8d8a9c', '#5a5478'],
	['#93909f', '#5f597e'],
	['#888596', '#565074'],
	['#908d9d', '#5c567a']
]

/** What the banners say, from west to east: the names are the repository's own public ones */
export const CREDITS: readonly (readonly PlateLine[])[] = [
	// (the game's name: its article small over it, where it has one)
	GAME_NAME.startsWith('The ')
		? [
				{ words: 'The', size: 0.2 },
				{ words: GAME_NAME.slice(4), size: 0.3 }
			]
		: [{ words: GAME_NAME, size: 0.3 }],
	[
		{ words: 'Made by', size: 0.2, written: true },
		{ words: 'Doron', size: 0.36 },
		{ words: 'Torangy', size: 0.36 }
	],
	[
		{ words: 'Made with', size: 0.2, written: true },
		{ words: 'V12', size: 0.44 },
		// (her licence, CC BY 4.0, asks for her name in the game; her recordings and what was done to them: `public/CREDITS.md`)
		{ words: 'The woman’s voice', size: 0.15, written: true },
		{ words: 'Katarina Rose', size: 0.2 },
		{ words: 'CC BY 4.0', size: 0.11 }
	],
	[
		{ words: 'Thank you', size: 0.32 },
		{ words: 'for playing', size: 0.24, written: true }
	]
]

/** What she does, waiting among the banners */
const HABITS: Habit[] = [
	{
		name: 'follows a flake of ash with her eyes',
		turns: [
			{ bone: 'neck', about: 'up', angle: 0.35 },
			{ bone: 'head', about: 'side', angle: -0.3 }
		],
		into: 1.2,
		held: 2.4,
		out: 1.4,
		sway: { rate: 0.5, share: 0.4 },
		weight: 1.6
	},
	{
		name: 'bows her head',
		turns: [
			{ bone: 'neck', about: 'side', angle: 0.2 },
			{ bone: 'head', about: 'side', angle: 0.22 },
			{ bone: 'chest', about: 'side', angle: 0.06 }
		],
		into: 1.6,
		held: 3.4,
		out: 1.8
	},
	{
		name: 'draws her cloak closer',
		turns: [
			{ bone: 'shoulder.l', about: 'front', angle: 0.14 },
			{ bone: 'shoulder.r', about: 'front', angle: -0.14 },
			{ bone: 'upperarm.l', about: 'up', angle: 0.2 }
		],
		into: 0.9,
		held: 1.6,
		out: 1.2
	}
]

/** Seconds the camera takes along the banners, one way */
const WALK = 26
let ends: [Shot, Shot] | undefined

export const creditsPlace: Place = {
	id: 'credits',
	async build(stage, parts) {
		const eye = stage.spot('camera')
		const stones = [1, 2, 3, 4].map((index) => stage.spot(`banner${index}`))
		const shot = (aside: number): Shot => ({
			eye: { x: eye.x + aside, z: eye.z + 2.4, h: 1.7 },
			look: { x: eye.x + aside * 1.5, z: eye.z + 11, h: 2.7 },
			lens: 50
		})
		ends = [shot(-4.4), shot(4.4)]
		stage.camera.cut(ends[0])
		for (const [index, at] of stones.entries()) {
			// (each turned a little to the middle of the glade, no two the same length)
			const facing = Math.atan2((eye.x - at.x) * 0.4, eye.z - at.z)
			const long = 3.1 - (index % 2) * 0.3
			await banner(stage, parts, { at, facing, high: 4.5, width: 2.8, long, silk: SILKS[index], ink: '#17122e', says: CREDITS[index], seed: index })
			// a light low before each, to read it by
			const [sin, cos] = [Math.sin(facing), Math.cos(facing)]
			const lamp = parts.kit.lamps.add({
				x: at.x + sin * 1.7,
				y: stage.ground(at.x, at.z) + 3.2,
				z: at.z + cos * 1.7,
				color: [0.86, 0.8, 1],
				intensity: 0.7,
				range: 5.5,
				when: 'always',
				flicker: { amount: 0.08, speed: 1.1 }
			})
			stage.add({ dispose: () => lamp.dispose() })
		}
		const back = stage.spot('back')
		await wayBack(stage, parts, back, eye, DARKWOOD)
		const hero = stage.spot('hero')
		const { looks } = await import('folk/view')
		await figure(stage, parts, {
			model: looks.palewing.model as never,
			at: hero,
			// between two banners, turned a little from who looks on, towards the one that names the land
			facing: Math.atan2(-0.75, -1),
			owner: 4,
			watches: { x: stones[0].x, y: stage.ground(stones[0].x, stones[0].z) + 2, z: stones[0].z - 3 },
			habits: HABITS,
			every: [5, 9],
			seed: 12
		})
		// along the banners and back, for as long as the page is there
		let towards = 1
		const walk = (): void => {
			if (!ends || stage.still) return
			void stage.camera.to(ends[towards], WALK).then(() => {
				towards = 1 - towards
				walk()
			})
		}
		walk()
	}
}
