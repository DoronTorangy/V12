/**
 * The numbers and words that come off a fight. Only what the player's own hero does, takes or earns: everybody's would be soup. What kind of damage it is
 * is in the colour, how much in the size; a burn ticking is one number that counts up. Each def is made once, as what makes two of them one number is the def
 */
import type { FloatDef, FloatInput, FloatMotion, FloatSet, GameClientApi, GameFramePhase } from '@v12-engine/client'
import type { BuffDef } from '@v12-engine/engine'
import { HERO_IDS } from '../heroes/index'
import { ownHero } from './hand'

const COIN = '/images/icons/resources/gold.webp'
/** An ability's ticks and its parts within so many seconds are one number */
const TOGETHER = 0.45
const POPS: FloatMotion = { pop: { from: 1.7, seconds: 0.16, ease: 'outBack' } }
const PULSE: FloatMotion = { pop: { from: 1.3, seconds: 0.14, ease: 'outQuad' } }
const INK = { color: 'rgba(12, 8, 6, 0.92)', width: 4 }

/** Blows stand each for itself, one after the other; what an ability does adds up, by the ability */
const byAbility = ({ event, entity }: FloatInput): string | undefined =>
	event?.type === 'damage' && !event.attack ? `${entity?.id} ${event.ability ?? event.source}` : undefined

const dealt = (color: string, more: Partial<FloatDef> = {}): FloatDef => ({
	style: { color, size: 21, weight: 800, stroke: INK },
	merge: { key: byAbility, window: TOGETHER, countUp: 0.2, pulse: PULSE },
	motion: [{ arc: { x: 34, height: 1.1 }, ease: 'outQuad' }, { scaleBy: { small: 20, big: 500, most: 1.6 } }, POPS],
	offset: { y: -24 },
	seconds: 0.95,
	spread: 16,
	most: 24,
	within: 40,
	...more
})
const DEALT = { physical: dealt('#ff8a4a'), magic: dealt('#a59bff'), true: dealt('#ffffff') }
const crit = (color: string): FloatDef =>
	dealt(color, {
		text: '{amount}!',
		style: { color, size: 31, weight: 900, stroke: { ...INK, width: 5 } },
		motion: [{ rise: 1.3, ease: 'outQuad' }, { pop: { from: 2.3, seconds: 0.24, ease: 'outBack' } }, { shake: { amount: 4, seconds: 0.2 } }],
		seconds: 1.2
	})
const CRIT = { physical: crit('#ffb03a'), magic: crit('#c9a8ff'), true: crit('#ffffff') }
const TAKEN: FloatDef = {
	text: '-{amount}',
	style: { color: '#ff4d42', size: 19, weight: 800, stroke: INK },
	merge: { key: byAbility, window: TOGETHER, countUp: 0.2, pulse: PULSE },
	motion: [{ arc: { x: -38, height: 0.7 }, ease: 'outQuad' }, { scaleBy: { small: 20, big: 400, most: 1.5 } }, POPS],
	offset: { x: -20, y: -22 },
	seconds: 0.9,
	spread: 12,
	most: 14
}
const HEALED: FloatDef = {
	text: '+{amount}',
	style: { color: '#6df07e', size: 19, weight: 800, stroke: INK },
	merge: { key: 'entity+kind', window: 0.9, countUp: 0.3, pulse: PULSE },
	motion: [{ rise: 1, ease: 'outQuad' }, POPS],
	seconds: 1.1,
	offset: { x: 22, y: -24 }
}
const GOLD: FloatDef = {
	text: '+{amount}',
	style: { color: '#ffd84a', size: 22, weight: 800, stroke: INK, icon: COIN },
	motion: [{ bounce: { height: 0.55, times: 2, seconds: 0.7 } }, POPS, { rise: 0.7 }],
	seconds: 1.3
}
const EARNED: FloatDef = {
	text: '+{amount} xp',
	style: { color: '#cda6ff', size: 14, weight: 700, stroke: INK },
	merge: { key: 'entity+kind', window: 1.2, countUp: 0.4 },
	motion: [{ rise: 0.8, ease: 'outQuad' }],
	offset: { x: 94, y: 14 },
	seconds: 1.2
}
const MANA: FloatDef = {
	text: '+{amount}',
	style: { color: '#62b4ff', size: 17, weight: 800, stroke: INK },
	merge: { key: 'entity+kind', window: 1, countUp: 0.3 },
	motion: [{ rise: 0.9, ease: 'outQuad' }, POPS],
	offset: { x: -40, y: -24 },
	seconds: 1.1
}
const MISS: FloatDef = {
	text: 'Miss',
	style: { color: '#d6d2c8', size: 17, weight: 700, stroke: INK },
	motion: [{ rise: 0.8, ease: 'outQuad' }, POPS],
	seconds: 0.9,
	within: 30
}
const LEVEL: FloatDef = {
	text: 'Level up!',
	style: { color: '#ffe07a', size: 27, weight: 900, stroke: { ...INK, width: 5 } },
	motion: [{ bounce: { height: 0.6, times: 3, seconds: 1.2 } }, { pop: { from: 0.3, seconds: 0.3, ease: 'outBack' } }],
	offset: { y: -66 },
	seconds: 2
}

const word = (text: string, color: string): FloatDef => ({
	text,
	style: { color, size: 20, weight: 800, stroke: INK },
	// (said once for what several effects of one blow do)
	merge: { key: 'entity', window: 0.6, countUp: false },
	motion: [{ bounce: { height: 0.35, times: 2, seconds: 0.5 } }, { pop: { from: 0.4, seconds: 0.2, ease: 'outBack' } }],
	offset: { y: -44 },
	seconds: 1.2
})
const WORDS = {
	thrown: word('Thrown up!', '#ffd75e'),
	stunned: word('Stunned!', '#ffd75e'),
	charmed: word('Charmed!', '#ff9ad8'),
	feared: word('Afraid!', '#c79bff'),
	taunted: word('Taunted!', '#ff8a6a'),
	silenced: word('Silenced', '#c8b4ff'),
	rooted: word('Rooted', '#a8e07a'),
	disarmed: word('Disarmed', '#e0c8a0'),
	slowed: word('Slowed', '#9adcf2'),
	immune: word('Immune', '#ffffff')
}
const first = (value: unknown): number => (Array.isArray(value) ? Number(value[0]) : typeof value === 'number' ? value : 0)

/** The word for what a state does to who is in it: the hardest of it alone */
export function wordOf(buff: BuffDef): keyof typeof WORDS | undefined {
	if (!buff.harmful) return buff.invulnerable === true || buff.spellImmune === true ? 'immune' : undefined
	if (buff.airborne) return 'thrown'
	if (buff.stun === true || buff.suppress) return 'stunned'
	if (buff.control === 'charm') return 'charmed'
	if (buff.control === 'fear') return 'feared'
	if (buff.control === 'taunt') return 'taunted'
	if (buff.silence) return 'silenced'
	if (buff.root === true) return 'rooted'
	if (buff.disarm === true) return 'disarmed'
	return first(buff.percent?.moveSpeed) < 0 ? 'slowed' : undefined
}

/** Whether the player's hero, or what they called, did it */
const byMine = ({ source, state }: FloatInput): boolean => source !== undefined && state?.get(source)?.owner === state?.playerId
const onMyHero = ({ entity, state }: FloatInput): boolean => !!entity && entity.owner === state?.playerId && HERO_IDS.includes(entity.def.id)
const onHero = ({ entity }: FloatInput): boolean => !!entity && HERO_IDS.includes(entity.def.id)
type Kind = keyof typeof DEALT
const kindOf = ({ event }: FloatInput): Kind => {
	const kind = event?.type === 'damage' ? event.damageType : 'physical'
	return kind in DEALT ? (kind as Kind) : 'physical'
}
const worth = ({ amount = 0 }: FloatInput) => amount >= 1

export const floats: FloatSet = {
	damage: (input) => (byMine(input) && worth(input) ? DEALT[kindOf(input)] : null),
	damageTaken: (input) => (onMyHero(input) && worth(input) ? TAKEN : null),
	crit: (input) => (onMyHero(input) ? TAKEN : byMine(input) && worth(input) ? CRIT[kindOf(input)] : null),
	// (a little of it all the time is the bar's to show)
	heal: (input) => ((onMyHero(input) || (byMine(input) && onHero(input))) && (input.amount ?? 0) >= 5 ? HEALED : null),
	miss: MISS,
	xp: (input) => (onMyHero(input) && worth(input) ? EARNED : null),
	mana: (input) => (onMyHero(input) && (input.amount ?? 0) >= 5 ? MANA : null),
	bounty: (input) => (worth(input) ? GOLD : null),
	levelUp: (input) => (onMyHero(input) ? LEVEL : null),
	buff: (input) => {
		if (!onMyHero(input) && !(byMine(input) && onHero(input))) return null
		const { registry } = input.state!
		const id = String(input.params?.buff)
		const said = registry.buffs.has(id) ? wordOf(registry.buff(id)) : undefined
		return said ? WORDS[said] : null
	}
}

const SHIELD: FloatDef = { ...HEALED, style: { ...HEALED.style, color: '#f3f7ff' }, text: '+{amount} shield', offset: { y: -40 } }
const BLOCKED: FloatDef = {
	text: 'Blocked {amount}',
	style: { color: '#cfd6e2', size: 17, weight: 800, stroke: INK },
	merge: { key: 'entity', window: 0.8, countUp: 0.2, pulse: PULSE },
	motion: [{ arc: { x: 36, height: 0.6 }, ease: 'outQuad' }, POPS],
	offset: { y: -24 },
	seconds: 0.9
}
/** A shield comes and goes with no event of its own: what it was the last time it was looked, by game */
const shields = new WeakMap<object, number>()
export const shieldPhase: GameFramePhase = {
	name: 'rc.shield',
	run(_frame, client: GameClientApi) {
		const hero = ownHero(client)
		const now = Math.round(hero?.state.shield ?? 0)
		const before = shields.get(client.state) ?? now
		if (now === before && shields.has(client.state)) return
		shields.set(client.state, now)
		if (!hero || hero.health <= 0) return
		if (now >= before + 5) client.floats.show(SHIELD, { on: hero.id, amount: now - before })
		// (all of it gone at once may be its time that was up)
		else if (now < before && now > 0) client.floats.show(BLOCKED, { on: hero.id, amount: before - now })
	}
}
