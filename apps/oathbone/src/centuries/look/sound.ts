/**
 * What The Red Centuries sounds like: the campaign's folk, spells, land and music (`src/look/sounds.ts`), the abilities, items and structures that are
 * only here, and what is told to everybody at once: night, the bone, the door, a tower down
 */
import type { GameClientApi, GameFramePhase, GameView, SoundChooser } from '@v12-engine/client'
import { withSounds } from '../../look/sounds'
import type { MatchTold } from '../report'

/** The mode's own abilities, vows and items, each with a sound that is there already. What lands by itself is in `LANDS` */
const SPELLS: Record<string, string> = {
	// the top, the jungle
	hawser: 'reelin',
	keelcut: 'swing-heavy',
	longthrust: 'runthrough',
	deadreef: 'krakenrise',
	vault: 'rockethop',
	saltmarsh: 'standfast',
	lid: 'swing-heavy',
	roll: 'stampede',
	takenin: 'shell-closes',
	through: 'runthrough',
	ribstride: 'cinderleap',
	scythesnap: 'swing-claw',
	shedhusk: 'secondskin',
	thicket: 'rouse',
	onallfours: 'gorge',
	everylasttooth: 'outcry',
	bile: 'spore-shot',
	gravemoss: 'nightfall',
	deadbranch: 'tree-falls',
	// the middle
	drawnveil: 'fades',
	moontails: 'moonrise',
	onlydance: 'mirrorcourt',
	headwind: 'updraft',
	blackwater: 'water-shot',
	divingbell: 'bell',
	openthesluice: 'highwater',
	hush: 'whisper',
	borrowedface: 'whisper',
	whatyoureallyare: 'terrified',
	// the bottom
	burntquills: 'fanquill',
	sealegs: 'water-shot',
	burningteeth: 'lamp-lit',
	drawnblades: 'swing-blade',
	squib: 'rocket',
	splinter: 'hurler-shot',
	slagladle: 'fire-shot',
	loadontherun: 'press-iron',
	wholekeg: 'kegtoss',
	longshot: 'rifle',
	blanket: 'fades',
	burrtrap: 'placed',
	onebreath: 'rifle',
	falconstep: 'wing',
	bothatonce: 'shotgun',
	// the support
	coldclause: 'cold-shot',
	potsherd: 'throw',
	boneneedle: 'harpoon',
	longline: 'harpoon',
	thunderskin: 'storm-shot',
	namesspoken: 'due-asked',
	therest: 'eclipse',
	// what goes off by itself
	'rc.kegburst': 'kegburst',
	'rc.kegtouched': 'kegburst',
	'rc.chargeburst': 'kegburst',
	// the vows
	'rc.slip': 'fades',
	'rc.mend': 'pearlmend',
	'rc.claim': 'hard-blow',
	'rc.fetch': 'reelin',
	'rc.hobble': 'slowed-down',
	'rc.unbind': 'shell-gives',
	// what is carried
	'rc.unseen': 'glass-breaks',
	'rc.stop': 'time-slows',
	'rc.skip': 'throw',
	'rc.chain': 'title-chain-swing',
	'rc.light': 'lamplight',
	'rc.horn': 'gatherhorn',
	'rc.tie': 'webline',
	'rc.stitch': 'pearlmend',
	'rc.eat': 'gorge',
	'rc.candle': 'lamp-lit',
	'rc.dust': 'poisoned',
	'rc.drink': 'pearlmend',
	// (what the traders in the jungle have: water over a wound, a gulp, a strap drawn tight and air, a shell that shuts, a cloak turned)
	'rc.drinkred': 'mends-brinehold',
	'rc.drinkdeep': 'drowns',
	'rc.oilfeet': 'mends-windhollow',
	'rc.drinkbark': 'shell-closes',
	'rc.oilblade': 'duel-scrape',
	'rc.salve': 'fades',
	'rc.crow': 'crows-leave',
	recall: 'opengate'
}
const LANDS: Record<string, string> = {
	hawser: 'reelin-hit',
	deadreef: 'glass-breaks',
	longline: 'iron-hit',
	boneneedle: 'thread-hit',
	squib: 'rocket-hit',
	splinter: 'shot-hit',
	longshot: 'shot-hit',
	onebreath: 'shot-hit',
	potsherd: 'glass-breaks',
	coldclause: 'cold-hit',
	blackwater: 'water-hit',
	burntquills: 'arrow-hit',
	slagladle: 'slag-lands',
	bile: 'spores-land',
	totheflame: 'arrow-hit',
	// (a bell that tolls, a wave where somebody fell)
	'rc.tolling': 'bell',
	'rc.crownwave': 'water-hit'
}

const TOWER = { attack: 'wain-bolt', hit: 'bolt-lands', death: 'great-falls' }
const TYPES = {
	'rc.tower': TOWER,
	'rc.coretower': TOWER,
	'rc.gatehouse': { death: 'great-falls' },
	'rc.core': { death: 'great-falls' },
	'rc.shop': { select: 'door-brinehold' },
	'rc.candle': { death: 'glass-breaks' },
	'rc.candle.far': { death: 'glass-breaks' },
	'rc.keg': { death: 'kegburst' },
	'rc.deadtree': { death: 'tree-falls' },
	'rc.kilnwall': { death: 'dies-coldforge' }
} satisfies NonNullable<NonNullable<GameView['sounds']>['types']>

type State = GameClientApi['state']
const told = new WeakMap<State, MatchTold>()
/** Heard by everybody wherever they look, each on a bus of the interface */
function tell(client: GameClientApi, name: string, volume = 0.9): void {
	client.sounds.play(name, undefined, volume, 0, 'interface')
}

/** What changed in the match since the last look is told with a sound */
const tellings: GameFramePhase = {
	name: 'rc.tellings',
	run(_frame, client) {
		const { state } = client
		const match = state.report.match as MatchTold | undefined
		const before = told.get(state)
		if (!match || match === before) return
		told.set(state, match)
		if (!before) return
		const mine = match.heroes.find(({ player }) => player === state.playerId)
		if (!mine) return
		// the clock: what it waited for has come
		if (before.next.what !== match.next.what)
			tell(client, before.next.what === 'wave' ? 'far-horn' : before.next.what === 'night' ? 'bell' : 'gatherhorn')
		// (who and what fell is heard as its title comes, `callouts.tsx`)
		for (const side of ['sworn', 'forsworn'] as const)
			if (match.bones[side].length > before.bones[side].length) tell(client, side === mine.side ? 'quest-done' : 'quest-failed')
		if (match.bone?.phase !== before.bone?.phase && match.bone) tell(client, 'worlds-bone', 0.8)
		if (match.gaol && !before.gaol) tell(client, 'great-groans')
		if (match.door?.phase !== before.door?.phase && match.door) tell(client, match.door.phase === 'open' ? 'door-opens' : 'town-bell')
	}
}

export function withMatchSounds(look: GameView): GameView {
	const campaign = withSounds(look)
	const sounds = campaign.sounds!
	const chosen = sounds.soundFor
	const soundFor: SoundChooser = (event, context) => {
		// (who is back is heard by who is back, and not ten times over the whole field)
		if (event.type === 'revived' && context.entity?.owner !== context.state.playerId) return null
		// (edge on edge, made for a film: small here)
		if (event.type === 'cast' && event.ability === 'rc.oilblade') return { sound: 'duel-scrape', volume: 0.35 }
		return chosen?.(event, context)
	}
	return {
		...campaign,
		framePhases: [...(campaign.framePhases ?? []), tellings],
		sounds: {
			...sounds,
			soundFor,
			types: { ...sounds.types, ...TYPES },
			abilities: { ...sounds.abilities, ...SPELLS },
			strikes: { ...(sounds.strikes as Record<string, string>), ...LANDS }
		}
	}
}
