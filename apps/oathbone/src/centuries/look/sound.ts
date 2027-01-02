/**
 * What The Red Centuries sounds like: the campaign's folk, spells, land and music (`src/look/sounds.ts`), the abilities, items and structures that are
 * only here, and what is told to everybody at once: night, the bone, the door, a tower down
 */
import type { GameClientApi, GameFramePhase, GameView, SoundChooser, SoundDef, SoundMixer } from '@v12-engine/client'
import { withSounds } from '../../look/sounds'
import { isHeroId } from '../heroes/index'
import type { MatchTold } from '../report'

/** The mode's own abilities, vows and items, each with a sound that is there already. What lands by itself is in `LANDS` */
const SPELLS: Record<string, string> = {
	// the top, the jungle
	hawser: 'reelin',
	keelcut: 'swing-heavy',
	longthrust: 'runthrough',
	deadreef: 'krakenrise',
	vault: 'dash',
	saltmarsh: 'shield-up',
	lid: 'swing-heavy',
	roll: 'stampede',
	takenin: 'shield-up',
	through: 'dash',
	ribstride: 'cinderleap',
	scythesnap: 'swing-claw',
	shedhusk: 'secondskin',
	thicket: 'thorns-cast',
	onallfours: 'rally',
	everylasttooth: 'outcry',
	bile: 'spore-shot',
	gravemoss: 'nightfall',
	deadbranch: 'tree-falls',
	// the middle
	drawnveil: 'blink',
	moontails: 'moonrise',
	onlydance: 'mirrorcourt',
	headwind: 'updraft',
	blackwater: 'undertow',
	divingbell: 'bell',
	openthesluice: 'highwater',
	hush: 'shadow-cast',
	borrowedface: 'arcane-cast',
	whatyoureallyare: 'terrified',
	// the bottom
	burntquills: 'fanquill',
	sealegs: 'water-shot',
	burningteeth: 'fire-cast',
	drawnblades: 'duel-scrape',
	squib: 'bomb-drop',
	splinter: 'hurler-shot',
	slagladle: 'fire-cast',
	loadontherun: 'rally',
	wholekeg: 'kegtoss',
	longshot: 'hurler-shot',
	blanket: 'fades',
	burrtrap: 'placed',
	onebreath: 'wain-bolt',
	falconstep: 'dash',
	bothatonce: 'rocket-hit',
	// the support
	coldclause: 'ice-cast',
	potsherd: 'throw',
	boneneedle: 'harpoon',
	longline: 'harpoon',
	thunderskin: 'lightning-cast',
	namesspoken: 'due-asked',
	therest: 'eclipse',
	// what goes off by itself
	'rc.kegburst': 'kegburst',
	'rc.kegtouched': 'kegburst',
	'rc.chargeburst': 'kegburst',
	// the vows
	'rc.slip': 'fades',
	'rc.mend': 'heal-chime',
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
	squib: 'cinderlob-hit',
	splinter: 'shot-hit',
	longshot: 'iron-hit',
	onebreath: 'bolt-lands',
	potsherd: 'glass-breaks',
	coldclause: 'ice-lands',
	blackwater: 'highwater-hit',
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

/**
 * What a hero's own blows sound like, told apart by the weapon. Who is not here has the folk's, which nobody else of their lane has.
 * (the new files are out of the packs of `art/sounds/packs.py`)
 */
const BLOWS: Record<string, { attack: string; hit: string }> = {
	// the top
	tidesworn: { attack: 'swing-maul', hit: 'maul-crush' },
	aldrec: { attack: 'swing-greatsword', hit: 'greatsword-hit' },
	reefpiker: { attack: 'swing-spear', hit: 'spear-hit' },
	glazewarden: { attack: 'swing-lid', hit: 'clay-hit' },
	veildancer: { attack: 'swing-saber', hit: 'saber-hit' },
	// the jungle
	herdfather: { attack: 'swing-antler', hit: 'antler-hit' },
	cinderhart: { attack: 'swing-flame', hit: 'flame-hit' },
	silkreaver: { attack: 'swing-legs', hit: 'stab-hit' },
	thornmantle: { attack: 'swing-branch', hit: 'branch-hit' },
	motherrend: { attack: 'swing-talons', hit: 'talon-hit' },
	// the support
	glazemother: { attack: 'swing-paddle', hit: 'paddle-hit' },
	palewing: { attack: 'swing-wing', hit: 'wing-hit' },
	hawkflint: { attack: 'rifle', hit: 'ball-hit' },
	deepcaller: { attack: 'deep-bubble', hit: 'deep-burst' },
	drumcaller: { attack: 'drum-beat', hit: 'drum-lands' },
	liarmouth: { attack: 'whisper-dart', hit: 'dart-hit' }
}
/** A swing of a hero's own is heard as far as the folk's are, and a little farther */
const SWUNG: SoundDef = { reach: 24, cutoff: 19.2, volume: 0.8 }
/** An ability made better: heard wherever the view is, by whose it is. (played by the HUD) */
const UPGRADED: SoundDef = { bus: 'interface', reach: 4000, volume: 0.9, pitch: [1, 1] }

/**
 * The mix of a fight, times what a sound would be: one's own hero over everything, the other heroes next, and soldiers,
 * towers and beasts under them
 */
const MIX = {
	own: { attack: 2.4, hit: 2, cast: 1.8, strike: 1.8 },
	hero: { attack: 1.3, hit: 1.1, cast: 1.1, strike: 1.1 },
	other: { attack: 0.55, hit: 0.5, cast: 0.8, strike: 0.8 }
}
/** One's own hero is heard this much at least, wherever the view is */
const OWN_FLOOR = 0.75
/** What is left of the music and the air in a match, of the player's volume for them: never kept with their settings */
const UNDER = { music: 0.7, ambience: 0.65 }

const mixFor: SoundMixer = ({ kind, source }, state) => {
	const hero = isHeroId(source.def.id)
	const own = hero && source.owner === state.playerId
	return {
		volume: MIX[own ? 'own' : hero ? 'hero' : 'other'][kind],
		...(own && { floor: OWN_FLOOR, first: true })
	}
}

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
		if (!before) {
			// (goes with the match: `AppMixer.leave`)
			client.sounds.mixer.snapshot('rc.match', { buses: UNDER })
			client.sounds.mixer.recall('rc.match', 1, client.sounds)
			return
		}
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
		// (a hero's blows and spells are never thinned out with the crowd's: the chooser still hears of them, for an ultimate's hush)
		const hero = isHeroId(context.entity?.def.id)
		if (hero && event.type === 'attack') return undefined
		const said = chosen?.(event, context)
		return hero && (event.type === 'cast' || event.type === 'strike') ? undefined : said
	}
	const types: NonNullable<typeof sounds.types> = { ...sounds.types, ...TYPES }
	for (const [id, own] of Object.entries(BLOWS)) types[id] = { ...types[id], ...own }
	// (what the mode alone plays is there from the first blow, as the folk's is: one late is not heard)
	const blows = Object.values(BLOWS).flatMap((of) => Object.values(of))
	const mine = new Set([...blows, ...Object.values(SPELLS), ...Object.values(LANDS), 'ability-upgrade'])
	const preload = sounds.preload
	return {
		...campaign,
		framePhases: [...(campaign.framePhases ?? []), tellings],
		sounds: {
			...sounds,
			defs: {
				...sounds.defs,
				...Object.fromEntries(Object.values(BLOWS).map(({ attack }) => [attack, SWUNG])),
				'ability-upgrade': UPGRADED
			},
			soundFor,
			mixFor,
			types,
			...(typeof preload === 'function' && { preload: (name: string) => mine.has(name) || preload(name) }),
			abilities: { ...sounds.abilities, ...SPELLS },
			strikes: { ...(sounds.strikes as Record<string, string>), ...LANDS }
		}
	}
}
