import { type AimShape, abilityReach, aimKind, aimOf, at, type EffectOf, groundAttack, targetingOf, type Vec2 } from '@v12-engine/engine'
import { abilityNow } from '#client/client/facts'
import type { Indicator } from '#client/client/AimIndicator'
import { inputDevice } from '#client/client/pad/device'
import type { Hands } from './hands'

/** A command waiting for a click on the map: the client's, or a button of the game's (`game:<id>`) */
export type TargetCommand = 'move' | 'attack' | 'attackGround' | 'patrol' | 'follow' | 'repair' | 'harvest' | 'rally' | `game:${string}`

/** What the next click on the map is for */
export type Mode =
	| { kind: 'normal' }
	| { kind: 'target'; command: TargetCommand }
	/** An ability waiting to be aimed: for one aimed along two points (`vector`), the first once it is given (`start`) */
	| { kind: 'ability'; ability: string; item?: number; start?: Vec2 }
	/** An item waiting for where to put it, or whom to give it to */
	| { kind: 'drop'; item: number }
	| { kind: 'place'; unitType: string }

export type PingMode = 'move' | 'attack' | 'gather' | 'rally' | 'ability'

/** Where quick cast is remembered between games */
const QUICK_CAST_KEY = 'quick-cast'

/** An ability that reaches farther than this reaches everywhere, for all the player can tell */
const EVERYWHERE = 100

/**
 * What a click or a key is about to do: nothing in particular, a command or an ability waiting for its target,
 * an item waiting for where to go, a building waiting for its place. And which menu of the card is open
 */
export class InputModes {
	mode: Mode = { kind: 'normal' }
	/** The menu of the card that is open: `root`, `build`, `skills`, or one of the game's own (see `GameButton.opens`) */
	menu: string = 'root'
	/** The ability whose button the pointer is over, to show what it covers before it is picked (`hover`) */
	get hovered(): string | undefined {
		return this.hands.ui.hovered()
	}

	hover(id: string | undefined): void {
		this.hands.ui.setHovered(id)
	}
	/**
	 * Quick cast: a key casts at the pointer at once, without a click to say where. Remembered for the next game.
	 * Buttons pressed with the mouse still ask, the pointer being on the button
	 */
	quickCast: boolean

	constructor(private readonly hands: Hands) {
		this.quickCast = !!hands.storage.read(QUICK_CAST_KEY)
	}

	/** Back to nothing in particular, and the card's first page */
	reset(): void {
		this.mode = { kind: 'normal' }
		this.menu = 'root'
	}

	/** Backs out of whatever is in progress. Returns false when there was nothing to cancel. */
	cancel(): boolean {
		if (this.mode.kind !== 'normal') {
			this.mode = { kind: 'normal' }
			return true
		}
		if (this.hands.shop.isOpen) {
			this.hands.shop.close()
			return true
		}
		if (this.menu !== 'root') {
			this.menu = 'root'
			return true
		}
		return false
	}

	setQuickCast(on: boolean): void {
		this.quickCast = on
		this.hands.ui.setQuickCast(on)
		this.hands.storage.keep(QUICK_CAST_KEY, on ? '1' : '')
	}

	/** With quick cast, what a key just started to aim goes off where the pointer is */
	quick(queue: boolean): void {
		if (!this.quickCast || this.mode.kind !== 'ability') return
		const at = this.hands.cursor?.()
		const point = at?.point ?? at?.target?.pos
		if (point) this.hands.commands.confirmAbility(point, at!.target, queue)
		// the first of two points given: the second is the next click
		if (point && this.mode.kind === 'ability' && this.mode.start) return
		// nothing there to cast it on: it is not left waiting for a click
		this.reset()
	}

	/** A command was given: holding shift keeps it armed, to place several buildings or waypoints in a row */
	finish(queue: boolean): void {
		if (!queue) this.reset()
	}

	/** The ground the next click is going to cover: a circle under the pointer, or a line from whoever casts */
	aim(): (AimShape & { from: Vec2 }) | undefined {
		const { mode } = this
		const { selector: selection, session } = this.hands
		if (mode.kind === 'target' && mode.command === 'attackGround') {
			const artillery = selection.artillery()
			// what its attack that is aimed at the ground hits around
			const radius = artillery.reduce((max, entity) => Math.max(max, entity.def.attacks![groundAttack(entity.def)].splash ?? 0), 0)
			return radius ? { shape: 'circle', radius, from: artillery[0].pos } : undefined
		}
		if (mode.kind !== 'ability') return undefined
		const caster = selection.casters(mode.ability)[0] ?? selection.primary()
		if (!caster) return undefined
		// aimed as its recast is, with its window open (AB8)
		const def = abilityNow(session.registry, caster, mode.ability)
		const kind = aimKind(session.registry, def)
		if (kind !== 'point' && kind !== 'direction') return undefined
		const level = caster.own?.abilities?.find((ability) => ability.id === def.id)?.level || 1
		const shape = aimOf(def, level)
		return shape && { ...shape, from: caster.pos }
	}

	/** The ability `indicator` is of: the one being aimed, or the one the pointer is over in the panel */
	indicated(): string | undefined {
		const { mode } = this
		// what a selected unit aims as it goes (a hold, a channel aimed: AB15) shows while nothing else is picked
		return mode.kind === 'ability' ? mode.ability : mode.kind === 'normal' ? (this.hands.aiming()?.ability ?? this.hovered) : undefined
	}

	/**
	 * What to draw on the ground for the ability that is being aimed, or the one the pointer is over in the panel:
	 * how far it reaches from the caster, and the ground it covers
	 */
	indicator(): Indicator | undefined {
		const { mode } = this
		const { selector: selection, session } = this.hands
		const aiming = mode.kind === 'normal' ? this.hands.aiming() : undefined
		const id = this.indicated()
		if (!id || !session.registry.abilities.has(id)) return undefined
		const caster = aiming?.entity ?? selection.casters(id)[0] ?? selection.primary()
		if (!caster) return undefined
		const def = abilityNow(session.registry, caster, id)
		if (def.target === 'passive') return undefined
		const level = caster.own?.abilities?.find((ability) => ability.id === def.id)?.level || 1
		const from = caster.pos
		const area = aimOf(def, level)
		// held to charge: as far as it reaches held so long
		const hold = def.hold
		const reach =
			hold?.range && aiming?.held !== undefined
				? hold.range.from + (hold.range.to - hold.range.from) * Math.min(aiming.held / Math.max(hold.max, 1e-6), 1)
				: abilityReach(def, level, caster.stats.attackRange)
		// what reaches across the map has no edge worth drawing
		const range = reach > 0 && reach < EVERYWHERE ? reach : undefined
		// a game's own way of aiming draws what it says, for where the pointer is
		const own = targetingOf(session.registry, def)?.indicator
		const start = mode.kind === 'ability' ? mode.start : undefined
		if (own) return { from, range, at: 'pointer', pieces: (pointer) => own({ ability: def, level, from, pointer: pointer ?? undefined, start }) }
		// held to charge: how far it reaches now, and what it covers the way of the pointer
		if (hold?.range && aiming?.held !== undefined)
			return { from, range, area, at: aimKind(session.registry, def) === 'point' ? 'pointer' : 'towards', clamp: true }
		switch (aimKind(session.registry, def)) {
			case 'vector':
				// where it starts, in reach; then the way it goes from there
				return start ? { from: start, area: area ?? { shape: 'line', length: 1, width: 0.3 }, at: 'towards' } : { from, range, at: 'pointer' }
			case 'none':
				// around the caster: a circle or a ring (AB10); what faces a way has none to face yet
				return area?.shape === 'circle' || area?.shape === 'ring' ? { from, area, at: 'caster' } : undefined
			case 'unit':
				return { from, range, at: 'pointer' }
			case 'point':
				return { from, range, area, at: 'pointer' }
			default: {
				// a leap or a blink: no farther than it goes, and what it covers where it comes down
				const jump = def.effects.find(
					(effect): effect is EffectOf<'dash'> | EffectOf<'blink'> =>
						(effect.type === 'dash' || effect.type === 'blink') && effect.distance !== undefined
				)
				if (jump) return { from, range: at(jump.distance, level), area: area?.shape === 'circle' ? area : undefined, at: 'pointer', clamp: true }
				return { from, area, at: 'towards' }
			}
		}
	}

	/** What the line at the bottom of the screen says about the mode */
	hint(): string | undefined {
		const { mode } = this
		const { registry } = this.hands.session
		if (this.hands.hintOverride) return this.hands.hintOverride
		switch (mode.kind) {
			case 'target': {
				const game = this.hands.commandCard.gameButton(mode.command)
				if (game) return game.target?.hint ?? game.label
				// in the game's words, where it has some (`moveHint`, `gatherHint`...)
				return this.hands.wordsOf({ key: mode.command === 'harvest' ? 'gatherHint' : `${mode.command}Hint` })
			}
			case 'drop':
				return this.hands.wordsOf({ key: 'dropHint' })
			case 'ability':
				return registry.abilities.has(mode.ability)
					? this.hands.wordsOf({ key: inputDevice() === 'gamepad' ? 'abilityHintPad' : 'abilityHint', params: { ability: mode.ability } })
					: undefined
			case 'place':
				return this.hands.wordsOf({ key: 'placeHint', params: { unit: mode.unitType } })
			default:
				return undefined
		}
	}
}
