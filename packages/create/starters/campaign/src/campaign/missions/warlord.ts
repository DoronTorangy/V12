import { cinematicChoice as cinematicChoiceEvent, enteredArea, entityDied } from '@v12-engine/engine'
import {
	applyBuff,
	areaShapeOf,
	cinematic,
	defineComponent,
	defineListener,
	defineObjective,
	defineSequence,
	MAP_NEUTRAL,
	playCinematic,
	talk,
	wait,
	waitFor,
	type World
} from '@v12-engine/engine'
import { guard, holdPosition, missionBrain } from '@v12-engine/engine/ai'
import { ALDRIC, BRANN, MSG, PLAYER, UNIT, ENEMY } from '../ids'

/*
 * Mission three, The Warlord: Aldric, as he left the siege (the campaign carries him: his level, his abilities, what
 * he bought), up the pass to Varga's hold. A trader on the way sells what he can carry. At the hold's gate the two
 * talk, and the player chooses: face Varga alone, his men standing down, or charge with everyone. Won when Varga
 * falls; lost when Aldric does; the prisoners in the cells are the optional one
 */

export const slayWarlord = defineObjective({ id: 'campaign.warlord', text: MSG.objectiveWarlord })
export const keepHero = defineObjective({ id: 'campaign.hero', text: MSG.objectiveHero })
export const freePrisoners = defineObjective({ id: 'campaign.prisoners', text: MSG.objectivePrisoners, required: false })

/** The areas of the map the rules watch: the hold's gate, where the talk is, and the cells */
const GATE = 'campaign.holdGate'
const CELLS = 'campaign.cells'
const REGIONS: [string, string][] = [
	[GATE, 'gate'],
	[CELLS, 'cells']
]

/** The cinematic of the talk, by its id in the view, and what the choice in it is called */
export const PARLEY = 'campaign.parley'
export const PARLEY_CHOICE = 'parley'

/**
 * What the player answered at the gate, kept in the world (so a save keeps it): what the campaign carries on as the
 * mission is won (`carry.ts`). Nothing for a talk skipped, or not had yet
 */
export const parley = defineComponent<{ choice?: 'duel' | 'charge' }>({ id: 'campaign.parley', default: () => ({}) })

/** Varga's men: they hold the hold, and his guard stays by him */
export const vargasMen = missionBrain({
	id: 'campaign.vargasMen',
	modules: [guard('warlord', { units: { named: ['guard1', 'guard2', 'guard3'] } }), holdPosition('hold')]
})

/** The briefing, and the trader pointed out */
export const passBriefing = defineSequence({ id: 'campaign.passBriefing', steps: [
	wait(0.5),
	...talk(PLAYER, [
		{ speaker: BRANN, text: MSG.passStart, seconds: 5 },
		{ speaker: BRANN, text: MSG.passShop, seconds: 5 }
	])
] })

/**
 * At the gate: the talk, as a cinematic the rules play for the player (`playCinematic`, handed who talks), the game
 * held while it plays. The choice in it comes back as a command of the player's (`cinematicChoice`), which
 * `theChoice` hears; a cinematic with no data to hand over is the `cinematic` step, waited for or not
 */
export const atTheGate = defineSequence({ id: 'campaign.atTheGate', steps: [
	waitFor(enteredArea, (_world, { area, entity }) => area === GATE && entity.owner === PLAYER),
	(world) => {
		const hero = world.named('hero')
		const warlord = world.named('warlord')
		playCinematic(world, PARLEY, { to: PLAYER, hold: true, params: { hero: hero?.id, warlord: warlord?.id } })
	}
] })

/** Varga's guards, by the names the map gives them */
const guards = (world: World) => ['guard1', 'guard2', 'guard3'].flatMap((name) => world.named(name) ?? [])

/**
 * The player's answer: a duel, and the guards stand down (neutral: they watch), Varga the stronger for it; a charge,
 * and the guards come for the hero at once. A choice skipped is no choice: they fight as they would
 */
export const theChoice = defineListener({
	event: cinematicChoiceEvent,
	id: 'campaign.theChoice',
	run(world, { cinematic: id, choice, player }) {
		if (id !== PARLEY || player !== PLAYER || !world.objectives.has(PLAYER, slayWarlord.id)) return
		const warlord = world.named('warlord')
		const hero = world.named('hero')
		world.state(parley).choice = choice === 'duel' ? 'duel' : 'charge'
		if (choice === 'duel') {
			for (const man of guards(world)) world.setOwner(man, MAP_NEUTRAL)
			if (warlord?.alive) applyBuff(world, warlord, 'rallied', 60)
			world.sequences.start(duel)
		} else {
			if (hero?.alive) for (const man of guards(world)) man.order('attack', hero)
			world.sequences.start(charge)
		}
	}
})

const duel = defineSequence({ id: 'campaign.duel', steps: talk(PLAYER, [{ speaker: ALDRIC, text: MSG.passDuel, seconds: 4 }]) })
const charge = defineSequence({ id: 'campaign.charge', steps: talk(PLAYER, [{ speaker: BRANN, text: MSG.passCharge, seconds: 4 }]) })

/** The prisoners' cells reached: they are the player's from then on */
export const cellsOpened = defineListener({
	event: enteredArea,
	id: 'campaign.cellsOpened',
	run(world, { area, entity }) {
		if (area !== CELLS || entity.owner !== PLAYER || !world.objectives.has(PLAYER, freePrisoners.id)) return
		if (world.objectives.get(PLAYER, freePrisoners.id).status !== 'open') return
		for (const prisoner of [...world.index.ownedBy(MAP_NEUTRAL)])
			if (prisoner.alive && prisoner.def.id === UNIT.prisoner) world.setOwner(prisoner, PLAYER)
		world.objectives.complete(PLAYER, freePrisoners.id)
		world.sequences.start(freed)
	}
})

const freed = defineSequence({ id: 'campaign.freed', steps: talk(PLAYER, [{ speaker: BRANN, text: MSG.passPrisoners, seconds: 4 }]) })

/**
 * Varga falls: the outro plays, the game held while it does, and then it is won (the end screen comes once the
 * outro is over, as the game stands still under it). Aldric falls: it is lost
 */
export const theEnd = defineSequence({ id: 'campaign.theEnd', steps: [
	waitFor(entityDied, (_world, { entity }) => entity.def.id === UNIT.warlord),
	wait(1.5),
	cinematic('campaign.outro', { hold: true }),
	wait(0.5),
	(world) => {
		const { objectives } = world
		objectives.complete(PLAYER, slayWarlord.id)
		objectives.complete(PLAYER, keepHero.id)
		if (objectives.get(PLAYER, freePrisoners.id).status === 'open') objectives.fail(PLAYER, freePrisoners.id)
	}
] })

export const heroFell = defineListener({
	event: entityDied,
	id: 'campaign.heroFell',
	run(world, { entity }) {
		if (entity.def.id !== UNIT.knight || entity.owner !== PLAYER || !world.objectives.has(PLAYER, keepHero.id)) return
		if (world.objectives.get(PLAYER, slayWarlord.id).status === 'open') world.objectives.fail(PLAYER, keepHero.id, MSG.heroFell)
	}
})

export const warlordSequences = [passBriefing, atTheGate, duel, charge, freed, theEnd]
export const warlordListeners = [theChoice, cellsOpened, heroFell]

/**
 * Gives the mission: once, as the world is made. On the campaign's difficulty (`MissionContext.difficulty`; normal from
 * the editor's Play here): on easy Varga starts worn, three quarters of his health; on hard a brute stands by him
 * besides his guard. The Red Hand's computer plays on it as well, which the campaign's scene sees to
 */
export function warlord(world: World, fresh: boolean, difficulty = 'normal'): void {
	if (!fresh) return
	const { objectives } = world
	objectives.add(PLAYER, slayWarlord)
	objectives.add(PLAYER, keepHero)
	objectives.add(PLAYER, freePrisoners)
	for (const [id, region] of REGIONS) {
		const shape = areaShapeOf({ region }, world.map.regions)
		if (shape) world.areas.add({ id, shape })
	}
	const purse = world.player(ENEMY).resources
	for (const key of Object.keys(purse)) purse[key] = 0
	const varga = world.named('warlord')
	if (varga && difficulty === 'easy') varga.health = Math.round(varga.maxHealth * 0.75)
	if (varga && difficulty === 'hard') world.spawn(UNIT.brute, { at: { x: varga.pos.x + 2, z: varga.pos.z + 1 }, owner: ENEMY, name: 'guard4' })
	world.computers.seat(ENEMY, { brain: vargasMen })
	world.sequences.start(passBriefing)
	world.sequences.start(atTheGate)
	world.sequences.start(theEnd)
}
