/** Who is on the mountain as the mission begins: the coast's camp with the bands of the others, and the two who hold the mountain */
import type { GameMap, Vec2 } from '@v12-engine/engine'
import type { Folk } from 'folk'
import { DUSK, GUARD } from '../../../src/game/missions/coldmountain/places'
import { ENEMY, PLAYER, RIVAL } from '../../../src/ids'
import { base, circle, place, region } from '../lib'
import { AT } from './land'

type Spots = Record<string, [x: number, z: number][]>

const CAMP: Spots = {
	brinekeep: [[112, 46]],
	pressyard: [
		[101, 53],
		[123, 53]
	],
	kingsgrave: [[99, 45]],
	drowningwell: [[125, 45]],
	breakerdock: [[103, 37]],
	rustworks: [[122, 37]],
	saltinghouse: [
		[96, 50],
		[95, 40],
		[129, 50],
		[130, 40]
	],
	gibbetlight: [
		[105, 60],
		[119, 60],
		[95, 56],
		[129, 56]
	],
	bloodpool: [[112, 54]]
}
const CINDERYARD: Spots = {
	ironhearth: [[140, 150]],
	slagpit: [
		[130, 143],
		[130, 158]
	],
	smeltyard: [[140, 160]],
	burningchapel: [[139, 140]],
	quenchworks: [[147, 140]],
	cinderstore: [
		[126, 147],
		[135, 163],
		[146, 163],
		[151, 158]
	],
	bellows: [[133, 151]],
	slagspout: [
		[124, 142],
		[124, 159],
		[154, 142]
	]
}
const MOTHCAMP: Spots = {
	duskcourt: [[60, 149]],
	needlehouse: [
		[70, 143],
		[70, 157]
	],
	cocoonnursery: [[65, 137]],
	whispershrine: [[60, 160]],
	poisonloom: [[52, 160]],
	larderweb: [
		[74, 149],
		[67, 163],
		[46, 158],
		[46, 140]
	],
	blindlantern: [[66, 149]],
	watchingtree: [
		[75, 144],
		[75, 156],
		[54, 137]
	]
}
/** What shoots over the gates' walls: from behind the lower one, before the great one and behind it; and two by the last climb */
const GATES: Spots = {
	slagspout: [
		[103, 85],
		[115, 85],
		[103, 122],
		[121, 122],
		[106, 135],
		[118, 135],
		[104, 169],
		[119, 169]
	]
}

/** Workers in a row beside the vein */
const WORKERS: { type: Folk; owner: number; from: Vec2; along: Vec2; count: number }[] = [
	{ type: 'netmender', owner: PLAYER, from: { x: 106.5, z: 41 }, along: { x: 1.6, z: 0 }, count: 8 },
	{ type: 'ashraker', owner: ENEMY, from: { x: 145, z: 144.5 }, along: { x: 0, z: 1.5 }, count: 8 },
	{ type: 'silkspinner', owner: RIVAL, from: { x: 55, z: 143.5 }, along: { x: 0, z: 1.5 }, count: 8 }
]

/** The heroes and the bands that came with them, before the camp's gate */
const COMPANY: { type: Folk; name?: string; at: [x: number, z: number][] }[] = [
	{ type: 'tidesworn', name: 'orsen', at: [[112, 63.2]] },
	{ type: 'krakenbride', name: 'vaela', at: [[109, 62]] },
	{ type: 'stormshepherd', name: 'torrun', at: [[115.2, 62]] },
	{ type: 'palewing', name: 'sylie', at: [[121.6, 62.4]] },
	{
		type: 'shoalguard',
		at: [
			[104, 64],
			[106, 64.2],
			[108, 64.2],
			[110, 64.2]
		]
	},
	{
		type: 'barbcaster',
		at: [
			[102.4, 62.4],
			[104.6, 62.4],
			[106.8, 62.4]
		]
	},
	{ type: 'pearlseer', at: [[110.6, 60.6]] },
	{
		type: 'gustcleaver',
		at: [
			[114.4, 64.2],
			[116.4, 64.2],
			[118.4, 64]
		]
	},
	{
		type: 'kitelancer',
		at: [
			[117.4, 62],
			[116, 60.2]
		]
	},
	{
		type: 'gloomstitch',
		at: [
			[123.4, 61.6],
			[122.8, 63.8]
		]
	},
	{ type: 'lampkeeper', at: [[121.8, 60.2]] }
]

/** The mountain's own at their posts */
const POSTS: { owner: number; units: [type: Folk, x: number, z: number][] }[] = [
	{
		owner: GUARD,
		units: [
			['shardrunner', 106, 77.4],
			['shardrunner', 109, 77],
			['shardrunner', 112, 77.4],
			['slagbarrel', 107, 78.6],
			['slagbarrel', 111, 78.6],
			['emberwright', 109, 78.8]
		]
	},
	{
		owner: GUARD,
		units: [
			['shardrunner', 108, 121],
			['shardrunner', 111, 120.4],
			['shardrunner', 114, 120.6],
			['slagbarrel', 107, 123.4],
			['slagbarrel', 116, 123.4],
			['emberwright', 112, 123.6]
		]
	},
	{
		owner: DUSK,
		units: [
			['gloomstitch', 52, 121],
			['gloomstitch', 55, 120.4],
			['duskneedle', 51, 124],
			['duskneedle', 55, 124],
			['sporelobber', 53, 126.4],
			['lampkeeper', 56.6, 126]
		]
	},
	{
		owner: GUARD,
		units: [
			['glazewarden', 164.6, 139],
			['slagbarrel', 163, 142.4],
			['slagbarrel', 169, 142.4],
			['emberwright', 166, 145.4]
		]
	},
	{
		owner: GUARD,
		units: [
			['glazewarden', 109.6, 163],
			['glazewarden', 113.8, 163],
			['shardrunner', 107, 164],
			['shardrunner', 116.4, 164],
			['slagbarrel', 109, 166.6],
			['slagbarrel', 114.6, 166.6],
			['pyrecantor', 111.8, 168]
		]
	}
]

const front = (map: GameMap, owner: number, spots: Spots, names: Record<string, string> = {}) => {
	for (const [type, places] of Object.entries(spots))
		for (const [x, z] of places) place(map, type, owner, { x, z }, names[type] ? { name: names[type] } : {})
}

export function people(map: GameMap): void {
	base(map, { name: 'camp', at: AT.camp, back: 180, wood: 'snow', radius: 17, gold: 16000 })
	base(map, { name: 'cinderyard', at: AT.cinderyard, back: 90, wood: 'burnt', gold: 20000 })
	base(map, { name: 'mothcamp', at: AT.mothcamp, back: 270, wood: 'moth', gold: 20000 })
	base(map, { name: 'westVein', at: AT.westVein, back: 250, wood: 'snow', radius: 10, gold: 9000 })
	base(map, { name: 'eastVein', at: AT.eastVein, back: 110, wood: 'snow', radius: 10, gold: 9000 })

	front(map, PLAYER, CAMP, { brinekeep: 'home' })
	front(map, ENEMY, CINDERYARD, { ironhearth: 'cinderhall' })
	front(map, RIVAL, MOTHCAMP, { duskcourt: 'mothhall' })
	front(map, GUARD, GATES)
	for (const { type, owner, from, along, count } of WORKERS)
		for (let i = 0; i < count; i++) place(map, type, owner, { x: from.x + along.x * i, z: from.z + along.z * i })
	for (const { type, name, at } of COMPANY) for (const [x, z] of at) place(map, type, PLAYER, { x, z }, name ? { name } : {})
	for (const { owner, units } of POSTS) for (const [type, x, z] of units) place(map, type, owner, { x, z }, { facing: Math.PI })

	region(map, 'shelf', circle(AT.kiln.x, AT.kiln.z, 24))
}
