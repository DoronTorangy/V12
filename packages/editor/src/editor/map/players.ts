import { clamp, MAP_CREEPS, MAP_NEUTRAL, type MapPlayer, MAX_MAP_PLAYERS, maxPlayersOf, playerSlot, type PlayerId, type Vec2 } from '@v12-engine/engine'
import type { AiFlags, AiSettings, MapAi } from '@v12-engine/engine/ai'
import type { MapDocument } from './document'

/**
 * The map's players: who plays, where they start, their races, teams, resources and computer players
 *
 * @beta
 */
export class PlayersArea {
	constructor(
		/** The map document the area works on */
		readonly doc: MapDocument) {}

	// ---- players

	/** The player with that id, or `undefined` when the map has none */
	player(id: PlayerId): MapPlayer | undefined {
		return this.doc.map.players.find((player) => player.id === id)
	}

	/** Sets the player's start location to a point, or takes it away with `undefined` */
	setStart(id: PlayerId, point: Vec2 | undefined): void {
		const player = this.player(id)
		if (!player) return
		this.doc.run(point ? `Set the start of ${player.name}` : `Take the start of ${player.name} away`, () => {
			this.doc.history.touch('players', id, player)
			player.start = point && { x: clamp(point.x, 2, this.doc.map.width - 2), z: clamp(point.z, 2, this.doc.map.depth - 2) }
			this.doc.changed()
		})
	}

	/** Where a player's view starts, by the name of a camera of the map, or over their start with none */
	setPlayerCamera(id: PlayerId, camera: string | undefined): void {
		const player = this.player(id)
		if (!player || player.camera === camera) return
		this.doc.run(camera ? `Start the view of ${player.name} at ${camera}` : `Start the view of ${player.name} at their start`, () => {
			this.doc.history.touch('players', id, player)
			if (camera) player.camera = camera
			else delete player.camera
			this.doc.changed()
		})
	}

	// ---- players the game decides

	/** Players the game allows on its maps (`Rules.maxPlayers`): 8 when it says nothing */
	get maxPlayers(): number {
		return this.doc.registry.module ? maxPlayersOf(this.doc.registry.module) : MAX_MAP_PLAYERS
	}

	/** Adds the next player to the map, up to the game's most; gives it back, or `null` when the map is full */
	addPlayer(): MapPlayer | null {
		const { players } = this.doc.map
		if (this.doc.fixedPlayers || players.length >= this.maxPlayers) return null
		let id = 1
		while (players.some((player) => player.id === id)) id++
		const player = playerSlot(id)
		return this.doc.run('Add a player', () => {
			this.doc.history.touch('players', id, undefined)
			players.push(player)
			players.sort((a, b) => a.id - b.id)
			this.doc.changed()
			return player
		})
	}

	/** Takes a player off the map, and everything of theirs with them */
	removePlayer(id: PlayerId): void {
		const player = this.player(id)
		if (!player || this.doc.fixedPlayers || id === MAP_NEUTRAL || id === MAP_CREEPS || this.doc.map.players.length <= 1) return
		this.doc.run(`Remove ${player.name}`, () => {
			this.doc.history.touch('players', id, player)
			for (const object of this.doc.map.objects) if (object.owner === id) this.doc.history.touch('objects', object.id, object)
			this.doc.map.players = this.doc.map.players.filter((other) => other.id !== id)
			this.doc.map.objects = this.doc.map.objects.filter((object) => object.owner !== id)
			this.doc.changed()
		})
	}

	/**
	 * Moves a player to another seat (master plan OC2): the seats keep their numbers (ids), and a player moved takes all
	 * of theirs along (name, team, colour, start, what they start with, their objects). Not the neutral and creeps, nor
	 * the game's own players. What names a seat by number (a script, the game's data) keeps naming that seat
	 */
	movePlayer(from: number, to: number): void {
		const seats = this.doc.map.players.filter((player) => player.id !== MAP_NEUTRAL && player.id !== MAP_CREEPS).sort((a, b) => a.id - b.id)
		if (this.doc.fixedPlayers || from === to || !seats[from] || to < 0 || to >= seats.length) return
		const order = [...seats]
		order.splice(to, 0, ...order.splice(from, 1))
		// the seat each player now sits in
		const seatOf = new Map(order.map((player, index) => [player.id, seats[index].id]))
		this.doc.run(`Move ${seats[from].name}`, () => {
			for (const player of seats) this.doc.history.touch('players', player.id, player)
			for (const object of this.doc.map.objects)
				if (seatOf.has(object.owner) && seatOf.get(object.owner) !== object.owner) this.doc.history.touch('objects', object.id, object)
			for (const object of this.doc.map.objects) {
				const seat = seatOf.get(object.owner)
				if (seat !== undefined) object.owner = seat
			}
			for (const player of seats) player.id = seatOf.get(player.id)!
			this.doc.map.players.sort((a, b) => a.id - b.id)
			this.doc.changed()
		})
	}

	/** Changes the name, team or colour of a player. Not of the game's own players: who they are is the game's */
	updatePlayer(id: PlayerId, change: Partial<Pick<MapPlayer, 'name' | 'team' | 'color'>>): void {
		const player = this.player(id)
		if (!player || this.doc.fixedPlayers) return
		this.doc.run(`Change ${player.name}`, () => {
			this.doc.history.touch('players', id, player)
			Object.assign(player, change)
			this.doc.changed()
		})
	}

	/**
	 * How a computer player of the map plays (master plan OC4, `MapPlayer.data.ai`, read by `world.computers.seat`): its
	 * difficulty, personality and settings (`AiSettings`). What is given as `undefined` is taken away; one step to undo
	 */
	setPlayerAi(id: PlayerId, change: Partial<MapAi>): void {
		const player = this.player(id)
		if (!player) return
		const ai: Record<string, unknown> = { ...(player.data?.ai as MapAi | undefined) }
		for (const [key, value] of Object.entries(structuredClone(change))) {
			if (value === undefined) delete ai[key]
			else ai[key] = value
		}
		const data: Record<string, unknown> = { ...player.data }
		if (Object.keys(ai).length) data.ai = ai
		else delete data.ai
		this.setPlayerSetup(id, { data })
	}

	/**
	 * A part of a computer player's settings (`MapAiPart`: its flags, its build order, its waves), taken away where empty:
	 * of its settings for every race, or of those for one race it may play (`MapAi.races`). One step to undo
	 */
	setPlayerAiPart(id: PlayerId, part: MapAiPart, value: AiFlags | readonly unknown[] | undefined, race?: string): void {
		const ai = this.player(id)?.data?.ai as MapAi | undefined
		if (race === undefined) {
			this.setPlayerAi(id, { settings: withPart(ai?.settings, part, value) })
			return
		}
		const races: Record<string, AiSettings> = { ...ai?.races }
		const settings = withPart(races[race], part, value)
		if (settings) races[race] = settings
		else delete races[race]
		this.setPlayerAi(id, { races: Object.keys(races).length ? races : undefined })
	}

	/** Moves an item of a computer player's build order or waves to another place among them: one step to undo */
	movePlayerAi(id: PlayerId, list: 'order' | 'waves', from: number, to: number, race?: string): void {
		const items = [...((mapAiPart(this.player(id)?.data?.ai as MapAi | undefined, list, race) as unknown[] | undefined) ?? [])]
		if (from === to || !items[from] || to < 0 || to >= items.length) return
		items.splice(to, 0, ...items.splice(from, 1))
		this.setPlayerAiPart(id, list, items, race)
	}

	/**
	 * Who plays a player, the race they play, what they start with, and the game's own fields of them: also for the players the game
	 * decides, whose names and teams are its own. What is given as `undefined` goes back to the game's
	 */
	setPlayerSetup(id: PlayerId, change: Partial<Pick<MapPlayer, 'controller' | 'race' | 'resources' | 'data'>>): void {
		const player = this.player(id)
		if (!player) return
		this.doc.run(`Set up ${player.name}`, () => {
			this.doc.history.touch('players', id, player)
			for (const [key, value] of Object.entries(structuredClone(change)) as [keyof MapPlayer, unknown][]) {
				const empty = value === undefined || (typeof value === 'object' && value !== null && !Object.keys(value).length)
				if (empty) delete player[key]
				else Object.assign(player, { [key]: value })
			}
			this.doc.changed()
		})
	}
}

/** Where each part of a computer player's settings the editor sets is kept in them: a section, and a field of it */
const MAP_AI_PARTS = { flags: ['flags'], order: ['plans', 'order'], waves: ['waves', 'waves'] } as const

/** A part of a computer player's settings the editor sets: its flags, its build order, its waves */
export type MapAiPart = keyof typeof MAP_AI_PARTS

const empty = (value: unknown) => value === undefined || (typeof value === 'object' && value !== null && !Object.keys(value).length)

/** A part of a computer player's settings as the map keeps it (`MapAiPart`), for every race or for one: nothing where it has none */
export function mapAiPart(ai: MapAi | undefined, part: MapAiPart, race?: string): unknown {
	let at: unknown = race === undefined ? ai?.settings : ai?.races?.[race]
	for (const key of MAP_AI_PARTS[part]) at = (at as Record<string, unknown> | undefined)?.[key]
	return at
}

/** Settings with a part in place, what is left empty taken away */
function withPart(settings: AiSettings | undefined, part: MapAiPart, value: unknown): AiSettings | undefined {
	const [section, key] = MAP_AI_PARTS[part] as readonly string[]
	const next: Record<string, unknown> = { ...settings }
	if (key) {
		const inner: Record<string, unknown> = { ...(next[section] as object | undefined), [key]: value }
		if (empty(value)) delete inner[key]
		next[section] = inner
	} else next[section] = value
	if (empty(next[section])) delete next[section]
	return empty(next) ? undefined : (next as AiSettings)
}
