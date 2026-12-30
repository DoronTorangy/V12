/**
 * What the game sounds like, laid over how it looks: which sound each of the folk, their buildings and their spells makes. The sounds are cut
 * and layered from recordings (`art/sounds`, `public/CREDITS.md`), each by the name it has here; what lies under them, the land's and the music,
 * is in `soundscape.ts`, and what becomes of twenty at once in `crowding.ts`
 */
import type { EntitySounds, EntityView, GameView, ModelDef, SoundChooser, SoundDef, UnitLook } from '@v12-engine/client'
import { buildings, FIGHTERS, FOLK, type Folk, heroAbilities, person, type Race, RACES } from 'folk'
import { Crowding } from './crowding'
import { soundscape } from './soundscape'

/** Swung or shot, and where it lands */
type Blow = readonly [attack: string, hit: string]

const BLADE: Blow = ['swing-blade', 'blade-hit']
const CLAW: Blow = ['swing-claw', 'claw-hit']
const HEAVY: Blow = ['swing-heavy', 'maul-hit']
const NEEDLE: Blow = ['swing-blade', 'thread-hit']
const WATER: Blow = ['water-shot', 'water-hit']
const FIRE: Blow = ['fire-shot', 'fire-hit']
const STORM: Blow = ['storm-shot', 'storm-hit']
const MOON: Blow = ['moon-shot', 'moon-hit']
const DREAD: Blow = ['dread-shot', 'dread-hit']
const COLD: Blow = ['cold-shot', 'cold-hit']

const BLOWS: Record<Folk, Blow> = {
	// Brinehold
	netmender: BLADE,
	shoalguard: BLADE,
	barbcaster: ['harpoon', 'iron-hit'],
	reefpiker: BLADE,
	pearlseer: WATER,
	conchbreaker: ['conch-shot', 'shell-lands'],
	brinewing: WATER,
	clawtide: CLAW,
	deepcaller: WATER,
	harborshell: HEAVY,
	tidesworn: HEAVY,
	krakenbride: WATER,
	whalebane: ['throw', 'iron-hit'],
	krakenarm: HEAVY,
	// Coldforge
	ashraker: BLADE,
	shardrunner: CLAW,
	slagbarrel: ['shotgun', 'shot-hit'],
	embermaw: FIRE,
	emberwright: FIRE,
	kilnhurler: ['hurler-shot', 'slag-lands'],
	slagdrifter: ['bomb-drop', 'slag-lands'],
	kilnback: HEAVY,
	glazewarden: BLADE,
	pyrecantor: FIRE,
	cinderhart: HEAVY,
	glazemother: BLADE,
	fusewick: ['rocket', 'rocket-hit'],
	// Windhollow
	flockhand: BLADE,
	gustcleaver: BLADE,
	hornrider: BLADE,
	hornrider_hessa: BLADE,
	hornrider_kell: BLADE,
	kell: BLADE,
	kitelancer: ['throw', 'iron-hit'],
	hawkflint: ['rifle', 'shot-hit'],
	drumcaller: STORM,
	cragtalon: ['ring-throw', 'blade-hit'],
	boltwain: ['wain-bolt', 'bolt-lands'],
	thunderram: HEAVY,
	stormroc: STORM,
	galesinger: STORM,
	stormshepherd: STORM,
	skyquiver: ['bow', 'arrow-hit'],
	herdfather: HEAVY,
	// Mothveil
	silkspinner: BLADE,
	gloomstitch: NEEDLE,
	duskneedle: ['bow', 'arrow-hit'],
	veildancer: BLADE,
	lampkeeper: MOON,
	lullwing: MOON,
	sporelobber: ['spore-shot', 'spores-land'],
	thornmantle: NEEDLE,
	hushweaver: MOON,
	gloomstag: HEAVY,
	palewing: BLADE,
	silkreaver: NEEDLE,
	duskregent: MOON,
	// Dreadmourn
	marrowhand: BLADE,
	fleshhook: CLAW,
	spitejaw: DREAD,
	liarmouth: DREAD,
	bonewright: COLD,
	goreram: HEAVY,
	skinwing: CLAW,
	dreadhulk: HEAVY,
	painchoir: DREAD,
	promisebound: HEAVY,
	skarneth: COLD,
	motherrend: CLAW,
	aldrec: HEAVY,
	rendling: CLAW
}

/** Those that die some other way than their people do */
const DIES: Partial<Record<Folk, string>> = {
	clawtide: 'dies-beast',
	harborshell: 'dies-beast',
	// (it goes out with a bang)
	kilnback: 'lastfire',
	thunderram: 'dies-beast',
	gloomstag: 'dies-beast',
	conchbreaker: 'dies-engine',
	kilnhurler: 'dies-engine',
	boltwain: 'dies-engine'
}

const TOWERS: Record<string, Blow> = {
	gibbetlight: WATER,
	slagspout: FIRE,
	impaler: ['harpoon', 'iron-hit'],
	watchingtree: ['bow', 'arrow-hit'],
	gazingskull: DREAD
}

/** What a blow lands on, by whose it is: heard under the blow itself */
const SKINS: Record<Race, string> = {
	brinehold: 'on-shell',
	coldforge: 'on-clay',
	windhollow: 'on-flesh',
	mothveil: 'on-silk',
	dreadmourn: 'on-dead'
}

const isRace = (race: string | undefined): race is Race => !!race && Object.hasOwn(RACES, race)

const isFolk = (id: string): id is Folk => Object.hasOwn(FIGHTERS, id)

function soundsOfFolk(id: Folk): EntitySounds {
	const { role, flying } = FIGHTERS[id]
	const { race } = person(id)
	const [attack, hit] = BLOWS[id]
	const hero = role === 'hero'
	return {
		attack,
		hit,
		...(role === 'giant' && { foot: id === 'gloomstag' ? 'foot-hoof' : 'foot-giant' }),
		death: hero ? 'hero-falls' : flying ? 'falls' : (DIES[id] ?? `dies-${race}`),
		select: hero ? `hero-${race}` : `select-${race}`
	}
}

function soundsOfBuilding(id: string, race: Race): EntitySounds {
	const blow = TOWERS[id]
	return { ...(blow && { attack: blow[0], hit: blow[1] }), select: `door-${race}`, death: `falls-${race}` }
}

/** The units' spells: small, for there may be many of them at once */
const SMALL = [
	...['pearlmend', 'undertow', 'rekiln', 'cinderlob', 'glazeguard', 'sunfall', 'quickbeat', 'squall', 'lamplight', 'lullaby', 'nightfall'],
	...['whisper', 'rouse', 'gorge', 'outcry', 'duesday']
]
/** The spells whose sound has their own name; one that sets something flying has another for where it lands */
const SPELLS = [...heroAbilities.map((ability) => ability.id), ...SMALL]
const LANDS = ['highwater', 'reelin', 'lastiron', 'cinderleap', 'forklight', 'stampede', 'webline', 'cinderlob', 'sunfall', 'opengate']

const STRIKES: Record<string, string> = {
	...Object.fromEntries(LANDS.map((id) => [id, `${id}-hit`])),
	runthrough: 'iron-hit',
	fanquill: 'arrow-hit',
	grandfinale: 'rocket-hit'
}

const ULTIMATES: ReadonlySet<string> = new Set(heroAbilities.filter((ability) => ability.tags?.includes('ultimate')).map((ability) => ability.id))

/** What begins or ends with a buff and is one thing by itself: the phoenix up again, one of the dead, the cocoon broken, what somebody carried */
const BEGINS: Record<string, string> = { risen: 'phoenix-rises', unearthing: 'gets-up' }
const ENDS: Record<string, string> = { reskinned: 'glass-breaks', cocooned: 'cocoon-tears', carrying: 'born', due: 'due-asked' }

/** What is put on somebody, whoever did it, by its buff: heard small, on whom it befalls */
const BEFALLS: Record<string, string> = {
	...Object.fromEntries(['stunned', 'thrown', 'tossed', 'trampled'].map((buff) => [buff, 'stunned'])),
	...Object.fromEntries(['brined', 'dragged', 'gaffed', 'chilled', 'inked'].map((buff) => [buff, 'slowed-down'])),
	...Object.fromEntries(['spored', 'venom', 'soured'].map((buff) => [buff, 'poisoned'])),
	burning: 'catches-fire',
	asleep: 'falls-asleep',
	terrified: 'terrified',
	veiled: 'fades',
	shelled: 'shell-closes'
}
/** And as it is over: down again, awake again, a shield that is gone */
const PASSES: Record<string, string> = {
	thrown: 'comes-down',
	updrawn: 'comes-down',
	tossed: 'comes-down',
	asleep: 'wakes',
	shelled: 'shell-gives',
	glazed: 'glaze-gives'
}
/** What an ability goes on doing to somebody, each time it does. (the threads' cuts are the ultimate itself: they are not made small) */
const GOES_ON: Record<string, string> = { fairbargain: 'bargain-paid' }
/** Healed by less than this at once, nobody hears it: what mends a little every second */
const MENDED = 40

const GIVEN = { open: 'quest-given', done: 'quest-done', failed: 'quest-failed' } as const

const BROUGHT: Partial<Record<string, string>> = { gold: 'gold', lumber: 'lumber' }

const struck = (entity: EntityView) => {
	if (!entity.isUnit || (isFolk(entity.def.id) && FIGHTERS[entity.def.id].role === 'siege')) return 'on-wood'
	return isRace(entity.def.race) ? SKINS[entity.def.race] : 'on-flesh'
}

const soundFor =
	(crowd: Crowding): SoundChooser =>
	(event, { entity, state }) => {
		const race = entity && isRace(entity.def.race) ? entity.def.race : undefined
		const small = (sound: string | undefined, volume?: number) => (sound && entity ? crowd.small(sound, entity.pos, volume) : undefined)
		switch (event.type) {
			case 'damage':
				if (event.ability === 'redthread') return { sound: 'redthread-cut', volume: 0.5 }
				if (event.ability && GOES_ON[event.ability]) return small(GOES_ON[event.ability])
				if (!event.attack && entity?.state.buffs?.includes('drowning')) return small('drowns')
				return event.attack ? small(entity && struck(entity), 0.4) : undefined
			case 'attack': {
				// (a line of twenty at blows is heard as a few of them, swing and blow, so that there is room for whoever falls, and for the spells)
				const swing = entity && types[entity.def.id]?.attack
				return swing && !crowd.small(`${swing} swung`, entity.pos) ? null : undefined
			}
			case 'windup':
				if (!ULTIMATES.has(event.ability) || !race) return undefined
				crowd.great(event, event.duration)
				return `gathers-${race}`
			case 'cast':
				if (ULTIMATES.has(event.ability)) crowd.great(event)
				return SMALL.includes(event.ability) ? crowd.small(event.ability, event) : undefined
			case 'strike': {
				const ability = event.impact ?? event.ability
				return SMALL.includes(ability) && STRIKES[ability] ? crowd.small(STRIKES[ability], event) : undefined
			}
			case 'buff': {
				if (event.on) return event.renewed ? undefined : BEGINS[event.buff] || small(BEFALLS[event.buff])
				return ENDS[event.buff] || small(PASSES[event.buff])
			}
			case 'heal':
				return race && event.amount >= MENDED ? small(`mends-${race}`) : undefined
			case 'revived':
				return 'hero-returns'
			case 'death':
				// (one of the regent's, who was never there)
				return event.reason === 'expired' && race === 'mothveil' && entity?.isUnit ? small('illusion-ends') : undefined
			case 'fx':
				return event.fx === 'gate-shuts' ? 'gate-shuts' : undefined
			case 'trained':
				return race && entity?.owner === state.playerId ? `ready-${race}` : undefined
			case 'built':
				return race && entity?.owner === state.playerId ? `built-${race}` : undefined
			case 'constructionStarted':
				return 'placed'
			case 'researched':
				return 'upgrade-done'
			case 'resource':
				return entity?.owner === state.playerId && event.amount > 0 ? BROUGHT[event.kind] : undefined
			case 'objective':
				// (it is told again each time one more is counted)
				return event.objective.status === event.was ? undefined : GIVEN[event.objective.status]
		}
	}

/** Heard as they are wherever the view is: what the player is told, and not what happens there */
const told = (volume = 1): SoundDef => ({ bus: 'interface', reach: 4000, volume, pitch: [1, 1] })
const near = (reach: number, volume = 1): SoundDef => ({ reach, cutoff: reach * 0.8, volume })
const RACE_IDS = Object.keys(RACES) as Race[]
const forEach = (names: readonly string[], def: SoundDef) => Object.fromEntries(names.map((name) => [name, def]))

const duel = (name: string) => `duel-${name}`
/** Those of the duel, and what is heard of each */
const VOICES = Object.entries({
	ashka: ['effort', 'hurt', 'strain', 'scream', 'breath'],
	skarneth: ['effort', 'hurt', 'growl', 'strain', 'laugh', 'laugh-short', 'roar'],
	orsen: ['effort', 'hurt', 'shout'],
	sylie: ['effort', 'hurt']
}).flatMap(([who, heard]) => heard.map((what) => `voice-${who}-${what}`))
/** The weather, two armies, the name of the game: as loud wherever one stands */
const everywhere: SoundDef = { reach: 4000, pitch: [1, 1] }

const defs: Record<string, SoundDef> = {
	...forEach(['gold', 'lumber'], told(0.45)),
	...forEach(['quest-given', 'quest-done', 'quest-failed', 'upgrade-done', 'level-up', 'alert'], told(0.9)),
	...forEach(['victory', 'defeat'], { ...told(), bus: 'music' }),
	...forEach(
		RACE_IDS.flatMap((race) => [`ready-${race}`, `built-${race}`]),
		told(0.8)
	),
	...forEach(['swing-blade', 'swing-claw', 'swing-heavy', 'wing', 'foot-hoof'], near(20, 0.8)),
	...forEach([...Object.values(SKINS), 'on-wood'], near(18)),
	...forEach(['hammering', 'chopping'], near(24)),
	'foot-giant': near(26, 0.9),
	// what befalls one of many is heard near it, a unit's spell a little farther, and an ultimate over the whole field
	...forEach([...new Set([...Object.values(BEFALLS), ...Object.values(PASSES), ...Object.values(GOES_ON), 'drowns', 'illusion-ends'])], near(20)),
	...forEach(
		RACE_IDS.map((race) => `mends-${race}`),
		near(20)
	),
	...forEach([...SMALL, 'cinderlob-hit'], near(36)),
	...forEach([...ULTIMATES, 'phoenix-rises', ...RACE_IDS.map((race) => `gathers-${race}`)], near(64)),
	// (kingdoms that fall and land that dies: `fallen.ts`, `witheringLife.ts`)
	...forEach(['house-cracks', 'house-falls', 'ground-dies', 'crows-leave'], near(48, 0.9)),
	...forEach(['great-groans', 'great-falls', 'great-slides', 'town-bell', 'bell-falls'], near(130)),
	// the fight on the hill (`design/duel.md`, `art/sounds/duel.py`): blows are heard over all of it, feet and bones where they are, and nobody's
	// voice changes from one time to the next
	...forEach(['clash', 'scrape', 'cut', 'ignite', 'brand', 'fall', 'slide', 'swing-light', 'swing-heavy', 'wings'].map(duel), near(70)),
	...forEach(['clash-huge', 'maul', 'ground', 'horn-breaks'].map(duel), near(130)),
	...forEach(['skulls', 'step', 'step-heavy', 'armour'].map(duel), near(40)),
	...forEach(VOICES, { ...near(90), pitch: [1, 1] }),
	...forEach(['rain', 'wind', 'thunder-near', 'thunder-far', 'crows', 'army-dead', 'army-living', 'horns', 'charge'].map(duel), everywhere),
	...forEach(['title-chains', 'title-slam', 'title-chain-swing', 'title-blood'], everywhere)
}

// ---- marks of the clips

/** The clips they walk with, and where in them a foot comes down */
const WALKS = ['Running_A', 'Walking_A']
const STEPS = [
	{ name: 'foot', at: 0.05 },
	{ name: 'foot', at: 0.55 }
]
/** How often each flyer beats its wings in a turn of the clip it flies with */
const BEATS: Partial<Record<Folk, number>> = { brinewing: 4, stormroc: 3, lullwing: 2 }

function marksOf(id: Folk) {
	if (FIGHTERS[id].role === 'giant') return STEPS
	return Array.from({ length: BEATS[id] ?? 0 }, (_, beat) => ({ name: 'sound:wing', at: (beat + 0.3) / BEATS[id]! }))
}

/** The looks with the giants' steps and the flyers' wings marked in the clips they move with */
function stepping(looks: Record<string, UnitLook>): Record<string, UnitLook> {
	const marked = { ...looks }
	for (const id of FOLK) {
		const [marks, look] = [marksOf(id), looks[id]]
		if (!marks.length || !look || typeof look.model !== 'object') continue
		const model = look.model as ModelDef
		const clips = { ...model.clips }
		for (const clip of WALKS) clips[clip] = { ...clips[clip], marks: [...(clips[clip]?.marks ?? []), ...marks] }
		marked[id] = { ...look, model: { ...model, clips } }
	}
	return marked
}

// ---- all of it

const types: Record<string, EntitySounds> = {
	...Object.fromEntries(FOLK.map((id) => [id, soundsOfFolk(id)])),
	...Object.fromEntries(buildings.flatMap(({ id, race }) => (isRace(race) ? [[id, soundsOfBuilding(id, race)]] : []))),
	tree: { death: 'tree-falls' },
	kilnwall: { death: 'dies-coldforge' },
	powderkeg: { death: 'kegburst' }
}

// ---- for the films, whose people are in no game: the same sounds, by the same names

/** What a unit type sounds like, and what a blow on it does (`skin`) */
export const soundsOf = (type: string): EntitySounds & { skin?: string } => ({
	...types[type],
	skin: isFolk(type) ? (FIGHTERS[type].role === 'siege' ? 'on-wood' : SKINS[person(type).race]) : 'on-flesh'
})
/** What an ability sounds like: as it gathers (by whose it is), as it goes off, and where it lands */
export const soundsOfSpell = (ability: string, caster?: string): { gathers?: string; cast?: string; lands?: string } => ({
	...(ULTIMATES.has(ability) && caster && isFolk(caster) && { gathers: `gathers-${person(caster).race}` }),
	...(SPELLS.includes(ability) && { cast: ability }),
	...(STRIKES[ability] && { lands: STRIKES[ability] })
})

/** What has to be there from the first blow on. The rest (the spells, the land's, the story's) is fetched behind the game */
const AT_ONCE: ReadonlySet<string> = new Set([
	...Object.values(types).flatMap((sounds) => Object.values(sounds) as string[]),
	...Object.values(SKINS),
	...[
		'on-wood',
		'hard-blow',
		'wing',
		'press',
		'order-given',
		'error',
		'alert',
		'placed',
		'hammering',
		'chopping',
		'gold',
		'lumber',
		'quest-given',
		'quest-done'
	]
])

/** The looks of the game with their sounds. The map says which land it is by the music it names (`MapEnvironment.music`): `soundscape.ts` */
export function withSounds(look: GameView): GameView {
	const crowd = new Crowding()
	return {
		...look,
		units: { ...look.units, looks: stepping(look.units.looks as Record<string, UnitLook>) },
		hud: { ...look.hud, sounds: { open: 'open-menu', close: 'close-menu', hover: 'hover', press: 'press' } },
		world: { ...look.world, limits: { ...look.world?.limits, voices: 64 } },
		framePhases: [...(look.framePhases ?? []), soundscape(crowd)],
		sounds: {
			defs,
			types,
			soundFor: soundFor(crowd),
			abilities: Object.fromEntries(SPELLS.map((id) => [id, id])),
			strikes: STRIKES,
			chop: 'chopping',
			work: 'hammering',
			crit: 'hard-blow',
			levelUp: 'level-up',
			click: 'order-given',
			error: 'error',
			ping: 'ping',
			alert: 'alert',
			// (how a mission ends is played by the screen of its end, after its silence: `ends.ts`)
			music: ['stones-calm'],
			preload: (name) => AT_ONCE.has(name)
		}
	}
}
