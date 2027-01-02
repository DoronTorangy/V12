/** Oma, the Glazemother: shields for whoever stands in front. What of them nobody broke, she takes back and mends with */
import {
	applyBuff,
	at,
	type AbilityAiView,
	type BuffDef,
	type BuffInstance,
	defineComponent,
	defineHook,
	type EffectDef,
	type Entity,
	heroState,
	landEffects,
	removeBuff,
	statsOf,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { along, great, innate, self, spot } from '../kit'
import type { HeroPart } from './part'

/** A brick of Firewall's wall */
const WALL = 'rc.kilnwall'
const SKIN = 'rc.reskinned'
const SHERD = 'rc.sherd'
/** What of an unbroken shield comes back as health */
const MENDS = 0.5
/** What she fires a second time: how far back the harm goes, how much of it comes back as glaze, and how long that takes to crack away */
const REFIRED = 'rc.refired'
const FIRING = { back: 4, share: [0.6, 0.8, 1], abilityPower: 0.5, cracks: 4, every: 0.5 }

/** What a hero was hurt by of late, blow by blow: what Second Firing is made of */
const harmed = defineComponent<{ at: number; amount: number }[]>({ id: 'rc.harmed' })
/** The health a hero lost in the last seconds, whatever they got back since */
export const harmOf = (world: World, hero: Entity): number =>
	(hero.get(harmed) ?? []).reduce((sum, one) => (world.time - one.at <= FIRING.back ? sum + one.amount : sum), 0)
/** Her own, all over the map */
export const herOwn = (world: World, oma: Entity): Entity[] =>
	[...world.units.values()].filter((one) => one.alive && one.has(heroState) && world.areAllies(oma.owner, one.owner))

const unit: UnitTypeDef = {
	id: 'glazemother',
	name: 'Oma',
	description: 'She threw the first of them on her wheel, and has outlived most.',
	kind: 'unit',
	radius: 0.55,
	tags: ['hero', 'support'],
	stats: {
		health: 630,
		healthRegen: 1.5,
		mana: 380,
		manaRegen: 2.3,
		attackDamage: 54,
		attackSpeed: 0.63,
		attackRange: 1.4,
		armor: 34,
		magicResist: 32,
		moveSpeed: 4.2
	},
	sight: 13,
	attacks: [{ damagePoint: 0.45, acquisitionRange: 6 }],
	hero: {
		growth: { stats: { health: 98, mana: 46, attackDamage: 3.1, armor: 4.3, magicResist: 1.5, healthRegen: 0.14, manaRegen: 0.14 } },
		learns: ['potsherd', 'secondskin', 'firewall', 'secondfiring'],
		innate: 'staples'
	}
}

/** What a shard does as it is set off, and what a glaze does as it breaks: told in code, for neither happens as it is cast */
const SET_OFF: EffectDef[] = [
	{ type: 'damage', amount: [80, 130, 180, 230], scaling: { abilityPower: 0.6 } },
	{ type: 'buff', buff: 'rc.slowed', duration: 1.75 }
]
const SPLINTERS: EffectDef[] = [{ type: 'damage', amount: [60, 95, 130, 165], scaling: { abilityPower: 0.4 }, radius: 2.6, affects: 'enemies' }]

/** The computer glazes a hero with somebody at them, the worst off first, and no one who stands about */
function inTheThick({ registry, enemies, friends }: AbilityAiView) {
	const [one] = friends
		.filter((friend) => registry.unit(friend.type).hero && !friend.buffs?.includes(SKIN))
		.filter((friend) => enemies.some((enemy) => (enemy.x - friend.x) ** 2 + (enemy.z - friend.z) ** 2 < 36))
		.sort((a, b) => a.health / (a.maxHealth ?? a.health) - b.health / (b.maxHealth ?? b.health))
	return one ? { point: { x: one.x, z: one.z }, target: one.id } : null
}

const abilities = [
	innate({
		id: 'staples',
		name: 'Staples',
		description: 'A shield of hers that nobody broke heals for half of what is left of it',
		effects: []
	}),
	along({
		id: 'potsherd',
		name: 'Potsherd',
		description: 'A shard that sticks in the first enemy it hits for 5 seconds. The next ally to hit them sets it off: {burst} damage, and a slow',
		values: { burst: { amount: [80, 130, 180, 230], scaling: { abilityPower: 0.6 } } },
		hotkey: 'Q',
		range: 8.5,
		manaCost: [50, 55, 60, 65],
		cooldown: [9, 8, 7, 6],
		effects: [{ type: 'missile', speed: 18, distance: 8.5, radius: 0.45, pierce: false, kinds: ['unit'], effects: [{ type: 'buff', buff: SHERD }] }]
	}),
	{
		...self({
			id: 'secondskin',
			name: 'Second Skin',
			description:
				'Glazes an ally or herself for 4 seconds: it takes the next {shield} for them. As it breaks it goes in splinters: {splinters} to every enemy near',
			values: {
				splinters: { amount: [60, 95, 130, 165], scaling: { abilityPower: 0.4 } },
				shield: { amount: [90, 145, 200, 255], scaling: { abilityPower: 0.55 } }
			},
			hotkey: 'W',
			range: 7,
			manaCost: [60, 70, 80, 90],
			cooldown: [11, 10, 9, 8],
			effects: [{ type: 'buff', buff: SKIN }]
		}),
		target: 'unit' as const,
		targets: { allies: true, self: true, kinds: ['unit' as const] },
		ai: inTheThick
	},
	spot({
		id: 'firewall',
		name: 'Firewall',
		description: 'A wall of hot brick for 4 seconds: nobody walks through it and nothing flies through it, and it burns enemies beside it',
		hotkey: 'E',
		range: 7,
		manaCost: 80,
		cooldown: [20, 18, 16, 14],
		effects: [
			{ type: 'spawn', unit: WALL, duration: 4, line: { count: 5, length: 5, across: true } },
			{
				type: 'zone',
				radius: 2.8,
				duration: 4,
				affects: 'enemies',
				effects: [{ type: 'damage', amount: [5, 8, 11, 14], scaling: { abilityPower: 0.03 }, radius: 2.8, affects: 'enemies' }]
			}
		]
	}),
	great(
		self({
			id: 'secondfiring',
			name: 'Second Firing',
			description:
				'Every hero of hers on the whole map: {share}% of the health they lost in the last 4 seconds is fired back onto them as a shield, and {more} on top. It cracks away over 4 seconds. Whoever was not hurt gets nothing',
			values: { share: { amount: FIRING.share.map((share) => share * 100) }, more: { amount: 0, scaling: { abilityPower: FIRING.abilityPower } } },
			hotkey: 'R',
			cooldown: [110, 95, 80],
			castTime: 0.4,
			// (who was hurt, and how much: the hook below)
			effects: []
		})
	)
]

const buffs: BuffDef[] = [
	{ id: SHERD, name: 'Potsherd', description: 'The next of them to hit sets it off', harmful: true, duration: 5, stacking: 'refresh' },
	{
		id: SKIN,
		name: 'Second Skin',
		description: 'Takes the damage, and goes in splinters as it breaks',
		duration: 4,
		stacking: 'refresh',
		shield: [90, 145, 200, 255],
		shieldScaling: { abilityPower: 0.55 }
	},
	{
		id: REFIRED,
		name: 'Second Firing',
		description: 'Their own hurt, fired into a shield. It cracks away',
		duration: FIRING.cracks,
		stacking: 'refresh',
		shield: 1,
		onTick: {
			every: FIRING.every,
			run(_world, _carrier, buff) {
				const left = ((buff.data?.whole as number | undefined) ?? 0) * (1 - buff.elapsed / FIRING.cracks)
				buff.shield = Math.max(0, Math.min(buff.shield ?? 0, left))
			}
		}
	}
]

/** What one of hers left on somebody does now, in her name, where they stand */
function goesOff(world: World, oma: Entity, on: Entity, buff: BuffInstance, ability: string, effects: EffectDef[]): void {
	removeBuff(world, on, buff.id)
	landEffects({ world, caster: oma, ability: world.registry.ability(ability), level: buff.level, target: on, point: { ...on.pos } }, effects)
}

/** The harm of each of hers goes back onto them as a glaze */
function firesAgain(world: World, oma: Entity, level: number): void {
	const more = statsOf(world, oma).abilityPower * FIRING.abilityPower
	for (const one of herOwn(world, oma)) {
		const harm = harmOf(world, one)
		if (harm < 1) continue
		const glaze = applyBuff(world, one, REFIRED, undefined, oma, level, 'secondfiring')
		if (!glaze) continue
		glaze.shield = harm * at(FIRING.share, level) + more
		glaze.elapsed = 0
		glaze.data = { whole: glaze.shield }
	}
}

export const oma: HeroPart = {
	unit,
	build: 'magic',
	abilities,
	buffs,
	units: [
		{
			id: WALL,
			name: 'Firewall',
			kind: 'building',
			radius: 0.55,
			footprint: { w: 1, d: 1 },
			tags: ['thing'],
			stats: { health: 1 },
			sight: 1,
			invulnerable: true,
			ignored: true,
			supply: 0,
			corpse: false,
			blocksMissiles: 'all'
		}
	],
	looksAs: { [WALL]: 'kilnwall' },
	components: [harmed],
	hooks: [
		defineHook({
			hook: 'afterCast',
			id: 'rc.oma.fires',
			run(world, { caster, ability, level }) {
				if (ability.id === 'secondfiring') firesAgain(world, caster, level)
			}
		}),
		defineHook({
			hook: 'afterDamage',
			id: 'rc.oma.harm',
			run(world, { target, taken }) {
				if (taken <= 0 || !target.has(heroState)) return
				const late = (target.get(harmed) ?? []).filter((one) => world.time - one.at <= FIRING.back)
				target.set(harmed, [...late, { at: world.time, amount: taken }])
			}
		}),
		defineHook({
			hook: 'buffEnd',
			id: 'rc.oma.staples',
			run(world, { entity, buff, expired }) {
				// (what is fired twice has nothing left over: it cracks to the end)
				if (!expired || !buff.shield || !entity.alive || buff.id === REFIRED) return
				const giver = world.get(buff.source)
				if (giver?.def.id === unit.id) world.heal(entity, buff.shield * MENDS, giver)
			}
		}),
		defineHook({
			hook: 'afterDamage',
			id: 'rc.oma.breaks',
			run(world, { target, source }) {
				if (!target.alive || !target.buffs.length) return
				const skin = target.buffs.find(({ id }) => id === SKIN)
				const glazer = skin?.shield === 0 ? world.get(skin.source) : undefined
				if (skin && glazer?.alive) goesOff(world, glazer, target, skin, 'secondskin', SPLINTERS)
				const sherd = source && target.buffs.find(({ id }) => id === SHERD)
				const thrower = sherd && world.get(sherd.source)
				// (not she herself: it takes two)
				if (sherd && thrower?.alive && source !== thrower && world.areAllies(source.owner, thrower.owner))
					goesOff(world, thrower, target, sherd, 'potsherd', SET_OFF)
			}
		})
	],
	systems: [
		{
			// the engine's walls stop the missiles of abilities; this one stops arrows too, either side's
			name: 'rc.oma.wall',
			update(world, dt) {
				if (!world.projectiles.length) return
				const walls = [...world.entities.values()].filter((one) => one.alive && one.def.id === WALL)
				if (!walls.length) return
				for (let i = world.projectiles.length - 1; i >= 0; i--) {
					const shot = world.projectiles[i]
					const reach = 0.55 + shot.speed * dt * 0.5
					// (one shot from right behind the wall, away from it, is not stopped)
					const meets = (wall: Entity) =>
						(wall.pos.x - shot.x) ** 2 + (wall.pos.z - shot.z) ** 2 <= reach * reach &&
						(wall.pos.x - shot.x) * (shot.tx - shot.x) + (wall.pos.z - shot.z) * (shot.tz - shot.z) > 0
					if (walls.some(meets)) world.projectiles.splice(i, 1)
				}
			}
		}
	]
}
