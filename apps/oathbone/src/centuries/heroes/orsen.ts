/** Orsen, the Tidesworn: a tank for the top lane. He holds whoever he has roped, and is harder to hurt the worse it goes */
import {
	applyBuff,
	type BuffDef,
	defineComponent,
	defineHook,
	defineListener,
	distanceToEdge,
	type EffectDef,
	effectHeading,
	type Entity,
	type EntityId,
	entityDied,
	exactMath,
	heroState,
	landEffects,
	launchMissile,
	missileRemoved,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { along, great, heroesNear, innate, pile, self } from '../kit'
import { atNearest } from './aldrec'
import type { HeroPart } from './part'

/** How long the rope is, and how far he sees a house fall */
export const ROPE = 5
const SEES = 14

/** His anchor: how far before him it comes down and how wide it hits, how long it is stuck there; hauled home, how fast, how wide, and how far it drags somebody */
export const ANCHOR = { unit: 'rc.anchor', ahead: 3.6, radius: 2.3, stuck: 2.5, speed: 15, wide: 1.1, drags: 3.5 } as const
const lands = { amount: [55, 85, 115, 145], scaling: { abilityPower: 0.4, armor: 0.25 } }
const hauls = { amount: [35, 55, 75, 95], scaling: { abilityPower: 0.25, armor: 0.2 } }
const HAULS: EffectDef[] = [
	{ type: 'damage', ...hauls },
	{ type: 'knockback', direction: 'towards', distance: ANCHOR.drags, speed: ANCHOR.speed }
]
/** On the anchor in the ground: whose it is, until when it is stuck there, and whom it has dragged along since it is hauled */
const stuck = defineComponent<{ of: EntityId; level: number; until: number; met?: EntityId[] }>({ id: 'rc.anchored', index: true })

/** Highwater: how far and how wide it goes, and how fast it comes and goes back */
export const TIDE = { far: 13, wide: 2.8, out: 11, back: 6.5 } as const
const flood = { amount: [105, 175, 245], scaling: { abilityPower: 0.55 } }
const ebbs = { amount: [60, 95, 130], scaling: { abilityPower: 0.3 } }
const EBB: EffectDef & { type: 'missile' } = {
	type: 'missile',
	speed: TIDE.back,
	distance: TIDE.far,
	radius: TIDE.wide,
	effects: [
		{ type: 'damage', ...ebbs },
		{ type: 'knockback', distance: 2.2, speed: TIDE.back, direction: 'towards' }
	]
}

const unit: UnitTypeDef = {
	id: 'tidesworn',
	name: 'Orsen',
	description: 'King of Brinehold. He drowned three of his own villages to stop an army, and counted the houses first.',
	kind: 'unit',
	radius: 0.6,
	tags: ['hero', 'tank'],
	stats: {
		health: 660,
		healthRegen: 1.8,
		mana: 300,
		manaRegen: 1.6,
		attackDamage: 62,
		attackSpeed: 0.65,
		attackRange: 1.1,
		armor: 36,
		magicResist: 32,
		moveSpeed: 4.3
	},
	sight: 13,
	attacks: [{ damagePoint: 0.45, acquisitionRange: 6 }],
	hero: {
		growth: { stats: { health: 104, mana: 42, attackDamage: 3.4, armor: 4.4, magicResist: 1.6, healthRegen: 0.16, manaRegen: 0.1 } },
		learns: ['breaker', 'hawser', 'standfast', 'highwater'],
		innate: 'countedhouses'
	}
}

const abilities = [
	innate({
		id: 'countedhouses',
		name: 'Counted Houses',
		description:
			'Each time an allied hero or a tower of his side falls near him, he gains 12 armor and 12 magic resist until he dies, up to five times',
		effects: []
	}),
	along({
		id: 'breaker',
		name: 'Breaker',
		description:
			'The anchor comes down ahead of him: {damage} magic damage, and a stun of 0.75 seconds. It stays stuck for 2.5 seconds. Press again to haul it back: it drags along whoever is in between, for {hauls}',
		values: { damage: lands, hauls },
		hotkey: 'Q',
		range: ANCHOR.ahead + ANCHOR.radius,
		manaCost: [60, 65, 70, 75],
		cooldown: [10, 9, 8, 7],
		castTime: 0.4,
		ai: atNearest(5.5, 'all'),
		effects: [
			{ type: 'damage', ...lands, radius: ANCHOR.radius, affects: 'enemies' },
			{ type: 'buff', buff: 'rc.stunned', duration: 0.75, radius: ANCHOR.radius, affects: 'enemies' }
		],
		// (the anchor itself is done in code)
		recast: { window: ANCHOR.stuck, target: 'none', cooldown: 'first', effects: [] }
	}),
	along({
		id: 'hawser',
		name: 'Hawser',
		description:
			'Throws the rope of his anchor. The first enemy hero it meets takes {damage} and is tied to him for 3 seconds: neither can get farther from the other than the rope',
		hotkey: 'W',
		range: 8.5,
		manaCost: 60,
		cooldown: [16, 14.5, 13, 11.5],
		effects: [
			{
				type: 'missile',
				speed: 20,
				distance: 8.5,
				radius: 0.6,
				pierce: false,
				// (by tag: a missile is stopped by whatever it may hit, and `only` does not say what that is)
				tags: ['hero'],
				effects: [
					{ type: 'damage', amount: [60, 95, 130, 165], scaling: { abilityPower: 0.5 } },
					{ type: 'buff', buff: 'rc.roped' }
				]
			}
		]
	}),
	self({
		id: 'standfast',
		name: 'Stand Fast',
		description: 'Enemies near him must attack him for a moment, and for 3 seconds he is far harder to hurt',
		hotkey: 'E',
		manaCost: 50,
		cooldown: [18, 16, 14, 12],
		effects: [
			{ type: 'buff', buff: 'rc.steadfast', on: 'caster' },
			{ type: 'buff', buff: 'rc.dared', radius: 4, affects: 'enemies' }
		]
	}),
	great(
		along({
			id: 'highwater',
			name: 'Highwater',
			description:
				'A wave as wide as a lane: {damage} to everybody it meets, and it carries them back. Where it ends it turns and comes back the same way, slower: {ebb} more, and it draws them toward him. Allies near him have a shield',
			values: { damage: flood, ebb: ebbs },
			hotkey: 'R',
			range: TIDE.far,
			castTime: 0.5,
			effects: [
				{ type: 'buff', buff: 'rc.highshield', radius: 9, affects: 'allies', only: 'heroes' },
				{
					type: 'missile',
					speed: TIDE.out,
					distance: TIDE.far,
					radius: TIDE.wide,
					effects: [
						{ type: 'damage', ...flood },
						{ type: 'knockback', distance: 4.5, speed: TIDE.out, direction: 'aim' }
					]
				}
			]
		})
	)
]

const buffs: BuffDef[] = [
	{
		id: 'rc.counted',
		name: 'Counted Houses',
		description: 'Harder to hurt, for each who fell near him',
		maxStacks: 5,
		perStack: true,
		dispellable: false,
		stats: { armor: 12, magicResist: 12 }
	},
	{
		id: 'rc.roped',
		name: 'Hawser',
		description: 'Cannot get farther from Orsen than the rope',
		harmful: true,
		duration: 3,
		stacking: 'refresh',
		onTick: {
			every: 0.03,
			run(world, carrier, buff) {
				const holder = buff.source === undefined ? undefined : world.get(buff.source)
				if (!holder?.alive) {
					buff.remaining = 0
					return
				}
				const [dx, dz] = [holder.pos.x - carrier.pos.x, holder.pos.z - carrier.pos.z]
				const far = Math.sqrt(dx * dx + dz * dz)
				if (far <= ROPE) return
				// half of what is too much from each, so that neither simply drags the other about; farther than twice the rope it has torn
				if (far > ROPE * 2.2) {
					buff.remaining = 0
					return
				}
				const pull = (far - ROPE) / 2 / far
				for (const [one, way] of [
					[carrier, 1],
					[holder, -1]
				] as const) {
					const to = world.nav.closestPoint({ x: one.pos.x + dx * pull * way, z: one.pos.z + dz * pull * way }, 1)
					if (to) world.place(one, to)
				}
			}
		}
	},
	// (on the anchor, for the eye: the rope to him, and that it is being hauled)
	{ id: 'rc.anchorrope', name: 'Breaker', dispellable: false },
	{ id: 'rc.anchorhaul', name: 'Breaker', dispellable: false },
	{ id: 'rc.steadfast', name: 'Stand Fast', duration: 3, stats: { incomingDamage: -0.35 } },
	{ id: 'rc.dared', name: 'Dared', harmful: true, duration: 1.25, stacking: 'refresh', control: 'taunt' },
	{ id: 'rc.highshield', name: 'Highwater', duration: 4, shield: [120, 200, 280], shieldScaling: { abilityPower: 0.5 } }
]

/** His anchor where it is stuck, if it is */
export const anchorOf = (world: World, orsen: Entity): Entity | undefined => {
	for (const one of world.index.with(stuck)) if (one.alive && one.get(stuck)!.of === orsen.id) return one
	return undefined
}

/** Along the ground, home to him, and whoever it meets comes along */
function haul(world: World, anchor: Entity, dt: number): void {
	const state = anchor.get(stuck)!
	const orsen = world.get(state.of)
	const gone = () => void world.kill(anchor, undefined, false, 'removed')
	if (!state.met) return world.time >= state.until || !orsen ? gone() : undefined
	if (!orsen?.alive || orsen.hidden) return gone()
	const [dx, dz] = [orsen.pos.x - anchor.pos.x, orsen.pos.z - anchor.pos.z]
	const far = Math.sqrt(dx * dx + dz * dz)
	const step = ANCHOR.speed * dt
	if (far <= orsen.def.radius + 0.5 + step) return gone()
	const to = { x: anchor.pos.x + (dx / far) * step, z: anchor.pos.z + (dz / far) * step }
	anchor.facing = exactMath.atan2(dx, dz)
	world.place(anchor, to)
	const ability = world.registry.ability('breaker')
	for (const one of world.spatial.query(to.x, to.z, ANCHOR.wide + 1, [])) {
		if (!one.alive || one.hidden || !one.isUnit || one.def.invulnerable || state.met.includes(one.id)) continue
		if (!world.areEnemies(orsen.owner, one.owner) || distanceToEdge(to, one) > ANCHOR.wide) continue
		state.met.push(one.id)
		landEffects({ world, caster: orsen, ability, level: state.level, target: one, point: { x: one.pos.x, z: one.pos.z } }, HAULS)
	}
}

export const orsen: HeroPart = {
	unit,
	build: 'sturdy',
	abilities,
	buffs,
	components: [stuck],
	units: [
		{
			id: ANCHOR.unit,
			name: 'Anchor',
			kind: 'unit',
			radius: 0.4,
			tags: ['thing'],
			stats: { health: 1 },
			sight: 3,
			invulnerable: true,
			ignored: true,
			supply: 0,
			corpse: false
		}
	],
	looksAs: { [ANCHOR.unit]: ANCHOR.unit },
	hooks: [
		defineHook({
			hook: 'beforeCast',
			id: 'rc.orsen.ahead',
			run(world, event) {
				// so far ahead, wherever it was pointed
				if (event.ability.id !== 'breaker' || event.ability.target === 'none') return
				const { caster, point } = event
				const way = effectHeading({ world, caster, ability: event.ability, level: event.level, point })
				point.x = caster.pos.x + exactMath.sin(way) * ANCHOR.ahead
				point.z = caster.pos.z + exactMath.cos(way) * ANCHOR.ahead
			}
		}),
		defineHook({
			hook: 'afterCast',
			id: 'rc.orsen.anchor',
			run(world, { caster, ability, level, point }) {
				if (ability.id !== 'breaker') return
				const last = anchorOf(world, caster)
				if (ability.target === 'none') {
					if (!last) return
					last.get(stuck)!.met = []
					applyBuff(world, last, 'rc.anchorhaul', Infinity, caster)
					return
				}
				if (last) world.kill(last, undefined, false, 'removed')
				const way = exactMath.atan2(point.x - caster.pos.x, point.z - caster.pos.z)
				const anchor = world.spawn(ANCHOR.unit, caster.owner, { x: point.x, z: point.z }, { facing: way, lifetime: ANCHOR.stuck + 2 })
				anchor.set(stuck, { of: caster.id, level, until: world.time + ANCHOR.stuck })
				applyBuff(world, anchor, 'rc.anchorrope', Infinity, caster)
			}
		})
	],
	systems: [
		{
			name: 'rc.orsen.hauls',
			update(world, dt) {
				for (const anchor of [...world.index.with(stuck)]) if (anchor.alive) haul(world, anchor, dt)
			}
		}
	],
	listeners: [
		defineListener({
			id: 'rc.orsen.ebb',
			event: missileRemoved,
			run(world, { ability: id, effect, source, left, x, z, dx, dz, level }) {
				// (one that was stopped on its way has nothing left to turn with)
				if (id !== 'highwater' || effect === EBB || left > 0) return
				const caster = world.get(source)
				if (!caster) return
				const ability = world.registry.ability(id)
				launchMissile({ world, caster, ability, level, origin: { x, z }, point: { x: x - dx, z: z - dz } }, EBB)
			}
		}),
		defineListener({
			id: 'rc.orsen.counts',
			event: entityDied,
			run(world, { entity }) {
				if (!entity.has(heroState) && !entity.def.tags?.includes('tower')) return
				const counting = heroesNear(world, entity, SEES, 'allies').filter((one) => one.def.id === unit.id)
				for (const one of counting) pile(world, one, 'rc.counted', (one.buffs.find(({ id }) => id === 'rc.counted')?.stacks ?? 0) + 1)
			}
		})
	]
}
