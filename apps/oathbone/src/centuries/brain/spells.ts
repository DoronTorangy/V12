/**
 * When a computer uses what it has: every ability of every hero, the vows, and what items do. One line for each ability: how it is aimed, in which
 * moments it is for, and what else has to be so. What is not in the table is not used
 */
import { type AbilityDef, castRange, type Entity, hasBuff, inventorySlots, notReady, statsOf, type Vec2 } from '@v12-engine/engine'
import { far, towards, within } from './lanes'
import type { Mind } from './mind'
import { shareOf } from './sight'

/**
 * What the hero is at: all in on somebody (`kill`), hitting whom it can reach and no more (`trade`), getting away (`flee`), clearing a wave (`wave`) or a
 * camp (`camp`), or nothing in particular with nobody near (`calm`)
 */
export type Moment = 'kill' | 'trade' | 'flee' | 'wave' | 'camp' | 'calm'
const MOMENTS: Record<string, Moment> = { k: 'kill', t: 'trade', f: 'flee', w: 'wave', c: 'camp', i: 'calm' }

interface Now {
	mind: Mind
	hero: Entity
	moment: Moment
	/** Whom it is at: a hero, or a beast of a camp */
	target?: Entity
	/** Heroes of theirs in sight, the nearest first, and ours beside itself */
	foes: readonly Entity[]
	friends: readonly Entity[]
	/** What of a wave or a camp is near */
	crowd: readonly Entity[]
	def: AbilityDef
	level: number
	reach: number
}

interface Aim {
	point?: Vec2
	target?: number
}

interface Use {
	how: (now: Now) => Aim | undefined
	/** The moments it is for, a letter each */
	in: string
	/** Worth it only if */
	if?: (now: Now) => boolean
	/** Kept for what matters: the mana it leaves for it is looked after */
	great?: boolean
}

// ---- how it is aimed

/** Where somebody will be in so many seconds, and a little beside it: nobody aims perfectly at who walks */
function ahead(now: Now, one: Entity, seconds: number): Vec2 {
	const { mind } = now
	const moves = Math.abs(one.velocity.x) + Math.abs(one.velocity.z) > 0.5
	const off = () => (moves ? mind.rng.range(-mind.skill.aim, mind.skill.aim) : 0)
	return { x: one.pos.x + one.velocity.x * seconds + off(), z: one.pos.z + one.velocity.z * seconds + off() }
}

/** The one of a crowd with the most of it round it, where there are enough for an ability to be worth it */
function thickest({ crowd, hero, moment }: Now, reach: number, round: number): Entity | undefined {
	let best: Entity | undefined
	let most = moment === 'camp' ? 0 : 2
	for (const one of crowd) {
		if (!within(one.pos, hero.pos, reach)) continue
		const caught = crowd.filter((other) => within(other.pos, one.pos, round)).length
		if (caught > most) [best, most] = [one, caught]
	}
	return best
}
const inCrowd = ({ moment }: Now) => moment === 'wave' || moment === 'camp'

/** Whether somebody else of theirs stands in the line to a target, near enough to stop what flies there */
function blocked({ mind, hero }: Now, target: Entity, width: number): boolean {
	const length = far(hero.pos, target.pos) || 1
	const [dx, dz] = [(target.pos.x - hero.pos.x) / length, (target.pos.z - hero.pos.z) / length]
	return mind.hostile.some((one) => {
		if (one === target) return false
		const [x, z] = [one.pos.x - hero.pos.x, one.pos.z - hero.pos.z]
		const along = x * dx + z * dz
		return along > 0 && along < length && Math.abs(x * dz - z * dx) < width + one.def.radius
	})
}

/** Along a line, at whoever it is for. `first`: it stops at the first it meets, so nobody may stand before them */
const line =
	(reach: number, { first = false, speed = 14, width = 0.5 } = {}) =>
	(now: Now): Aim | undefined => {
		const one = inCrowd(now) ? thickest(now, reach, 2) : now.target
		if (!one || !within(one.pos, now.hero.pos, reach)) return undefined
		if (first && blocked(now, one, width)) return undefined
		return { point: ahead(now, one, 0.25 + far(one.pos, now.hero.pos) / speed) }
	}
/** All round itself: somebody has to be that near */
const round =
	(reach: number, heroes = 1) =>
	(now: Now): Aim | undefined => {
		const near = (one: Entity) => within(one.pos, now.hero.pos, reach + one.def.radius * 0.5)
		if (inCrowd(now)) return now.crowd.filter(near).length >= (now.moment === 'camp' ? 1 : 3) ? {} : undefined
		return now.foes.filter(near).length >= heroes ? {} : undefined
	}
/** On a place, a moment from now */
const place =
	(late: number, size = 2.5, reach = 0) =>
	(now: Now): Aim | undefined => {
		const most = reach || now.reach
		const one = inCrowd(now) ? thickest(now, most, size) : now.target
		if (!one || !within(one.pos, now.hero.pos, most + 0.5)) return undefined
		return { point: ahead(now, one, late) }
	}
/** At one enemy */
const one =
	(more = 0) =>
	(now: Now): Aim | undefined => {
		const target = inCrowd(now)
			? now.crowd.filter(({ pos }) => within(pos, now.hero.pos, now.reach + 0.5)).sort((a, b) => b.health - a.health)[0]
			: now.target
		return target && within(target.pos, now.hero.pos, now.reach + target.def.radius + more) ? { target: target.id, point: target.pos } : undefined
	}
/** On itself, at any distance */
const self = (): Aim => ({})
/** A jump or a run onto the target, when it is too far to hit and not so far that the jump falls short of it */
const into =
	(length: number) =>
	(now: Now): Aim | undefined => {
		if (!now.target) return undefined
		const gap = far(now.hero.pos, now.target.pos)
		const arm = now.mind.reach
		return gap > arm + 0.6 && gap < length + arm + 0.8 && now.mind.mayEnter(now.target.pos) ? { point: ahead(now, now.target, 0.2) } : undefined
	}
/** Away from who is after it, toward where it is safe */
const away = (now: Now): Aim | undefined => {
	const [foe] = now.foes
	if (!foe || !within(foe.pos, now.hero.pos, 6.5)) return undefined
	const back = towards(now.hero.pos, now.mind.safety(), 4)
	const off = towards(now.hero.pos, foe.pos, -4)
	return { point: { x: (back.x + off.x) / 2, z: (back.z + off.z) / 2 } }
}
/** Onto it, or away: whichever the moment is for */
const jump =
	(length: number) =>
	(now: Now): Aim | undefined =>
		now.moment === 'flee' ? away(now) : into(length)(now)
/** A short step to the side between two shots, or away */
const step = (now: Now): Aim | undefined => {
	if (now.moment === 'flee') return away(now)
	const { hero, target, mind } = now
	if (!target) return undefined
	const gap = far(hero.pos, target.pos)
	if (gap > mind.reach + 2.5) return undefined
	// nearer when it is out of reach, farther when they are on it
	if (gap > mind.reach + 0.3) return mind.mayEnter(target.pos) ? { point: target.pos } : undefined
	if (gap < mind.reach * 0.6) return { point: towards(hero.pos, target.pos, -3) }
	const turn = mind.rng.next() < 0.5 ? 1 : -1
	return { point: { x: hero.pos.x + (target.pos.z - hero.pos.z) * turn, z: hero.pos.z - (target.pos.x - hero.pos.x) * turn } }
}
/** At whoever of ours is worst off, itself too where it may */
const friend =
	(below: number, { own = false, hunted = true } = {}) =>
	(now: Now): Aim | undefined => {
		const { mind, hero, friends } = now
		const all = (own ? [hero, ...friends] : friends).filter(
			(ally) => within(ally.pos, hero.pos, now.reach + 1) && shareOf(ally) < below && (!hunted || mind.sight.foesNear(ally.pos, 8, 1).length > 0)
		)
		const worst = all.sort((a, b) => shareOf(a) - shareOf(b))[0]
		return worst && { target: worst.id, point: worst.pos }
	}
/** Between itself (or its own) and who comes */
const between = (now: Now): Aim | undefined => {
	const foe = now.target ?? now.foes[0]
	if (!foe || !within(foe.pos, now.hero.pos, now.reach + 1.5)) return undefined
	return { point: towards(now.hero.pos, foe.pos, Math.max(1.5, far(now.hero.pos, foe.pos) - 1.5)) }
}

// ---- what else has to be so

const hurt =
	(below: number) =>
	({ hero }: Now) =>
		shareOf(hero) < below
const close =
	(cells: number) =>
	({ hero, target, foes, moment }: Now) =>
		moment === 'camp' ? !!target && within(target.pos, hero.pos, cells) : foes.some(({ pos }) => within(pos, hero.pos, cells))
/** Enough of them for a great one, or somebody it would bring down */
const worth =
	(cells: number, below = 0.5) =>
	({ hero, target, foes }: Now) =>
		foes.filter(({ pos }) => within(pos, hero.pos, cells)).length >= 2 || (!!target && shareOf(target) < below)
const both =
	(...all: ((now: Now) => boolean)[]) =>
	(now: Now) =>
		all.every((each) => each(now))
const either =
	(...all: ((now: Now) => boolean)[]) =>
	(now: Now) =>
		all.some((each) => each(now))
const chases = ({ mind, hero, target, moment }: Now) => moment !== 'kill' || (!!target && !within(target.pos, hero.pos, mind.reach + 1.2))
const alliesHurt =
	(below: number, cells: number, many = 1) =>
	({ hero, friends }: Now) =>
		[hero, ...friends].filter((ally) => within(ally.pos, hero.pos, cells) && shareOf(ally) < below).length >= many
const flees = ({ moment }: Now) => moment === 'flee'
const held = ({ mind, hero }: Now) =>
	hero.buffs.some(({ id }) => {
		const buff = mind.world.registry.buff(id)
		return buff.harmful && (buff.root || buff.stun || ((buff.percent?.moveSpeed as number | undefined) ?? 0) < -0.2)
	})

const USES: Record<string, Use> = {
	// Orsen
	breaker: { how: round(2.9), in: 'ktwc' },
	hawser: { how: line(7.5, { width: 0.7 }), in: 'kt' },
	standfast: { how: self, in: 'kfc', if: both(close(4), hurt(0.8)) },
	highwater: { how: line(10), in: 'kf', if: either(worth(10), alliesHurt(0.4, 9)), great: true },
	// Aldrec
	keelcut: { how: line(4, { speed: 20 }), in: 'ktwc' },
	drownedlung: { how: one(), in: 'ktc' },
	kingsword: { how: self, in: 'kcf', if: close(6) },
	knee: { how: round(4.5), in: 'kf', if: worth(5, 0.6), great: true },
	// Maren
	longthrust: { how: line(5.3, { speed: 30 }), in: 'ktwc' },
	deadreef: { how: self, in: 'ktfc', if: both(close(4.5), hurt(0.85)) },
	vault: { how: jump(4.5), in: 'kf' },
	saltmarsh: { how: between, in: 'kf', if: either(worth(7, 0.45), flees), great: true },
	// Corm
	lid: { how: line(4, { speed: 20 }), in: 'ktwc' },
	glazeguard: { how: self, in: 'ktfc', if: both(close(5), hurt(0.85)) },
	roll: {
		how: (now) => (now.moment === 'flee' ? away(now) : line(8.5, { speed: 10 })(now)),
		in: 'kf',
		if: (now) => flees(now) || now.mind.mayEnter(now.target!.pos)
	},
	takenin: { how: (now) => friend(0.25)(now) ?? (now.moment === 'kill' && now.friends.length > 0 ? one(1)(now) : undefined), in: 'kf', great: true },
	// Liss
	through: { how: (now) => (now.moment === 'kill' || (now.target && now.mind.mayEnter(now.target.pos)) ? one()(now) : undefined), in: 'ktwc' },
	drawnveil: { how: self, in: 'ktfc', if: both(close(3.5), hurt(0.75)) },
	moontails: { how: round(3.1), in: 'ktwc' },
	onlydance: { how: one(), in: 'k', if: either(worth(7, 0.65), hurt(0.5)), great: true },
	// Bram
	antlertoss: { how: one(1.5), in: 'ktc' },
	gravemoss: { how: self, in: 'kcf', if: both(close(5), either(hurt(0.8), alliesHurt(0.6, 4))) },
	gatherhorn: { how: self, in: 'kfc', if: either(flees, close(8)) },
	stampede: { how: line(11, { speed: 15 }), in: 'k', if: worth(11, 0.6), great: true },
	// Ashka
	heartfire: { how: round(3), in: 'ktwc' },
	burntquills: { how: line(6.6), in: 'ktwcf' },
	cinderleap: { how: jump(5.5), in: 'kf' },
	phoenixfire: { how: self, in: 'kf', if: both(close(4), either(worth(5, 0.6), hurt(0.5))), great: true },
	// Vesh
	drawnblades: { how: line(3, { speed: 30 }), in: 'ktwc' },
	cocoon: { how: one(), in: 'ktfc' },
	webline: {
		how: (now) => (now.moment === 'camp' || (now.target && now.mind.mayEnter(now.target.pos)) ? one()(now) : undefined),
		in: 'kc',
		if: chases
	},
	redthread: { how: round(4), in: 'kf', if: either(worth(5, 0.6), hurt(0.4)), great: true },
	// Ghesh
	scythesnap: {
		how: (now) => (now.moment === 'flee' ? away(now) : now.mind.mayEnter(now.target!.pos) ? line(4.8, { speed: 14 })(now) : undefined),
		in: 'kcf'
	},
	deadbranch: { how: self, in: 'i', if: ({ mind }) => mind.lurks },
	shedhusk: { how: self, in: 'kf', if: both(close(6), either(flees, hurt(0.4))) },
	thicket: { how: place(0.3, 4), in: 'k', if: worth(9, 0.65), great: true },
	// Mother Rend
	ribstride: { how: (now) => (now.moment === 'kill' ? into(5)(now) : now.moment === 'flee' ? away(now) : line(4, { speed: 14 })(now)), in: 'kcf' },
	withchild: { how: one(), in: 'ktc' },
	heartscream: { how: line(5.2, { speed: 20 }), in: 'ktwc' },
	thelitter: { how: self, in: 'k', if: both(close(6), worth(7, 0.7)), great: true },
	// Torrun
	forklight: { how: one(), in: 'ktwc' },
	headwind: { how: between, in: 'kf', if: close(4.5) },
	skybreak: { how: place(0.8), in: 'ktwc' },
	tempest: { how: self, in: 'k', if: both(close(5.5), worth(7, 0.6)), great: true },
	// Vaela
	blackwater: { how: line(8.6), in: 'ktwc' },
	grasp: { how: place(0.4), in: 'ktc' },
	inkcloud: { how: place(0.3, 2.8), in: 'ktfw' },
	krakenrise: { how: place(0.6, 3), in: 'k', if: worth(9, 0.6), great: true },
	// Fusewick
	squib: { how: line(11, { first: true, speed: 16 }), in: 'ktwc' },
	kegtoss: { how: place(0.6), in: 'ktwc' },
	rockethop: { how: away, in: 'f' },
	grandfinale: { how: place(0.7, 3, 12), in: 'k', if: worth(13, 0.5), great: true },
	// Malcor
	splinter: { how: line(9), in: 'ktwc' },
	mirrorcourt: {
		how: (now) => (now.hero.abilities.find(({ id }) => id === 'mirrorcourt')?.recast ? (now.moment === 'flee' ? away(now) : undefined) : {}),
		in: 'kcf',
		if: close(8)
	},
	enthrall: { how: one(), in: 'kcf', if: (now) => now.moment !== 'camp' || (now.target?.health ?? 0) > 500 },
	eclipse: { how: round(5.5), in: 'kf', if: either(worth(6, 0.6), hurt(0.35)), great: true },
	// Skarneth
	coldclause: { how: line(7, { speed: 20 }), in: 'ktwc' },
	fairbargain: { how: one(), in: 'kt' },
	opengate: { how: (now) => (now.moment === 'flee' ? away(now) : into(5.5)(now)), in: 'kf', if: (now) => flees(now) || shareOf(now.hero) > 0.5 },
	nobodyleft: { how: self, in: 'k', if: close(8), great: true },
	// Harrow
	runthrough: { how: line(9.5), in: 'ktwc' },
	sealegs: { how: step, in: 'kcf' },
	reelin: { how: line(8, { width: 0.5 }), in: 'kt', if: ({ mind, moment }) => moment === 'kill' || mind.odds > 0.6 },
	lastiron: { how: one(), in: 'kt', if: ({ target }) => !!target && shareOf(target) < 0.35, great: true },
	// Ilka
	fanquill: { how: line(8.6), in: 'ktwc' },
	updraft: { how: place(0.7), in: 'ktf' },
	falconstep: { how: step, in: 'kcf' },
	arrowfall: { how: place(0.8, 4), in: 'k', if: worth(12, 0.55), great: true },
	// Cobb
	bothatonce: { how: line(4.2, { speed: 30 }), in: 'ktwcf' },
	slagladle: { how: place(0.3), in: 'ktwcf' },
	loadontherun: { how: step, in: 'kcf' },
	wholekeg: { how: self, in: 'k', if: both(close(6.5), worth(8, 0.75)), great: true },
	// Josk
	longshot: { how: line(13, { speed: 24 }), in: 'ktwc' },
	blanket: {
		how: self,
		in: 'if',
		if: ({ mind, moment, foes, hero }) => (moment === 'flee' ? !foes.some(({ pos }) => within(pos, hero.pos, 3.5)) : mind.lurks)
	},
	burrtrap: {
		how: (now) => (now.moment === 'calm' ? { point: now.mind.trapAt() } : between(now)),
		in: 'ktfi',
		if: ({ hero, moment }) => moment !== 'calm' || hero.mana > hero.maxMana * 0.6
	},
	onebreath: {
		how: one(),
		in: 'kt',
		if: ({ target, hero, foes }) => !!target && shareOf(target) < 0.45 && !foes.some(({ pos }) => within(pos, hero.pos, 5)),
		great: true
	},
	// Grin: lit while it is at somebody, put out after
	burningteeth: {
		how: ({ hero, foes, moment, crowd }) => {
			const near = moment === 'camp' ? crowd.length > 0 : foes.some(({ pos }) => within(pos, hero.pos, 7))
			return hasBuff(hero, 'rc.burningteeth') ? (near && shareOf(hero) > 0.3 ? undefined : {}) : near && shareOf(hero) > 0.45 ? {} : undefined
		},
		in: 'ktcfi'
	},
	bile: { how: line(7.6), in: 'ktwcf' },
	onallfours: { how: self, in: 'kf', if: either(flees, chases) },
	everylasttooth: {
		how: round(9),
		in: 'k',
		if: ({ target }) => !!target && ((target.buffs.find(({ id }) => id === 'rc.tooth')?.stacks ?? 0) >= 4 || shareOf(target) < 0.3),
		great: true
	},
	// Oma
	potsherd: { how: line(8, { first: true }), in: 'ktwc' },
	secondskin: { how: friend(0.85, { own: true }), in: 'ktf' },
	firewall: { how: between, in: 'kf', if: either(flees, alliesHurt(0.5, 7)) },
	secondfiring: { how: self, in: 'kft', if: either(alliesHurt(0.35, 7.5), alliesHurt(0.6, 7.5, 2)), great: true },
	// Sylie
	boneneedle: { how: line(8.6, { first: true }), in: 'ktwc' },
	moonwell: { how: (now) => friend(0.7, { own: true, hunted: false })(now), in: 'ktfi' },
	moonfall: { how: round(3.2), in: 'ktwcfi', if: (now) => now.moment !== 'calm' || alliesHurt(0.7, 3.2)(now) },
	moonrise: { how: self, in: 'kf', if: both(close(9), alliesHurt(0.27, 7)), great: true },
	// Ondrel
	longline: {
		how: (now) =>
			now.hero.abilities.find(({ id }) => id === 'longline')?.recast
				? now.mind.odds > 0.6 && now.moment === 'kill'
					? { point: now.target?.pos }
					: undefined
				: line(9, { first: true })(now),
		in: 'kt',
		if: ({ mind, moment }) => moment === 'kill' || mind.odds > 0.55
	},
	undertow: { how: place(0.7), in: 'ktwcf' },
	divingbell: { how: friend(0.3), in: 'kft' },
	openthesluice: { how: place(0.3, 4), in: 'k', if: worth(9, 0.55), great: true },
	// Ebbe
	thunderskin: { how: line(4.7, { speed: 30 }), in: 'ktwcf' },
	quickbeat: { how: self, in: 'kf', if: close(9) },
	namesspoken: { how: friend(0.75, { hunted: false }), in: 'ktfi' },
	therest: { how: round(6, 1), in: 'kf', if: either(worth(6.5, 0.5), alliesHurt(0.35, 8)), great: true },
	// Whist
	hush: { how: line(8.6), in: 'ktf' },
	whisper: { how: one(), in: 'kf' },
	borrowedface: { how: (now) => now.mind.faceToWear(), in: 'kfi', if: ({ hero, moment }) => moment !== 'calm' || hero.mana > hero.maxMana * 0.8 },
	whatyoureallyare: { how: self, in: 'k', if: worth(12, 0.6), great: true },

	// the vows
	'rc.slip': { how: jump(4.5), in: 'kf', if: (now) => (flees(now) ? shareOf(now.hero) < 0.35 : !!now.target && shareOf(now.target) < 0.2) },
	'rc.mend': { how: self, in: 'kft', if: alliesHurt(0.35, 7.5) },
	'rc.claim': {
		how: one(1),
		in: 'c',
		if: ({ target, mind }) => !!target && (target.health < 430 + 40 * mind.level ? target.health > 250 : target.health > 1400)
	},
	'rc.hobble': { how: one(), in: 'kf', if: either(flees, worth(7, 0.5)) },
	'rc.unbind': { how: self, in: 'kf', if: held },

	// what items do
	'rc.unseen': { how: self, in: 'kf', if: either(flees, chases) },
	'rc.stop': { how: self, in: 'kf', if: both(close(5), hurt(0.25)) },
	'rc.skip': { how: jump(4), in: 'kf' },
	'rc.chain': { how: one(), in: 'k' },
	'rc.light': { how: (now) => ({ point: now.mind.darkPlace() }), in: 'i' },
	'rc.horn': { how: self, in: 'kf', if: close(11) },
	'rc.tie': { how: friend(0.7), in: 'kt' },
	'rc.stitch': { how: friend(0.45, { own: true }), in: 'kft' },
	'rc.eat': { how: self, in: 'cit', if: (now) => shareOf(now.hero) < 0.65 && !hasBuff(now.hero, 'rc.fed') },
	'rc.drink': { how: self, in: 'k' },
	// what the traders have
	'rc.drinkred': { how: self, in: 'kfct', if: (now) => shareOf(now.hero) < 0.5 && !hasBuff(now.hero, 'rc.redphial') },
	'rc.drinkdeep': { how: self, in: 'kcti', if: ({ hero }) => hero.maxMana > 0 && hero.mana < hero.maxMana * 0.3 },
	'rc.oilfeet': { how: self, in: 'kf' },
	'rc.drinkbark': { how: self, in: 'kf', if: both(close(7), hurt(0.7)) },
	'rc.oilblade': { how: self, in: 'k' },
	'rc.salve': { how: self, in: 'f', if: flees },
	'rc.crow': { how: (now) => ({ point: now.mind.darkPlace() }), in: 'i' }
}
/** Those the table knows, for a test that nobody is forgotten */
export const known = new Set(Object.keys(USES))

/** The part of its mana a hero keeps when it is only clearing, or only trading */
const KEEPS: Record<Moment, number> = { kill: 0, flee: 0, trade: 0.35, wave: 0.55, camp: 0.3, calm: 0.5 }

/** Uses one thing that is ready and would do good now, if there is any and its hands are quick enough. True when it has */
export function useSomething(mind: Mind, moment: Moment, target?: Entity): boolean {
	const { hero, world, sight } = mind
	if (mind.rng.next() > mind.skill.hands * (moment === 'kill' || moment === 'flee' ? 1.4 : 1)) return false
	const foes = mind.noticed
	const friends = sight.ours.filter((ally) => ally !== hero && within(ally.pos, hero.pos, 14))
	const crowd = moment === 'camp' ? mind.camped : moment === 'wave' ? mind.hostile : []
	const now = { mind, hero, moment, target, foes, friends, crowd }
	const great = hero.def
		.hero!.learns.map((id) => hero.abilities.find((state) => state.id === id))
		.find((state) => state && USES[state.id]?.great && state.level > 0 && state.cooldown < 12)
	const spare = hero.maxMana * KEEPS[moment] + (great && moment !== 'kill' && moment !== 'flee' ? 100 : 0)
	const start = mind.rng.int(0, Math.max(0, hero.abilities.length - 1))
	for (let i = 0; i < hero.abilities.length; i++) {
		const state = hero.abilities[(start + i) % hero.abilities.length]
		const use = USES[state.id]
		if (!use || state.level < 1 || (state.cooldown > 0 && !state.recast) || state.charges === 0) continue
		if (![...use.in].some((letter) => MOMENTS[letter] === moment)) continue
		const def = world.registry.ability(state.id)
		const cost = Array.isArray(def.manaCost) ? (def.manaCost[state.level - 1] ?? 0) : (def.manaCost ?? 0)
		if (hero.mana - cost < (cost > 0 ? spare : 0)) continue
		const full = { ...now, def, level: state.level, reach: castRange(world, hero, def, state.level) }
		if (use.if && !use.if(full)) continue
		const aim = use.how(full)
		if (!aim || notReady(world, hero, def)) continue
		mind.cast(state.id, aim.point ?? hero.pos, aim.target)
		return true
	}
	for (const slot of hero.get(inventorySlots) ?? []) {
		const ability = slot && world.registry.item(slot.item).ability
		const use = ability ? USES[ability] : undefined
		if (!slot || !ability || !use || (slot.state?.cooldown ?? 0) > 0) continue
		if (![...use.in].some((letter) => MOMENTS[letter] === moment)) continue
		const def = world.registry.ability(ability)
		const full = { ...now, def, level: 1, reach: castRange(world, hero, def, 1) }
		if (use.if && !use.if(full)) continue
		const aim = use.how(full)
		if (!aim || notReady(world, hero, def, slot)) continue
		mind.useItem(slot.id, aim.point ?? hero.pos, aim.target)
		return true
	}
	return false
}

/** What a hero would do to somebody in the next few seconds with all it has ready: enough to say whether they would fall */
export function burst(mind: Mind, target: Entity): number {
	const { hero, world } = mind
	const [stats, theirs] = [statsOf(world, hero), statsOf(world, target)]
	const blows = (stats.attackDamage * (1 + stats.critChance) * stats.attackSpeed * 3.2 * 100) / (100 + theirs.armor)
	let spells = 0
	for (const { id, level, cooldown } of hero.abilities) {
		const use = USES[id]
		if (!use || level < 1 || cooldown > 0.5 || !use.in.includes('k') || !hero.def.hero!.learns.includes(id)) continue
		const def = world.registry.ability(id)
		if (def.target === 'none' && !use.great && !(def.effects ?? []).some(({ type }) => type === 'damage')) continue
		spells += (use.great ? 110 + 70 * level : 30 + 35 * level) + 0.45 * stats.abilityPower + 0.3 * stats.attackDamage
	}
	return blows + (spells * 100) / (100 + (theirs.armor + theirs.magicResist) / 2)
}
