/**
 * What each race builds, as data: a hall in three tiers and nine more, whom they train and at which tier of the hall. What the numbers
 * come to is worked out in `index.ts`, from what the kind of building is (`KINDS`) and how the race builds (`WAYS`); what only one race's
 * buildings can do is in `shells.ts`, `stoking.ts`, `packing.ts`, `fading.ts` and `graves.ts`
 */
import type { Race } from '../roster'

/** What a building is for: one of each to a race. The key it is built with, and what it is before a race has its way with it */
export const KINDS = {
	hall: { key: 'H', cells: 4, health: 2100, cost: [385, 185], time: 75, sight: 14 },
	supply: { key: 'S', cells: 2, health: 520, cost: [90, 20], time: 22, sight: 7 },
	troops: { key: 'B', cells: 3, health: 1450, cost: [160, 60], time: 34, sight: 9 },
	altar: { key: 'A', cells: 3, health: 1300, cost: [180, 50], time: 34, sight: 9 },
	upgrades: { key: 'G', cells: 3, health: 1150, cost: [140, 60], time: 34, sight: 9 },
	magic: { key: 'C', cells: 3, health: 1100, cost: [160, 90], time: 36, sight: 9 },
	second: { key: 'N', cells: 3, health: 1250, cost: [180, 100], time: 36, sight: 9 },
	engines: { key: 'E', cells: 3, health: 1250, cost: [190, 110], time: 38, sight: 9 },
	tower: { key: 'T', cells: 2, health: 820, cost: [120, 60], time: 28, sight: 12 },
	own: { key: 'W', cells: 2, health: 520, cost: [100, 40], time: 24, sight: 9 }
} as const
export type Kind = keyof typeof KINDS

/** Each tier of a hall, over the hall it was: its health, what turning into it costs, seconds that takes */
export const TIERS = [
	{ health: 2100, cost: KINDS.hall.cost, time: KINDS.hall.time },
	{ health: 2900, cost: [320, 190], time: 70 },
	{ health: 3700, cost: [360, 230], time: 80 }
] as const

export interface Plot {
	id: string
	name: string
	/** One plain sentence, for its button */
	about: string
	/** Whom it trains, with the tier of the hall each needs */
	trains?: Record<string, 1 | 2 | 3>
	/** The tier of the hall it needs itself */
	tier?: 2 | 3
	/** Its ground in cells, where it is not a square of its kind's */
	cells?: { w: number; d: number }
}

/** The halls of each race, tier after tier */
export const HALLS: Record<Race, readonly [Plot, Plot, Plot]> = {
	brinehold: [
		{ id: 'tidehold', name: 'Tidehold', about: 'Trains Netmenders, takes in gold and lumber, and feeds 12.' },
		{ id: 'brinekeep', name: 'Brinekeep', about: 'Opens the Drowning Well, the Wreckpen and the Breaker Dock, and the altar calls a second hero.' },
		{ id: 'drownedthrone', name: 'Drowned Throne', about: 'Opens Clawtides, Deepcallers and Harborshells, and the altar calls a third hero.' }
	],
	coldforge: [
		{ id: 'ashhall', name: 'Ashhall', about: 'Trains Ashrakers, takes in gold and lumber, and feeds 12.' },
		{ id: 'ironhearth', name: 'Ironhearth', about: 'Opens the Burning Chapel and the Smeltyard, and the altar calls a second hero.' },
		{ id: 'blackfurnace', name: 'Black Furnace', about: 'Opens the Giant Mould and Pyrecantors, and the altar calls a third hero.' }
	],
	windhollow: [
		{ id: 'hidehall', name: 'Hide Hall', about: 'Trains Flockhands, takes in gold and lumber, and feeds 12. The one tent too big to walk.' },
		{ id: 'stormhall', name: 'Storm Hall', about: 'Opens the Skin Drum, the Vulture Roost and the Breaking Pen, and the altar calls a second hero.' },
		{ id: 'thunderseat', name: 'Thunder Seat', about: 'Opens Thunderrams, Stormrocs and Galesingers, and the altar calls a third hero.' }
	],
	mothveil: [
		{ id: 'silkhollow', name: 'Silk Hollow', about: 'Trains Silkspinners, takes in gold and lumber, and feeds 12.' },
		{ id: 'duskcourt', name: 'Dusk Court', about: 'Opens the Whisper Shrine and the Cocoon Nursery, and the altar calls a second hero.' },
		{ id: 'palepalace', name: 'Pale Palace', about: 'Opens the Thorncage and Hushweavers, and the altar calls a third hero.' }
	],
	dreadmarrow: [
		{ id: 'maw', name: 'Maw', about: 'Trains Marrowhands, takes in gold and lumber, and feeds 12.' },
		{ id: 'marrowgate', name: 'Marrowgate', about: 'Opens the Choir of Tongues and the Stitching Floor, and the altar calls a second hero.' },
		{
			id: 'throneofpromises',
			name: 'Throne of Promises',
			about: 'Opens the Birthing Pit and Painchoirs, holds up more of the Unburied, and the altar calls a third hero.'
		}
	]
}

/** The rest of what each race builds, by what it is for */
export const PLOTS: Record<Race, Record<Exclude<Kind, 'hall'>, Plot>> = {
	brinehold: {
		supply: { id: 'saltinghouse', name: 'Salting House', about: 'Feeds 10.' },
		troops: {
			id: 'pressyard',
			name: 'Pressyard',
			about: 'Trains Shoalguards, Barbcasters and Reefpikers.',
			trains: { shoalguard: 1, barbcaster: 1, reefpiker: 2 }
		},
		altar: {
			id: 'kingsgrave',
			name: 'Kingsgrave',
			about: 'Calls the heroes of the coast, one for each tier of the hall, and brings them back when they fall.'
		},
		upgrades: { id: 'rustworks', name: 'Rustworks', about: 'Sharpens blades and thickens shells, three times each.' },
		magic: {
			id: 'drowningwell',
			name: 'Drowning Well',
			about: 'Trains Pearlseers and Deepcallers.',
			tier: 2,
			trains: { pearlseer: 2, deepcaller: 3 }
		},
		second: { id: 'wreckpen', name: 'Wreckpen', about: 'Trains Brinewings, who fly, and Clawtides.', tier: 2, trains: { brinewing: 2, clawtide: 3 } },
		engines: {
			id: 'breakerdock',
			name: 'Breaker Dock',
			about: 'Trains Conchbreakers, who outreach any tower, and Harborshells.',
			tier: 2,
			trains: { conchbreaker: 2, harborshell: 3 },
			cells: { w: 4, d: 3 }
		},
		tower: {
			id: 'gibbetlight',
			name: 'Gibbet Light',
			about: 'Spits brine 8 far, at the ground and the air: 30 a time, and whoever it hits is 30% slower.'
		},
		own: { id: 'bloodpool', name: 'Bloodpool', about: 'Brings the tide: every shell within 10 grows back, on the living and on buildings.' }
	},
	coldforge: {
		supply: { id: 'cinderstore', name: 'Cinderstore', about: 'Feeds 10.' },
		troops: {
			id: 'slagpit',
			name: 'Slagpit',
			about: 'Trains Shardrunners, Slagbarrels and Embermaws.',
			trains: { shardrunner: 1, slagbarrel: 1, embermaw: 2 }
		},
		altar: {
			id: 'pyreofnames',
			name: 'Pyre of Names',
			about: 'Calls the heroes of the mountain, one for each tier of the hall, and brings them back when they fall.'
		},
		upgrades: { id: 'quenchworks', name: 'Quenchworks', about: 'Fires blades hotter and glaze harder, three times each.' },
		magic: {
			id: 'burningchapel',
			name: 'Burning Chapel',
			about: 'Trains Emberwrights and Pyrecantors.',
			tier: 2,
			trains: { emberwright: 2, pyrecantor: 3 }
		},
		second: {
			id: 'smeltyard',
			name: 'Smeltyard',
			about: 'Trains Kilnhurlers, who outreach any tower, and Slagdrifters, who fly.',
			tier: 2,
			trains: { kilnhurler: 2, slagdrifter: 2 }
		},
		engines: { id: 'giantmould', name: 'Giant Mould', about: 'Trains Kilnbacks and Glazewardens.', tier: 3, trains: { kilnback: 3, glazewarden: 3 } },
		tower: { id: 'slagspout', name: 'Slagspout', about: 'Spits slag 7 far, at the ground alone: 34 to all it splashes, who go on burning.' },
		own: {
			id: 'bellows',
			name: 'Bellows',
			about: 'Stokes a building within 12: it works 50% faster for 20 seconds, and burns a fifth of itself for it.'
		}
	},
	windhollow: {
		supply: { id: 'carrioncart', name: 'Carrion Cart', about: 'Feeds 10, on the move too.' },
		troops: {
			id: 'bloodingring',
			name: 'Blooding Ring',
			about: 'Trains Gustcleavers, Kitelancers and Hawkflints.',
			trains: { gustcleaver: 1, kitelancer: 1, hawkflint: 2 }
		},
		altar: {
			id: 'skyburial',
			name: 'Sky Burial',
			about: 'Calls the heroes of the grass, one for each tier of the hall, and brings them back when they fall.'
		},
		upgrades: { id: 'bonecarver', name: 'Bonecarver', about: 'Hones bronze and hardens hide, three times each.' },
		magic: { id: 'skindrum', name: 'Skin Drum', about: 'Trains Drumcallers and Galesingers.', tier: 2, trains: { drumcaller: 2, galesinger: 3 } },
		second: {
			id: 'vultureroost',
			name: 'Vulture Roost',
			about: 'Trains Cragtalons, and Stormrocs, who fly.',
			tier: 2,
			trains: { cragtalon: 2, stormroc: 3 }
		},
		engines: {
			id: 'breakingpen',
			name: 'Breaking Pen',
			about: 'Trains Boltwains, who outreach any tower, and Thunderrams.',
			tier: 2,
			trains: { boltwain: 2, thunderram: 3 }
		},
		tower: { id: 'impaler', name: 'Impaler', about: 'Shoots 11 far, at the ground and the air: one bolt of 62, every 2.4 seconds.' },
		own: {
			id: 'howlingmast',
			name: 'Howling Mast',
			about: 'A fair wind blows round it: its own within 12 walk 20% faster, and are of the herd however few they are.'
		}
	},
	mothveil: {
		supply: { id: 'larderweb', name: 'Larder Web', about: 'Feeds 10.' },
		troops: {
			id: 'needlehouse',
			name: 'Needle House',
			about: 'Trains Gloomstitches, Duskneedles and Veildancers.',
			trains: { gloomstitch: 1, duskneedle: 1, veildancer: 2 }
		},
		altar: {
			id: 'palecradle',
			name: 'Pale Cradle',
			about: 'Calls the heroes of the woods, one for each tier of the hall, and brings them back when they fall.'
		},
		upgrades: { id: 'poisonloom', name: 'Poison Loom', about: 'Poisons blades and tightens the weave, three times each.' },
		magic: {
			id: 'whispershrine',
			name: 'Whisper Shrine',
			about: 'Trains Lampkeepers and Hushweavers.',
			tier: 2,
			trains: { lampkeeper: 2, hushweaver: 3 }
		},
		second: {
			id: 'cocoonnursery',
			name: 'Cocoon Nursery',
			about: 'Hatches Lullwings, who fly, and Sporelobbers, who outreach any tower.',
			tier: 2,
			trains: { lullwing: 2, sporelobber: 2 }
		},
		engines: {
			id: 'thorncage',
			name: 'Thorncage',
			about: 'Trains Thornmantles and Gloomstags.',
			tier: 3,
			trains: { thornmantle: 3, gloomstag: 3 }
		},
		tower: {
			id: 'watchingtree',
			name: 'Watching Tree',
			about: 'Shoots 7 far, at the ground and the air: 15 a time, twice a second, and nobody sees it from further than 4 until it does.'
		},
		own: {
			id: 'blindlantern',
			name: 'Blind Lantern',
			about: 'Every building of its own within 10 fades: enemies see it only from within 4, or while it fights. The lantern itself they see.'
		}
	},
	dreadmarrow: {
		supply: { id: 'corpseheap', name: 'Corpse Heap', about: 'Feeds 10.' },
		troops: {
			id: 'flayingyard',
			name: 'Flaying Yard',
			about: 'Trains Fleshhooks, Spitejaws and Gorerams, who take gates down.',
			trains: { fleshhook: 1, spitejaw: 1, goreram: 2 }
		},
		altar: {
			id: 'vowstone',
			name: 'Vow Stone',
			about: 'Calls the great ones, one for each tier of the hall, and holds them to their word when they fall.'
		},
		upgrades: { id: 'bonemill', name: 'Bone Mill', about: 'Whets hooks and chars hide, three times each.' },
		magic: {
			id: 'choiroftongues',
			name: 'Choir of Tongues',
			about: 'Trains Liarmouths and Painchoirs.',
			tier: 2,
			trains: { liarmouth: 2, painchoir: 3 }
		},
		second: {
			id: 'stitchingfloor',
			name: 'Stitching Floor',
			about: 'Trains Bonewrights, who raise the dead, and Skinwings, who fly.',
			tier: 2,
			trains: { bonewright: 2, skinwing: 2 }
		},
		engines: {
			id: 'birthingpit',
			name: 'Birthing Pit',
			about: 'Bears Dreadhulks, and those who took the bargain: Promisebound.',
			tier: 3,
			trains: { dreadhulk: 3, promisebound: 3 }
		},
		tower: {
			id: 'gazingskull',
			name: 'Gazing Skull',
			about: 'Looks 8 far, at the ground and the air: 27 a time, it sees the unseen, and whoever it has looked at is hurt more by everyone.'
		},
		own: {
			id: 'gravefurnace',
			name: 'Grave Furnace',
			about: 'The ground within 12 is dead: no Unburied rots there, and its own near mend for 5 a second.'
		}
	}
}

/** The tier of the hall each unit needs */
export const TIER_NEEDED = new Map(
	Object.values(PLOTS).flatMap((plots) => Object.values(plots).flatMap((plot: Plot) => Object.entries(plot.trains ?? {})))
)

/** The building a race needs to have for something of this tier: nothing for the first, which any hall is enough for */
export const needsTier = (race: Race, tier: number | undefined): string[] | undefined => (tier && tier > 1 ? [HALLS[race][tier - 1].id] : undefined)
