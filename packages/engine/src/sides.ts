/**
 * Who is on whose side in a world (`world.sides`): teams, what two players were set to be to each other, which teams see
 * what others see, who may command whose units. What every target, every command and every player's fog asks
 */
import { teamChanged } from '#engine/engineEvents'
import { defineComponent } from './components'
import type { Entity, PlayerId } from './entity'
import type { PlayerRelation, World } from './world'

/** Pairs of players set apart from their teams, by `a * RELATION_KEY + b` with a < b */
const RELATION_KEY = 65536
export const relations = defineComponent<{ pairs: Record<number, PlayerRelation> }>({ id: 'core.relations', default: () => ({ pairs: {} }) })
/** Teams that see what others see: by the team that sees, those it shares with */
export const vision = defineComponent<{ teams: Record<number, number[]> }>({ id: 'core.vision', default: () => ({ teams: {} }) })
/** Who may command whose units besides their owner (`shareControl`): by the owner, the players given control. Kept in the world */
export const control = defineComponent<{ players: Record<number, number[]> }>({ id: 'core.control', default: () => ({ players: {} }) })
const NONE: readonly number[] = []

/**
 * Who is on whose side: kept in the world's state, so a save has it
 *
 * @beta
 */
export class Sides {
	constructor(private readonly world: World) {}

	/**
	 * Whether a seat has nobody at it: the map leaves it so (`controller: 'nobody'`) and no computer took it. What it owns
	 * stands on its team's side, and it neither sees a film nor keeps its team in the game
	 */
	unplayed(player: PlayerId): boolean {
		return this.world.map.player(player)?.controller === 'nobody' && !this.world.computers.list().includes(player)
	}

	/** Whether everyone who plays on a team is out: a seat nobody plays does not keep it in */
	teamDefeated(team: number): boolean {
		let out = 0
		let unplayed = 0
		for (const player of this.world.players.values()) {
			if (player.team !== team || player.neutral) continue
			if (player.defeated) out++
			else if (this.unplayed(player.id)) unplayed++
			else return false
		}
		// (a team all of whose seats are left empty has lost nothing)
		return out > 0 || unplayed === 0
	}

	/**
	 * Whether two players fight each other: their teams, or what they were set to be (`setRelation`). What every attack,
	 * cleave, area, zone, aura and missile of a player's asks of whom it may hurt. The creeps' player (`PlayerInit.creeps`,
	 * a team of its own) is everyone's enemy, so a camp is struck by all of it; the neutral player (a shop, a critter, a
	 * mine) is no one's, and is left alone. A player set apart from the creeps (`setRelation(player, creeps, 'neutral')`)
	 * reaches them with none of it
	 */
	enemies(a: PlayerId, b: PlayerId): boolean {
		if (a === b) return false
		const set = this.relationOf(a, b)
		if (set) return set === 'enemy'
		const pa = this.world.player(a)
		const pb = this.world.player(b)
		return !pa.neutral && !pb.neutral && pa.team !== pb.team
	}

	/**
	 * What two players are to each other from now on, whatever their teams: `ally`, `enemy`, or `neutral` (neither).
	 * Null goes back to what their teams say. Creeps that turn friendly to one player; a ceasefire. Kept in the world:
	 * a save has it. Sight stays the teams' (see `shareVision`)
	 */
	setRelation(a: PlayerId, b: PlayerId, relation: PlayerRelation | null): void {
		if (a === b) return
		const key = a < b ? a * RELATION_KEY + b : b * RELATION_KEY + a
		const { pairs } = this.world.state(relations)
		if (relation) pairs[key] = relation
		else delete pairs[key]
	}

	/** What two players were set to be to each other (`setRelation`), if anything */
	relationOf(a: PlayerId, b: PlayerId): PlayerRelation | undefined {
		// read without making the state: a game that sets none pays nothing for it
		const set = this.world.states.values[relations.id] as { pairs: Record<number, PlayerRelation> } | undefined
		if (!set) return undefined
		return set.pairs[a < b ? a * RELATION_KEY + b : b * RELATION_KEY + a]
	}

	/**
	 * Moves a player to another team, one there is or a new one: whom they fight and see with follows. What their units
	 * were doing goes on; what they fought that is now a friend, they stop fighting on their own
	 */
	setTeam(player: PlayerId, team: number): void {
		const moved = this.world.player(player)
		if (moved.team === team) return
		const from = moved.team
		this.world.fog.addTeam(team)
		moved.team = team
		this.world.events.emit(teamChanged, { player, from, to: team })
	}

	/**
	 * Lets one team see what another sees, from now on, or no longer: shared vision without an alliance. Kept in the
	 * world. A team sees what its own units see as ever
	 */
	shareVision(from: number, to: number, shared = true): void {
		const { teams } = this.world.state(vision)
		const list = (teams[from] ??= [])
		const index = list.indexOf(to)
		if (shared && index < 0 && from !== to) list.push(to)
		if (!shared && index >= 0) list.splice(index, 1)
		this.world.fog.addTeam(to)
	}

	/** The teams that see what this one sees, besides itself */
	visionOf(team: number): readonly number[] {
		const set = this.world.states.values[vision.id] as { teams: Record<number, number[]> } | undefined
		return set?.teams[team] ?? NONE
	}

	/**
	 * Lets a player command another's units, from now on, or no longer: shared control, as allies in a melee game give
	 * each other (a map's force with `sharedControl` gives it to every player of the force). Kept in the world. Who may
	 * command what is `mayCommand`, which the rules may widen or narrow (`RuleSettings.mayCommand`)
	 */
	shareControl(owner: PlayerId, withPlayer: PlayerId, shared = true): void {
		const { players } = this.world.state(control)
		const list = (players[owner] ??= [])
		const index = list.indexOf(withPlayer)
		if (shared && index < 0 && owner !== withPlayer) list.push(withPlayer)
		if (!shared && index >= 0) list.splice(index, 1)
	}

	/** The players who may command this one's units, besides the owner (`shareControl`) */
	controlOf(owner: PlayerId): readonly PlayerId[] {
		const set = this.world.states.values[control.id] as { players: Record<number, number[]> } | undefined
		return set?.players[owner] ?? NONE
	}

	/**
	 * Shares what a player has with another, from now on, or no longer: their units' control (`shareControl`) and
	 * what their team sees (`shareVision`, team to team)
	 */
	share(player: PlayerId, withPlayer: PlayerId, what: { control?: boolean; vision?: boolean }): void {
		if (what.control !== undefined) this.shareControl(player, withPlayer, what.control)
		if (what.vision !== undefined) this.shareVision(this.world.player(player).team, this.world.player(withPlayer).team, what.vision)
	}

	/**
	 * Whether a player may command an entity: its owner, whoever the owner shares control with, and whatever else the
	 * rules say (`RuleSettings.mayCommand`). What every command of the player's is checked against
	 */
	mayCommand(player: PlayerId, entity: Entity): boolean {
		return this.world.settings.mayCommand(this.world, player, entity)
	}

	/** Whether two players are on one side: one player, a team, or what they were set to be (`setRelation`) */
	allies(a: PlayerId, b: PlayerId): boolean {
		if (a === b) return true
		const set = this.relationOf(a, b)
		if (set) return set === 'ally'
		const pa = this.world.player(a)
		const pb = this.world.player(b)
		return !pa.neutral && !pb.neutral && pa.team === pb.team
	}
}
