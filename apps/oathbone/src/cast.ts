/** Who speaks: a name, a colour and a face each, their model's, that moves as they speak */
import type { SpeakerLook } from '@v12-engine/client'
import { type Folk, raceOf, type Townsfolk } from 'folk'
import { PEOPLES } from './ids'

/** The heroes, by the unit type they are: each is one person here, and is called by their name wherever a unit's is shown */
export const HEROES = {
	tidesworn: { name: 'Orsen', color: '#7fc4d6' },
	krakenbride: { name: 'Vaela', color: '#8fb5e8' },
	whalebane: { name: 'Harrow', color: '#d8c38f' },
	stormshepherd: { name: 'Torrun', color: '#e6d47a' },
	skyquiver: { name: 'Ilka', color: '#a5d67f' },
	herdfather: { name: 'Bram', color: '#d3a26c' },
	cinderhart: { name: 'Ashka', color: '#ff8a4c' },
	glazemother: { name: 'Oma', color: '#8fb0ff' },
	fusewick: { name: 'Fusewick', color: '#ffb03a' },
	duskregent: { name: 'Malcor', color: '#b58cf0' },
	silkreaver: { name: 'Vesh', color: '#f0719f' },
	palewing: { name: 'Sylie', color: '#cfe8ff' }
} satisfies Partial<Record<Folk, { name: string; color: string }>>

/** Everybody else, by an id of their own, with the unit type whose face they have */
const OTHERS = {
	pell: { name: 'Pell', color: '#bfe0d8', face: 'netmender' },
	dama: { name: 'Dama', color: '#e8a27a', face: 'kiln_mother' },
	soldier: { name: 'Soldier', color: '#9fc0cc', face: 'shoalguard' },
	guard: { name: 'King’s guard', color: '#9fc0cc', face: 'shoalguard' },
	farmer: { name: 'Farmer', color: '#cfc6a8', face: 'salt_villager_1' },
	oldwoman: { name: 'Old woman', color: '#cfc6a8', face: 'salt_villager_2' },
	boy: { name: 'Boy', color: '#cfc6a8', face: 'salt_villager_3' },
	hessa: { name: 'Rider captain', color: '#d8c06a', face: 'hornrider_hessa' },
	warden: { name: 'Gate warden', color: '#9fc0cc', face: 'shoalguard' },
	logger: { name: 'Logger', color: '#e0a070', face: 'ashraker' },
	voice: { name: 'A voice', color: '#c3b4e6', face: 'gloomstitch' },
	raider: { name: 'Raider', color: '#e8906a', face: 'shardrunner' },
	hearthmother: { name: 'Mother of Ashfoot', color: '#e0b090', face: 'kiln_mother' },
	lampkeeper: { name: 'Lampkeeper', color: '#8ff0cf', face: 'lampkeeper' },
	kell: { name: 'Kell', color: '#f0c24a', face: 'kell' },
	messenger: { name: 'Messenger', color: '#d8c06a', face: 'kitelancer' },
	castellan: { name: 'Castellan', color: '#9fc0cc', face: 'reefpiker' },
	skarneth: { name: 'Skarneth', color: '#e0a050', face: 'skarneth' }
} satisfies Record<string, { name: string; color: string; face: Folk | Townsfolk }>

/** Whoever tells the story, whose face is not shown and whose name is not said before its end */
const NARRATOR = { name: 'The one who tells it', color: '#d9cfc0' }

export type Speaker = keyof typeof HEROES | keyof typeof OTHERS | 'narrator'

/** Whose face is seen from a side, past what they hold before it, or from nearer: they are small under all they wear, or beside what they ride */
const SEEN: Partial<Record<Folk | Townsfolk, { angle?: number; zoom?: number }>> = {
	skyquiver: { angle: 0.7 },
	shoalguard: { angle: 0.5 },
	hornrider_hessa: { zoom: 2.3 },
	skarneth: { zoom: 2.2 }
}

/** A unit type's face as it speaks: its model, live and near, in the colour of its people */
const portraitOf = (type: Folk | Townsfolk) => ({ type, zoom: 1.5, color: PEOPLES[raceOf(type)].color, ...SEEN[type] })

const heroes = Object.entries(HEROES).map(([type, look]) => [type, { ...look, portrait: portraitOf(type as Folk) }])
const others = Object.entries(OTHERS).map(([id, { face, ...look }]) => [id, { ...look, portrait: portraitOf(face) }])

export const speakers = Object.fromEntries([...heroes, ...others, ['narrator', NARRATOR]]) as Record<Speaker, SpeakerLook>
