/** Ghesh, the Thornmantle: an ambusher. It is a dead tree until it is not, and leaves its skin behind when it has to run */
import {
	applyBuff,
	type BuffDef,
	dashing,
	defineComponent,
	defineHook,
	type Entity,
	hasBuff,
	heroOf,
	heroOfState,
	MAP_CREEPS,
	refreshVitals,
	removeBuff,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { along, great, innate, self, spot } from '../kit'
import type { HeroPart } from './part'

/** Where it took root, and the tree everybody sees there */
const rooted = defineComponent<{ x: number; z: number; tree: number }>({ id: 'rc.branch', index: true })
/** On a husk: how much health whoever shed it can have, so that its bar says the same */
const skin = defineComponent<{ health: number }>({ id: 'rc.skin' })

const TREE = 'rc.deadtree'
const HUSK = 'rc.ghesh.skin'
/** What a husk's type has of health: the rest it gets by whose it is */
const BARE = 100
const HUSK_LASTS = 4
/** Seconds after it has moved in which its strike still comes out of the tree */
const SPRUNG = 2.5

const unit: UnitTypeDef = {
	id: 'thornmantle',
	name: 'Ghesh',
	description: 'It stands among dead branches and is one, until it moves.',
	kind: 'unit',
	radius: 0.55,
	tags: ['hero', 'assassin'],
	stats: {
		health: 610,
		healthRegen: 1.6,
		mana: 300,
		manaRegen: 1.7,
		attackDamage: 58,
		attackSpeed: 0.72,
		attackRange: 1.5,
		armor: 31,
		magicResist: 31,
		moveSpeed: 4.4
	},
	sight: 13,
	attacks: [{ damagePoint: 0.35, acquisitionRange: 6 }],
	hero: {
		growth: {
			stats: { health: 95, mana: 38, attackDamage: 3.2, armor: 4.1, magicResist: 1.3, healthRegen: 0.13, manaRegen: 0.1 },
			percent: { attackSpeed: 0.028 }
		},
		learns: ['scythesnap', 'deadbranch', 'shedhusk', 'thicket'],
		innate: 'thornvenom'
	}
}

const abilities = [
	innate({
		id: 'thornvenom',
		name: 'Thornvenom',
		description: 'Its cuts bleed for 4 seconds, up to four at once: 3 a second for each, more with its levels, and twice as much in beasts',
		effects: [{ type: 'onHit', effects: [{ type: 'buff', buff: 'rc.venom', stack: true }] }]
	}),
	along({
		id: 'scythesnap',
		name: 'Scythe Snap',
		description: 'A short leap: {damage} physical damage to whoever is in the way. It stops at the first hero, and holds them for a second',
		values: { damage: { amount: [70, 115, 160, 205], scaling: { attackDamage: 0.6 } } },
		hotkey: 'Q',
		range: 5,
		manaCost: [50, 55, 60, 65],
		cooldown: [12, 11, 10, 9],
		castTime: 0.15,
		effects: [
			{
				type: 'dash',
				distance: 5,
				speed: 15,
				leap: 0.8,
				collide: [
					{
						type: 'if',
						// (one pair of scythes: whoever stands behind the first is let be)
						caster: { noBuff: 'rc.snapped' },
						effects: [
							{ type: 'damage', amount: [70, 115, 160, 205], scaling: { attackDamage: 0.6 }, damageType: 'physical' },
							{
								type: 'if',
								target: { hero: true },
								effects: [
									{ type: 'buff', buff: 'rc.rooted', duration: 1 },
									{ type: 'buff', buff: 'rc.snapped', on: 'caster' }
								]
							}
						]
					}
				]
			}
		]
	}),
	self({
		id: 'deadbranch',
		name: 'Dead Branch',
		description:
			'Becomes a dead tree for as long as it stands still and nobody hurts it. Its first strike out of it, or soon after, does more and holds for a second',
		hotkey: 'W',
		manaCost: 50,
		cooldown: [18, 16, 14, 12],
		castTime: 0.5,
		// a computer has no patience to be a tree
		ai: () => null,
		effects: [
			{ type: 'buff', buff: 'rc.ambush', on: 'caster' },
			{ type: 'buff', buff: 'rc.deadbranch', on: 'caster' }
		]
	}),
	self({
		id: 'shedhusk',
		name: 'Shed Husk',
		description: 'Leaves its skin standing where it was and runs: unseen for a moment, and faster. Enemies take the husk for it',
		hotkey: 'E',
		manaCost: 60,
		cooldown: [22, 20, 18, 16],
		castTime: 0,
		ai: ({ enemies }, caster) =>
			caster.health < (caster.maxHealth ?? caster.health) * 0.4 && enemies.some((one) => heroOfState(one))
				? { point: { x: caster.x, z: caster.z } }
				: null,
		effects: [
			{ type: 'buff', buff: 'rc.shed', on: 'caster' },
			{ type: 'buff', buff: 'rc.runs', on: 'caster' }
		]
	}),
	great(
		spot({
			id: 'thicket',
			name: 'Thicket',
			description:
				'A ring of thorns grows around a place for 4 seconds. Each time an enemy walks through it, in or out, they take {damage} and are slowed',
			values: { damage: { amount: [130, 200, 270], scaling: { attackDamage: 0.5, abilityPower: 0.4 } } },
			hotkey: 'R',
			range: 7.5,
			castTime: 0.4,
			aim: { shape: 'ring', radius: 4, width: 0.8 },
			effects: [
				{
					type: 'zone',
					radius: 4,
					duration: 4,
					affects: 'enemies',
					effects: [],
					edge: [
						{ type: 'damage', amount: [130, 200, 270], scaling: { attackDamage: 0.5, abilityPower: 0.4 }, damageType: 'physical' },
						{ type: 'buff', buff: 'rc.thorned' }
					]
				}
			]
		})
	)
]

const buffs: BuffDef[] = [
	{
		id: 'rc.venom',
		name: 'Thornvenom',
		description: 'Bleeding, more with each cut',
		harmful: true,
		duration: 4,
		maxStacks: 4,
		stacking: 'refresh',
		onTick: {
			every: 1,
			run(world, carrier, { source, stacks = 1 }) {
				const by = world.get(source)
				const level = (by && heroOf(by)?.level) ?? 1
				// (twice as much in beasts: it lives on them)
				const each = (2.5 + level * 0.5) * (carrier.def.tags?.includes('beast') ? 2 : 1)
				world.damage(carrier, stacks * each, by, { damageType: 'physical', ability: 'thornvenom' })
			}
		}
	},
	{
		id: 'rc.snapped',
		name: 'Scythe Snap',
		duration: 0.5,
		// it has somebody: the leap ends here
		onApply(_world, carrier) {
			const leap = carrier.get(dashing)
			if (leap) [leap.x, leap.z] = [carrier.pos.x, carrier.pos.z]
		}
	},
	{
		id: 'rc.deadbranch',
		name: 'Dead Branch',
		description: 'A dead tree, to everybody else',
		invisible: true,
		dispellable: false,
		breaksOn: ['damage', 'attack', 'cast'],
		onApply(world, carrier) {
			const { x, z } = carrier.pos
			const tree = world.spawn(TREE, world.players.has(MAP_CREEPS) ? MAP_CREEPS : world.neutral, { x, z }, { facing: carrier.facing })
			carrier.set(rooted, { x, z, tree: tree.id })
		},
		onRemove: (world, carrier) => uproot(world, carrier)
	},
	{
		id: 'rc.ambush',
		name: 'Dead Branch',
		description: 'The next strike does more, and holds',
		dispellable: false,
		passive: [
			{
				type: 'onHit',
				whileBuff: 'rc.ambush',
				consumes: true,
				effects: [
					{ type: 'damage', amount: [50, 85, 120, 155], scaling: { attackDamage: 0.4 }, damageType: 'physical' },
					{ type: 'buff', buff: 'rc.rooted', duration: 1 }
				]
			}
		]
	},
	{ id: 'rc.shed', name: 'Shed Husk', description: 'Unseen', duration: 1.5, invisible: true, phasing: true, breaksOn: ['attack', 'cast'] },
	{ id: 'rc.runs', name: 'Running', duration: 2.5, percent: { moveSpeed: [0.3, 0.35, 0.4, 0.45] } },
	{
		id: 'rc.skin',
		name: 'Husk',
		change: (_world, carrier) => ({ stats: { health: (carrier.get(skin)?.health ?? BARE) - BARE } })
	},
	{ id: 'rc.thorned', name: 'Thorns', harmful: true, duration: 1.5, stacking: 'refresh', percent: { moveSpeed: [-0.4, -0.5, -0.6] } }
]

/** The tree is gone, and what it had in hand for the first strike is soon gone too */
function uproot(world: World, ghesh: Entity): void {
	const was = ghesh.get(rooted)
	if (!was) return
	ghesh.remove(rooted)
	const tree = world.get(was.tree)
	if (tree?.alive) world.kill(tree, undefined, false, 'removed')
	const ambush = ghesh.buffs.find(({ id }) => id === 'rc.ambush')
	if (ambush) ambush.remaining = Math.min(ambush.remaining, SPRUNG)
}

const thing: Pick<UnitTypeDef, 'kind' | 'tags' | 'supply' | 'corpse' | 'xp' | 'bounty'> = {
	kind: 'unit',
	tags: ['thing'],
	supply: 0,
	corpse: false,
	xp: 0,
	bounty: [0, 0]
}

export const ghesh: HeroPart = {
	unit,
	build: 'attack',
	abilities,
	buffs,
	components: [rooted, skin],
	units: [
		{ ...thing, id: TREE, name: 'Dead tree', radius: 0.5, stats: { health: 1 }, sight: 0, ignored: true },
		{ ...thing, id: HUSK, name: 'Ghesh', radius: unit.radius, stats: { health: BARE, armor: 20 }, sight: 4 }
	],
	looksAs: { [HUSK]: unit.id },
	hooks: [
		defineHook({
			hook: 'afterCast',
			id: 'rc.ghesh.sheds',
			run(world, { caster, ability }) {
				if (ability.id !== 'shedhusk') return
				const husk = world.spawn(HUSK, caster.owner, caster.pos, { facing: caster.facing, looksLike: caster, lifetime: HUSK_LASTS })
				husk.set(skin, { health: caster.maxHealth })
				applyBuff(world, husk, 'rc.skin', undefined, caster)
				refreshVitals(world, husk)
				husk.health = caster.health
			}
		}),
		// a tree does not go for whoever walks by
		defineHook({
			hook: 'idle',
			id: 'rc.ghesh.still',
			run(_world, event) {
				if (event.entity.has(rooted)) event.handled = true
			}
		})
	],
	systems: [
		{
			name: 'rc.ghesh.branch',
			every: 2,
			update(world) {
				const all = world.index.with(rooted)
				if (!all.size) return
				for (const one of [...all]) {
					const { x, z, tree } = one.get(rooted)!
					// it fell as a tree, it walked, or somebody has cut the tree down
					const still = (one.pos.x - x) ** 2 + (one.pos.z - z) ** 2 < 0.02
					if (!one.alive || !hasBuff(one, 'rc.deadbranch')) uproot(world, one)
					else if (!still || !world.get(tree)?.alive) removeBuff(world, one, 'rc.deadbranch')
				}
			}
		}
	]
}
