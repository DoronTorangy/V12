/**
 * Blood where something is hit or dies (`UnitLook.blood`, `GameView.units.blood`, `GameView.units.bloodFor`), on the
 * renderer of our own: which look a hit or a death has (`bloodOf`), and what is played for it (`Bleeding`): a spray
 * away from the blow, a pool or a splatter on the ground. Drawn for a game that says how its units bleed (a look, a
 * type's own or in code): one that says nothing of it has none. None at all while the player has it off (`client.blood`)
 */
import type { EntityView } from '#client/client/GameState'
import { PRESET_FX } from '#client/client/fx/presets'
import type { FxDef, FxPlay } from '#client/client/fx/types'
import type { BloodEvent, BloodLook, DeathEvent, HitEvent, UnitLook } from '#client/client/looks'

/** What the view says of the game's blood (`GameView.units`) */
export interface GameBlood {
	blood?: BloodLook
	bloodFor?: (entity: EntityView, event: BloodEvent) => BloodLook | null | undefined
}

/** Drops of a hit and of a death, where the look says none */
const DROPS = { hit: 14, death: 40 }
/** Pools across, where the look says none: a stain at times where one is hit, a pool where one dies */
const POOL = { hit: 0.45, death: 1.3 }
/** A type's hits bleed at most so often (seconds): a unit under forty bows is not a fountain */
const EVERY = 0.12

/** How a hit or a death bleeds: the game's word on it first, then the type's, then the game's look; nothing for none */
export function bloodOf(entity: EntityView, visual: Pick<UnitLook, 'blood'>, event: BloodEvent, game: GameBlood = {}): BloodLook | undefined {
	const decided = game.bloodFor?.(entity, event)
	if (decided === null) return undefined
	if (decided) return decided
	const own = typeof visual.blood === 'function' ? visual.blood(entity, event) : visual.blood
	if (own === false || own === null) return undefined
	// (magic draws none, but where code decided on that very hit)
	const drawn = typeof visual.blood === 'function' && !!own
	if (!drawn && event.kind === 'hit' && !event.attack && event.damageType !== 'physical') return undefined
	if (typeof own === 'object') return own
	return game.blood ?? (own ? {} : undefined)
}

/** Where what is hit stands, as it is drawn */
export interface BleedingPlace {
	x: number
	y: number
	z: number
}

/** Plays the blood of the hits and deaths it is told of */
export class Bleeding {
	/** When each last bled of a hit */
	private readonly last = new Map<number, number>()

	constructor(
		private readonly play: (effect: string | FxDef, options: FxPlay) => void,
		private readonly game: GameBlood = {},
		private readonly now: () => number = () => performance.now() / 1000
	) {}

	hit(entity: EntityView, visual: UnitLook, place: BleedingPlace, event: HitEvent, source?: { x: number; z: number }): void {
		const now = this.now()
		if (now - (this.last.get(entity.id) ?? -1) < EVERY) return
		const { amount, damageType, attack, source: by } = event
		const look = bloodOf(entity, visual, { kind: 'hit', amount, damageType, attack, source: by }, this.game)
		if (!look) return
		this.last.set(entity.id, now)
		this.bleed('hit', look, visual, place, source)
	}

	death(entity: EntityView, visual: UnitLook, place: BleedingPlace, event: DeathEvent): void {
		this.last.delete(entity.id)
		// (what was cancelled, or came to its time, did not bleed)
		if (event.reason) return
		const look = bloodOf(
			entity,
			visual,
			{ kind: 'death', damageType: event.damageType, attack: event.attack, source: event.killer, from: event.from },
			this.game
		)
		if (look) this.bleed('death', look, visual, place, event.from)
	}

	private bleed(kind: 'hit' | 'death', look: BloodLook, visual: UnitLook, { x, y, z }: BleedingPlace, from?: { x: number; z: number }): void {
		const amount = look.amount ?? DROPS[kind]
		const color = look.color
		// away from the blow, for an effect that goes one way
		const rotation = from ? Math.atan2(x - from.x, z - from.z) : undefined
		if (amount > 0) {
			const params = {
				amount,
				speed: kind === 'death' ? 4.5 : 3.5,
				height: visual.height * 0.55,
				...(color && { color: [...color], tint: color.map((part) => part * 0.6) })
			}
			this.play(look.spray ?? PRESET_FX['blood-spray'], { at: { x, y, z }, params: params as never, rotation })
		}
		const size = look.pool ?? POOL[kind]
		// a flyer's falls to the ground under it
		if (size > 0)
			this.play(PRESET_FX['blood-pool'], {
				at: { x, z },
				params: { size, seconds: look.seconds ?? 30, ...(color && { color: [...color] as never }) }
			})
	}

	dispose(): void {
		this.last.clear()
	}
}
