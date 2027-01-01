/**
 * The heroes on a place of the client's: each fetched as they are asked for, stepping in and out of the dark, standing as the trophies do (their pose, their
 * breath, their eyes on something), doing a gesture of theirs or one of their abilities, drawn by the game's own style
 */
import type { CutProp, UnitLook } from '@v12-engine/client'
import { type BoneTurn, figure } from '../../../menu/stage/figure'
import { clamp, ease, type Point } from '../../../menu/stage/motion'
import type { Parts, Stage, Thing } from '../../../menu/stage/stage'
import roll from '../../../menu/trophies.json'
import shapes from '../../../menu/trophyShapes.json'
import type { Show } from '../../../menu/places/trophyShow'

interface Posed {
	id: string
	people: string
	height: number
	strikes: string[]
	casts: string[]
	pose: { clip: string; at: number; turn?: number; chin?: number; poise?: BoneTurn[] }
}
const POSED = new Map((roll as unknown as Posed[]).map((each) => [each.id, each]))
const SHAPES = shapes as Record<string, { drop: number; stands: number; top: number; reach: number; fore: number; hull: string; swing: string }>
export const posed = (hero: string): Posed => POSED.get(hero)!
export const shapeOf = (hero: string) => SHAPES[hero]

/** Whose colours each people's heroes wear, as in the trophies */
const COLOURS: Record<string, number> = { brinehold: 1, coldforge: 2, windhollow: 3, mothveil: 4, dreadmourn: 0 }

/** Heroes side by side, from the size of a child to that of a house: each as large as lets them be one picture. In cells from foot to crown */
export const levelled = (hero: string): number => {
	const { height } = posed(hero)
	return (2.7 * (height / 3) ** 0.34) / height
}

export interface Post {
	at: { x: number; z: number }
	facing: number
	scale?: number
	/** Over the ground, in cells */
	lift?: number
	watches?: Point | (() => Point)
	/** They stand as their people's soldiers do, and not turned as their pose has it */
	square?: boolean
}

/** One of them on the place */
export class Stood {
	alpha = 0
	/** Whether they are to be seen: they come and go over a moment */
	here = false
	/** Seconds to come, and to go */
	pace = { comes: 0.3, goes: 0.2 }
	facing: number
	head: Point | undefined
	show: Show | undefined
	private gesture: { clip: string; at: number; long: number } | undefined

	constructor(
		readonly hero: string,
		readonly post: Post,
		readonly prop: CutProp,
		readonly look: UnitLook,
		private readonly stage: Stage,
		private readonly parts: Parts,
		private readonly made: { Show: typeof Show; spellClip(ability: string): string | undefined }
	) {
		this.facing = post.facing
	}

	get scale(): number {
		return this.post.scale ?? 1
	}
	/** How high they stand, in cells */
	get tall(): number {
		return posed(this.hero).height * this.scale
	}
	get ground(): number {
		return this.stage.ground(this.post.at.x, this.post.at.z) + (this.post.lift ?? 0)
	}

	/** A short thing of their own, without its effects: the clip of their first ability, or of a blow */
	gestures(): void {
		const { casts, strikes } = posed(this.hero)
		const clip = casts.map((ability) => this.made.spellClip(ability)).find((each) => each && this.prop.clips.includes(each)) ?? strikes[0]
		const long = clip && this.prop.seconds(clip)
		if (clip && long) this.gesture = { clip, at: 0, long }
	}

	/** One of their abilities with all that is seen and heard of it; a blow of theirs where the ability has no clip to be shown with */
	performs(ability: string | undefined, room: number): void {
		const { strikes } = posed(this.hero)
		this.settles()
		const shown = ability && this.made.spellClip(ability) ? ability : undefined
		const { at } = this.post
		this.show = new this.made.Show({
			kit: this.parts.kit,
			prop: this.prop,
			look: this.look,
			id: this.hero,
			// (an ability alone, where there is one: what was pointed at, and nothing before it)
			strikes: shown ? [] : strikes.slice(0, 1),
			ability: shown,
			reach: this.tall * 0.75 + 0.5,
			far: room,
			stands: () => ({ ...at, y: this.ground, facing: this.facing }),
			tall: this.tall,
			sound: (name, volume) => this.stage.sound(name, volume)
		})
	}

	/** Back to how they stand, with nothing left of what they showed */
	settles(): void {
		this.show?.clear()
		this.show = undefined
		this.gesture = undefined
	}

	plays(): { clip: string; at: number; blend?: number } {
		const { gesture } = this
		return this.show?.now() ?? (gesture && { clip: gesture.clip, at: gesture.at, blend: 0.22 }) ?? { ...posed(this.hero).pose, blend: 0.35 }
	}

	frame(dt: number): void {
		const { stage, gesture, post, prop } = this
		const seconds = this.here ? this.pace.comes : this.pace.goes
		this.alpha = stage.still || seconds <= 0 ? +this.here : clamp(this.alpha + (this.here ? dt : -dt) / seconds)
		prop.alpha = this.alpha
		// (who is not seen is out of the picture, far to the side and under the ground: what glows on them would still be seen)
		const at = this.alpha > 0 ? post.at : { x: post.at.x + 80, z: post.at.z }
		prop.place(at, this.facing + (post.square ? 0 : (posed(this.hero).pose.turn ?? 0)))
		prop.root.position.y = this.alpha > 0 ? this.ground - SHAPES[this.hero].drop * this.scale : -60
		if (gesture && (gesture.at += dt) >= gesture.long) this.gesture = undefined
		// (kept once it is over: what it left burning out is still its own to take away)
		this.show?.frame(dt)
	}
}

export class Company {
	private readonly all = new Map<string, Promise<Stood | undefined>>()
	private readonly stood = new Map<string, { one: Stood; thing: Thing }>()

	constructor(
		private readonly stage: Stage,
		private readonly parts: Parts
	) {
		stage.add({
			frame: (dt) => {
				for (const { one } of this.stood.values()) one.frame(dt)
			},
			dispose: () => {
				for (const { one } of this.stood.values()) one.show?.stop()
			}
		})
	}

	/** A hero at a post, out of sight until `here` is said. `key` is the post's: the same hero may be at two */
	bring(hero: string, key: string, post: Post): Promise<Stood | undefined> {
		const name = `${key} ${hero}`
		const there = this.all.get(name)
		if (there) return there
		const made = this.fetch(hero, name, post).catch((error: unknown) => {
			this.all.delete(name)
			console.error(`${hero} could not be put on the place "${this.stage.place.id}"`, error)
			return undefined
		})
		this.all.set(name, made)
		return made
	}

	/** Whether somebody stands at a post's name already, fetched whole */
	has(hero: string, key: string): boolean {
		return this.stood.has(`${key} ${hero}`)
	}

	/** Takes away those who are not seen and not among `kept` (names as `key hero`) */
	clear(kept: (name: string) => boolean): void {
		for (const [name, { one, thing }] of this.stood) {
			if (one.here || one.alpha > 0 || kept(name)) continue
			one.settles()
			this.stood.delete(name)
			this.all.delete(name)
			this.stage.remove(thing)
		}
	}

	private async fetch(hero: string, name: string, post: Post): Promise<Stood | undefined> {
		const [{ looks }, { Show }, { spellOf }] = await Promise.all([
			import('folk/view'),
			import('../../../menu/places/trophyShow'),
			import('../../../cinematics/kit/looks')
		])
		const look = (looks as Record<string, UnitLook>)[hero]
		const { pose, people } = posed(hero)
		let one: Stood | undefined
		let thing: Thing | undefined
		const prop = await figure(this.stage, this.parts, {
			model: look.model as never,
			at: post.at,
			facing: post.facing,
			owner: COLOURS[people] ?? 0,
			...(post.scale && { scale: post.scale }),
			// what cloth they have in the wind
			blown: ['cape.2', 'cape.3', 'cape.4', 'cloak.2', 'cloak.3', 'tails.f.2', 'tails.l.2', 'tails.r.2', 'skirt.2'].map((bone, index) => ({
				bone,
				about: index % 2 ? ('side' as const) : ('front' as const),
				angle: 0.1 + (index % 3) * 0.04,
				rate: 0.5 + (index % 4) * 0.13
			})),
			every: [6, 11],
			seed: hero.length * 7 + name.length,
			plays: () => one?.plays() ?? { ...pose, blend: 0 },
			poise: [...(pose.chin ? [{ bone: 'head', about: 'side' as const, angle: pose.chin }] : []), ...(pose.poise ?? [])],
			...(post.watches && { watches: post.watches }),
			keep: (made) => (thing = made),
			head: (at) => one && (one.head = { x: at.x, y: at.y, z: at.z })
		})
		if (!prop || !thing) return undefined
		prop.alpha = 0
		one = new Stood(hero, post, prop, look, this.stage, this.parts, {
			Show,
			spellClip: (ability) => [spellOf(ability)?.cast?.clip ?? []].flat().find((clip) => prop.clips.includes(clip))
		})
		one.frame(0)
		this.stood.set(name, { one, thing })
		return one
	}
}

export { ease }
