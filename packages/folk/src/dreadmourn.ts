/**
 * What the Dreadmarrow can do, unit by unit and hero by hero. All of it goes round the bodies on the field: who gets up (`dead/unburied.ts`),
 * for how long, and what is done to the living until they lie there too
 *
 * - Skarneth keeps every promise to the letter: a bargain that is fair, a gate that is open, and nobody left lying
 * - Mother Rend bears beasts, and those she bears them in are not asked
 * - Aldrec was a king: the dead do as he says, and the living kneel
 */
import {
	type AbilityDef,
	type BuffDef,
	defineEffect,
	defineHook,
	edgeDistance,
	type Entity,
	exactMath,
	hasBuff,
	type HookDef,
	statsOf,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { bodiesNear, gripOf, isUnburied, raiseNear, riseSoon, takeNearest } from './dead/unburied'
import { at, heroic, prey, supply, ultimate } from './heroes'
import { allies, always, around, blast, crowd, enemies, hurts, slow } from './races'

declare module '@v12-engine/engine' {
	interface EffectTypes {
		/** Up to `count` bodies within the `radius` of the caster get up for it at once, whoever stands over them; `free`: more than it could hold up otherwise */
		rouse: { count: number; free?: boolean }
		/** The nearest body within the `radius` is gone, and the caster has `amount` of its health back */
		gorge: { amount: number }
		/** So many of the caster's own next to it stand where it was aimed at; the caster stays */
		throughgate: { count: number }
	}
}

/** How much of each there is, for the tests and the balance */
export const DREAD = {
	/** What each time soured has one hurt more by, and how often it counts */
	soured: { more: 0.04, most: 5 },
	/** What one who was screamed at is hurt more by */
	rent: 0.2,
	/** The part of what it deals that comes back to one with a bargain */
	bargain: 0.6
} as const

export const dreadEffects = [
	defineEffect({
		type: 'rouse',
		run: ({ world, caster }, effect) => void raiseNear(world, caster.owner, caster.pos, Number(effect.radius), effect.count, { free: effect.free })
	}),
	defineEffect({
		type: 'gorge',
		run: ({ world, caster }, effect) => {
			const eaten = takeNearest(world, caster.pos, Number(effect.radius))
			if (!eaten) return
			world.heal(caster, effect.amount, caster)
			world.fx('gorged', { at: { x: eaten.x, z: eaten.z } })
		}
	}),
	defineEffect({
		type: 'throughgate',
		run: ({ world, caster, point }, effect) => {
			const from = { x: caster.pos.x, z: caster.pos.z }
			const gone = allies(world, caster, 4.5)
				.filter((one) => one.owner === caster.owner && !one.flying && !one.def.tags?.includes('worker'))
				.sort((a, b) => edgeDistance(caster, a) - edgeDistance(caster, b) || a.id - b.id)
				.slice(0, effect.count)
			for (const [i, one] of gone.entries()) {
				const turn = (i / gone.length) * Math.PI * 2
				const want = { x: point.x + exactMath.sin(turn) * 1.8, z: point.z + exactMath.cos(turn) * 1.8 }
				const spot = world.nav.closestPoint(want, 3)
				if (spot) world.place(one, spot)
			}
			world.fx('gate-shuts', { at: from })
		}
	})
]

/** Whom a caster would raise, if it can hold them up */
const rousing =
	(radius: number, least: number, alone = true): AbilityDef['autoAim'] =>
	(world, caster) => {
		if (bodiesNear(world, caster.pos, radius) < least) return null
		const { held, most } = gripOf(world, caster.owner)
		return (alone ? held + 2 <= most : enemies(world, caster, 12).length > 0) ? {} : null
	}
/** What one deals in a second */
const hitsFor = (world: World, one: Entity) => statsOf(world, one).attackDamage * statsOf(world, one).attackSpeed
const shoots = (one: Entity) => !!one.def.attacks?.[0]?.projectileSpeed
const isHero = (one: Entity) => one.def.tags?.includes('hero') ?? false

/** Behind their line, where those stand who can least do with company: only with somebody to take along */
const behind =
	(least: number): AbilityDef['autoAim'] =>
	(world, caster) => {
		if (allies(world, caster, 4).filter((one) => one.owner === caster.owner && !one.flying).length < least) return null
		let best: Vec2 | undefined
		let most = 5
		for (const one of enemies(world, caster, 12)) {
			if (edgeDistance(caster, one) < 5 || one.flying) continue
			const worth = enemies(world, caster, 14)
				.filter((other) => exactMath.hypot(other.pos.x - one.pos.x, other.pos.z - one.pos.z) < 3)
				.reduce((sum, other) => sum + (shoots(other) ? supply(other) * 1.5 : -supply(other) / 2), 0)
			if (worth > most) [most, best] = [worth, { x: one.pos.x, z: one.pos.z }]
		}
		return best ? { point: best } : null
	}

// ---- the units'

export const dreadAbilities: AbilityDef[] = [
	always({
		id: 'gaff',
		name: 'Gaff',
		description: 'Its hooks stay in: who it hits is slower for 3 seconds, and nothing heals them by more than half',
		effects: [{ type: 'onHit', effects: [{ type: 'buff', buff: 'gaffed' }] }]
	}),
	always({
		id: 'sourspit',
		name: 'Sourspit',
		description: `What it spits eats into armor: each hit has them hurt ${DREAD.soured.more * 100}% more by everyone, up to ${DREAD.soured.most} times`,
		effects: [{ type: 'onHit', effects: [{ type: 'buff', buff: 'soured', stack: true }] }]
	}),
	at({
		id: 'whisper',
		name: 'Whisper',
		description: 'It speaks with the voice of somebody they miss. One of them, no hero, walks to it for 3 seconds and does not lift a hand',
		range: 8,
		manaCost: 65,
		cooldown: 11,
		castTime: 0.5,
		autoAim: prey((_world, caster, one) =>
			isHero(one) || one.flying || edgeDistance(caster, one) < 2 ? 0 : supply(one) + (shoots(one) ? 3 : 0) - 1
		),
		effects: [{ type: 'buff', buff: 'beckoned' }]
	}),
	around(9, 0, {
		id: 'rouse',
		name: 'Rouse',
		description: 'Two of the bodies near get up at once, whoever stands over them',
		manaCost: 60,
		cooldown: 9,
		castTime: 0.7,
		autoAim: rousing(8, 1),
		effects: [{ type: 'rouse', radius: 8, count: 2 }]
	}),
	always({
		id: 'breach',
		name: 'Breach',
		description: 'It was made for gates: 60 more to a building with every blow',
		effects: [{ type: 'onHit', effects: [{ type: 'damage', amount: 60, kinds: ['building'] }] }]
	}),
	always({
		id: 'carrion',
		name: 'Carrion',
		description: 'It feeds as it tears: 9 of its health back with every hit',
		effects: [{ type: 'onHit', effects: [{ type: 'heal', amount: 9, on: 'caster' }] }]
	}),
	around(9, 0, {
		id: 'gorge',
		name: 'Gorge',
		description: 'Eats a body whole: 380 of its health back. Whoever that was does not get up',
		cooldown: 12,
		castTime: 0.7,
		autoAim: (world, caster) => (caster.health < caster.maxHealth * 0.6 && bodiesNear(world, caster.pos, 3.5) ? {} : null),
		effects: [{ type: 'gorge', radius: 3.5, amount: 380 }]
	}),
	always({
		id: 'tornsong',
		name: 'Tornsong',
		description: 'All the voices it has, at once: no Unburied who hears it rots',
		effects: [{ type: 'aura', buff: 'sungto', radius: 8 }]
	}),
	blast(2.8, 2, {
		id: 'outcry',
		name: 'Outcry',
		description: 'Every one of them screams: 85 to all within, who strike a quarter softer for 5 seconds',
		manaCost: 80,
		cooldown: 12,
		effects: [
			{ type: 'damage', amount: 85, radius: 2.8, affects: 'enemies', damageType: 'magic' },
			{ type: 'buff', buff: 'flinching', radius: 2.8, affects: 'enemies' }
		]
	}),
	around(4, 1, {
		id: 'duesday',
		name: 'Due Day',
		description:
			'What was promised comes due: for 9 seconds it strikes half as fast again and nothing holds it. Then 3 tenths of its health are asked back',
		cooldown: 30,
		castTime: 0.35,
		autoAim: (world, caster) => (caster.health < caster.maxHealth * 0.65 && enemies(world, caster, 5).length ? {} : null),
		effects: [{ type: 'buff', buff: 'due' }]
	})
]

// ---- the heroes'

const theirs: AbilityDef[] = [
	// ---- Skarneth, who keeps his word
	at({
		id: 'fairbargain',
		name: 'Fair Bargain',
		description: 'One of them signs, heroes too: for 8 seconds, six tenths of what they do to others is done to them',
		range: 8,
		manaCost: 60,
		cooldown: 10,
		castTime: 0.5,
		autoAim: prey((world, _caster, one) => (hasBuff(one, 'bargained') ? 0 : hitsFor(world, one) * (isHero(one) ? 1.5 : 1) - 8)),
		effects: [
			{ type: 'damage', amount: 80 },
			{ type: 'buff', buff: 'bargained' }
		]
	}),
	blast(3, 1, {
		id: 'opengate',
		name: 'Open Gate',
		description:
			'He opened a gate once, to save them. He has had the way of it since: 8 of his own next to him step out where he points, and the cold that comes with them is 110 to whoever stood there',
		range: 12,
		manaCost: 80,
		cooldown: 15,
		castTime: 0.7,
		autoAim: (world, caster, state) => behind(4)!(world, caster, state) ?? crowd(3, 2)!(world, caster, state),
		effects: [
			{ type: 'throughgate', count: 8 },
			{ type: 'damage', amount: 110, radius: 3.2, affects: 'enemies' },
			{ type: 'buff', buff: 'chilled', radius: 3.2, affects: 'enemies' }
		]
	}),
	ultimate(
		around(14, 0, {
			id: 'nobodyleft',
			name: 'Nobody Left Behind',
			description:
				'He promised that too. Up to 14 of the bodies near get up for him at once, whoever they were, and more than his own could ever hold up',
			castTime: 1.1,
			autoAim: rousing(13, 3, false),
			effects: [{ type: 'rouse', radius: 14, count: 14, free: true }]
		})
	),
	// ---- Mother Rend, who bears them
	at({
		id: 'withchild',
		name: 'With Child',
		description: 'One of them carries for her: 16 a second, 5 seconds long. Then two Rendlings find their way out, and three if it kills',
		range: 7,
		manaCost: 65,
		cooldown: 12,
		castTime: 0.45,
		autoAim: prey((_world, _caster, one) => (hasBuff(one, 'carrying') || one.flying ? 0 : 3 + supply(one) - (one.health / one.maxHealth) * 2)),
		effects: [{ type: 'buff', buff: 'carrying' }]
	}),
	around(5, 2, {
		id: 'heartscream',
		name: 'Heartscream',
		description: 'She calls the ones she lost: 90 to all before her, who are hurt a fifth more by everything for 6 seconds',
		target: 'point',
		range: 5,
		manaCost: 65,
		cooldown: 12,
		castTime: 0.55,
		autoAim: (world, caster) => {
			const near = enemies(world, caster, 5)
			return near.length > 1 ? { point: { x: near[0].pos.x, z: near[0].pos.z } } : null
		},
		effects: [
			{ type: 'damage', amount: 90, shape: 'cone', length: 7, angle: 1.7, affects: 'enemies' },
			{ type: 'buff', buff: 'rent', shape: 'cone', length: 7, angle: 1.7, affects: 'enemies' }
		]
	}),
	ultimate(
		around(8, 4, {
			id: 'thelitter',
			name: 'The Litter',
			description: 'All of them, now: 9 Rendlings for 20 seconds, and every beast of hers near strikes a third faster for 10',
			castTime: 1.1,
			effects: [
				{ type: 'spawn', unit: 'rendling', duration: 20, ring: { count: 9, radius: 2.6 } },
				{ type: 'buff', buff: 'mothered', radius: 9, affects: 'allies' }
			]
		})
	),
	// ---- Aldrec, who was king here
	at({
		id: 'drownedlung',
		name: 'Drowned Lung',
		description:
			'The harbour comes up in one of them: 32 a second for 4 seconds, no spell and hardly a blow. Whoever it kills is his before they have hit the ground',
		range: 7,
		manaCost: 65,
		cooldown: 11,
		castTime: 0.5,
		autoAim: prey((_world, _caster, one) =>
			hasBuff(one, 'drowning') ? 0 : supply(one) + (one.def.tags?.includes('caster') ? 3 : 0) + (one.health < 260 ? 3 : 0)
		),
		effects: [{ type: 'buff', buff: 'drowning' }]
	}),
	around(11, 1, {
		id: 'kingsword',
		name: 'King’s Word',
		description: 'Two bodies near get up to hear it. For 10 seconds every Unburied of his near walks and strikes as the living do, and does not rot',
		manaCost: 75,
		cooldown: 18,
		castTime: 0.6,
		autoAim: (world, caster) => {
			if (!enemies(world, caster, 11).length) return null
			const up = allies(world, caster, 9).filter((one) => isUnburied(one)).length
			return up + bodiesNear(world, caster.pos, 7) > 1 ? {} : null
		},
		effects: [
			{ type: 'rouse', radius: 7, count: 2 },
			{ type: 'buff', buff: 'ordered', radius: 10, affects: 'allies', where: (_context, one) => isUnburied(one) }
		]
	}),
	ultimate(
		around(6, 4, {
			id: 'knee',
			name: 'On Your Knees',
			description: 'You are in the presence of the king: 130 to every enemy near, and for 3 seconds none of them walks, strikes or casts',
			castTime: 1.05,
			effects: [
				{ type: 'damage', amount: 130, radius: 7, affects: 'enemies', layers: ['ground'] },
				{ type: 'buff', buff: 'kneeling', radius: 7, affects: 'enemies', layers: ['ground'] }
			]
		})
	)
]
export const dreadHeroAbilities: AbilityDef[] = theirs.map(heroic)

// ---- what is on them

export const dreadBuffs: BuffDef[] = [
	{ id: 'gaffed', name: 'Gaffed', harmful: true, duration: 3, stacking: 'refresh', ...slow(0.12) },
	{
		id: 'soured',
		name: 'Soured',
		description: 'Hurt more by everyone, for each',
		harmful: true,
		duration: 6,
		maxStacks: DREAD.soured.most,
		stacking: 'refresh'
	},
	{ id: 'beckoned', name: 'Beckoned', harmful: true, duration: 3, stacking: 'refresh', control: 'charm' },
	{ id: 'sungto', name: 'Tornsong', description: 'The Unburied who hear it do not rot' },
	{ id: 'flinching', name: 'Flinching', harmful: true, duration: 5, stacking: 'refresh', percent: { attackDamage: -0.25 } },
	{
		id: 'due',
		name: 'Due Day',
		duration: 9,
		unstoppable: true,
		percent: { attackSpeed: 0.5, moveSpeed: 0.15 },
		onRemove: (world, carrier, _instance, expired) => {
			if (expired) world.damage(carrier, carrier.maxHealth * 0.3, undefined, { damageType: 'true', ability: 'duesday' })
		}
	},
	{
		id: 'bargained',
		name: 'Fair Bargain',
		description: 'Most of what it does to others is done to it',
		harmful: true,
		duration: 8,
		stacking: 'refresh'
	},
	{ id: 'chilled', name: 'Chilled', harmful: true, duration: 2.5, stacking: 'refresh', ...slow(0.4, 0.2) },
	{
		id: 'carrying',
		name: 'With Child',
		harmful: true,
		duration: 5,
		stacking: 'refresh',
		onTick: hurts(16),
		onEnd: [{ type: 'spawn', unit: 'rendling', duration: 16, ring: { count: 2, radius: 0.8 } }],
		onCarrierDeath: [{ type: 'spawn', unit: 'rendling', duration: 16, ring: { count: 3, radius: 0.8 } }]
	},
	{ id: 'rent', name: 'Rent', description: 'Hurt a fifth more by everything', harmful: true, duration: 6, stacking: 'refresh' },
	{ id: 'mothered', name: 'Mothered', duration: 10, stacking: 'refresh', percent: { attackSpeed: 0.33 } },
	{
		id: 'drowning',
		name: 'Drowned Lung',
		harmful: true,
		duration: 4,
		stacking: 'refresh',
		silence: true,
		percent: { attackSpeed: -0.5 },
		onTick: hurts(32)
	},
	{
		id: 'ordered',
		name: 'King’s Word',
		duration: 10,
		stacking: 'refresh',
		percent: { attackSpeed: 0.3, moveSpeed: 0.3, attackDamage: 0.4 }
	},
	{ id: 'kneeling', name: 'On its knees', harmful: true, duration: 3, stacking: 'refresh', root: true, disarm: true, silence: true }
]

/** (what comes back to who struck a bargain is not a blow of its own) */
const settles = (world: World, debtor: Entity, amount: number) => {
	const bargain = debtor.buffs.find((buff) => buff.id === 'bargained')!
	const holder = world.get(bargain.source)
	world.damage(debtor, amount * DREAD.bargain, holder, { damageType: 'true', ability: 'fairbargain' })
}

export const dreadHooks: HookDef[] = [
	defineHook({
		hook: 'beforeDamage',
		id: 'folk.torn-open',
		run(_world, event) {
			const { buffs } = event.target
			if (!buffs.length) return
			const soured = buffs.find((buff) => buff.id === 'soured')
			if (soured) event.amount *= 1 + DREAD.soured.more * (soured.stacks ?? 1)
			if (hasBuff(event.target, 'rent')) event.amount *= 1 + DREAD.rent
		}
	}),
	defineHook({
		hook: 'afterDamage',
		id: 'folk.fair-bargain',
		run(world, { source, target, taken }) {
			if (source?.alive && source !== target && hasBuff(source, 'bargained') && world.areEnemies(source.owner, target.owner))
				settles(world, source, taken)
		}
	}),
	defineHook({
		hook: 'beforeHeal',
		id: 'folk.hooks-stay-in',
		run(_world, event) {
			if (hasBuff(event.target, 'gaffed')) event.amount *= 0.5
		}
	}),
	defineHook({
		hook: 'death',
		id: 'folk.drowned-are-his',
		run(world, { entity }) {
			const water = entity.buffs.find((buff) => buff.id === 'drowning')
			const king = water && world.get(water.source)
			if (king) riseSoon(world, entity, king.owner)
		}
	})
]
