import { chatted as chattedEvent, pinged as pingedEvent } from '#engine/engineEvents'
import { defineComponent } from './components'
import type { PlayerId } from './entity'
import type { Registry } from './registry'
import type { Vec2 } from './math'
import { engineMessage } from './messages'
import type { BeforeTalk } from './hooks'
import type { World } from './world'
import { replicateEvent } from './replication'

/*
 * What players say to each other, besides the game: pings on the map, and (see `chat`) lines of text. Commands like
 * any other, so that they go over a wire and into a replay; limited in how often, as anyone may send them
 */

/**
 * When each player's last ones of each kind went out (`ping:1`, the world's times): the world's, and saved with it, so
 * that a player who used up the limit is still refused in the game loaded from a save, as in the game that went on
 */
export const sent = defineComponent<Record<string, number[]>>({ id: 'core.talkSent', default: () => ({}) })

/**
 * Whether a player may send another of a kind now: and counts it, when they may
 *
 * @beta
 */
export function allowed(world: World, player: PlayerId, kind: string, limit: { most: number; within: number }): boolean {
	const byPlayer = world.state(sent)
	const key = `${kind}:${player}`
	const times = (byPlayer[key] ?? []).filter((time) => world.time - time < limit.within)
	byPlayer[key] = times
	if (times.length >= limit.most) return false
	times.push(world.time)
	return true
}

/**
 * The kinds of ping hero arena games have: a game's are its rules' (`RuleSettings.talk.pings.kinds`), `look` first
 *
 * @beta
 */
export const PING_KINDS = ['look', 'danger', 'assist', 'onMyWay'] as const
/**
 * A kind of ping: one of `RuleSettings.talk.pings.kinds`
 *
 * @beta
 */
export type PingId = string

/**
 * Whether the rules let a player say this (`beforeTalk`): the event as the handlers left it, or nothing when one of
 * them called it off
 */
function heard<T extends Omit<BeforeTalk, 'cancelled' | 'cancel'>>(world: World, talk: T): (T & { cancelled: boolean }) | undefined {
	const event = { ...talk, cancelled: false }
	if (world.hooks.has('beforeTalk')) world.hooks.run('beforeTalk', event)
	return event.cancelled ? undefined : event
}

/**
 * The kinds of ping a game's rules let go (`RuleSettings.talk.pings.kinds`), as they are now: its list, or what it works
 * out from the registry (a file of the game's the editor writes)
 *
 * @beta
 */
export function pingKinds(registry: Registry): readonly string[] {
	const { kinds } = registry.settings.talk.pings
	return typeof kinds === 'function' ? kinds(registry) : kinds
}

/**
 * A player marks a spot of the map (`pinged`) for their allies (`to: 'allies'`, when left out) or for everyone
 * (`'all'`): told to them and to who watches, as sessions do. Of a kind the game's rules have
 * (`RuleSettings.talk.pings.kinds`), as many in a while as they let (`RuleSettings.talk`), and as the `beforeTalk` hook lets it,
 * which may change who hears it
 *
 * @beta
 */
export function ping(
	world: World,
	player: PlayerId,
	point: Vec2,
	kind: string = pingKinds(world.registry)[0] ?? 'look',
	to: string = 'allies',
	by?: string
): void {
	if (!pingKinds(world.registry).includes(kind)) return
	if (!isAudience(to)) return
	if (!allowed(world, player, 'ping', world.settings.talk.pings)) return world.message(player, engineMessage('tooManyPings'))
	const event = heard(world, { player, kind: 'ping', point, pingKind: kind, to })
	if (!event) return
	world.events.emit(pingedEvent, { player, point: { x: point.x, z: point.z }, kind, to: event.to ?? to, ...watcher(to, by) })
}

/** Whether a word is who a line or a ping is for */
const isAudience = (to: string): to is ChatAudience => to === 'allies' || to === 'all' || to === 'observers'

/** How long the name of who watches may be, as their lines say it */
const WATCHER_NAME = 24

/** The name of who watches, as their line or ping says it: only theirs, to who watches */
const watcher = (to: string, by: string | undefined) => (to === 'observers' && by?.trim() ? { by: by.trim().slice(0, WATCHER_NAME) } : {})

/**
 * How long a line may be, unless the game's rules say otherwise (`RuleSettings.talk`)
 *
 * @internal
 */
export const CHAT_LENGTH = 160

/**
 * Who a line of chat or a ping is for: the player's side, everyone in the game, or who watches alone (`observers`:
 * what one who watches says, which no player hears; a host gives every line of theirs this, `SessionHost`)
 *
 * @beta
 */
export type ChatAudience = 'allies' | 'all' | 'observers'

/**
 * A player says a line (`chatted`): to their side, or to everyone, and to who watches either way. Spaces run
 * together, and cut to the game's length (`RuleSettings.talk`); nothing for an empty line, a message for too many in a
 * while; and as the `beforeTalk` hook lets it, which may change the words or who hears them
 *
 * @beta
 */
export function chat(world: World, player: PlayerId, text: string, to: string = 'allies', by?: string): void {
	if (!isAudience(to)) return
	const said = text.replace(/\s+/g, ' ').trim().slice(0, world.settings.talk.lines.length)
	if (!said) return
	if (!allowed(world, player, 'chat', world.settings.talk.lines)) return world.message(player, engineMessage('tooManyLines'))
	const event = heard(world, { player, kind: 'chat', text: said, to })
	if (!event?.text) return
	world.events.emit(chattedEvent, { player, text: event.text, to: event.to ?? to, ...watcher(to, by) })
}

/** Whether a screen hears what was said or pinged: everyone what is to all, who watches everything, a side its own; what who watches says, only who watches */
const hears = (to: ChatAudience, player: PlayerId, view: { observer: boolean; isAlly(player: PlayerId): boolean }) =>
	to === 'observers' ? view.observer : to === 'all' || view.observer || view.isAlly(player)

/** A ping: to everyone where it is to all, else to the pinger's side; one who watches pinged, to who watches */
export const toldPing = replicateEvent(pingedEvent, 'ping', ({ player, point, kind, to, by }, view) =>
	hears(to, player, view) ? { type: 'ping', player, x: point.x, z: point.z, kind, to, ...(by !== undefined && { by }) } : undefined
)

/** A line of chat: to everyone where it is to all, else to the speaker's side; one who watches said it, to who watches */
export const toldChat = replicateEvent(chattedEvent, 'chat', ({ player, text, to, by }, view) =>
	hears(to, player, view) ? { type: 'chat', player, text, to, ...(by !== undefined && { by }) } : undefined
)
