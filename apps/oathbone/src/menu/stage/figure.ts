/**
 * Somebody standing on a menu's stage: a model of the game's with its own clips, and over them what makes it one who waits
 * and not a loop. It breathes in its standing clip at a pace that wanders; shifts its weight from one leg to the other; looks
 * round, at what it has come for, at the thing the pointer is on, and now and then straight at whoever moves the pointer;
 * and does its own small things between (`habits`: bones turned a little for a while). The bones are turned after the
 * clips have posed them (`afterClips`), so every figure keeps the clip it has and none stands as another does
 */
import type { CutProp, LiteBones, ModelDef } from '@v12-engine/client'
import { clamp, dice, ease, type Point, soft } from './motion'
import type { Parts, Stage, Thing } from './stage'

/** A bone turned for a habit: about the figure's side (a nod, an arm lifted), its front (a lean) or the world's up (a turn), in radians */
export interface BoneTurn {
	bone: string
	about: 'side' | 'front' | 'up'
	angle: number
}

/** Something a figure does now and then: bones turned to a pose, held, and let go, a clip's part played under it where said */
export interface Habit {
	name: string
	turns: readonly BoneTurn[]
	/** Seconds into the pose, held, and out of it */
	into: number
	held: number
	out: number
	/** How often it is the one chosen, against the others: 1 when left out */
	weight?: number
	/** It sways while held: so many times a second, by this share of its turns */
	sway?: { rate: number; share: number }
}

export interface FigureDef {
	model: ModelDef
	at: { x: number; z: number }
	/** Which way it faces, as the maps say it (radians) */
	facing: number
	/** Whose colours it wears */
	owner?: number
	scale?: number
	/** The clip it stands in */
	stands?: string
	/** What it looks at when nothing else has its eye: a place of the world, or what says where that is now */
	watches?: Point | (() => Point)
	/** How it holds itself all the while, over its clip: bones turned and kept so (bent over a table, a spear held upright) */
	poise?: readonly BoneTurn[]
	habits?: readonly Habit[]
	/** What of it the wind is in, always: each bone turned to and fro about its turn, so many times a second */
	blown?: readonly (BoneTurn & { rate: number })[]
	/** Seconds between two habits, from and to */
	every?: [number, number]
	/** The bones of its neck and head, and of its chest and hips, as its model names them */
	bones?: { neck?: string; head?: string; chest?: string; hips?: string }
	seed?: number
	/** Told where its head is in the world, every frame it is posed: for a camera that comes close to its face */
	head?: (at: Point) => void
	/** A clip played over its standing, at a moment of it, for as long as this gives one: a blow struck when it is asked to */
	plays?: () => { clip: string; at: number; blend?: number } | undefined
	/** Given the thing it is on the stage, for whoever takes it off again (`stage.remove`) */
	keep?: (thing: Thing) => void
}

/** How far a head turns after what it looks at, and how far it nods, at most, in radians */
const TURN = 1.05
const NOD = 0.42

/** A figure on the stage: see the file's head */
export async function figure(stage: Stage, { cut, client }: Parts, def: FigureDef): Promise<CutProp | undefined> {
	const prop = await cut.prop(def.model, def.at, { facing: def.facing, owner: def.owner ?? 0, ...(def.scale && { scale: def.scale }) })
	if (!prop) return undefined
	const random = dice(def.seed ?? 5)
	const stands = def.stands ?? 'Idle_A'
	const length = prop.seconds(stands) ?? 1
	const names = { neck: 'neck', head: 'head', chest: 'chest', hips: 'hips', ...def.bones }
	const habits = def.habits ?? []
	const [least, most] = def.every ?? [7, 13]

	let clipAt = random() * length
	let pace = 0.8
	/** Where its eyes go: the turn and the nod they have now, and what they are after */
	const gaze = { turn: 0, nod: 0 }
	let eyes: 'watch' | 'round' | 'thing' | 'pointer' = 'watch'
	let eyesUntil = 3 + random() * 3
	let roundTo = 0
	/** Its weight: on which leg (-1 to 1), and where that is going */
	const weight = { now: 0, to: 0.6, next: 4 + random() * 4 }
	let habit: { def: Habit; age: number } | undefined
	let nextHabit = least + random() * (most - least)
	let pointerSeen = -100

	const pickHabit = (): Habit | undefined => {
		const total = habits.reduce((sum, each) => sum + (each.weight ?? 1), 0)
		let roll = random() * total
		return habits.find((each) => (roll -= each.weight ?? 1) <= 0)
	}

	/** The turn and the nod that look at a place of the world, from where its head is */
	const towards = (head: Point, facing: number, at: Point): { turn: number; nod: number } => {
		const [dx, dy, dz] = [at.x - head.x, at.y - head.y, at.z - head.z]
		const around = Math.atan2(dx, dz) - facing
		const wrapped = Math.atan2(Math.sin(around), Math.cos(around))
		// (what is behind it, it looks at over its shoulder as far as a neck goes, and no further)
		return { turn: clamp(wrapped, -TURN, TURN), nod: clamp(Math.atan2(dy, Math.hypot(dx, dz)), -NOD, NOD) }
	}

	const turnBones = (bones: LiteBones, dt: number): void => {
		const still = stage.still
		const facing = bones.facing
		const front = { x: Math.sin(facing), y: 0, z: Math.cos(facing) }
		const side = { x: Math.cos(facing), y: 0, z: -Math.sin(facing) }
		const up = { x: 0, y: 1, z: 0 }
		const axis = { side, front, up }
		const [neck, head, chest, hips] = [bones.find(names.neck), bones.find(names.head), bones.find(names.chest), bones.find(names.hips)]

		// its weight, from one leg to the other: the hips tip, the chest stays over them
		if (!still) {
			weight.next -= dt
			if (weight.next <= 0) {
				weight.to = -Math.sign(weight.to || 1) * (0.5 + random() * 0.5)
				weight.next = 5 + random() * 7
			}
			weight.now = ease(weight.now, weight.to, 0.9, dt)
		}
		bones.rotate(hips, front, weight.now * 0.045)
		bones.rotate(chest, front, -weight.now * 0.06)
		bones.rotate(chest, side, Math.sin(stage.time * 0.9) * 0.012)

		// (a bone its model has not is left out: the same poise and wind for many models)
		for (const turn of def.poise ?? []) if (bones.find(turn.bone) >= 0) bones.rotate(bones.find(turn.bone), axis[turn.about], turn.angle)

		// what the wind is in: never still, no two bones together
		if (!still)
			for (const [index, turn] of (def.blown ?? []).entries()) {
				const gust = 0.55 + 0.45 * Math.sin(stage.time * 0.37 + index)
				const swing = Math.sin(stage.time * turn.rate * Math.PI * 2 + index * 1.9) * 0.6 + Math.sin(stage.time * turn.rate * 4.1 + index) * 0.25
				if (bones.find(turn.bone) >= 0) bones.rotate(bones.find(turn.bone), axis[turn.about], turn.angle * gust * (0.55 + swing * 0.45))
			}

		// what it does now and then
		if (habit) {
			const { def: doing, age } = habit
			const share = soft(age / doing.into) * (1 - soft((age - doing.into - doing.held) / doing.out))
			const sway = doing.sway ? 1 + Math.sin(age * doing.sway.rate * Math.PI * 2) * doing.sway.share : 1
			for (const turn of doing.turns) bones.rotate(bones.find(turn.bone), axis[turn.about], turn.angle * share * sway)
		}

		// its eyes
		const headAt = bones.worldOf(head)
		if (head >= 0) def.head?.(headAt)
		let want = { turn: 0, nod: 0 }
		if (eyes === 'round') want = { turn: roundTo, nod: -0.04 }
		else if (eyes === 'thing' && stage.interest) want = towards(headAt, facing, stage.interest.middle())
		else if (eyes === 'pointer') {
			const eye = stage.camera.eye()
			if (eye) want = towards(headAt, facing, { x: eye.x + stage.pointer.x * 1.4, y: eye.y - stage.pointer.y * 0.8, z: eye.z })
		} else if (def.watches) want = towards(headAt, facing, typeof def.watches === 'function' ? def.watches() : def.watches)
		const rate = eyes === 'round' ? 0.9 : 2.6
		gaze.turn = still ? 0 : ease(gaze.turn, want.turn, rate, dt)
		gaze.nod = still ? 0 : ease(gaze.nod, want.nod, rate, dt)
		// the neck takes a part of the turn, the head the rest, the chest follows a little
		bones.rotate(chest, up, gaze.turn * 0.18)
		bones.rotate(neck, up, gaze.turn * 0.34)
		bones.rotate(head, up, gaze.turn * 0.48)
		bones.rotate(head, side, -gaze.nod * 0.8)
	}
	const letGo = client.renderer.kit.afterClips(prop.id, turnBones)

	const thing: Thing = {
		frame(dt) {
			const still = stage.still
			// its standing clip, at a pace that wanders, so that no two breaths are the same length
			pace = ease(pace, 0.7 + 0.35 * (0.5 + 0.5 * Math.sin(stage.time * 0.23 + (def.seed ?? 0))), 0.5, dt)
			if (!still) clipAt = (clipAt + dt * pace) % length
			const playing = def.plays?.()
			if (playing) prop.show(playing.clip, playing.at, playing.blend ?? 0.12)
			else prop.show(stands, clipAt)
			if (still) return

			// where its eyes go next
			eyesUntil -= dt
			const hovered = !!stage.interest
			const moved = stage.time - stage.pointer.moved < 0.3
			if (hovered && eyes !== 'thing' && eyes !== 'pointer') {
				eyes = 'thing'
				eyesUntil = 2.5 + random() * 2
			} else if (eyes === 'thing' && !hovered) eyesUntil = Math.min(eyesUntil, 0.6)
			if (eyesUntil <= 0) {
				const roll = random()
				// now and then at whoever moves the pointer, the more so the longer it was not looked at
				if (moved && stage.time - pointerSeen > 14 && roll < 0.7) {
					eyes = 'pointer'
					pointerSeen = stage.time
					eyesUntil = 2.2 + random() * 1.8
				} else if (roll < 0.45) {
					eyes = 'round'
					roundTo = (random() < 0.5 ? -1 : 1) * (0.35 + random() * 0.55)
					eyesUntil = 2.5 + random() * 3
				} else {
					eyes = 'watch'
					eyesUntil = 4 + random() * 6
				}
			}

			// and what it does next
			if (habit) {
				habit.age += dt
				if (habit.age >= habit.def.into + habit.def.held + habit.def.out) habit = undefined
			} else if ((nextHabit -= dt) <= 0) {
				const picked = pickHabit()
				if (picked) habit = { def: picked, age: 0 }
				nextHabit = least + random() * (most - least)
			}
		},
		dispose() {
			letGo()
			prop.remove()
		}
	}
	stage.add(thing)
	def.keep?.(thing)
	return prop
}
