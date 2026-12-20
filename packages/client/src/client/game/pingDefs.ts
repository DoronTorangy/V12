import type { ChatAudience } from '@v12-engine/engine'
import type { PlayerId } from '@v12-engine/engine'
import type { FxDef } from '#client/client/fx/types'
import type { LiteRenderKit as RenderKit } from '#client/lite/kit/kit'

/*
 * The pings a player sends (indicators-plan P1): each kind a def of what it says, how it looks and sounds, who hears
 * it and where it is on the wheel (`PingDef`), the game's in `GameView.pings.kinds`. The engine only lets kinds its
 * rules name go (`RuleSettings.talk.pings.kinds`): a game keeps both in one place with `pingKindsOf`. A ready-made set is there
 * to take (`presetPings`), as ready-made effects and floats are; nothing is drawn for a kind with no def.
 */

/**
 * A kind of ping a player can send (`GameView.pings.kinds`): what it says, how it looks and sounds, who hears it,
 * where it is on the wheel
 *
 * @beta
 */
export interface PingDef {
	/** The kind's id, as the engine's rules name it (`RuleSettings.talk.pings.kinds`) */
	id: string
	/** What the wheel shows and the chat line says: "Enemy missing" */
	label: string
	/** A short word or mark over the spot and on the minimap: "?" */
	short?: string
	/** A picture of the kind: an address (a file of the game's). `glyph` is drawn where there is none */
	icon?: string
	/** A mark drawn in a circle of the kind's colour where there is no picture: "!", "?", "➜" */
	glyph?: string
	/** CSS colour: of the mark, the ring, the minimap and the wheel's item. The pinger's own colour when left out */
	color?: string
	/** What the chat says of it ("<name>: Enemy missing!"): the label when left out; false for no line */
	says?: string | false
	/** A sound of the game's (`GameView.sounds`) played at the spot: the game's `ping` sound when left out */
	sound?: string
	/** An effect played at the spot (a def, or a name of `GameView.fx.defs`): two rings of the colour when left out */
	fx?: string | FxDef
	/** Seconds the mark stays over the spot: 5 when left out */
	seconds?: number
	/** Who hears it: the player's side (default), or everyone in the game */
	audience?: 'allies' | 'all'
	/** On the wheel: at which slot (0 is up, then clockwise; the defs' order when left out), or not on it */
	wheel?: { slot?: number; hidden?: boolean }
	/** Seconds before this player may send this kind again, over the rules' limit for all pings: none when left out */
	cooldown?: number
	/** Whether a click on its chat line looks there: yes when left out */
	focus?: boolean
	/**
	 * How its mark over the spot is drawn: in the scene over everything, facing the camera (default), on the overlay
	 * canvas as a word in a dark round box, or by the game's own (`PingDraw`)
	 */
	render?: 'scene' | 'overlay' | PingDraw
}

/**
 * A ping as it is shown (`client.pings.onPing`, `PingDraw`): its def, who sent it, their name and the colour it is
 * drawn in, where, and who it was for
 *
 * @beta
 */
export interface ShownPing {
	/** The kind's def, as it was when the ping was shown */
	def: PingDef
	/** Who sent it */
	player: PlayerId
	/** The sender's name, as the chat line says it */
	name: string
	/** The CSS colour it is drawn in: the def's, else the sender's */
	color: string
	/** The spot pinged, in world units */
	x: number
	/** The spot pinged, in world units */
	z: number
	/** Who it was sent to: the sender's allies, everyone, or who watches alone */
	to: ChatAudience
}

/**
 * A ping's mark drawn by the game (`PingDef.render`): made as the ping comes, moved on every frame until `update` says
 * it is done (false), then disposed
 *
 * @beta
 */
export type PingDraw = (ping: ShownPing, kit: RenderKit) => { update(dt: number): boolean | void; dispose(): void }

/**
 * Ready-made pings (`presetPings`), as hero arena games have them: a plain look at a spot, danger, help wanted, on my
 * way, hold here, push, an enemy missing, fall back, and a question
 *
 * @beta
 */
export const PRESET_PINGS = {
	look: { id: 'look', label: 'Look', glyph: '◉', says: false },
	danger: { id: 'danger', label: 'Danger', glyph: '!', color: '#ff4b3a', says: 'Careful!' },
	assist: { id: 'assist', label: 'Need help', glyph: '✚', color: '#ffd23c', says: 'Help me!' },
	onMyWay: { id: 'onMyWay', label: 'On my way', glyph: '➜', color: '#4bd0ff', says: 'On my way' },
	hold: { id: 'hold', label: 'Hold', glyph: '■', color: '#c8a2ff', says: 'Hold here' },
	push: { id: 'push', label: 'Push', glyph: '⚔', color: '#ff8a3a', says: 'Push!' },
	missing: { id: 'missing', label: 'Enemy missing', short: '?', glyph: '?', color: '#ffe066', says: 'Enemy missing!' },
	retreat: { id: 'retreat', label: 'Fall back', glyph: '↩', color: '#7ad1ff', says: 'Fall back!' },
	question: { id: 'question', label: 'What?', glyph: '¿', color: '#e6e6e6', says: '?' }
} as const satisfies Record<string, PingDef>

/**
 * A kind of the ready-made pings
 *
 * @beta
 */
export type PresetPingKind = keyof typeof PRESET_PINGS

/**
 * The ready-made pings (`PRESET_PINGS`) a game takes for `GameView.pings.kinds`: all of them in their order, or the
 * kinds named in the order named, each with fields of the game's over it
 *
 * @public
 */
export function presetPings(kinds?: readonly PresetPingKind[], over: { [kind in PresetPingKind]?: Partial<PingDef> } = {}): PingDef[] {
	return (kinds ?? (Object.keys(PRESET_PINGS) as PresetPingKind[])).map((kind) => ({ ...PRESET_PINGS[kind], ...over[kind] }))
}

/**
 * The kinds of the defs, for the engine's rules (`RuleSettings.talk.pings.kinds: pingKindsOf(PINGS)`): what the client sends is
 * what the rules let go
 *
 * @beta
 */
export const pingKindsOf = (defs: readonly PingDef[]): string[] => defs.map((def) => def.id)

/**
 * The defs on the wheel, each at its slot: by `wheel.slot` where it says one, the rest in the free slots in their
 * order; none hidden from it. `slots` is how many the ring has (8): more defs than that make it as many
 *
 * @beta
 */
export function wheelOf(defs: readonly PingDef[], slots = 8): { def: PingDef; slot: number }[] {
	const shown = defs.filter((def) => !def.wheel?.hidden)
	const size = Math.max(slots, shown.length)
	const taken = new Set<number>()
	const placed: { def: PingDef; slot: number }[] = []
	for (const def of shown) {
		const slot = def.wheel?.slot
		if (slot === undefined || slot < 0 || slot >= size || taken.has(slot)) continue
		taken.add(slot)
		placed.push({ def, slot })
	}
	let next = 0
	for (const def of shown) {
		if (placed.some((item) => item.def === def)) continue
		while (taken.has(next)) next++
		taken.add(next)
		placed.push({ def, slot: next })
	}
	return placed.sort((a, b) => a.slot - b.slot)
}
