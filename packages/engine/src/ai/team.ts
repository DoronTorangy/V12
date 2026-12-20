import type { PlayerId } from '#engine/entity'
import { DEFEND, Defence } from './defence'
import type { AiArea } from './area'
import type { AiReport } from './report'
import { distSq, type Vec2 } from '#engine/math'
import type { EntityState } from '#engine/session/protocol'
import { type Brain } from './brain'
import { type AiModule, type AiModuleDef, defineModule } from './module'
import { consider, curve, defineGoal, type GoalDef } from './goals'
import type { UnitSet } from './view'
import { pair, point, where } from './geometry'

/*
 * Team play (AI plan, C5): computers that play on one side as one side. Before this, a computer ally neither helped
 * nor answered: a person's ping went unheard, an ally's hall burned in plain sight, two computers of a team sent their
 * waves a minute apart and lost them one after the other. This is the word between them, and with the people on
 * their side:
 *
 * - **The team's board** (`TeamBoard`): one per team, shared by the team's computers, kept in the world as a state
 *   of its own (`core.ai.teams`) so that a save keeps it. It is never replicated: no player, human or computer, gets
 *   it in a snapshot, and only the debug panel's AI tab shows it (through the report). Pooling what the computers of a
 *   team know is fair by construction: sight is per team already, so the board holds nothing a human ally could not
 *   see. Each computer writes to it through its brain (`ai.team`) as it thinks, in the seats' order, which is the same
 *   every game.
 * - **Requests** (`request`): `help` at a place, with the strength seen there, for so long. A computer posts one when a
 *   raid on it is more than it can meet at home; it hears a person's ping as one (`danger` and `assist` at a place: help
 *   there; `look` and `onMyWay` noted); and damage it sees done to an ally's units or buildings is one, sized by the
 *   enemies seen there. The `help` goal (`defendUsers`, the classic Defend Users) weighs a request against what it can
 *   send (`helpOdds`): it sends a squad of its idle fighters, as many as make the odds, and never its last defence.
 * - **Attacking together** (`together`): the first computer of the team whose wave is ready proposes a target and a
 *   time a little ahead (`gatherFor`); the others join by their next think if their wave is ready, or decline; at the
 *   time every computer that joined sends its wave to the target. Who proposes first follows the seats' think offsets,
 *   the same every game: the lowest seat often leads, which is fine.
 * - **What they know of the enemy, pooled** (`enemyBases`): each computer puts the bases it remembers on the board;
 *   any computer of the team reads them all.
 * - **Saying things** (`say`, off by default): a line of chat to its side as it sends a wave, comes to help, falls
 *   back. The lines are the game's (`lines`): the kit never puts words in a game.
 */

/**
 * Something one computer of a team asks of the others, on the team's board: help at a place
 *
 * @beta
 */
export interface TeamRequest {
	/** Its number on the board */
	id: number
	/** What is asked: help, an attack, a defence or a rally */
	kind: 'help' | 'attack' | 'defend' | 'rally'
	/** Who asks: a computer of the team, or a person whose ping or plight it is */
	from: PlayerId
	/** Where the help is asked, in cells */
	at: Vec2
	/** The enemy strength seen there as it was asked (0 for none seen: a ping on a place) */
	strength: number
	/** The tick it is asked until */
	until: number
	/** What it came of: a raid on a computer, a person's ping, damage seen done to an ally, a word of the game's */
	by: 'raid' | 'ping' | 'damage' | 'word'
	/** The computers that answered it */
	answered: PlayerId[]
}

/**
 * An attack the computers of a team agree on (`together`): where, when, who proposed it, who joined and who did not
 *
 * @beta
 */
export interface AttackPlan {
	/** Where the attack goes, in cells */
	target: Vec2
	/** The tick the waves go at */
	at: number
	/** The player who proposed the attack */
	by: PlayerId
	/** The computers that joined the attack */
	joined: PlayerId[]
	/** The computers that declined it */
	declined: PlayerId[]
	/** The tick it was proposed at */
	since: number
}

/**
 * A team's board as the world keeps it (`core.ai.teams`, by team): plain data, kept in a save, never replicated
 *
 * @beta
 */
export interface TeamBoard {
	/** The version of the board's format: 1 so far */
	v: 1
	/** The requests on the board */
	requests: TeamRequest[]
	/** The attack the computers agreed on; nothing when there is none */
	plan?: AttackPlan
	/** What each computer of the team remembers of the enemy's bases, and when it last thought */
	known: Record<string, { tick: number; bases: { owner: PlayerId; at: Vec2; last: number }[] }>
	/** The next request's number */
	next: number
}

/**
 * How a brain plays with its team (`BrainDef.team`, the seat's `AiOptions.team` over it, the `team()` module's own
 * under both). Data
 *
 * @beta
 */
export interface TeamOptions {
	/** Whether it helps its allies, people and computers, where asked (the classic Defend Users): yes when left out */
	defendUsers?: boolean
	/**
	 * Whether it does what an ally's ping asks besides help (`RuleSettings.talk.pings.meanings`): a squad sent to fight at
	 * an `attack` (a push), one to hold a place at a `defend` (a hold), its squads out brought home at a `rally` (a
	 * retreat). Yes when left out
	 */
	answerPings?: boolean
	/** The odds of the fight (`Strength.odds`) what it sends to help is to have: one in two when left out */
	helpOdds?: number
	/** Whether it asks its team for help with a raid more than it can meet: yes when left out */
	askForHelp?: boolean
	/** Whether its waves wait for the team's plan and go together: no when left out */
	together?: boolean
	/** Seconds ahead of the proposal the waves of a plan go: 20 when left out */
	gatherFor?: number
	/** Seconds a request stands: 30 when left out */
	requestFor?: number
	/** Whether it says a line to its side as it sends a wave, comes to help, falls back: no when left out */
	say?: boolean
	/** Its lines, the game's words: `{ attacking, helping, retreating }`. Nothing is said for a line not given */
	lines?: Partial<Record<'attacking' | 'helping' | 'retreating', string>>
}

/**
 * What a brain remembers of its team play between thinks (`BrainMemory.team`): up to when it heard, when it last said
 * each line
 *
 * @beta
 */
export interface TeamPlayMemory {
	/** The version of the memory's format: 1 so far */
	v: 1
	/** Up to which board request, by number, it heard */
	heard: number
	/** When it last said each line, by line */
	said: Record<string, number>
}

/**
 * Team play as the report shows it (`AiReport.team`): the team, its computers, the requests on its board, the plan of
 * an attack together, how many enemy bases the team knows
 *
 * @beta
 */
export interface TeamReport {
	/** The team's number */
	team: number
	/** The computer players of the team */
	computers: PlayerId[]
	/** The requests on the board, each with its number, kind, who asked, where, strength, source, who answered and how long is left */
	requests: {
		id: number
		kind: TeamRequest['kind']
		from: PlayerId
		at: [number, number]
		strength: number
		by: TeamRequest['by']
		answered: PlayerId[]
		left: number
	}[]
	/** The attack together, with its target, how many seconds off it is, who proposed it, who joined and who declined */
	plan?: { target: [number, number]; in: number; by: PlayerId; joined: PlayerId[]; declined: PlayerId[] }
	/** How many enemy bases the team knows */
	enemyBases: number
}

/** How near two requests of one asker are to be one */
const SAME_PLACE = 16
/** How near the place of a request the enemies seen there are counted in its strength */
const SEEN_NEAR = 16
/** How far a computer's fighters go to help: further is across the map */
const HELP_REACH = 80
/** The most units sent to a call with no enemy seen there: enough to look and to hold a little */
const HELP_UNSEEN = 3
/** Seconds a plan waits past its time for the waves of those that joined, before it is over */
const PLAN_OVER = 30
/**
 * The id of the help goal
 *
 * @beta
 */
export const HELP = 'help'

/**
 * The id of the goal that does what an ally's ping asks (`push`, `hold`): `pinged`
 *
 * @beta
 */
export const PINGED = 'pinged'
/** What is sent at a ping, by what it asks: the squad's name */
const PING_SQUADS = { attack: 'push', defend: 'hold' } as const

/**
 * An empty board
 *
 * @internal
 */
export const emptyTeam = (): TeamBoard => ({ v: 1, requests: [], known: {}, next: 1 })

/**
 * A brain's team play (`ai.team`): the team's board (`board`: requests, the plan of an attack together, what each
 * computer knows), the `help` goal, and what it says. The board is the world's (`core.ai.teams`) where the seat hands
 * it over (`BrainContext.team`), else its own: a brain made by hand plays alone
 *
 * @internal
 */
export class Team implements AiArea {
	/** What finds it on a brain (`ai.area(Team)`): made the first time a module asks for it */
	static readonly id = 'team'
	/** Makes the team play of a brain; what `ai.area(Team)` calls the first time a module asks for it */
	static make(ai: Brain): Team {
		return new Team(ai, ai.teamBoard)
	}
	/** Its id among the brain's areas: what its memory and its report are kept under */
	readonly id = 'team'
	/** What the log says where a save's memory of it is of a shape it does not read */
	readonly afresh = 'the save remembers the computer player’s team play in a shape this brain does not read: it starts afresh'

	/** Whether a `team()` module is in the brain */
	enabled = false
	private memory: TeamPlayMemory = { v: 1, heard: -1, said: {} }
	private moduleOptions: TeamOptions = {}
	private own: TeamBoard = emptyTeam()
	/** The help goal: added to the brain's picker by the module, where it defends users */
	readonly goal: GoalDef
	/** The goal that does what an ally's ping asks (`answerPings`): added with the help goal */
	readonly pingGoal: GoalDef

	constructor(
		/** The brain it plays for */
		readonly ai: Brain,
		/** The team's board, as the seat hands it over: the world's, read anew each time (a load replaces it) */
		private readonly shared?: () => TeamBoard
	) {
		this.goal = this.makeGoal()
		this.pingGoal = this.makePingGoal()
	}

	/** Puts the `team()` module's options under the brain's settings, and the help goal on the picker */
	configure(options: TeamOptions): void {
		this.moduleOptions = options
		if (!this.enabled && (this.options.defendUsers ?? true)) this.ai.goals.add(this.goal)
		if (!this.enabled && (this.options.answerPings ?? true)) this.ai.goals.add(this.pingGoal)
		this.enabled = true
	}

	/** How it plays with its team: the module's options, the brain's settings over them (`ai.settings.team`) */
	get options(): TeamOptions {
		return this.ai.cache('team.options', () => ({ ...this.moduleOptions, ...this.ai.settings.team }))
	}

	/** Whether its waves wait for the team's plan (`together`) */
	get together(): boolean {
		return this.enabled && !!this.options.together
	}

	/** The team's board: the world's, shared by the team's computers, or its own where the seat gave none */
	get board(): TeamBoard {
		return this.shared?.() ?? this.own
	}

	/** Its team's number */
	get team(): number {
		return this.ai.view.me.team
	}

	/** The computers of its team, as seen on the board lately (each writes itself as it thinks), itself among them */
	computers(): PlayerId[] {
		const { board, ai } = this
		const recent = ai.tick - 10 * ai.session.tickRate
		return Object.entries(board.known)
			.filter(([, known]) => known.tick >= recent)
			.map(([id]) => Number(id))
			.sort((a, b) => a - b)
	}

	/** The requests on the board, those of a kind where given: those still standing */
	requests(kind?: TeamRequest['kind']): TeamRequest[] {
		const { tick } = this.ai
		return this.board.requests.filter((each) => each.until > tick && (kind === undefined || each.kind === kind))
	}

	/**
	 * Asks the team for something at a place: a request on the board, or the one of the same asker, kind and place made
	 * to stand longer, with the strength seen now. Gives back the request
	 */
	request(
		kind: TeamRequest['kind'],
		at: Vec2,
		strength: number,
		by: TeamRequest['by'],
		from: PlayerId = this.ai.playerId,
		seconds?: number
	): TeamRequest {
		const { ai, board } = this
		const until = ai.tick + Math.round((seconds ?? this.options.requestFor ?? 30) * ai.session.tickRate)
		const same = board.requests.find(
			(each) => each.from === from && each.kind === kind && each.until > ai.tick && distSq(each.at, at) <= SAME_PLACE * SAME_PLACE
		)
		if (same) {
			same.until = Math.max(same.until, until)
			same.strength = Math.max(same.strength, strength)
			return same
		}
		const request: TeamRequest = { id: board.next++, kind, from, at: point(at), strength, until, by, answered: [] }
		board.requests.push(request)
		ai.decide(`asks for ${kind} at ${where(at)}${from === ai.playerId ? '' : ` for player ${from}`} (${by}, strength ${Math.round(strength)})`, {
			kind: 'team'
		})
		return request
	}

	/** The enemy's bases the team knows, every computer's put together: one a place, the latest seen */
	enemyBases(): { owner: PlayerId; at: Vec2; last: number }[] {
		const merged: { owner: PlayerId; at: Vec2; last: number }[] = []
		const known = this.board.known
		for (const id of Object.keys(known).sort((a, b) => Number(a) - Number(b))) {
			for (const base of known[id].bases) {
				const same = merged.find((each) => each.owner === base.owner && distSq(each.at, base.at) < SAME_PLACE * SAME_PLACE)
				if (same) same.last = Math.max(same.last, base.last)
				else merged.push({ ...base, at: point(base.at) })
			}
		}
		return merged
	}

	/** The plan of an attack together, while it stands */
	get plan(): AttackPlan | undefined {
		const plan = this.board.plan
		return plan && this.ai.tick <= plan.at + PLAN_OVER * this.ai.session.tickRate ? plan : undefined
	}

	/** Proposes an attack together: a target, the waves to go `gatherFor` seconds from now. Joined by the proposer */
	propose(target: Vec2): AttackPlan {
		const { ai } = this
		const plan: AttackPlan = {
			target: point(target),
			at: ai.tick + Math.round((this.options.gatherFor ?? 20) * ai.session.tickRate),
			by: ai.playerId,
			joined: [ai.playerId],
			declined: [],
			since: ai.tick
		}
		this.board.plan = plan
		ai.decide(`proposes an attack together on ${where(target)} in ${this.options.gatherFor ?? 20} s`, { kind: 'team' })
		return plan
	}

	/** Joins the plan standing: its wave goes with the others' */
	join(): void {
		const plan = this.plan
		if (!plan || plan.joined.includes(this.ai.playerId)) return
		plan.joined.push(this.ai.playerId)
		plan.declined = plan.declined.filter((each) => each !== this.ai.playerId)
		this.ai.decide(`joins player ${plan.by}'s attack on ${where(plan.target)}`, { kind: 'team' })
	}

	/** Says no to the plan standing: its wave goes on its own time */
	decline(): void {
		const plan = this.plan
		if (!plan || plan.declined.includes(this.ai.playerId) || plan.joined.includes(this.ai.playerId)) return
		plan.declined.push(this.ai.playerId)
		this.ai.decide(`declines player ${plan.by}'s attack on ${where(plan.target)}: its wave is not ready`, { kind: 'team' })
	}

	/** Says a line of the game's to its side (`say`, `lines`), no more than once in ten seconds a line */
	say(line: 'attacking' | 'helping' | 'retreating'): void {
		const { ai } = this
		const options = this.options
		const text = options.lines?.[line]
		if (!this.enabled || !options.say || !text) return
		const last = this.memory.said[line]
		if (last !== undefined && ai.tick - last < 10 * ai.session.tickRate) return
		this.memory.said[line] = ai.tick
		ai.send({ type: 'chat', text, to: 'allies' })
	}

	/**
	 * The think, once a think: the board brought up to date (what is over dropped, itself and what it knows written),
	 * the people heard (pings, damage to allies), its own raids asked help for, the plan answered
	 */
	think(): void {
		const { ai, board } = this
		const tick = ai.tick
		board.requests = board.requests.filter((each) => each.until > tick)
		if (board.plan && tick > board.plan.at + PLAN_OVER * ai.session.tickRate) delete board.plan
		if (ai.def.knowledge !== false) {
			board.known[ai.playerId] = {
				tick,
				bases: ai.knowledge.enemy
					.bases()
					.filter((base) => !base.gone)
					.map((base) => ({ owner: base.owner, at: point(base.at), last: base.last }))
			}
		} else board.known[ai.playerId] = { tick, bases: [] }
		const heardFrom = this.memory.heard
		this.memory.heard = tick
		if (ai.def.knowledge !== false && heardFrom >= 0) this.hear(heardFrom)
		if (this.options.answerPings ?? true) this.fallBack()
		if ((this.options.askForHelp ?? true) && ai.area(Defence).enabled) {
			for (const raid of ai.area(Defence).raids()) {
				if (raid.strength * ai.area(Defence).margin <= this.homeStrength()) continue
				this.request('help', raid.base.at, raid.strength, 'raid')
			}
		}
		// a plan of another's not joined by the think after it was proposed: declined
		const plan = this.plan
		if (plan && plan.by !== ai.playerId && !plan.joined.includes(ai.playerId) && plan.since < heardFrom) this.decline()
	}

	/**
	 * An ally's ping to fall back (`rally`), not answered yet: its squads out (waves, raids, harassers, a push; not what
	 * defends, helps or looks) come home, and it says so. What that ally pinged to push or hold before is not done any
	 * more (`pinged`): the latest ping of a person's is what it asks
	 */
	private fallBack(): void {
		const { ai } = this
		const home = ai.view.home()
		if (!home) return
		for (const request of this.requests('rally')) {
			if (request.by !== 'ping' || request.from === ai.playerId || request.answered.includes(ai.playerId)) continue
			request.answered.push(ai.playerId)
			const out = ai.squads
				.all()
				.squads.filter(
					(squad) =>
						squad.alive &&
						squad.length &&
						(![DEFEND, HELP, PINGED, 'scout'].includes(squad.owner ?? '') || squad.name === PING_SQUADS.attack) &&
						squad.current?.kind !== 'retreat'
				)
			for (const squad of out) squad.retreat(home, `player ${request.from} asks to fall back`)
			ai.decide(`falls back home at player ${request.from}'s ping: ${out.length ? out.map((squad) => squad.name).join(', ') : 'nothing out'}`, {
				kind: 'team'
			})
			if (out.length) this.say('retreating')
		}
	}

	/**
	 * The ping of an ally's it does now: the latest standing `attack` or `defend` of another's, in reach of home, and
	 * not before a `rally` of theirs since (a retreat asked after a push is what they want now)
	 */
	private pinged(): TeamRequest | undefined {
		const { ai } = this
		return ai.cache('team.pinged', () => {
			const home = ai.view.home()
			if (!home) return undefined
			const rallies = this.requests('rally').filter((each) => each.by === 'ping')
			const candidates = [...this.requests('attack'), ...this.requests('defend')].filter(
				(each) =>
					each.by === 'ping' &&
					each.from !== ai.playerId &&
					distSq(each.at, home) <= HELP_REACH * HELP_REACH &&
					!rallies.some((rally) => rally.from === each.from && rally.id > each.id)
			)
			candidates.sort((a, b) => b.id - a.id)
			return candidates[0]
		})
	}

	/**
	 * The goal that does what an ally's ping asks: a squad to fight there (`push`), or to hold the place (`hold`). One at
	 * a time: a later ping takes the units of the one before
	 */
	private makePingGoal(): GoalDef {
		const sent = (available: UnitSet, request: TeamRequest) => this.helpers(available, { at: request.at, strength: this.seenAt(request.at) })
		return defineGoal({
			id: PINGED,
			weight: 0.75,
			considerations: [
				consider('an ally pings to push or hold', () => (this.pinged() ? 1 : 0), curve.step(1)),
				consider(
					'enough to send',
					(ai) => {
						const request = this.pinged()
						return request ? sent(ai.goals.pool(), request).length : 0
					},
					curve.step(1)
				)
			],
			claims: {
				units: (_ai, available) => {
					const request = this.pinged()
					return request ? sent(available, request) : []
				}
			},
			commitment: 10,
			run: (ai, claimed) => {
				const request = this.pinged()
				if (!request || (request.kind !== 'attack' && request.kind !== 'defend')) return
				const name = PING_SQUADS[request.kind]
				// sent there already: it goes on while the ping stands
				const there = ai.squads.named(name)
				const at = there?.current?.data.at as Vec2 | undefined
				if (there && at && distSq(at, request.at) <= SAME_PLACE * SAME_PLACE && there.done === undefined) return
				const squad = claimed.squad(name, claimed.units)
				if (request.kind === 'attack') squad.attack(request.at)
				else squad.defend(request.at, SEEN_NEAR)
				if (!request.answered.includes(ai.playerId)) request.answered.push(ai.playerId)
				ai.decide(
					`${request.kind === 'attack' ? 'pushes' : 'holds'} at ${where(request.at)} with ${claimed.units.length}, at player ${request.from}'s ping`,
					{ kind: 'team', goal: PINGED }
				)
				if (request.kind === 'attack') this.say('attacking')
			}
		})
	}

	/** Its fighters at home nothing holds: what it meets a raid with before it asks */
	private homeStrength(): number {
		const { ai } = this
		return ai.goals.pool().fighters().strength()
	}

	/** What was heard since the last think: the people's pings at a place, damage done to an ally where it was seen */
	private hear(since: number): void {
		const { ai } = this
		const { view } = ai
		const ally = (player: PlayerId) => player !== ai.playerId && view.player(player)?.relation === 'ally'
		for (const ping of ai.knowledge.events.pings()) {
			if (ping.tick <= since || !ally(ping.player)) continue
			// what the kind asks, as the game's rules say (`RuleSettings.talk.pings.meanings`)
			const meaning = ai.session.registry.settings.talk.pings.meanings?.[ping.kind]
			if (meaning && meaning !== 'ignore') this.request(meaning, ping.at, meaning === 'help' ? this.seenAt(ping.at) : 0, 'ping', ping.player)
			else ai.decide(`hears player ${ping.player}'s ${ping.kind} at ${where(ping.at)}`, { kind: 'team' })
		}
		for (const hit of ai.knowledge.events.damage()) {
			if (hit.tick <= since || !ally(hit.owner)) continue
			const strength = this.seenAt(hit.at)
			if (strength > 0) this.request('help', hit.at, strength, 'damage', hit.owner)
		}
	}

	/** The strength of the enemies in sight near a place */
	private seenAt(at: Vec2): number {
		return this.ai.view.enemies.units().alive().near(at, SEEN_NEAR).strength()
	}

	/** The request it would answer now: the strongest standing of another, in reach of home, it can send enough to */
	private calling(): TeamRequest | undefined {
		const { ai } = this
		return ai.cache('team.calling', () => {
			const home = ai.view.home()
			if (!home) return undefined
			const candidates = this.requests('help').filter((each) => each.from !== ai.playerId && distSq(each.at, home) <= HELP_REACH * HELP_REACH)
			candidates.sort((a, b) => b.strength - a.strength || a.id - b.id)
			return candidates[0]
		})
	}

	/** How much stronger than a call what is sent to it is: from the odds asked, by the square law (one in two: as strong) */
	get margin(): number {
		const odds = Math.min(0.95, Math.max(0.05, this.options.helpOdds ?? 0.5))
		return Math.sqrt(odds / (1 - odds))
	}

	/** Who it sends to a call: its idle fighters nothing holds, the nearest first, as many as make the odds asked */
	private helpers(available: UnitSet, request: Pick<TeamRequest, 'strength' | 'at'>): UnitSet {
		const { ai } = this
		const need = request.strength * this.margin
		const idle = available
			.fighters()
			.idle()
			.items.slice()
			.sort((a, b) => distSq(a, request.at) - distSq(b, request.at) || a.id - b.id)
		const chosen: EntityState[] = []
		let got = 0
		for (const unit of idle) {
			if (request.strength > 0 ? got >= need : chosen.length >= HELP_UNSEEN) break
			chosen.push(unit)
			got += ai.view.strength.of(unit)
		}
		// not enough to make the odds: none sent, rather than a few to their deaths
		if (request.strength > 0 && got < need) return available.where(() => false)
		return available.where((unit) => chosen.includes(unit))
	}

	/** The help goal: a call of an ally's standing, and enough to send to it */
	private makeGoal(): GoalDef {
		return defineGoal({
			id: HELP,
			weight: 0.7,
			considerations: [
				consider('an ally calls for help', () => (this.calling() ? 1 : 0), curve.step(1)),
				consider(
					'enough to send',
					(ai) => {
						const request = this.calling()
						return request ? this.helpers(ai.goals.pool(), request).length : 0
					},
					curve.step(1)
				)
			],
			claims: {
				units: (_ai, available) => {
					const request = this.calling()
					return request ? this.helpers(available, request) : []
				}
			},
			commitment: 10,
			run: (ai, claimed) => {
				const request = this.calling()
				if (!request) return
				const squad = ai.squads.named('help')
				const at = squad?.current?.data.at as Vec2 | undefined
				if (squad && at && distSq(at, request.at) <= SAME_PLACE * SAME_PLACE && squad.done === undefined) {
					// there already: made up to what the call is now (more of them seen there), from what nothing holds
					const more = this.helpers(ai.goals.pool(), {
						...request,
						strength: Math.max(0, request.strength * this.margin - squad.strength()) / this.margin
					})
					if (request.strength > 0 && more.length) squad.add(more, 'more seen there')
					return
				}
				claimed.squad('help', claimed.units).defend(request.at, SEEN_NEAR)
				if (!request.answered.includes(ai.playerId)) request.answered.push(ai.playerId)
				ai.decide(`answers player ${request.from}'s call for help at ${where(request.at)} with ${claimed.units.length}`, { kind: 'team', goal: HELP })
				this.say('helping')
			}
		})
	}

	/** Team play as the report shows it */
	report(): TeamReport {
		const { ai } = this
		const tickRate = ai.session.tickRate
		const plan = this.plan
		return {
			team: this.team,
			computers: this.computers(),
			requests: this.requests().map((each) => ({
				id: each.id,
				kind: each.kind,
				from: each.from,
				at: pair(each.at),
				strength: Math.round(each.strength),
				by: each.by,
				answered: [...each.answered],
				left: Math.max(0, Math.round((each.until - ai.tick) / tickRate))
			})),
			...(plan && {
				plan: {
					target: pair(plan.target),
					in: Math.round((plan.at - ai.tick) / tickRate),
					by: plan.by,
					joined: [...plan.joined],
					declined: [...plan.declined]
				}
			}),
			enemyBases: this.enemyBases().length
		}
	}

	/** What it remembers, for a save: a copy (the board is the world's, saved with it) */
	/** Whether it has anything to remember now: one that does not is left out of a save */
	remembers(): boolean {
		return this.enabled
	}

	/** Its part of the brain's report */
	reportTo(report: AiReport): void {
		if (this.enabled) report.team = this.report()
	}

	/** Gives a copy of the team play's memory, for a save of the brain */
	save(): TeamPlayMemory {
		return { v: 1, heard: this.memory.heard, said: { ...this.memory.said } }
	}

	/** Takes back what `save` gave: whether it was read */
	restore(memory: unknown): boolean {
		const given = memory as TeamPlayMemory | undefined
		if (!given || typeof given !== 'object' || given.v !== 1) return false
		this.memory = { v: 1, heard: given.heard ?? -1, said: { ...(given.said ?? {}) } }
		return true
	}
}

/**
 * The team module: the team's board brought up to date each think (`ai.team.think`: itself and what it knows written,
 * pings and an ally's damage heard as calls for help, its own raids asked help for, the plan of an attack together
 * answered), and the `help` goal on the picker. With how it plays where the brain's definition and the seat's options
 * say nothing (`TeamOptions`)
 *
 * @beta
 */
export const team = (options: TeamOptions = {}): AiModuleDef =>
	defineModule({ id: 'team', make: (ai: Brain): AiModule => {
		ai.area(Team).configure(options)
		return {
			id: 'team',
			phase: 'sense',
			after: ['defence'],
			think: () => ai.area(Team).think()
		}
	} })

declare module './area' {
	interface AreaMemories {
		team?: TeamPlayMemory
	}
}
