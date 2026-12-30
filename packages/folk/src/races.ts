/**
 * What makes each race itself: a strength and a constraint its whole army feels, and the abilities of its units (its heroes' are in `heroes.ts`).
 *
 * - Brinehold: a shell on every one that takes the first blows, and grows back only near who brings the tide
 * - Coldforge: blows that come faster the longer they fight; nothing heals them but their own workers (and Glazemother, once in a while)
 * - Windhollow: a first blow after a run that lands much harder; far weaker with fewer than two of the herd near
 * - Mothveil: unseen on the move, a first strike out of it that hurts; frail, and magic hurts them more
 *
 * - Dreadmarrow: who falls near them gets up and fights for them, and rots (`dead/unburied.ts`; what they can do is in `dreadmarrow.ts`)
 *
 * All but the Coldforge mend by themselves once a fight is over. They go by a unit's own race, not its player's, so a camp of any of them on one map plays as it should
 */
import {
	type AbilityDef,
	applyBuff,
	type BuffDef,
	castRange,
	defineHook,
	edgeDistance,
	type Entity,
	hasBuff,
	type HookDef,
	notReady,
	removeBuff,
	type SystemDef,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { knows } from './buildings/upgrades'
import { isUnburied } from './dead/unburied'

/** How much of each race's strength and constraint there is, for the tests and the balance */
export const RULE = {
	/** The part of its health a shell holds, seconds unhurt before it grows back, how near the tide has to be (`deep`, `spring`: with what the Rustworks finds out) */
	shell: { part: 0.22, deep: 0.32, after: 4, spring: 2, reach: 10 },
	/** How much faster each blow makes the next, how many of them count, seconds they last (`blood`, `long`: with what the Quenchworks finds out) */
	heat: { faster: 0.05, most: 6, blood: 8, lasts: 4, long: 8 },
	/** Seconds of running that make a charge, what the first blow of one is times, seconds it is kept standing (`stride`: with what the Bonecarver finds out) */
	charge: { run: 1.2, times: 1.7, stride: 2.1, kept: 2.5 },
	/** How near the herd has to be, how many of them, what is lost without */
	herd: { reach: 8, least: 2, damage: 0.3, armor: 4 },
	/** Seconds on the move until one fades, seconds it stays so standing, what a strike out of it is times (`soft`: with what the Poison Loom finds out) */
	veil: { after: 1.4, soft: 0.7, kept: 3, times: 2.2 },
	/** Seconds unhurt after which one begins to mend by itself, and the part of its health a second then: never the Coldforge */
	rest: { after: 10, part: 0.012 },
	/** What magic does to the Mothveil, times */
	burnt: 1.18
} as const

/** (whoever got up again among the Unburied has nothing left of what made its race) */
const of = (entity: Entity | undefined, race: string) => entity?.def.race === race && !isUnburied(entity)
/** (what a hero sets down fights nobody) */
const fights = (entity: Entity) => entity.alive && entity.def.kind === 'unit' && !entity.def.tags?.includes('thing')

/** Who is within `reach` of a unit and passes the test, itself left out */
function near(world: World, unit: Entity, reach: number, test: (other: Entity) => boolean): Entity[] {
	return world.spatial
		.query(unit.pos.x, unit.pos.z, reach, [])
		.filter((other) => other !== unit && fights(other) && test(other) && edgeDistance(unit, other) <= reach)
}
export const allies = (world: World, unit: Entity, reach: number) => near(world, unit, reach, (other) => world.areAllies(unit.owner, other.owner))
export const enemies = (world: World, unit: Entity, reach: number) =>
	near(world, unit, reach, (other) => world.areEnemies(unit.owner, other.owner) && world.isVisibleTo(other, world.player(unit.owner).team))

/** Where a blast this wide gets the most of the enemies a caster reaches: nowhere for fewer than `least` */
export const crowd =
	(radius: number, least: number): AbilityDef['autoAim'] =>
	(world, caster, state) => {
		const reach = castRange(world, caster, world.registry.ability(state.id), state.level)
		const all = enemies(world, caster, reach + radius)
		let best: Vec2 | undefined
		let most = least - 1
		for (const one of all) {
			if (edgeDistance(caster, one) > reach) continue
			const caught = all.filter((other) => (other.pos.x - one.pos.x) ** 2 + (other.pos.z - one.pos.z) ** 2 <= radius * radius)
			const worth = caught.reduce((sum, other) => sum + Number(other.def.supply ?? 1) / 2, 0)
			if (worth > most) [most, best] = [worth, { x: one.pos.x, z: one.pos.z }]
		}
		return best ? { point: best } : null
	}
/** Now, with this many enemies this near */
export const beset =
	(reach: number, least: number): AbilityDef['autoAim'] =>
	(world, caster) =>
		enemies(world, caster, reach).length >= least ? {} : null

// ---- the abilities

export type Cast = Partial<AbilityDef> & Pick<AbilityDef, 'id' | 'name' | 'description' | 'effects'>
/** One cast at a spot of the ground, by itself where it catches enough of them */
export const blast = (radius: number, worth: number, def: Cast): AbilityDef => ({
	target: 'point',
	range: 8,
	castTime: 0.6,
	autocast: true,
	autoAim: crowd(radius, worth),
	...def
})
/** One around whoever casts it */
export const around = (reach: number, least: number, def: Cast): AbilityDef => ({
	target: 'none',
	castTime: 0.5,
	autocast: true,
	autoAim: beset(reach, least),
	...def
})
/** One that mends whoever of its own needs it most */
const mends = (def: Cast): AbilityDef => ({
	target: 'unit',
	targets: { allies: true, self: true, kinds: ['unit'] },
	range: 7,
	castTime: 0.4,
	autocast: true,
	...def
})
export const always = (def: Cast): AbilityDef => ({ target: 'passive', ...def })

export const abilities: AbilityDef[] = [
	// Brinehold
	always({
		id: 'pikewall',
		name: 'Pikewall',
		description: 'What is large takes 20 more from the pike',
		effects: [{ type: 'onHit', effects: [{ type: 'damage', amount: 20, tags: ['large'] }] }]
	}),
	mends({
		id: 'pearlmend',
		name: 'Pearlmend',
		description: 'A pearl of light that heals one of its own for 80',
		manaCost: 25,
		cooldown: 4,
		effects: [{ type: 'missile', homing: true, speed: 16, effects: [{ type: 'heal', amount: 80 }] }]
	}),
	always({
		id: 'brine',
		name: 'Brine',
		description: 'What it spits slows whoever it hits, and splashes who stands by',
		effects: [
			{
				type: 'onHit',
				effects: [
					{ type: 'buff', buff: 'brined' },
					{ type: 'damage', amount: 9, radius: 1.8, affects: 'enemies' }
				]
			}
		]
	}),
	blast(2.6, 2, {
		id: 'undertow',
		name: 'Undertow',
		description: 'The deep opens under them: 70 to all within, and none of them walks for 2 seconds',
		manaCost: 75,
		cooldown: 11,
		effects: [
			{ type: 'damage', amount: 70, radius: 2.6, affects: 'enemies', damageType: 'magic' },
			{ type: 'buff', buff: 'dragged', radius: 2.6, affects: 'enemies', layers: ['ground'] }
		]
	}),
	always({
		id: 'harborlight',
		name: 'Harborlight',
		description: 'All of its own in its light are harder to hurt',
		effects: [{ type: 'aura', buff: 'harbored', radius: 7 }]
	}),
	// Coldforge
	mends({
		id: 'rekiln',
		name: 'Rekiln',
		description: 'Patches one of the fired folk for 100: the one thing that mends them',
		targets: { allies: true, kinds: ['unit'] },
		range: 1,
		manaCost: 10,
		cooldown: 3,
		castTime: 0.8,
		effects: [{ type: 'heal', amount: 100 }]
	}),
	always({
		id: 'scorch',
		name: 'Scorch',
		description: 'What its fire touches goes on burning',
		effects: [{ type: 'onHit', effects: [{ type: 'buff', buff: 'burning' }] }]
	}),
	blast(2.2, 1.5, {
		id: 'cinderlob',
		name: 'Cinderlob',
		description: 'A ball of the kiln’s own fire: 65 to all within',
		manaCost: 45,
		cooldown: 6,
		effects: [
			{
				type: 'missile',
				speed: 15,
				toPoint: true,
				effects: [{ type: 'damage', amount: 65, radius: 2.2, affects: 'enemies', damageType: 'magic' }]
			}
		]
	}),
	always({
		id: 'lastfire',
		name: 'Lastfire',
		description: 'It goes out with a bang: 120 to every enemy near as it falls',
		effects: []
	}),
	around(2.5, 2, {
		id: 'glazeguard',
		name: 'Glazeguard',
		description: 'Glazes itself over: takes 260 for it, for 8 seconds',
		cooldown: 16,
		castTime: 0.3,
		effects: [{ type: 'buff', buff: 'glazed' }]
	}),
	always({
		id: 'kilnsong',
		name: 'Kilnsong',
		description: 'All of its own who hear it strike faster',
		effects: [{ type: 'aura', buff: 'sung', radius: 7 }]
	}),
	blast(2.8, 2, {
		id: 'sunfall',
		name: 'Sunfall',
		description: 'A sun of slag comes down: 100 to all within, and the ground burns after',
		manaCost: 90,
		cooldown: 13,
		effects: [
			{
				type: 'after',
				delay: 0.7,
				effects: [
					{ type: 'damage', amount: 100, radius: 2.8, affects: 'enemies', damageType: 'magic' },
					{ type: 'buff', buff: 'burning', radius: 2.8, affects: 'enemies' }
				]
			}
		]
	}),
	// Windhollow
	around(9, 1, {
		id: 'quickbeat',
		name: 'Quickbeat',
		description: 'A beat that gets into the feet: all of its own near walk and strike faster for 7 seconds',
		manaCost: 50,
		cooldown: 10,
		effects: [{ type: 'buff', buff: 'quickened', radius: 7, affects: 'allies' }]
	}),
	always({
		id: 'ringback',
		name: 'Ringback',
		description: 'Its ring of bronze cuts again on its way back, whoever is nearest',
		effects: [{ type: 'onHit', effects: [{ type: 'damage', amount: 13, radius: 2.4, affects: 'enemies', limit: 2 }] }]
	}),
	always({
		id: 'trample',
		name: 'Trample',
		description: 'What it runs into is knocked senseless',
		effects: [
			{ type: 'onHit', whileBuff: 'charged', effects: [{ type: 'buff', buff: 'stunned', radius: 1.6, affects: 'enemies', layers: ['ground'] }] }
		]
	}),
	always({
		id: 'forkbolt',
		name: 'Forkbolt',
		description: 'Its lightning leaps on to two more',
		effects: [{ type: 'onHit', effects: [{ type: 'damage', amount: 18, radius: 3, affects: 'enemies', limit: 3, damageType: 'magic' }] }]
	}),
	blast(2.6, 2, {
		id: 'squall',
		name: 'Squall',
		description: 'A wind that throws them: 60 to all within, flung away and slowed',
		manaCost: 70,
		cooldown: 10,
		effects: [
			{ type: 'damage', amount: 60, radius: 2.6, affects: 'enemies', damageType: 'magic' },
			{ type: 'knockback', distance: 3, speed: 12, radius: 2.6, affects: 'enemies', layers: ['ground'] },
			{ type: 'buff', buff: 'brined', radius: 2.6, affects: 'enemies' }
		]
	}),
	// Mothveil
	mends({
		id: 'lamplight',
		name: 'Lamplight',
		description: 'Warms one of its own back: 30 at once, 60 more over 6 seconds',
		manaCost: 25,
		cooldown: 3.5,
		effects: [
			{ type: 'heal', amount: 30 },
			{ type: 'buff', buff: 'warmed' }
		]
	}),
	always({
		id: 'wingdust',
		name: 'Wingdust',
		description: 'The dust off its wings: who breathes it strikes slower and softer',
		effects: [{ type: 'onHit', effects: [{ type: 'buff', buff: 'drowsy', radius: 1.8, affects: 'enemies' }] }]
	}),
	always({
		id: 'sporeburst',
		name: 'Sporeburst',
		description: 'What it throws goes on growing in who it hits',
		effects: [{ type: 'onHit', effects: [{ type: 'buff', buff: 'spored' }] }]
	}),
	always({
		id: 'thornvenom',
		name: 'Thornvenom',
		description: 'Its cuts go on bleeding, up to four of them at once',
		effects: [{ type: 'onHit', effects: [{ type: 'buff', buff: 'venom', stack: true }] }]
	}),
	blast(2.4, 2, {
		id: 'lullaby',
		name: 'Lullaby',
		description: 'All within fall asleep for 4 seconds, or until something hurts them',
		manaCost: 80,
		cooldown: 13,
		effects: [{ type: 'buff', buff: 'asleep', radius: 2.4, affects: 'enemies' }]
	}),
	around(6, 2, {
		id: 'nightfall',
		name: 'Nightfall',
		description: 'All of its own near fade from sight in the middle of the fight',
		manaCost: 90,
		cooldown: 18,
		effects: [
			{ type: 'buff', buff: 'veiled', duration: 3, radius: 7, affects: 'allies', tags: ['line', 'shooter', 'caster', 'giant', 'hero', 'flyer'] }
		]
	})
]

// ---- what is on them

export const slow = (move: number, strike = 0) => ({ percent: { moveSpeed: -move, ...(strike && { attackSpeed: -strike }) } })
export const hurts = (amount: number) => ({ every: 1, effects: [{ type: 'damage' as const, amount, damageType: 'magic' as const }] })

export const buffs: BuffDef[] = [
	// the races' own
	{
		id: 'shelled',
		name: 'Shell',
		description: 'Takes the first blows. Grows back near who brings the tide',
		shield: 0,
		shieldScaling: { health: RULE.shell.part }
	},
	{
		id: 'heated',
		name: 'Heat',
		description: 'Strikes faster for each',
		duration: RULE.heat.lasts,
		maxStacks: RULE.heat.blood,
		perStack: true,
		stacking: 'refresh',
		percent: { attackSpeed: RULE.heat.faster }
	},
	{ id: 'charged', name: 'Running start', description: 'The next blow lands much harder', duration: RULE.charge.kept, stacking: 'refresh' },
	{
		id: 'strayed',
		name: 'Strayed',
		description: 'Too far from the herd: hits softer, stands weaker',
		harmful: true,
		dispellable: false,
		duration: 1,
		stacking: 'refresh',
		stats: { armor: -RULE.herd.armor },
		percent: { attackDamage: -RULE.herd.damage }
	},
	{
		id: 'veiled',
		name: 'Veiled',
		description: 'Unseen. The first strike out of it lands much harder',
		duration: RULE.veil.kept,
		stacking: 'refresh',
		invisible: true,
		breaksOn: ['attack', 'cast', 'damage']
	},
	// the abilities'
	{ id: 'brined', name: 'Brined', harmful: true, duration: 2.5, stacking: 'refresh', ...slow(0.3) },
	{ id: 'dragged', name: 'Dragged down', harmful: true, duration: 2, stacking: 'refresh', root: true },
	{ id: 'stunned', name: 'Stunned', harmful: true, duration: 1, stacking: 'refresh', stun: true },
	{ id: 'harbored', name: 'Harborlight', stats: { armor: 2 } },
	{ id: 'burning', name: 'Burning', harmful: true, duration: 4, stacking: 'refresh', onTick: hurts(7) },
	{ id: 'glazed', name: 'Glazeguard', duration: 8, shield: 260 },
	{ id: 'sung', name: 'Kilnsong', percent: { attackSpeed: 0.15 } },
	{ id: 'quickened', name: 'Quickbeat', duration: 7, stacking: 'refresh', percent: { attackSpeed: 0.2, moveSpeed: 0.15 } },
	{ id: 'warmed', name: 'Lamplight', duration: 6, stacking: 'refresh', onTick: { every: 1, effects: [{ type: 'heal', amount: 10 }] } },
	{ id: 'drowsy', name: 'Drowsy', harmful: true, duration: 3, stacking: 'refresh', percent: { attackSpeed: -0.2, attackDamage: -0.15 } },
	{ id: 'spored', name: 'Spored', harmful: true, duration: 5, stacking: 'refresh', onTick: hurts(6) },
	{
		id: 'venom',
		name: 'Thornvenom',
		harmful: true,
		duration: 4,
		maxStacks: 4,
		perStack: true,
		stacking: 'refresh',
		onTick: {
			every: 1,
			run: (world, carrier, venom) => world.damage(carrier, 5 * (venom.stacks ?? 1), world.get(venom.source), { damageType: 'magic' })
		}
	},
	{ id: 'asleep', name: 'Asleep', harmful: true, duration: 4, stacking: 'refresh', stun: true, breaksOn: ['damage'] }
]

// ---- the races

export const hooks: HookDef[] = [
	defineHook({
		hook: 'spawn',
		id: 'wilds.shell',
		run(world, unit) {
			if (of(unit, 'brinehold') && fights(unit)) applyBuff(world, unit, 'shelled')
		}
	}),
	defineHook({
		hook: 'beforeDamage',
		id: 'wilds.first-blows',
		run(world, event) {
			const { source, target } = event
			if (event.attack && source) {
				if (of(source, 'windhollow') && hasBuff(source, 'charged'))
					event.amount *= knows(world, source, 'longstride') ? RULE.charge.stride : RULE.charge.times
				// (the veil drops as the blow lands, after this)
				if (of(source, 'mothveil') && hasBuff(source, 'veiled')) event.amount *= RULE.veil.times
			}
			if (event.type === 'magic' && of(target, 'mothveil') && target.isUnit && !knows(world, target, 'moonsilk')) event.amount *= RULE.burnt
		}
	}),
	defineHook({
		hook: 'beforeDamage',
		id: 'folk.careful-blasts',
		run(world, event) {
			const { source, target } = event
			// (what bursts among a crowd bursts for the other side alone: those who throw it stand behind their own)
			if (event.attack && source && source.def.attacks?.some((attack) => attack.splash) && world.areAllies(source.owner, target.owner)) event.cancel()
		}
	}),
	defineHook({
		hook: 'afterDamage',
		id: 'wilds.after-blows',
		run(world, { source, attack }) {
			if (!attack || !source?.alive) return
			if (of(source, 'coldforge')) {
				const heat = applyBuff(world, source, 'heated', knows(world, source, 'longheat') ? RULE.heat.long : RULE.heat.lasts)
				if (heat) heat.stacks = Math.min((heat.stacks ?? 0) + 1, knows(world, source, 'emberblood') ? RULE.heat.blood : RULE.heat.most)
			}
			if (of(source, 'windhollow')) removeBuff(world, source, 'charged')
		}
	}),
	defineHook({
		hook: 'beforeHeal',
		id: 'wilds.fired-clay',
		run(_world, event) {
			// (nobody else's fire but Glazemother's own, once: `heroes.ts`, `secondfiring`)
			if (
				of(event.target, 'coldforge') &&
				!event.source?.def.tags?.includes('worker') &&
				!(event.source?.def.id === 'glazemother' && hasBuff(event.target, 'refired'))
			)
				event.cancel()
		}
	}),
	defineHook({
		hook: 'death',
		id: 'wilds.lastfire',
		run(world, { entity }) {
			if (entity.def.abilities?.includes('lastfire'))
				for (const other of enemies(world, entity, 3)) world.damage(other, 120, entity, { damageType: 'magic', ability: 'lastfire' })
		}
	})
]

/** Seconds each has been on the move, for a charge and the veil: worked out again after a load, nothing to save */
const onTheMove = new WeakMap<Entity, number>()

const STEP = 0.2

/** How much of the first blows its shell takes, whole */
export const shellOf = (world: World, one: Entity) => one.maxHealth * (knows(world, one, 'deepshell') ? RULE.shell.deep : RULE.shell.part)

/** The tide comes in: who has been left alone for a while, near who or what brings it, has some more of its shell back */
function growShell(world: World, one: Entity): void {
	const shell = one.buffs.find((buff) => buff.id === 'shelled') ?? (one.isUnit ? undefined : applyBuff(world, one, 'shelled'))
	if (!shell) return
	const whole = shellOf(world, one)
	const after = knows(world, one, 'springtide') ? RULE.shell.spring : RULE.shell.after
	if ((shell.shield ?? 0) >= whole || world.time - one.hurtAt < after) return
	const tide = (other: Entity) => (other.def.tags?.includes('tide') ?? false) && other.alive && other.operational
	const brings = (other: Entity) => tide(other) && world.areAllies(one.owner, other.owner) && edgeDistance(one, other) <= RULE.shell.reach
	if (tide(one) || world.spatial.query(one.pos.x, one.pos.z, RULE.shell.reach + 2, about).some(brings))
		shell.shield = Math.min((shell.shield ?? 0) + whole * STEP, whole)
}
/** Scratch of who stands about one whose shell is not whole */
const about: Entity[] = []

/** Five times a second: rest, the tide, the herd, a run, the veil; and casters who see to it themselves on an attack march */
export const system: SystemDef = {
	name: 'wilds.races',
	phase: 'resolve',
	every: STEP * 30,
	over: 'units',
	each(world, unit) {
		const { race } = unit.def
		// (buildings of the coast are shelled too, once they stand)
		if (isUnburied(unit)) return
		if (race === 'brinehold' && unit.alive && (fights(unit) || (unit.isBuilding && unit.operational))) growShell(world, unit)
		if (!fights(unit)) return
		// (a tent on its wain is no better for the walk)
		if (race !== 'coldforge' && !unit.def.tags?.includes('packed') && unit.health < unit.maxHealth && world.time - unit.hurtAt >= RULE.rest.after)
			unit.health = Math.min(unit.health + unit.maxHealth * RULE.rest.part * STEP, unit.maxHealth)
		if (race === 'windhollow' || race === 'mothveil') {
			const goes = unit.velocity.x ** 2 + unit.velocity.z ** 2 > 1
			const been = goes ? (onTheMove.get(unit) ?? 0) + STEP : 0
			onTheMove.set(unit, been)
			if (race === 'windhollow') {
				if (been >= RULE.charge.run) applyBuff(world, unit, 'charged')
				if (unit.def.tags?.includes('worker')) return
				if (hasBuff(unit, 'mustered') || hasBuff(unit, 'fairwind')) return
				const least = knows(world, unit, 'closeherd') ? 1 : RULE.herd.least
				if (allies(world, unit, RULE.herd.reach).filter((other) => of(other, 'windhollow')).length < least) applyBuff(world, unit, 'strayed')
			} else if (been >= (knows(world, unit, 'softstep') ? RULE.veil.soft : RULE.veil.after)) applyBuff(world, unit, 'veiled')
		}
	},
	update(world) {
		// (a unit casts by itself only while it has no orders: on an attack march, this gives it the cast and the march again after)
		for (const unit of world.units.values()) {
			const march = unit.orders[0]
			if (march?.type !== 'attackMove' || unit.orders.length > 1 || !fights(unit)) continue
			for (const state of unit.abilities) {
				if (!state.autocast || state.cooldown > 0) continue
				const ability = world.registry.ability(state.id)
				if (!ability.autoAim || notReady(world, unit, ability)) continue
				const aim = ability.autoAim(world, unit, state)
				if (!aim) continue
				const told = { type: 'order' as const, player: unit.owner, entities: [unit.id] }
				world.issue({ ...told, order: { type: 'cast', ability: ability.id, ...aim } })
				world.issue({ ...told, order: { ...march.init, type: march.type }, queue: true })
				break
			}
		}
	}
}
