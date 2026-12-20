import {
	cinematic,
	cinematicChoice,
	cinematicEnded,
	defineComponent,
	defineListener,
	defineObjective,
	defineSequence,
	defineTimer,
	enteredArea,
	entityDied,
	playCinematic,
	talk,
	wait,
	waitUntil,
	type World
} from '@v12-engine/engine'
import { ALLY, CINE, ENEMY, MSG, OBJ, PLAYER, SPEAKER, UNIT } from '../../../ids'
import type { WardenData } from '../../carry'
import { atDifficulty } from '../../difficulty'
import { rate, starsFor } from '../../rating'
import { duelEnded, sickCamp, sickTreated, startDuel } from '../../systems/duel'

/*
 * II.6 The Hill Moot (`campaign.md` Part 4, Book II; `book-two.md` §10): Year 7. No base, no fighting but the duel.
 * Edrin and Anneth go up among the five camps; Tomas and the Wardens wait at the Tor's foot by guest-right (sent back
 * if they come up) until Tomas is sent for. Harrow swears at the start. Moss wants its bog-fever treated: eight sick
 * (twelve on Ledger), Field Dressing on each. Tallow wants a duel: Tomas against Rook in the ring, won or lost (Edrin's
 * speech after a loss wins Tallow all the same); or, found by talking to Tallow's wife, Edrin refuses it and is
 * respected. Vesk wants the spire's iron left alone: a promise, or not yet. With three sworn Brannoc is faced at the
 * fire and Edrin says one of three things; none wins Redhand. Four sworn and Redhand faced: the outro, Redhand's fires
 * going out in the east
 */

/** The names the mission reads on its map (`campaign.md`, II.6's _Engine notes_) */
export const MOOT_NAMES = [
	'tor',
	'fire',
	'stone',
	'ring',
	'campHarrow',
	'campMoss',
	'campTallow',
	'campVesk',
	'campRedhand',
	'ysoltTent',
	'torFoot',
	'tomasCamp',
	'torRoad',
	'redhandAway',
	'tarin',
	'moss',
	'tallow',
	'tallowWife',
	'rook',
	'vesk',
	'brannoc',
	'ysolt',
	'edrin',
	'anneth',
	'tomas'
] as const

export const fourChiefs = defineObjective({ id: OBJ['warden.b2.moot.chiefs'], text: MSG['b2.moot.obj.chiefs'] })
export const mossFever = defineObjective({ id: OBJ['warden.b2.moot.moss'], text: MSG['b2.moot.obj.moss'], required: false })
export const tallowDuel = defineObjective({ id: OBJ['warden.b2.moot.tallow'], text: MSG['b2.moot.obj.tallow'], required: false })
export const veskIron = defineObjective({ id: OBJ['warden.b2.moot.vesk'], text: MSG['b2.moot.obj.vesk'], required: false })
export const faceRedhand = defineObjective({ id: OBJ['warden.b2.moot.redhand'], text: MSG['b2.moot.obj.redhand'] })
export const ysoltsTent = defineObjective({ id: OBJ['warden.b2.moot.ysolt'], text: MSG['b2.moot.obj.ysolt'], required: false })

/** The clans by their bit of `moot` (`WardenData`), and their names as the swearing says them */
export const CLANS = { harrow: 1, moss: 2, tallow: 4, vesk: 8, redhand: 16 } as const
export type Clan = keyof typeof CLANS
const NAMES: Record<Clan, string> = { harrow: 'Harrow', moss: 'Moss', tallow: 'Tallow', vesk: 'Vesk', redhand: 'Redhand' }

/** The numbers of the mission */
export const MOOT = {
	sick: 8,
	ledgerSick: 12,
	/** Rook stronger on Ledger */
	ledgerRook: 1.3,
	/** How near Edrin comes to hear Tallow's wife */
	wife: 4
}

type Phase = 'camps' | 'brannoc' | 'outro' | 'over'

export interface MootMission {
	active: boolean
	phase: Phase
	sworn: number
	words?: 'law' | 'dead' | 'future'
	duel?: 'won' | 'lost' | 'refused'
	dueling: boolean
	veskPromise: boolean
	asked: Clan[]
	said: string[]
}

export const mootMission = defineComponent<MootMission>({ id: 'warden.b2.moot', default: () => ({ active: false, phase: 'camps', sworn: 0, dueling: false, veskPromise: false, asked: [], said: [] }) })

const stateOf = (world: World) => world.state(mootMission)
const change = (world: World, to: Partial<MootMission>) => world.setState(mootMission, { ...stateOf(world), ...to })
const open = (world: World, id: string) => world.objectives.has(PLAYER, id) && world.objectives.get(PLAYER, id).status === 'open'
const say = (world: World, speaker: string, text: string | { key: string; params: Record<string, string> }, seconds = 4) =>
	world.dialog.say(PLAYER, { speaker, text, seconds })
const distance = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

function once(world: World, what: string): boolean {
	const { said } = stateOf(world)
	if (said.includes(what)) return false
	change(world, { said: [...said, what] })
	return true
}

/** How many clans have sworn */
export const swornCount = (world: World) => Object.values(CLANS).filter((bit) => stateOf(world).sworn & bit).length

/** A clan swears: its blood on the stone (a cinematic), its bit set, the count on the objective */
function swear(world: World, clan: Clan): void {
	const state = stateOf(world)
	if (state.sworn & CLANS[clan]) return
	change(world, { sworn: state.sworn | CLANS[clan] })
	playCinematic(world, CINE['b2.moot.swear'], { to: PLAYER, params: { chief: clan } })
	say(world, SPEAKER['warden.tarin'], { key: MSG['b2.moot.sworn.1'], params: { chief: NAMES[clan] } }, 4)
	if (open(world, fourChiefs.id)) world.objectives.progress(PLAYER, fourChiefs.id, Math.min(4, swornCount(world)))
	const done = { moss: mossFever, tallow: tallowDuel, vesk: veskIron } as const
	if (clan in done && open(world, done[clan as keyof typeof done].id)) world.objectives.complete(PLAYER, done[clan as keyof typeof done].id)
}

// ---- the sequences

const begin = defineSequence({ id: 'warden.b2.moot.begin', steps: [
	wait(0),
	cinematic(CINE['b2.moot.intro'], { to: PLAYER, hold: true, wait: 'ended' }),
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.anneth'], text: MSG['b2.moot.intro.1'], seconds: 3 },
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b2.moot.intro.2'], seconds: 3 }
	]),
	(world) => {
		swear(world, 'harrow')
		world.hint(PLAYER, MSG['b2.moot.hint.camps'], { seconds: 12 })
	}
] })

/** The duel in the ring: Tomas against Rook */
const theDuel = defineSequence({ id: 'warden.b2.moot.duel', steps: [
	cinematic(CINE['b2.moot.duel'], { to: PLAYER, hold: true, wait: 'ended' }),
	(world) => {
		const tomas = world.named('tomas')
		const rook = world.named('rook')
		if (!tomas?.alive || !rook?.alive) return
		startDuel(world, 'ring', tomas, rook)
		rook.order('attack', tomas)
	}
] })

/** Three sworn: Brannoc at the fire, Edrin's words, none winning him; then with four, the outro */
const atTheFire = defineSequence({ id: 'warden.b2.moot.fire', steps: [
	waitUntil((world) => stateOf(world).phase === 'brannoc'),
	cinematic(CINE['b2.moot.brannoc'], { to: PLAYER, hold: true, wait: 'ended' }),
	(world) => {
		const words = stateOf(world).words ?? 'law'
		change(world, { words })
		say(world, SPEAKER['warden.edrin'], MSG[`b2.moot.words.${words}.1`], 6)
	},
	wait(6),
	...talk(PLAYER, [{ speaker: SPEAKER['warden.brannoc'], text: MSG['b2.moot.brannoc.2'], seconds: 3 }]),
	(world) => {
		if (open(world, faceRedhand.id)) world.objectives.complete(PLAYER, faceRedhand.id)
		// Redhand rides off east in the night
		const away = world.map.point('redhandAway')
		const riders = [...world.index.ownedBy(ENEMY)].filter((each) => each.alive && each.def.kind === 'unit').map((each) => each.id)
		if (riders.length) world.issue({ type: 'order', player: ENEMY, entities: riders, order: { type: 'move', point: away } })
	},
	waitUntil((world) => swornCount(world) >= 4),
	(world) => {
		change(world, { phase: 'outro' })
		playCinematic(world, CINE['b2.moot.outro'], { to: PLAYER, hold: true, params: { sworn: String(swornCount(world)) } })
	},
	waitUntil((world) => stateOf(world).said.includes('outroEnded')),
	(world) => {
		change(world, { phase: 'over' })
		const state = stateOf(world)
		rate(world, starsFor([state.duel !== 'lost', state.veskPromise, state.said.includes('ysolt')]))
		for (const objective of [fourChiefs, mossFever, tallowDuel, veskIron, faceRedhand, ysoltsTent])
			if (open(world, objective.id)) world.objectives.complete(PLAYER, objective.id)
	}
] })

const vesksPrice = defineSequence({ id: 'warden.b2.moot.vesk', steps: [
	...talk(PLAYER, [{ speaker: SPEAKER['warden.vesk'], text: MSG['b2.moot.vesk.1'], seconds: 5 }]),
	cinematic(CINE['b2.moot.vesk'], { to: PLAYER, hold: true, wait: 'ended' }),
	(world) => {
		if (stateOf(world).veskPromise) {
			say(world, SPEAKER['warden.vesk'], MSG['b2.moot.vesk.2'], 3)
			swear(world, 'vesk')
		} else {
			say(world, SPEAKER['warden.vesk'], MSG['b2.moot.vesk.3'], 3)
			change(world, { asked: stateOf(world).asked.filter((each) => each !== 'vesk') })
		}
	}
] })

// ---- the listeners

/** Into the camps and the tent: each chief's want; Wardens on the Tor sent back to its foot */
const camps = defineListener({
	id: 'warden.b2.moot.camps',
	event: enteredArea,
	run(world, { area, entity }) {
		const state = stateOf(world)
		if (!state.active || entity.owner !== PLAYER) return
		if (area === 'tor' && (entity.def.id === UNIT.warden || (entity.def.id === UNIT.tomas && !state.dueling))) {
			world.place(entity, world.map.point('torFoot'))
			if (once(world, 'guest')) say(world, SPEAKER['warden.tarin'], MSG['b2.moot.guest.1'], 5)
			return
		}
		if (area === 'ring' && entity.def.id === UNIT.tomas && !state.duel && !state.dueling) {
			change(world, { dueling: true })
			world.sequences.start(theDuel)
			return
		}
		if (entity.def.id !== UNIT.edrin) return
		const ask = (clan: Clan) => {
			if (stateOf(world).asked.includes(clan)) return false
			change(world, { asked: [...stateOf(world).asked, clan] })
			return true
		}
		if (area === 'campMoss' && ask('moss')) {
			world.sequences.start(mossesSick)
		}
		if (area === 'campTallow' && ask('tallow')) {
			say(world, SPEAKER['warden.tallow'], MSG['b2.moot.tallow.1'], 5)
			world.hint(PLAYER, MSG['b2.moot.hint.duel'], { seconds: 10 })
		}
		if (area === 'campVesk' && !(state.sworn & CLANS.vesk) && ask('vesk')) world.sequences.start(vesksPrice)
		if (area === 'ysoltTent' && once(world, 'ysolt')) world.sequences.start(ysoltSings)
		if (area === 'tor' && state.phase === 'camps' && swornCount(world) >= 3) change(world, { phase: 'brannoc' })
	}
})

const mossesSick = defineSequence({ id: 'warden.b2.moot.moss', steps: [
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.moss'], text: MSG['b2.moot.moss.1'], seconds: 5 },
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b2.moot.moss.2'], seconds: 3 }
	]),
	(world) => world.hint(PLAYER, MSG['b2.moot.hint.fever'], { seconds: 10 })
] })

const ysoltSings = defineSequence({ id: 'warden.b2.moot.ysolt', steps: [
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.ysolt'], text: MSG['b2.moot.ysolt.1'], seconds: 6 },
		{ speaker: SPEAKER['warden.ysolt'], text: MSG['b2.moot.ysolt.2'], seconds: 6 }
	]),
	(world) => {
		if (open(world, ysoltsTent.id)) world.objectives.complete(PLAYER, ysoltsTent.id)
	}
] })

/** Moss's sick, each dressed; the last: Moss swears */
const sickDone = defineListener({
	id: 'warden.b2.moot.sickDone',
	event: sickTreated,
	run(world, { left }) {
		if (!stateOf(world).active || left > 0) return
		say(world, SPEAKER['warden.moss'], MSG['b2.moot.mossDone.1'], 4)
		swear(world, 'moss')
	}
})

/** Every second: Edrin by Tallow's wife after Tallow's ask, before any duel: the second way */
export const tallowsWife = defineTimer<object>({ id: 'warden.b2.moot.wife', run: (world) => {
	const state = stateOf(world)
	if (!state.active || state.duel || state.dueling || !state.asked.includes('tallow')) return
	const edrin = world.named('edrin')
	const wife = world.named('tallowWife')
	if (!edrin?.alive || !wife?.alive || distance(edrin.pos, wife.pos) > MOOT.wife || !once(world, 'wife')) return
	change(world, { duel: 'refused' })
	world.sequences.start(refused)
} })

const refused = defineSequence({ id: 'warden.b2.moot.refused', steps: [
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.tallowWife'], text: MSG['b2.moot.wife.1'], seconds: 6 },
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b2.moot.refused.1'], seconds: 4 },
		{ speaker: SPEAKER['warden.tallow'], text: MSG['b2.moot.refused.2'], seconds: 4 }
	]),
	(world) => swear(world, 'tallow')
] })

/** The duel ended: won, Tallow swears; lost, Edrin's speech, and Tallow swears all the same */
const duelOver = defineListener({
	id: 'warden.b2.moot.duelOver',
	event: duelEnded,
	run(world, { result }) {
		if (!stateOf(world).active) return
		change(world, { duel: result, dueling: false })
		world.sequences.start(result === 'won' ? duelWon : duelLost)
	}
})

const duelWon = defineSequence({ id: 'warden.b2.moot.duelWon', steps: [
	...talk(PLAYER, [{ speaker: SPEAKER['warden.tallow'], text: MSG['b2.moot.duelWon.1'], seconds: 4 }]),
	(world) => swear(world, 'tallow')
] })

const duelLost = defineSequence({ id: 'warden.b2.moot.duelLost', steps: [
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.tallow'], text: MSG['b2.moot.duelLost.1'], seconds: 3 },
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b2.moot.duelLost.2'], seconds: 5 }
	]),
	(world) => swear(world, 'tallow')
] })

/** The choices: Vesk's price; Edrin's words to Brannoc */
const chosen = defineListener({
	id: 'warden.b2.moot.chosen',
	event: cinematicChoice,
	run(world, { cinematic: id, question, choice }) {
		if (!stateOf(world).active) return
		if (id === CINE['b2.moot.vesk'] && question === 'vesk') change(world, { veskPromise: choice === 'promise' })
		if (id === CINE['b2.moot.brannoc'] && question === 'words' && ['law', 'dead', 'future'].includes(choice))
			change(world, { words: choice as MootMission['words'] })
	}
})

/** Edrin down: the mission lost */
const edrinFell = defineListener({
	id: 'warden.b2.moot.edrin',
	event: entityDied,
	run(world, { entity, reason }) {
		if (!stateOf(world).active || reason === 'removed' || entity.def.id !== UNIT.edrin || entity.owner !== PLAYER) return
		if (open(world, fourChiefs.id)) world.objectives.fail(PLAYER, fourChiefs.id, MSG['b2.edrinFell'])
	}
})

const outroOver = defineListener({
	id: 'warden.b2.moot.outroOver',
	event: cinematicEnded,
	run(world, { cinematic: id }) {
		if (stateOf(world).active && id === CINE['b2.moot.outro']) once(world, 'outroEnded')
	}
})

export const mootSequences = [begin, theDuel, atTheFire, vesksPrice, mossesSick, ysoltSings, refused, duelWon, duelLost]
export const mootListeners = [camps, sickDone, duelOver, chosen, edrinFell, outroOver]
export const mootTimers = [tallowsWife]
export const mootComponents = [mootMission]

/** What The Hill Moot carries on: who swore, Edrin's words, the duel, Vesk's promise */
export function mootCarry(world: World): Pick<WardenData, 'moot' | 'mootWords' | 'duel' | 'veskPromise'> {
	const state = stateOf(world)
	return { moot: state.sworn, mootWords: state.words ?? 'law', duel: state.duel ?? 'refused', veskPromise: state.veskPromise }
}

/** Gives the mission: once, as the world is made (`fresh`); a game loaded from a save has it all already */
export function moot(world: World, fresh: boolean, difficulty?: string, _data: Partial<WardenData> = {}): void {
	if (!fresh) return
	change(world, { active: true })
	const { objectives } = world
	objectives.add(PLAYER, fourChiefs, { progress: { value: 0, max: 4 } })
	for (const objective of [mossFever, tallowDuel, veskIron]) objectives.add(PLAYER, objective)
	objectives.add(PLAYER, faceRedhand)
	objectives.add(PLAYER, ysoltsTent)
	// a Moot: nobody fights, and nobody is anybody's enemy on the Tor
	for (const other of [ENEMY, ALLY]) world.sides.setRelation(PLAYER, other, 'neutral')

	// Moss's sick, in their camp
	const camp = world.map.regions.find((each) => each.name === 'campMoss')!.shape as { x: number; z: number }
	const count = atDifficulty(difficulty, { warden: MOOT.sick, ledger: MOOT.ledgerSick })
	const sick = Array.from({ length: count }, (_, i) =>
		world.spawn(UNIT.herder, ALLY, { x: camp.x - 5 + (i % 4) * 3, z: camp.z - 4 + Math.floor(i / 4) * 3 })
	)
	for (const each of sick) each.health = Math.round(each.maxHealth * 0.3)
	sickCamp(world, sick)
	// Rook stronger on Ledger
	const rook = world.named('rook')
	if (rook) {
		const strength = atDifficulty(difficulty, { warden: 1, ledger: MOOT.ledgerRook })
		rook.maxHealth = Math.round(rook.maxHealth * strength)
		rook.health = rook.maxHealth
	}

	world.timers.every(1, tallowsWife, { data: {} })
	for (const sequence of [begin, atTheFire]) world.sequences.start(sequence)
}
