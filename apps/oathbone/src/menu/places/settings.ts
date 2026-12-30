/**
 * The settings' place: a camp of the Windhollow in a wind full of dust (`scripts/maps/menu-settings.ts`). The camera stands in the middle
 * and turns to one of three stands: what is heard (a weight on a chain for each loudness), what is seen (beads and levers),
 * and how it is played (a ship's wheel for the camera's speed, a lever, a bead, and the book that holds every setting there
 * is). A signpost between each two stands points to them and the way back. A thunder ram is tethered behind
 */
import type { GameClient } from '@v12-engine/client'
import type { Shot } from '../stage/camera'
import { figure, type Habit } from '../stage/figure'
import { mechanism } from '../stage/mechanism'
import { CHARRED } from '../stage/paint'
import { plate } from '../stage/plate'
import { prop } from '../stage/prop'
import { fingerBoard, signPost } from '../stage/sign'
import type { Control, Place, Stage } from '../stage/stage'
import { zone } from '../stage/zone'

export type Stand = 'sound' | 'picture' | 'play'
export const STANDS: Record<Stand, string> = { sound: 'Sound', picture: 'Picture', play: 'Play' }

/** A setting on a stand: which mechanism it is set with, and how its value is a share of the way and words */
interface Setting {
	id: string
	label: string
	stand: Stand
	kind: 'weight' | 'bead' | 'lever' | 'wheel'
	/** An amount between two ends, or the values it steps through (a lever's are off and on) */
	range?: [number, number]
	steps?: readonly { value: string | number | boolean; words: string }[]
}

/** How much of its stand's row each takes, in cells, and the book */
const ROOM = { weight: 1.3, bead: 1.9, lever: 1.45, wheel: 1.75, book: 1.6 }

const amount = (id: string, label: string): Setting => ({ id, label, stand: 'sound', kind: 'weight', range: [0, 1] })
const onOff = [
	{ value: false, words: 'Off' },
	{ value: true, words: 'On' }
] as const
/** The graphics' presets are the client's own (`client.quality`), not a setting by an id */
const QUALITY = 'quality'

export const SETTINGS: readonly Setting[] = [
	amount('masterVolume', 'Everything'),
	amount('musicVolume', 'Music'),
	amount('effectsVolume', 'Battle'),
	amount('voiceVolume', 'Voices'),
	amount('ambienceVolume', 'The land'),
	{
		id: QUALITY,
		label: 'Graphics',
		stand: 'picture',
		kind: 'bead',
		steps: [
			{ value: 'low', words: 'Low' },
			{ value: 'medium', words: 'Medium' },
			{ value: 'high', words: 'High' }
		]
	},
	{ id: 'screenShake', label: 'Screen shake', stand: 'picture', kind: 'lever', steps: onOff },
	{ id: 'showFps', label: 'Show FPS', stand: 'picture', kind: 'lever', steps: onOff },
	{ id: 'showFrameTimes', label: 'CPU, GPU ms', stand: 'picture', kind: 'lever', steps: onOff },
	{ id: 'hudSize', label: 'Panel size', stand: 'picture', kind: 'bead', range: [0.5, 2] },
	{ id: 'scrollSpeed', label: 'Camera speed', stand: 'play', kind: 'wheel', range: [5, 120] },
	{ id: 'healthBars', label: 'Health bars', stand: 'play', kind: 'lever', steps: onOff },
	{ id: 'edgeScroll', label: 'Edge scroll', stand: 'play', kind: 'lever', steps: onOff },
	{
		id: 'gameSpeed',
		label: 'Game speed',
		stand: 'play',
		kind: 'bead',
		steps: [0.5, 0.75, 1, 1.25, 1.5, 2, 3].map((speed) => ({ value: String(speed), words: speed === 1 ? 'Normal' : `${speed}×` }))
	}
]

/** A setting read and set through the client of the menu's own world, as a share of its way and in words */
export function settingOf(stage: Stage, setting: Setting) {
	const client = (): GameClient | undefined => stage.parts?.client
	const read = (): string | number | boolean | undefined => {
		const has = client()
		if (!has) return undefined
		return setting.id === QUALITY ? has.quality.preset() : has.settings.get(setting.id)
	}
	const write = (value: string | number | boolean): void => {
		const has = client()
		if (!has) return
		if (setting.id === QUALITY) has.quality.set(value as 'low' | 'medium' | 'high')
		else has.settings.set(setting.id, value)
	}
	const { range, steps } = setting
	const index = () => Math.max(0, steps?.findIndex((step) => step.value === read()) ?? 0)
	return {
		share(): number {
			if (range) return (Number(read() ?? range[0]) - range[0]) / (range[1] - range[0])
			return steps && steps.length > 1 ? index() / (steps.length - 1) : 0
		},
		to(share: number): void {
			if (range) write(Math.round((range[0] + share * (range[1] - range[0])) * 100) / 100)
			else if (steps) write(steps[Math.round(share * (steps.length - 1))].value)
		},
		/** A step along: an amount a tenth of its way, the others to the next of their values (round again after the last) */
		step(by: number, round = false): void {
			if (range) this.to(Math.min(1, Math.max(0, Math.round((this.share() + by * 0.1) * 10) / 10)))
			else if (steps) {
				const next = index() + by
				write(steps[round ? (next + steps.length) % steps.length : Math.min(steps.length - 1, Math.max(0, next))].value)
			}
		},
		words(): string {
			if (read() === undefined) return ''
			if (steps) return steps[index()]?.words ?? ''
			return setting.id === 'scrollSpeed' ? String(Math.round(Number(read()))) : `${Math.round(Number(read()) * 100)}%`
		}
	}
}

/** The settings' controls for the page's list: each stepped by the arrows, pressed for a step on */
export function settingControls(stage: Stage): Control[] {
	return SETTINGS.map((setting) => {
		const held = settingOf(stage, setting)
		return {
			id: setting.id,
			label: `${STANDS[setting.stand]}: ${setting.label}`,
			value: () => held.words(),
			step: (by) => held.step(by),
			run: () => held.step(1, true)
		}
	})
}

/** What a ram does on its tether */
const HABITS: Habit[] = [
	{
		name: 'tosses its head',
		turns: [
			{ bone: 'neck', about: 'side', angle: -0.3 },
			{ bone: 'head', about: 'front', angle: 0.25 }
		],
		into: 0.5,
		held: 0.3,
		out: 0.9,
		sway: { rate: 1.4, share: 0.6 }
	},
	{
		name: 'lowers its head to the grass',
		turns: [
			{ bone: 'neck', about: 'side', angle: 0.5 },
			{ bone: 'head', about: 'side', angle: 0.3 }
		],
		into: 1.4,
		held: 4,
		out: 1.4,
		weight: 1.5,
		sway: { rate: 0.8, share: 0.08 }
	},
	{
		name: 'swings its tail',
		turns: [{ bone: 'tail', about: 'up', angle: 0.5 }],
		into: 0.4,
		held: 1.2,
		out: 0.6,
		sway: { rate: 1.6, share: 1 }
	}
]

const shots: Partial<Record<Stand, Shot>> = {}
let at: Stand = 'picture'

/** The camera turns to a stand */
export function turnTo(stage: Stage, stand: Stand, seconds = 1.5): void {
	const shot = shots[stand]
	at = stand
	if (shot) void stage.camera.to(shot, seconds)
}

export const settingsPlace: Place = {
	id: 'settings',
	async build(stage, parts) {
		const eye = stage.spot('camera')
		const facingAt = (place: { x: number; z: number }) => Math.atan2(eye.x - place.x, eye.z - place.z)
		for (const stand of Object.keys(STANDS) as Stand[]) {
			const middle = stage.spot(stand)
			// (the camera a small step towards the stand it looks at)
			const far = Math.hypot(middle.x - eye.x, middle.z - eye.z)
			const step = 0.2
			const near = { x: eye.x + ((middle.x - eye.x) / far) * step, z: eye.z + ((middle.z - eye.z) / far) * step }
			shots[stand] = { eye: { ...near, h: 1.6 }, look: { ...middle, h: 1.3 }, lens: stand === 'sound' ? 41 : 44 }
			const facing = facingAt(middle)
			// the stand's things in a row across the way the camera looks
			const across = { x: -Math.cos(facing), z: Math.sin(facing) }
			const row = SETTINGS.filter((setting) => setting.stand === stand)
			const rooms = [...row.map((setting) => ROOM[setting.kind]), ...(stand === 'play' ? [ROOM.book] : [])]
			const wide = (of: readonly number[]) => of.reduce((sum, each) => sum + each, 0)
			const spot = (index: number) => {
				const along = wide(rooms.slice(0, index)) + rooms[index] / 2 - wide(rooms) / 2
				return { x: middle.x + across.x * along, z: middle.z + across.z * along }
			}
			for (const [index, setting] of row.entries()) {
				const held = settingOf(stage, setting)
				const place = spot(index)
				await mechanism(stage, parts, setting.kind, {
					id: setting.id,
					label: setting.label,
					at: place,
					facing: facingAt(place),
					get: () => held.share(),
					...(setting.kind !== 'lever' && { set: (share: number) => held.to(share) }),
					shown: () => held.words()
				})
			}
			if (stand === 'play') {
				// the book that holds every setting, and the keys
				const place = spot(row.length)
				const book = await prop(stage, parts, { model: 'harrowfell/book_stand', at: place, facing: facingAt(place) })
				if (book) {
					let leafed = 0
					const { touch } = await zone(stage, parts, {
						id: 'all',
						at: book.point(0, 1.2, 0.1),
						facing: facingAt(place),
						width: 1.3,
						height: 1,
						touch: { stuff: 'page', delay: 0.5 }
					})
					await plate(stage, parts, {
						says: [
							{ words: 'Every setting', size: 0.4 },
							{ words: 'and the keys', size: 0.36 }
						],
						at: book.point(0, 0.3, 0.75),
						facing: facingAt(place),
						lean: 0.5,
						width: 1.3,
						height: 0.62,
						wood: CHARRED,
						painted: true,
						of: touch,
						chosen: () => touch.lit
					})
					stage.add({
						frame(dt) {
							leafed += ((touch.lit ? 0.5 : 0) - leafed) * Math.min(1, dt * 3)
							book.at('leaf', leafed)
						}
					})
				}
			}
		}
		stage.camera.cut(shots[at]!)

		// the signposts behind the stands: where the camera turns to from each, and the way back
		const posts: [string, { stand: Stand; points: 1 | -1 }, boolean][] = [
			['postSound', { stand: 'picture', points: 1 }, true],
			['postPictureLeft', { stand: 'sound', points: -1 }, true],
			['postPictureRight', { stand: 'play', points: 1 }, false],
			['postPlay', { stand: 'picture', points: -1 }, true]
		]
		for (const [name, way, back] of posts) {
			const post = stage.spot(name)
			const [nx, nz] = [eye.x - post.x, eye.z - post.z]
			const far = Math.hypot(nx, nz)
			const yaw = Math.atan2(-nx / far, -nz / far)
			await signPost(stage, parts, { at: post, height: 4, wood: CHARRED })
			const ground = stage.ground(post.x, post.z)
			const pin = (height: number) => ({ x: post.x + (nx / far) * 0.2, y: ground + height, z: post.z + (nz / far) * 0.2 })
			const board = { yaw, width: 2.3, height: 0.62, wood: CHARRED, painted: true }
			await fingerBoard(stage, parts, { ...board, id: `to-${way.stand}`, words: STANDS[way.stand], pin: pin(3.55), points: way.points })
			// (behind the sound's beams it hangs as high as the other, or they would hide it)
			if (back)
				await fingerBoard(stage, parts, {
					...board,
					id: 'back',
					words: 'Back',
					pin: pin(name === 'postSound' ? 3.55 : 2.85),
					points: -way.points as 1 | -1,
					yaw: yaw + 0.06
				})
		}

		const ram = stage.spot('ram')
		const { looks } = await import('folk/view')
		await figure(stage, parts, {
			model: looks.thunderram.model as never,
			at: ram,
			facing: facingAt(ram) + 1.1,
			owner: 3,
			habits: HABITS,
			every: [3, 7],
			seed: 4
		})
	},
	arrive(stage) {
		const shot = shots[at]
		if (!shot) return
		stage.camera.cut({ ...shot, eye: { ...shot.eye, h: shot.eye.h + 0.5 }, look: { ...shot.look, h: shot.look.h + 1.5 } })
		void stage.camera.to(shot, 2.2)
	}
}
