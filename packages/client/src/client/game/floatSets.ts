import type { SessionEvent } from '@v12-engine/engine'
import type { GameState } from '#client/client/GameState'
import type { FloatDef, FloatInput } from './floats'

/*
 * What happens and what floats for it (indicators-plan F3): an event of the session read as a kind of float and what
 * it floats (`floatOfEvent`), and sets of defs by kind (`FloatSet`, `GameView.hud.floats`): nothing floats where a game
 * says nothing; a ready-made set is there to take (`presetFloats`), as ready-made effects are. `client.floats.set`
 * changes one kind while the game plays.
 */

/**
 * The kinds of float the client reads events as: damage dealt to what is not the player's (`damage`) and to what is
 * (`damageTaken`), a critical strike (`crit`, in place of either), healing, a miss, experience, mana spent or given, a
 * bounty, a level reached, a buff put on, a deny, a game's pool (`resource`, or `resource.<kind>` first), a sleeping
 * creep's snore; and a game event's id, for the game's own
 *
 * @beta
 */
export type FloatKind =
	'damage' | 'damageTaken' | 'crit' | 'heal' | 'miss' | 'xp' | 'mana' | 'bounty' | 'levelUp' | 'buff' | 'deny' | 'resource' | 'sleep' | (string & {})

/**
 * What a kind floats: a def, or a function of what is floated that decides for each (a def, or null for none: a
 * number for the player's own hero alone, another colour for a big hit)
 *
 * @beta
 */
export type FloatRule = FloatDef | ((input: FloatInput) => FloatDef | null | undefined)

/**
 * What each kind floats, by kind (`GameView.hud.floats`): a def or a function of what is floated; null, or a kind left
 * out, puts up nothing for it
 *
 * @beta
 */
export type FloatSet = { readonly [kind in FloatKind]?: FloatRule | null }

/**
 * What a kind is first looked up as, and what it falls back to: `resource.rage` before `resource`, `crit` before
 * `damage`
 *
 * @beta
 */
export interface FloatOfEvent {
	/** The kinds it is looked up as, the first with a def floating it */
	kinds: readonly string[]
	/** What it floats: the entity, the amount, who did it, or where */
	input: FloatInput & { x?: number; z?: number }
}

/**
 * An event of the session as a float: the kinds it is looked up as, in order, and what it floats (the entity, the
 * amount, who did it, where). Nothing for an event no float is for. `removed`: what went with the snapshot (a dead
 * unit, for a deny)
 *
 * @beta
 */
export function floatOfEvent(
	event: SessionEvent,
	state: GameState,
	removed: readonly { id: number; pos: { x: number; z: number } }[] = []
): FloatOfEvent | undefined {
	switch (event.type) {
		case 'damage': {
			const entity = state.get(event.id)
			if (!entity) return undefined
			const taken = state.isMine(entity)
			const kind = taken ? 'damageTaken' : 'damage'
			const kinds = event.crit ? (taken ? KINDS.critTaken : KINDS.crit) : taken ? KINDS.damageTaken : KINDS.damage
			return { kinds, input: { kind: event.crit ? 'crit' : kind, entity, amount: event.amount, source: event.source, state, event } }
		}
		case 'heal': {
			const entity = state.get(event.id)
			return entity && { kinds: KINDS.heal, input: { kind: 'heal', entity, amount: event.amount, source: event.source, state, event } }
		}
		case 'miss':
			return { kinds: KINDS.miss, input: { kind: 'miss', x: event.x, z: event.z, state, event } }
		case 'bounty':
			return { kinds: KINDS.bounty, input: { kind: 'bounty', x: event.x, z: event.z, amount: event.amount, state, event } }
		case 'xp': {
			const entity = state.get(event.id)
			return entity && { kinds: KINDS.xp, input: { kind: 'xp', entity, amount: event.amount, state, event, params: { level: event.level } } }
		}
		case 'mana': {
			const entity = state.get(event.id)
			return entity && { kinds: KINDS.mana, input: { kind: 'mana', entity, amount: event.amount, state, event, params: { ability: event.ability } } }
		}
		case 'levelUp': {
			const entity = state.get(event.id)
			return entity && { kinds: KINDS.levelUp, input: { kind: 'levelUp', entity, amount: event.level, state, event } }
		}
		case 'buff': {
			const entity = event.on && !event.renewed ? state.get(event.id) : undefined
			return (
				entity && {
					kinds: KINDS.buff,
					input: { kind: 'buff', entity, source: event.source, state, event, params: { buff: event.buff, name: buffName(state, event.buff) } }
				}
			)
		}
		case 'resource': {
			const entity = state.get(event.id)
			return (
				entity && {
					kinds: [`resource.${event.kind}`, 'resource'],
					input: { kind: 'resource', entity, amount: event.amount, state, event, params: { resource: event.kind, reason: event.reason } }
				}
			)
		}
		case 'death': {
			if (event.how !== 'denied') return undefined
			// a deny, as in a MOBA: a mark over the one its own side killed (`lastHitsPack`)
			const dead = state.get(event.id) ?? removed.find((entity) => entity.id === event.id)
			return dead && { kinds: KINDS.deny, input: { kind: 'deny', x: dead.pos.x, z: dead.pos.z, state, event } }
		}
		case 'game': {
			const payload = (event.payload ?? {}) as { id?: unknown; entity?: unknown; x?: unknown; z?: unknown; amount?: unknown }
			const id = typeof payload.id === 'number' ? payload.id : typeof payload.entity === 'number' ? payload.entity : undefined
			const entity = id === undefined ? undefined : state.get(id)
			const x = typeof payload.x === 'number' ? payload.x : undefined
			const z = typeof payload.z === 'number' ? payload.z : undefined
			if (!entity && (x === undefined || z === undefined)) return undefined
			const amount = typeof payload.amount === 'number' ? payload.amount : undefined
			return {
				kinds: [event.event],
				input: { kind: event.event, entity, x, z, amount, state, event, params: event.payload as Record<string, unknown> }
			}
		}
		default:
			return undefined
	}
}

/** The kinds an event is looked up as, made once (an event floated is a list less to make) */
const KINDS = {
	damage: ['damage'],
	damageTaken: ['damageTaken'],
	crit: ['crit', 'damage'],
	critTaken: ['crit', 'damageTaken'],
	heal: ['heal'],
	miss: ['miss'],
	bounty: ['bounty'],
	xp: ['xp'],
	mana: ['mana'],
	levelUp: ['levelUp'],
	buff: ['buff'],
	deny: ['deny']
} as const satisfies Record<string, readonly string[]>

/** A buff's name as the game calls it, or its id */
function buffName(state: GameState, id: string): string {
	try {
		return state.registry.buff(id).name || id
	} catch {
		return id
	}
}

/**
 * Ready-made floats for every kind (`presetFloats`): damage dealt in white, merged into one number that counts up and
 * pops on each hit, bigger for bigger hits; damage taken in red, drifting aside; critical strikes in orange with a pop
 * and a shake; healing in green, merged; misses in grey; experience in purple; mana in blue at the chest; a bounty's
 * gold; a level reached bouncing in gold on a dark box; a buff's name; a deny's mark; a game's pool with its name; a
 * snore. Data all of it (words with `{amount}` filled in, a size by the amount as numbers): what the editor's Words
 * panel takes into a game's `floats.json` as it is
 *
 * @beta
 */
export const PRESET_FLOATS = {
	damage: {
		merge: { window: 0.8, countUp: 0.25, pulse: { pop: { from: 1.35, seconds: 0.15, ease: 'outQuad' } } },
		motion: [{ rise: 1.2, ease: 'outQuad' }, { scaleBy: { small: 10, big: 400, most: 1.6 } }, { pop: { from: 1.6, seconds: 0.15, ease: 'outBack' } }],
		seconds: 1.1,
		spread: 8,
		most: 80,
		within: 60
	},
	damageTaken: {
		text: '-{amount}',
		style: { color: '#ff5a5a' },
		merge: { window: 0.8, countUp: 0.25, pulse: { pop: { from: 1.3, seconds: 0.15 } } },
		motion: [{ drift: { x: -26, up: 1 }, ease: 'outQuad' }],
		seconds: 1.1,
		most: 60,
		within: 60
	},
	crit: {
		text: '{amount}!',
		style: { color: '#ff7a2a', size: 22 },
		motion: [{ rise: 1.4, ease: 'outQuad' }, { pop: { from: 2.2, seconds: 0.25, ease: 'outBack' } }, { shake: { amount: 3, seconds: 0.2 } }],
		seconds: 1.5,
		most: 30,
		within: 60
	},
	heal: {
		text: '+{amount}',
		style: { color: '#5cff7a' },
		merge: { key: 'entity+kind', window: 1, countUp: 0.3 },
		motion: [{ rise: 1, ease: 'outQuad' }],
		seconds: 1.2,
		within: 60
	},
	miss: { text: 'miss', style: { color: '#d8d8d8', size: 15 }, motion: [{ rise: 0.8 }], seconds: 0.9, within: 60 },
	xp: {
		text: '+{amount} xp',
		style: { color: '#c08cff', size: 15 },
		merge: { key: 'entity+kind', window: 1.5, countUp: 0.4 },
		motion: [{ rise: 0.9, ease: 'outQuad' }],
		// over a hero's plate, not on it
		offset: { y: -34 },
		seconds: 1.6
	},
	mana: {
		text: '{+amount}',
		style: { color: '#5aa8ff', size: 15 },
		at: 'chest',
		motion: [{ drift: { x: 22, up: 0.8 }, ease: 'outQuad' }],
		seconds: 1.2
	},
	bounty: {
		text: '+{amount}',
		style: { color: '#ffd23c' },
		motion: [{ rise: 1.5, ease: 'outQuad' }, { pop: { from: 1.5, seconds: 0.2, ease: 'outBack' } }],
		seconds: 1.4
	},
	levelUp: {
		text: 'Level {amount}',
		style: { color: '#ffd23c', size: 22, background: { color: 'rgba(20, 14, 4, 0.7)', padding: 4, radius: 6 } },
		motion: [{ bounce: { height: 0.6, times: 3, seconds: 1.2 } }, { pop: { from: 0.3, seconds: 0.3, ease: 'outBack' } }],
		offset: { y: -40 },
		seconds: 2.4
	},
	buff: {
		text: '{name}',
		style: { color: '#e6e6ff', size: 14 },
		motion: [{ rise: 0.7, ease: 'outQuad' }],
		offset: { y: -8 },
		seconds: 1.2,
		// a fight's auras put buffs on everyone: a few at a time
		most: 12,
		within: 60
	},
	deny: { text: '!', style: { color: '#e8e8e8', size: 27 }, motion: [{ pop: { from: 2, seconds: 0.2, ease: 'outBack' } }] },
	resource: {
		text: '{+amount} {resource}',
		style: { color: '#ffb35a', size: 15 },
		motion: [{ rise: 0.9 }],
		seconds: 1.2
	},
	sleep: { text: 'z', style: { color: '#b8c8ff' } }
} as const satisfies Record<string, FloatDef>

/**
 * A kind of the ready-made set
 *
 * @beta
 */
export type PresetFloatKind = keyof typeof PRESET_FLOATS

/**
 * The ready-made floats (`PRESET_FLOATS`) a game takes for `GameView.hud.floats`: all of them, or the kinds named, each
 * with fields of the game's over it (`presetFloats(['damage', 'heal'], { damage: { style: { color: '#ffe' } } })`)
 *
 * @public
 */
export function presetFloats(
	kinds?: readonly PresetFloatKind[],
	over: { [kind in PresetFloatKind]?: Partial<FloatDef> } = {}
): { [kind in PresetFloatKind]?: FloatDef } {
	const set: Record<string, FloatDef> = {}
	for (const kind of kinds ?? (Object.keys(PRESET_FLOATS) as PresetFloatKind[])) {
		const def: FloatDef = PRESET_FLOATS[kind]
		const own = over[kind]
		set[kind] = own ? { ...def, ...own, style: { ...def.style, ...own.style } } : def
	}
	return set
}
