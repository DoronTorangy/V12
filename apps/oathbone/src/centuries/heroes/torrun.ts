/** Torrun, the Stormshepherd: magic for large fights. He grows with every hero he helps to bring down */
import {
	applyBuff,
	type BuffDef,
	defineComponent,
	defineHook,
	defineListener,
	type EffectDef,
	type Entity,
	entityDied,
	hasBuff,
	heroAssisted,
	heroBehind,
	heroState,
	launchMissile,
	madeBy,
	proxiesOf,
	runEffects,
	type UnitTypeDef,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { foe, great, innate, pile, self, spot } from '../kit'
import type { HeroPart } from './part'

/** The names on his arm: kept for the match, through his own deaths */
const names = defineComponent<{ count: number }>({ id: 'rc.names' })
const MOST = 15
/** A piece of Headwind's wall */
const WALL = 'rc.windwall'
/** His storm rods: how many stand at once, how far lightning runs to one and between two, how wide it is to either side, how often it jumps by itself */
const ROD = 'rc.stormrod'
const RODS = { most: 2, reach: 9.5, wide: 0.55, every: 1, catches: 4.5, throws: 6.5 } as const
/** On a rod: when it next jumps to the other one, and when a Forklight last went through it */
const charge = defineComponent<{ next: number; forked: number }>({ id: 'rc.charged', index: true })
/** The storm by itself: how wide, how long, how fast it drifts */
const STORM = { radius: 4.6, seconds: 8, speed: 5 } as const
const EYE = 'rc.stormeye'
/** Where he sent it, for all to see */
const SENT: EffectDef[] = [{ type: 'after', delay: 0.05, impact: 'rc.stormsent', effects: [] }]
const drifts = defineComponent<{ to?: Vec2 }>({ id: 'rc.drifts', index: true })

const unit: UnitTypeDef = {
	id: 'stormshepherd',
	name: 'Torrun',
	description: 'Leader of the Windhollow. He writes his dead on his arm, and there is no room left.',
	kind: 'unit',
	radius: 0.5,
	tags: ['hero', 'mage'],
	stats: {
		health: 570,
		healthRegen: 1,
		mana: 440,
		manaRegen: 2.4,
		attackDamage: 52,
		attackSpeed: 0.63,
		attackRange: 6.2,
		armor: 22,
		magicResist: 30,
		moveSpeed: 4.25
	},
	sight: 13,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 8, projectileSpeed: 18 }],
	hero: {
		growth: {
			stats: { health: 94, mana: 48, attackDamage: 3, armor: 4, magicResist: 1.2, healthRegen: 0.1, manaRegen: 0.14 },
			percent: { attackSpeed: 0.015 }
		},
		learns: ['forklight', 'headwind', 'skybreak', 'tempest'],
		innate: 'anothername'
	}
}

/** What lightning does to who stands in its way: from him to a rod, and from rod to rod */
const LINE = { amount: [60, 95, 130, 165], scaling: { abilityPower: 0.45 } }
const HUM = { amount: [25, 40, 55, 70], scaling: { abilityPower: 0.15 } }
const through = { line: [{ type: 'damage', ...LINE }], hum: [{ type: 'damage', ...HUM }] } satisfies Record<string, EffectDef[]>
/** Forklight once more, out of a rod */
const forks: EffectDef & { type: 'missile' } = {
	type: 'missile',
	homing: true,
	speed: 34,
	bounce: { count: 1, range: 4.5, falloff: 0.2 },
	effects: [{ type: 'damage', amount: [45, 70, 95, 120], scaling: { abilityPower: 0.4 } }]
}

const abilities = [
	innate({
		id: 'anothername',
		name: 'Another Name',
		description: 'Each enemy hero he helps to bring down gives him 6 magic power for the match, up to 15 times',
		effects: []
	}),
	foe({
		id: 'forklight',
		name: 'Forklight',
		description: 'A bolt that jumps on to three more: {damage} to the first, a fifth less each time',
		hotkey: 'Q',
		range: 7,
		manaCost: [50, 60, 70, 80],
		cooldown: [7, 6.5, 6, 5.5],
		effects: [
			{
				type: 'missile',
				homing: true,
				speed: 34,
				bounce: { count: 3, range: 4.5, falloff: 0.2 },
				effects: [{ type: 'damage', amount: [70, 110, 150, 190], scaling: { abilityPower: 0.65 } }]
			}
		]
	}),
	spot({
		id: 'headwind',
		name: 'Headwind',
		description: 'A wall of wind for 2 seconds: it throws enemies back and stops what they shoot through it',
		hotkey: 'W',
		range: 5,
		manaCost: 70,
		cooldown: [20, 18, 16, 14],
		effects: [
			{ type: 'spawn', unit: WALL, duration: 2, line: { count: 7, length: 6, across: true } },
			{
				type: 'zone',
				duration: 2,
				shape: 'rect',
				length: 1.4,
				width: 3.2,
				affects: 'enemies',
				effects: [],
				onEnter: [
					{ type: 'damage', amount: [50, 80, 110, 140], scaling: { abilityPower: 0.4 } },
					{ type: 'knockback', distance: 2.6, speed: 11 }
				]
			}
		]
	}),
	spot({
		id: 'skybreak',
		name: 'Skybreak',
		description:
			'Plants a storm rod for 8 seconds, two at the most. With each of his abilities lightning runs between him and his rods: {damage} to all it goes through. Between two rods it jumps by itself, every second: {hum}. Forklight jumps on from a rod',
		values: { damage: LINE, hum: HUM },
		hotkey: 'E',
		range: 8.5,
		manaCost: [70, 80, 90, 100],
		cooldown: [10, 9, 8, 7],
		// (the lightning is in code: `runs`)
		effects: [{ type: 'spawn', unit: ROD, duration: 8 }]
	}),
	great(
		self({
			id: 'tempest',
			name: 'Tempest',
			description:
				'A storm breaks over him and stays for 8 seconds: {damage} every quarter of a second to all in it, who are slowed. Press again, as often as he likes, and it drifts to where he points',
			hotkey: 'R',
			castTime: 0.5,
			effects: [
				{
					type: 'zone',
					radius: STORM.radius,
					duration: STORM.seconds,
					affects: 'enemies',
					effects: [
						{ type: 'damage', amount: [15, 23, 31], scaling: { abilityPower: 0.08 }, radius: STORM.radius, affects: 'enemies' },
						{ type: 'buff', buff: 'rc.slowed', duration: 0.5, radius: STORM.radius, affects: 'enemies' }
					]
				}
			],
			recast: { window: STORM.seconds, count: 30, target: 'point', range: 60, cooldown: 'first', effects: [] }
		})
	)
]

const buffs: BuffDef[] = [
	{
		id: 'rc.name',
		name: 'Another Name',
		description: 'Stronger magic, for each name on his arm',
		maxStacks: MOST,
		perStack: true,
		dispellable: false,
		stats: { abilityPower: 6 }
	},
	// what runs between two, for all to see: from whoever put it there to whoever has it
	...(['rc.castline', 'rc.forkline', 'rc.rodline', 'rc.rodpair'] as const).map((id): BuffDef => ({
		id,
		name: 'Lightning',
		duration: id === 'rc.rodpair' ? 0.3 : 0.25,
		stacking: 'refresh',
		dispellable: false
	}))
]
const thing = (id: string, name: string, more: Partial<UnitTypeDef>): UnitTypeDef => ({
	id,
	name,
	kind: 'unit',
	radius: 0.5,
	tags: ['thing'],
	stats: { health: 1 },
	sight: 1,
	invulnerable: true,
	ignored: true,
	supply: 0,
	corpse: false,
	...more
})

const rodsOf = (world: World, shepherd: Entity): Entity[] => proxiesOf({ world, caster: shepherd, point: shepherd.pos }, { proxy: ROD, pick: 'all' })

/** Who stands where a bolt goes through from one place to another */
function caught(world: World, shepherd: Entity, a: Vec2, b: Vec2): Entity[] {
	const [dx, dz] = [b.x - a.x, b.z - a.z]
	const length = Math.sqrt(dx * dx + dz * dz) || 1
	return world.spatial
		.query((a.x + b.x) / 2, (a.z + b.z) / 2, length / 2 + 2, [])
		.filter((one) => {
			if (!one.alive || one.hidden || one.isStructure || one.def.invulnerable || one.def.ignored || !world.areEnemies(one.owner, shepherd.owner))
				return false
			const along = Math.max(0, Math.min(length, ((one.pos.x - a.x) * dx + (one.pos.z - a.z) * dz) / length))
			const [x, z] = [a.x + (dx / length) * along - one.pos.x, a.z + (dz / length) * along - one.pos.z]
			return x * x + z * z <= (RODS.wide + one.def.radius) ** 2
		})
		.sort((one, other) => one.id - other.id)
}
function strikes(world: World, shepherd: Entity, ones: Iterable<Entity>, effects: EffectDef[]): void {
	const ability = world.registry.ability('skybreak')
	const level = shepherd.abilities.find(({ id }) => id === 'skybreak')?.level || 1
	for (const target of ones) if (target.alive) runEffects({ world, caster: shepherd, ability, level, target, point: { ...target.pos } }, effects)
}
/** With each ability of his: between him and every rod near enough. Who stands in two of them is struck once */
function runs(world: World, shepherd: Entity): void {
	const struck = new Set<Entity>()
	for (const rod of rodsOf(world, shepherd)) {
		if (far(rod.pos, shepherd.pos) > RODS.reach) continue
		applyBuff(world, rod, 'rc.castline', undefined, shepherd)
		for (const one of caught(world, shepherd, shepherd.pos, rod.pos)) struck.add(one)
	}
	strikes(world, shepherd, struck, through.line)
}
const far = (a: Vec2, b: Vec2) => Math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2)

/** Forklight hit somebody near a rod: it goes into the rod, and on to the nearest one there is from it */
function forksOn(world: World, shepherd: Entity, hit: Entity, level: number): void {
	const rod = rodsOf(world, shepherd).find((one) => far(one.pos, hit.pos) <= RODS.catches && world.time - one.get(charge)!.forked > 1)
	if (!rod) return
	rod.get(charge)!.forked = world.time
	applyBuff(world, rod, 'rc.forkline', undefined, hit)
	const next = world.spatial
		.query(rod.pos.x, rod.pos.z, RODS.throws, [])
		.filter(
			(one) =>
				one.alive && !one.hidden && !one.isStructure && !one.def.invulnerable && !one.def.ignored && world.areEnemies(one.owner, shepherd.owner)
		)
		// (back at the same one only where there is nobody else)
		.sort((a, b) => Number(a === hit) - Number(b === hit) || far(a.pos, rod.pos) - far(b.pos, rod.pos) || a.id - b.id)[0]
	if (!next) return
	const ability = world.registry.ability('forklight')
	launchMissile({ world, caster: shepherd, ability, level, target: next, point: { ...next.pos }, origin: rod }, forks)
	applyBuff(world, next, 'rc.forkline', undefined, rod)
}

/** His storm, while one stands */
export const stormOf = (world: World, shepherd: Entity): Entity | undefined =>
	proxiesOf({ world, caster: shepherd, point: shepherd.pos }, { proxy: EYE, pick: 'newest' })[0]

/** Puts on him what he has written down: after one more, and after he has come back */
function wear(world: World, hero: Entity): void {
	const count = hero.get(names)?.count ?? 0
	if (count) pile(world, hero, 'rc.name', count)
}

function write(world: World, hero: Entity | undefined): void {
	if (hero?.def.id !== unit.id) return
	hero.set(names, { count: Math.min((hero.get(names)?.count ?? 0) + 1, MOST) })
	if (hero.alive) wear(world, hero)
}

export const torrun: HeroPart = {
	unit,
	build: 'magic',
	abilities,
	buffs,
	components: [names, charge, drifts],
	units: [
		thing(WALL, 'Headwind', { blocksMissiles: 'enemies' }),
		thing(ROD, 'Storm rod', { radius: 0.3, sight: 4, lifetime: 8 }),
		thing(EYE, 'Tempest', { radius: 0.3, sight: 6, lifetime: STORM.seconds, flying: true })
	],
	looksAs: { [ROD]: ROD, [EYE]: EYE },
	hooks: [
		defineHook({
			hook: 'afterCast',
			id: 'rc.torrun.casts',
			run(world, { caster, ability, level, point }) {
				if (caster.def.id !== unit.id || !unit.hero!.learns.includes(ability.id)) return
				if (ability.id === 'skybreak') {
					const rods = rodsOf(world, caster)
					for (const rod of rods.splice(0, rods.length - RODS.most)) world.kill(rod, undefined, false, 'expired')
					rods.at(-1)?.set(charge, { next: world.time + 0.25, forked: 0 })
				} else if (ability.id === 'tempest') {
					// pressed again: it goes where he points
					if (ability.target === 'point') {
						stormOf(world, caster)?.set(drifts, { to: { x: point.x, z: point.z } })
						runEffects({ world, caster, ability, level, point: { x: point.x, z: point.z } }, SENT)
						return
					}
					const eye = world.spawn(EYE, caster.owner, { ...caster.pos }, { lifetime: STORM.seconds })
					eye.set(madeBy, { by: caster.id, ability: 'tempest', level: 1 })
					eye.set(drifts, {})
					const zone = world.zones.filter((one) => one.caster === caster && one.ability.id === 'tempest').at(-1)
					if (zone) zone.follows = eye.id
				}
				runs(world, caster)
			}
		}),
		defineHook({
			hook: 'afterDamage',
			id: 'rc.torrun.forks',
			run(world, { ability, attack, source, target }) {
				if (attack || ability !== 'forklight' || source?.def.id !== unit.id || !source.alive) return
				forksOn(world, source, target, source.abilities.find(({ id }) => id === 'forklight')?.level || 1)
			}
		})
	],
	listeners: [
		defineListener({
			id: 'rc.torrun.killed',
			event: entityDied,
			run(world, { entity, killer }) {
				if (entity.has(heroState) && killer && world.areEnemies(killer.owner, entity.owner)) write(world, heroBehind(world, killer))
			}
		}),
		defineListener({
			id: 'rc.torrun.helped',
			event: heroAssisted,
			run(world, { hero }) {
				write(world, world.get(hero))
			}
		})
	],
	systems: [
		{
			// the engine's walls stop missiles of abilities; this one stops arrows too
			name: 'rc.torrun.wall',
			update(world, dt) {
				if (!world.projectiles.length) return
				const walls = [...world.units.values()].filter((one) => one.alive && one.def.id === WALL)
				if (!walls.length) return
				for (let i = world.projectiles.length - 1; i >= 0; i--) {
					const shot = world.projectiles[i]
					// as near as its next step comes: an arrow is over a cell farther on each tick
					const reach = 0.5 + shot.speed * dt * 0.5
					if (
						walls.some((wall) => world.areEnemies(wall.owner, shot.owner) && (wall.pos.x - shot.x) ** 2 + (wall.pos.z - shot.z) ** 2 <= reach * reach)
					)
						world.projectiles.splice(i, 1)
				}
			}
		},
		{
			// from rod to rod, and what holds the two together is there to be seen all the while
			name: 'rc.torrun.rods',
			update(world) {
				for (const rod of [...world.index.with(charge)]) {
					const made = rod.alive ? world.get(rod.get(madeBy)?.by) : undefined
					if (!made) continue
					const other = rodsOf(world, made).find((one) => one.id < rod.id && far(one.pos, rod.pos) <= RODS.reach)
					if (!other) continue
					applyBuff(world, rod, 'rc.rodpair', undefined, other)
					const state = rod.get(charge)!
					if (world.time < state.next) continue
					state.next = world.time + RODS.every
					applyBuff(world, rod, 'rc.rodline', undefined, other)
					strikes(world, made, caught(world, made, other.pos, rod.pos), through.hum)
				}
			}
		},
		{
			name: 'rc.torrun.storm',
			update(world, dt) {
				for (const eye of world.index.with(drifts)) {
					const { to } = eye.get(drifts)!
					if (!to || !eye.alive) continue
					const [left, step] = [far(eye.pos, to), STORM.speed * dt]
					if (left < 0.05) continue
					const share = Math.min(1, step / left)
					world.place(eye, { x: eye.pos.x + (to.x - eye.pos.x) * share, z: eye.pos.z + (to.z - eye.pos.z) * share })
				}
			}
		},
		{
			name: 'rc.torrun.wears',
			every: 15,
			update(world) {
				for (const one of world.units.values())
					if (one.alive && one.def.id === unit.id && one.get(names)?.count && !hasBuff(one, 'rc.name')) wear(world, one)
			}
		}
	]
}
