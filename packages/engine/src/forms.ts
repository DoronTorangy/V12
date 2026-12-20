/**
 * A hero's forms (E2E-PLAN LB2, LB6): a hero turned into another unit type where it stands, for a while or until
 * turned back (a huntress's cougar, a druid's bear), the form's abilities learned at the levels it says, what of its own it
 * keeps left in place and the rest put away
 */
import { morphedBack } from '#engine/engineEvents'
import type { FormCooldowns, MorphBack } from './defs'
import type { AbilityState, Entity } from './entity'
import { form, learnsOf } from './formState'
import type { System } from './registry'
import { morph } from './tech'
import type { World } from './world'

/**
 * How a hero takes a form (`takeForm`): what it learns there and at what levels, what of its own it keeps, for how
 * long, what turns it back. `learns`, `levels` and `keeps` are read as a `HeroForm`'s; with `learns` left out, what the
 * hero's type says of the form (`HeroDef.forms`) is taken, or else what the form's own type learns
 *
 * @beta
 */
export interface FormOptions {
	/** What it learns in the form, by id (`HeroForm.learns`) */
	learns?: string[]
	/**
	 * The level each of `learns` starts at, by id (`HeroForm.levels`): one of its own whose level it has, or a number
	 * (another hero's, taken over). A list is by place in `learns`, numbers alone
	 */
	levels?: Record<string, string | number> | number[]
	/** Its own abilities the form leaves in place, by id (`HeroForm.keeps`): an ultimate, a passive */
	keeps?: string[]
	/** What becomes of the cooldowns going in and out (`HeroForm.cooldowns`): the time away runs the put away down when left out */
	cooldowns?: FormCooldowns
	/** Seconds it lasts: until something else turns it back when left out */
	duration?: number
	/** What turns it back: its time and its death when left out */
	back?: MorphBack[]
	/** The ability that made it, kept in the form: cast again there, it turns it back where `back` has `ability` */
	by?: string
}

const fresh = (world: World, id: string, level: number): AbilityState => ({
	id,
	level,
	cooldown: 0,
	autocast: level > 0 && (world.registry.ability(id).autocast ?? false)
})

/**
 * Turns a hero into one of its forms where it stands (`into`, a unit type that is a hero's: its stats, growth and look
 * are the form's), as the `morph` effect does. Kept: its id, owner and place, its level and experience, its items, its
 * buffs, the share of its health and mana, and what it was told (it goes on as the form). It learns the form's
 * abilities (`FormOptions.learns`) at the levels the form says (`levels`: one of its own's, or a number; by slot in
 * `HeroForm`'s shorter shape, Q is Q); those of its own it keeps (`keeps`, the ability that made the form, the spells it
 * brought, any of its own the form learns) are the same, cooldown and all; the rest are put away until it turns back
 * (`leaveForm`), their cooldowns as `cooldowns` says (running down by the time away when left out). A hero in a form already turns back first
 *
 * @beta
 */
export function takeForm(world: World, entity: Entity, into: string, options: FormOptions = {}): void {
	if (entity.get(form)) leaveForm(world, entity)
	const from = entity.def.id
	const target = world.registry.unit(into)
	const own = entity.abilities
	const ownLearns = learnsOf(entity)
	// what the options say, or else what the hero's type says of the form: not a mix of the two
	const said = options.learns !== undefined ? options : (entity.def.hero?.forms?.[into] ?? {})
	const learns = said.learns ?? target.hero?.learns ?? []
	const { levels, keeps = [], cooldowns } = said
	// the shorter shape: a list alone, by slot
	const bySlot = levels === undefined && said.keeps === undefined
	const had = new Map(own.map((state) => [state.id, state]))
	const abilities: AbilityState[] = []
	const linked: Record<string, string> = {}
	const take = (state: AbilityState) => {
		if (!abilities.includes(state)) abilities.push(state)
	}
	const levelOf = (id: string, place: number): number => {
		const by = bySlot ? ownLearns[place] : Array.isArray(levels) ? (levels[place] ?? 0) : (levels?.[id] ?? 0)
		if (typeof by === 'number') return by
		if (by === undefined || by === id || !had.has(by)) return 0
		linked[id] = by
		return had.get(by)!.level
	}
	for (const id of target.abilities ?? []) take(had.get(id) ?? fresh(world, id, 1))
	learns.forEach((id, place) => take(had.get(id) ?? fresh(world, id, levelOf(id, place))))
	// what of its own it keeps besides: what the form says, the ability that made it, the spells it brought along
	const kept = [...keeps, ...(options.by !== undefined ? [options.by] : []), ...(entity.def.hero?.spells ?? [])].filter((id) => had.has(id))
	for (const id of kept) take(had.get(id)!)
	// and the form's own spells
	for (const id of target.hero?.spells ?? []) take(had.get(id) ?? fresh(world, id, 1))
	// 'shared': what it takes the place of is one cooldown with it, from now on
	if (cooldowns === 'shared')
		for (const [id, by] of Object.entries(linked)) {
			const state = abilities.find((each) => each.id === id)
			if (state && !had.has(id)) state.cooldown = had.get(by)!.cooldown
		}
	const back = options.back ?? ['time', 'death']
	entity.set(form, {
		from,
		...(options.by !== undefined && { by: options.by }),
		at: world.time,
		...(options.duration !== undefined && back.includes('time') && { until: world.time + options.duration }),
		back: [...back],
		// the card shows what it learns there, then what it keeps of what it learns as itself, in its own order
		learns: [...learns, ...ownLearns.filter((id) => kept.includes(id) && !learns.includes(id))],
		...(Object.keys(linked).length > 0 && { linked }),
		...(cooldowns !== undefined && { cooldowns }),
		kept: own.filter((state) => !abilities.includes(state)),
		own: own.map((state) => state.id)
	})
	morph(world, entity, into, { keepOrders: true, share: true, abilities })
}

/**
 * Turns a hero in a form back into what it was (`takeForm`): its type, its own abilities as they were (their cooldowns
 * as `HeroForm.cooldowns` says, run down while it was away when left out, what it shares with the form as the form left it), the share of its health and mana kept
 * and what it was told going on. `why` is told with the `morphedBack` event: one of `MorphBack`, or a game's own word
 * (`'kill'`: a possessed hero that kills). False for one in no form
 *
 * @beta
 */
export function leaveForm(world: World, entity: Entity, why?: MorphBack | (string & {})): boolean {
	const state = entity.get(form)
	if (!state) return false
	const away = world.time - state.at
	const now = new Map(entity.abilities.map((ability) => [ability.id, ability]))
	const kept = new Map(state.kept.map((ability) => [ability.id, ability]))
	const abilities: AbilityState[] = []
	for (const id of state.own) {
		const ability = now.get(id) ?? kept.get(id)
		if (!ability) continue
		if (!now.has(id)) {
			// put away: as left ('keep'), ready ('reset'), the form's one it shares with ('shared'), or run down by the time away
			const shared = state.cooldowns === 'shared' ? Object.entries(state.linked ?? {}).find(([, by]) => by === id)?.[0] : undefined
			const there = shared === undefined ? undefined : now.get(shared)
			if (state.cooldowns === 'reset') ability.cooldown = 0
			else if (there) ability.cooldown = there.cooldown
			else if (state.cooldowns !== 'keep') ability.cooldown = Math.max(ability.cooldown - away, 0)
		}
		abilities.push(ability)
	}
	const was = entity.def.id
	entity.remove(form)
	morph(world, entity, state.from, { keepOrders: why !== 'death', share: true, abilities })
	world.events.emit(morphedBack, { entity, form: was, why })
	return true
}

/**
 * Turns back what is in a form whose time is up (`Form.until`): the living, in the order of their ids. A fallen hero
 * in a form that does not end with its death turns back once it is brought back, if its time is up by then
 *
 * @beta
 */
export const formSystem: System = {
	name: 'forms',
	phase: 'cleanup',
	update(world: World) {
		let due: Entity[] | undefined
		for (const entity of world.index.with(form)) {
			const until = entity.get(form)!.until
			if (until !== undefined && world.time >= until && entity.alive) (due ??= []).push(entity)
		}
		if (!due) return
		due.sort((a, b) => a.id - b.id)
		for (const entity of due) leaveForm(world, entity, 'time')
	}
}
