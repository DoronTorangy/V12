/** Whist, the Liarmouth: deceives. What the enemy sees of it is often not so, and what it sees of them is */
import {
	type AbilityAiView,
	at,
	type BuffDef,
	defineComponent,
	defineHook,
	type Entity,
	exactMath,
	hasBuff,
	removeBuff,
	revealUnit,
	statsOf,
	type UnitTypeDef,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { along, foe, great, type GreatRanks, innate, self } from '../kit'
import { SIDE_IDS, SIDES } from '../numbers'
import type { HeroPart } from './part'

/** Whether the other side saw it when it was last looked at */
const seen = defineComponent<{ by: boolean }>({ id: 'rc.whist.seen' })
/** The lie on the other side's minimap: from where it went out of sight, the wrong way, over these seconds of the match */
const wrongWay = defineComponent<{ from: Vec2; to: Vec2; start: number; until: number }>({ id: 'rc.wrongway' })
const LIES = 3

/** Whose face somebody wears for the other side: that hero's type and player. Sent to enemies alone, its own side is not fooled */
export const borrowedFace = defineComponent<{ of: number; hero: string; player: number }, { hero: string; player: number }>({
	id: 'rc.face',
	replicate: 'everyone',
	snapshot: ({ hero, player }, _entity, view) => (view.ally || view.observer ? undefined : { hero, player })
})
const BORROWED = 'rc.borrowed'
const BARE = 'rc.laidbare'
const MORE: GreatRanks = [90, 160, 230]
const moreScaling = 0.5

const unit: UnitTypeDef = {
	id: 'liarmouth',
	name: 'Whist',
	description: 'One mouth for you, and one for what it means.',
	kind: 'unit',
	radius: 0.5,
	tags: ['hero', 'support'],
	stats: {
		health: 550,
		healthRegen: 1,
		mana: 420,
		manaRegen: 2.5,
		attackDamage: 51,
		attackSpeed: 0.64,
		attackRange: 6,
		armor: 22,
		magicResist: 30,
		moveSpeed: 4.35
	},
	sight: 13,
	attacks: [{ damagePoint: 0.35, acquisitionRange: 8, projectileSpeed: 17 }],
	hero: {
		growth: { stats: { health: 88, mana: 50, attackDamage: 3, armor: 3.9, magicResist: 1.3, healthRegen: 0.1, manaRegen: 0.15 } },
		learns: ['hush', 'whisper', 'borrowedface', 'whatyoureallyare'],
		innate: 'twomouths'
	}
}

/** The computer trades faces with a hero who is being hunted */
function hunted({ registry, enemies, friends }: AbilityAiView, caster: { id: number }) {
	const one = enemies.length
		? friends.find((friend) => friend.id !== caster.id && registry.unit(friend.type).hero && friend.health < (friend.maxHealth ?? 0) * 0.5)
		: undefined
	return one ? { point: { x: one.x, z: one.z }, target: one.id } : null
}

const abilities = [
	innate({
		id: 'twomouths',
		name: 'Two Mouths',
		description: 'When Whist goes out of their sight, the enemy’s minimap shows it walking on the wrong way for 3 seconds',
		effects: []
	}),
	along({
		id: 'hush',
		name: 'Hush',
		description: 'A whisper along a line: the first enemy hero it meets takes {damage} and cannot cast for a moment',
		hotkey: 'Q',
		range: 9,
		manaCost: [55, 60, 65, 70],
		cooldown: [11, 10, 9, 8],
		effects: [
			{
				type: 'missile',
				speed: 18,
				distance: 9,
				radius: 0.5,
				pierce: false,
				// (by tag: a missile is stopped by whatever it may hit, and `only` does not say what that is)
				tags: ['hero'],
				effects: [
					{ type: 'damage', amount: [70, 115, 160, 205], scaling: { abilityPower: 0.6 } },
					{ type: 'buff', buff: 'rc.hushed', duration: [1, 1.15, 1.3, 1.5] }
				]
			}
		]
	}),
	foe({
		id: 'whisper',
		name: 'Whisper',
		description: 'Speaks with the voice of somebody they miss: one enemy walks to Whist for a moment, and does nothing else',
		hotkey: 'W',
		range: 6.5,
		manaCost: [70, 75, 80, 85],
		cooldown: [16, 15, 14, 13],
		castTime: 0.35,
		effects: [{ type: 'buff', buff: 'rc.beckoned', duration: [1, 1.15, 1.3, 1.5] }]
	}),
	{
		...self({
			id: 'borrowedface',
			name: 'Borrowed Face',
			description: 'For 5 seconds, enemies see an allied hero where Whist is, and Whist where that hero is, wherever on the map',
			hotkey: 'E',
			range: 1000,
			manaCost: 70,
			cooldown: [26, 23, 20, 17],
			castTime: 0,
			effects: [
				{ type: 'buff', buff: BORROWED },
				{ type: 'buff', buff: BORROWED, on: 'caster' }
			]
		}),
		target: 'unit' as const,
		targets: { allies: true, self: false, heroes: true, kinds: ['unit' as const] },
		ai: hunted
	},
	great(
		self({
			id: 'whatyoureallyare',
			name: 'What You Really Are',
			description: 'All enemy heroes on the whole map are seen for 5 seconds, and the next hit on each of them hurts {more} more',
			values: { more: { amount: MORE, scaling: { abilityPower: moreScaling } } },
			hotkey: 'R',
			castTime: 0.4,
			effects: [
				{ type: 'buff', buff: 'rc.known', radius: 1000, affects: 'enemies', only: 'heroes' },
				{ type: 'buff', buff: BARE, radius: 1000, affects: 'enemies', only: 'heroes' }
			]
		})
	)
]

/** Seen by the side of who said what they are, a little longer than until the next look */
function shown(world: World, carrier: Entity, { source }: { source: number }): void {
	const whist = world.get(source)
	if (whist) revealUnit(world, carrier, world.player(whist.owner).team, 0.3)
}

const buffs: BuffDef[] = [
	{ id: 'rc.hushed', name: 'Hush', description: 'Cannot cast', harmful: true, duration: 1, silence: true },
	{ id: 'rc.beckoned', name: 'Whisper', description: 'Walks to the voice', harmful: true, duration: 1, control: 'charm' },
	{
		id: BORROWED,
		name: 'Borrowed Face',
		description: 'The enemy takes them for somebody else',
		duration: 5,
		stacking: 'refresh',
		dispellable: false,
		onRemove: (_world, carrier) => carrier.remove(borrowedFace)
	},
	{
		id: 'rc.known',
		name: 'What You Really Are',
		description: 'Seen, wherever they go',
		harmful: true,
		duration: 5,
		stacking: 'refresh',
		onApply: shown,
		onTick: { every: 0.1, run: shown }
	},
	{ id: BARE, name: 'Laid bare', description: 'The next hit hurts more', harmful: true, duration: 5, stacking: 'refresh' }
]

/** Where a side's minimap shows Whist while it does not see it: the lie as it goes at this moment, nothing once it is over */
export function liesOnMinimap(world: World, team: number): { hero: string; player: number; x: number; z: number }[] {
	const told = []
	for (const one of world.units.values()) {
		const lie = one.def.id === unit.id ? one.get(wrongWay) : undefined
		if (!lie || !one.alive || world.time >= lie.until || world.player(one.owner).team === team) continue
		const way = (world.time - lie.start) / (lie.until - lie.start)
		told.push({
			hero: one.def.id,
			player: one.owner,
			x: lie.from.x + (lie.to.x - lie.from.x) * way,
			z: lie.from.z + (lie.to.z - lie.from.z) * way
		})
	}
	return told
}

/** Back the way it came, as far as it would walk in that time */
function lie(world: World, whist: Entity): void {
	const { x: vx, z: vz } = whist.velocity
	const speed = Math.sqrt(vx * vx + vz * vz)
	const [dx, dz] = speed > 0.1 ? [vx / speed, vz / speed] : [exactMath.sin(whist.facing), exactMath.cos(whist.facing)]
	const far = statsOf(world, whist).moveSpeed * LIES
	const from = { x: whist.pos.x, z: whist.pos.z }
	const to = world.nav.closestPoint({ x: from.x - dx * far, z: from.z - dz * far }, far)
	whist.set(wrongWay, { from, to: to ? { x: to.x, z: to.z } : from, start: world.time, until: world.time + LIES })
}

export const whist: HeroPart = {
	unit,
	build: 'magic',
	abilities,
	buffs,
	components: [seen, wrongWay, borrowedFace],
	hooks: [
		defineHook({
			hook: 'afterCast',
			id: 'rc.whist.face',
			run(_world, { caster, ability, target }) {
				if (ability.id !== 'borrowedface' || !target) return
				for (const [one, other] of [
					[caster, target],
					[target, caster]
				])
					if (hasBuff(one, BORROWED)) one.set(borrowedFace, { of: other.id, hero: other.def.id, player: other.owner })
			}
		}),
		defineHook({
			hook: 'death',
			id: 'rc.whist.unmasked',
			run(world, { entity }) {
				// (or the first look after it is back would take home for a place to lie about)
				entity.remove(seen)
				entity.remove(wrongWay)
				if (!entity.has(borrowedFace)) return
				const other = world.get(entity.get(borrowedFace)?.of)
				entity.remove(borrowedFace)
				// one dead, the other's face is known
				if (other?.alive) removeBuff(world, other, BORROWED)
			}
		}),
		defineHook({
			hook: 'beforeDamage',
			id: 'rc.whist.bare',
			run(world, event) {
				const { target, source } = event
				if (event.cancelled || !source || !target.buffs.length) return
				const bare = target.buffs.find(({ id }) => id === BARE)
				const teller = bare && world.get(bare.source)
				if (!bare || !teller || !world.areAllies(source.owner, teller.owner)) return
				removeBuff(world, target, BARE)
				event.amount += at(MORE, bare.level) + statsOf(world, teller).abilityPower * moreScaling
			}
		})
	],
	systems: [
		{
			name: 'rc.whist.mouths',
			every: 3,
			update(world) {
				for (const one of world.units.values()) {
					if (one.def.id !== unit.id || !one.alive || one.hidden) continue
					const { team } = world.player(one.owner)
					const now = SIDE_IDS.some((side) => SIDES[side].team !== team && world.isVisibleTo(one, SIDES[side].team))
					if (now) one.remove(wrongWay)
					else if (one.get(seen)?.by) lie(world, one)
					if (one.get(seen)?.by !== now) one.set(seen, { by: now })
				}
			}
		}
	]
}
