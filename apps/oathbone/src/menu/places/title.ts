/**
 * The title's place: the one field of the Red Centuries, in the rain (`scripts/maps/menu-title.ts`). Ashka Cinderhart has
 * come to a grave on it: her mother is under that hill, and so is almost everyone she ever learned to like. She is the only
 * warm thing in the picture. On the left the signpost of a crossroads nobody uses, the game's name on the beam nailed across
 * it; its fingerboards are the menu's choices, each pointing the way the camera sets off as it is pressed. Under the hill's
 * dead tree something pale breathes, now and then, where nobody is looking
 */
import { GAME_NAME } from '../../name'
import type { Shot } from '../stage/camera'
import type { Habit } from '../stage/figure'
import { figure } from '../stage/figure'
import { type WoodLook } from '../stage/paint'
import { placed } from '../stage/motion'
import { fingerBoard, lantern, signPost } from '../stage/sign'
import type { Place } from '../stage/stage'

/** The menu's choices, from the top board down: its control's id, its words, which way it points */
export const CHOICES = [
	{ id: 'campaign', words: 'Campaign', points: 1 },
	{ id: 'opening', words: 'The Red Centuries', points: -1 },
	{ id: 'settings', words: 'Settings', points: 1 },
	{ id: 'trophies', words: 'The Muster', points: 1 },
	{ id: 'credits', words: 'Credits', points: -1 }
] as const

export const NAME = GAME_NAME

const BOARD = { width: 2.1, height: 0.5, top: 3.3, apart: 0.62 }

/** Oak that has stood in the rain since before the war was old: grey, the grain black */
const WEATHERED: WoodLook = { light: '#7d766c', dark: '#2f2a27' }

/** What a queen does at a grave, with nobody to see her: none of it quick */
const HABITS: Habit[] = [
	{
		name: 'bows her head to the stone',
		turns: [
			{ bone: 'chest', about: 'side', angle: 0.13 },
			{ bone: 'head', about: 'side', angle: 0.2 },
			{ bone: 'upperarm.r', about: 'side', angle: -0.12 }
		],
		into: 1.8,
		held: 4.5,
		out: 2.2
	},
	{
		name: 'looks up into the rain',
		turns: [
			{ bone: 'neck', about: 'side', angle: -0.16 },
			{ bone: 'head', about: 'side', angle: -0.26 },
			{ bone: 'chest', about: 'side', angle: -0.05 }
		],
		into: 1.4,
		held: 3,
		out: 1.6
	},
	{
		name: 'draws her shoulders in against the cold',
		turns: [
			{ bone: 'shoulder.l', about: 'front', angle: 0.2 },
			{ bone: 'upperarm.l', about: 'side', angle: 0.14 },
			{ bone: 'chest', about: 'up', angle: 0.08 }
		],
		into: 0.9,
		held: 1.4,
		out: 1.1,
		sway: { rate: 0.7, share: 0.5 }
	},
	{
		name: 'sighs',
		turns: [
			{ bone: 'chest', about: 'side', angle: -0.07 },
			{ bone: 'shoulder.l', about: 'front', angle: 0.07 },
			{ bone: 'shoulder.r', about: 'front', angle: -0.07 }
		],
		into: 1.2,
		held: 0.5,
		out: 2.4,
		weight: 1.5
	}
]

let rest: Shot | undefined

export const title: Place = {
	id: 'title',
	async build(stage, parts) {
		const [post, hero, eye, hill, grave] = ['post', 'hero', 'camera', 'hill', 'grave'].map((name) => stage.spot(name))
		rest = { eye: { ...eye, h: 1.5 }, look: { x: hill.x - 1.5, z: hill.z - 12, h: 3.1 }, lens: 40 }
		stage.camera.cut(rest)

		// the signpost looks at where the camera stands
		const [nx, nz] = [eye.x - post.x, eye.z - post.z]
		const far = Math.hypot(nx, nz)
		const yaw = Math.atan2(-nx / far, -nz / far)
		await signPost(stage, parts, { at: post, height: 4.6, wood: WEATHERED })
		const ground = stage.ground(post.x, post.z)
		const pin = (height: number) => ({ x: post.x + (nx / far) * 0.2, y: ground + height, z: post.z + (nz / far) * 0.2 })
		// a lantern under each end of the name's beam: none before a letter, both on the boards' faces. Their ember orange is
		// the picture's one colour
		const beam = pin(BOARD.top + 0.86)
		const lamps = await Promise.all(
			[-1, 1].map((side) =>
				lantern(stage, parts, {
					from: placed(beam, yaw, 0, 0, { x: side * 1.86, y: -0.4, z: -0.2 }),
					chain: 0.16,
					yaw,
					colour: [1, 0.6, 0.28],
					range: 6.5,
					rest: 1.5,
					lit: 2.6
				})
			)
		)
		const lit = { want: (share: number) => lamps.forEach((each) => each.want(share)) }
		await fingerBoard(stage, parts, {
			id: 'name',
			words: NAME,
			pin: pin(BOARD.top + 0.86),
			yaw,
			points: 1,
			width: 3.9,
			height: 0.84,
			wood: WEATHERED,
			title: true
		})
		for (const [index, choice] of CHOICES.entries())
			await fingerBoard(stage, parts, {
				id: choice.id,
				words: choice.words,
				pin: pin(BOARD.top - index * BOARD.apart),
				// (each a little off the others' way, as boards nailed up in different years are)
				yaw: yaw + (index % 2 ? 0.07 : -0.05),
				points: choice.points,
				width: BOARD.width,
				height: BOARD.height,
				wood: WEATHERED,
				lamp: lit
			})

		// under the hill's tree: a pale light out of the ground, a breath of it every while and then none
		const roots = stage.ground(hill.x, hill.z)
		const pale = [
			{ x: hill.x - 0.9, y: roots + 0.5, z: hill.z - 0.8 },
			{ x: hill.x + 0.8, y: roots + 0.3, z: hill.z - 1.3 }
		].map((at) => parts.kit.lamps.add({ ...at, color: [0.82, 0.92, 1], intensity: 0, range: 5.5, when: 'always' }))
		stage.add({
			frame() {
				// (a slow swell, most of the time nothing)
				const breath = stage.still ? 0.4 : Math.max(0, Math.sin(stage.time * 0.42 - 1)) ** 3
				for (const [index, each] of pale.entries()) each.set({ intensity: breath * (1.7 - index * 0.5) })
			},
			dispose: () => pale.forEach((each) => each.dispose())
		})
		const { looks } = await import('folk/view')
		// the lanterns' warmth on her face, from the boards' side: the sky has the rest of her
		const face = parts.kit.lamps.add({
			x: hero.x - 1.5,
			y: stage.ground(hero.x, hero.z) + 3.1,
			z: hero.z - 1.9,
			color: [1, 0.66, 0.36],
			intensity: 1.1,
			range: 4.4,
			when: 'always'
		})
		stage.add({ dispose: () => face.dispose() })
		await figure(stage, parts, {
			model: looks.cinderhart.model as never,
			at: hero,
			// before the grave, which lies between her and who looks on: her face is seen from the front and a little from the side
			facing: Math.atan2(grave.x - hero.x, grave.z - hero.z) + 0.25,
			blown: [
				{ bone: 'cape.1', about: 'front', angle: 0.08, rate: 0.5 },
				{ bone: 'cape.2', about: 'front', angle: 0.14, rate: 0.62 },
				{ bone: 'cape.3', about: 'front', angle: 0.2, rate: 0.75 },
				{ bone: 'cape.4', about: 'front', angle: 0.28, rate: 0.9 },
				{ bone: 'cape.2', about: 'side', angle: -0.1, rate: 0.4 },
				{ bone: 'cape.3', about: 'side', angle: -0.16, rate: 0.55 },
				{ bone: 'tails.f.2', about: 'front', angle: 0.08, rate: 0.7 },
				{ bone: 'tails.f.3', about: 'front', angle: 0.14, rate: 0.9 },
				{ bone: 'tails.l.2', about: 'front', angle: 0.1, rate: 0.8 },
				{ bone: 'tails.r.3', about: 'front', angle: 0.12, rate: 0.66 }
			],
			owner: 2,
			watches: { x: grave.x, y: stage.ground(grave.x, grave.z) + 0.7, z: grave.z },
			habits: HABITS,
			every: [6, 11],
			seed: 3
		})
		// who else has somebody here: two far off among the graves, small in the rain, each of another people
		for (const [look, dx, dz, turned, owner, seed] of [
			['shoalguard', -9.6, 13.2, 2.4, 1, 7],
			['flockhand', 9.8, 11.6, -2.2, 3, 9]
		] as const)
			await figure(stage, parts, {
				model: looks[look].model as never,
				at: { x: hill.x - 1.5 + dx, z: hill.z - 9 + dz },
				facing: turned,
				owner,
				watches: { x: hill.x, y: roots + 1, z: hill.z },
				every: [9, 15],
				seed
			})
	},
	arrive(stage) {
		if (!rest) return
		// it comes the last steps to where it stands
		stage.camera.cut({ ...rest, eye: { x: rest.eye.x - 0.5, z: rest.eye.z - 1.6, h: rest.eye.h + 0.25 } })
		void stage.camera.to(rest, 2.6)
	}
}

/** Where the camera sets off to as a board is pressed: the way the board points, a few steps */
export function leaving(points: 1 | -1): Shot | undefined {
	if (!rest) return undefined
	return {
		eye: { x: rest.eye.x + points * 1.6, z: rest.eye.z + 2.4, h: rest.eye.h },
		look: { x: rest.look.x + points * 7, z: rest.look.z + 3, h: rest.look.h - 0.4 },
		lens: rest.lens
	}
}
