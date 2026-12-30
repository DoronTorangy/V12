/**
 * Writes the roll of the trophy room (`src/menu/trophies.json`) from what `packages/folk` says: every unit and hero of the
 * five peoples, in its people's order, with its name, what the art says of it, what it holds, what it is good for, the
 * states it has a model for, the clips it strikes with and the abilities it casts. From the roster itself, so that none is missed; `tests/trophies.test.ts`
 * fails when the file is older than the roster (`npm run trophies -w oathbone`)
 */
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { abilities, FIGHTERS, type Folk, heroAbilities, person, type Race, RACES, type Role, units, unitsOf, wearing } from 'folk'
import art from '../../../packages/folk/src/folk.json'
import type { Shape } from '../src/menu/places/trophyHull'
import { spells } from '../../../packages/folk/src/effects'
import { hasModel, shapeOf } from './trophyShape'

export interface Trophy {
	id: string
	people: Race
	hero: boolean
	name: string
	about: string
	/** How tall it stands, in cells */
	height: number
	weapons: string[]
	strengths: string[]
	/** The states it has a model of its own for, beside whole */
	states: string[]
	/** The clips it strikes with, two at the most: one after the other in its show of arms (`src/menu/places/trophyShow.ts`) */
	strikes: string[]
	/** The abilities it casts, one of them at the end of each show */
	casts: string[]
	/** How it stands to be looked at: a clip of its own held at a moment of it, in seconds */
	/** A hero's own name ("Orsen"), where it has one that is not its kind's */
	called?: string
	pose: { clip: string; at: number; turn?: number; chin?: number; poise?: { bone: string; about: 'side' | 'front' | 'up'; angle: number }[] }
	portrait: string
}

const ROLES: Record<Role, string> = {
	worker: 'Gathers, builds and mends',
	line: 'Stands in the line',
	shooter: 'Kills from afar',
	caster: 'Works magic',
	siege: 'Breaks walls and crowds',
	flyer: 'Fights from the air',
	giant: 'The largest they have',
	hero: 'A hero: grows with every fight',
	called: 'Called up, not trained'
}

/** A file's name as words: `harpoon_gun` is a harpoon gun */
const words = (name: string) => name.replace(/[_.]+/g, ' ').replace(/^./, (first) => first.toUpperCase())

const named = new Map([...abilities, ...heroAbilities].map((each) => [each.id, each.name]))

/**
 * How one stands to be looked at: still. Its standing clip held at a moment of its own, a little turned, the weapon low
 * or planted as it carries it; nobody's arms are up but in the blow. Who shoots with both hands has the shot drawn and
 * level. A hero's chin is down
 */
function poseOf(id: Folk): Trophy['pose'] {
	const [of, { clips }] = [FIGHTERS[id], person(id)]
	const strike = of.clips[0]
	const hero = of.role === 'hero'
	if (strike.startsWith('Ranged_2H') && !hero)
		return { clip: strike, at: Math.round((clips[strike]?.marks?.[0]?.at ?? (clips[strike]?.seconds ?? 1) * 0.5) * 80) / 100 }
	const stands = clips.Idle_A ? 'Idle_A' : Object.keys(clips)[0]
	// (no two at the same moment of it, or turned quite alike)
	const own = [...id].reduce((sum, letter) => sum + letter.charCodeAt(0), 0)
	return {
		clip: stands,
		at: Math.round((clips[stands]?.seconds ?? 1) * (0.15 + (own % 6) * 0.12) * 100) / 100,
		// (who holds a shield before it is turned the other way and further: the shield at its side, itself seen past it)
		turn: person(id).hold.some((each) => each.src.includes('shield')) ? -0.85 : 0.22 + (own % 4) * 0.06,
		...(hero && { chin: 0.14 }),
		// (Gustcleaver's targe is as wide as he is: the forearm that bears it turned out, so that it stands edge on at his side)
		...(id === 'gustcleaver' && { poise: [{ bone: 'lowerarm.l', about: 'up' as const, angle: -1.1 }] })
	}
}

/** The abilities one casts by itself, that are seen and not only felt: with a clip of their own */
const castBy = (id: Folk): string[] => {
	const { clips } = person(id)
	return (FIGHTERS[id].abilities ?? []).filter((ability) => {
		const clip = spells[ability]?.cast?.clip
		return [clip ?? []].flat().some((name) => clips[name])
	})
}

/** A hero's own name, where what is said of it begins with one ("Orsen, king of …", "Mother Rend. She …") */
const calledOf = (about: string) => /^((?:Mother )?[A-Z][a-z]+)(?:[,.:]| the )/.exec(about)?.[1]

export function trophies(): Trophy[] {
	return (Object.keys(RACES) as Race[]).flatMap((people) =>
		unitsOf(people).map((id: Folk): Trophy => {
			const [of, made] = [FIGHTERS[id], person(id)]
			const own = (art.folk as Record<string, { states?: string[] } | undefined>)[id]
			const knows = (of.abilities ?? []).map((each) => named.get(each)).filter((each): each is string => !!each)
			return {
				id,
				people,
				hero: (RACES[people].heroes as readonly string[]).includes(id),
				name: units.find((unit) => unit.id === id)!.name,
				...((RACES[people].heroes as readonly string[]).includes(id) && calledOf(made.about) && { called: calledOf(made.about) }),
				about: made.about,
				height: Math.round(made.height * of.size * 100) / 100,
				weapons: [...new Set(made.hold.map((held) => words(held.src)))],
				strengths: [
					ROLES[of.role],
					`Health ${of.health}${of.armor ? `, armor ${of.armor}` : ''}`,
					`Strikes for ${of.damage} every ${of.every} s${of.range ? `, from ${of.range} paces` : ''}`,
					...(knows.length ? [`Knows ${knows.join(', ')}`] : [])
				],
				states: own?.states ?? [],
				strikes: [...new Set(of.clips)].filter((clip) => made.clips[clip]).slice(0, 2),
				casts: castBy(id),
				pose: poseOf(id),
				portrait: `images/folk/${wearing(id)}.webp`
			}
		})
	)
}

/** The room one takes as it stands there, in every state it has a model for (`trophyShape.ts`) */
export function trophyShape({ id, pose, strikes, height, states }: Trophy): Promise<Shape> {
	const [who, of] = [wearing(id as Folk), FIGHTERS[id as Folk]]
	const { hold, clips } = person(id as Folk)
	const own = states.filter((state) => hasModel(`${who}.${state}`))
	return shapeOf(
		['', ...own].map((state) => ({
			model: state ? `${who}.${state}` : who,
			hold: hold.map(({ src, at }) => ({ src: state && hasModel(`${src}_${state}`) ? `${src}_${state}` : src, at }))
		})),
		pose,
		strikes.map((clip) => ({ clip, seconds: clips[clip].seconds })),
		of.size,
		height,
		!!of.flying
	)
}

if (process.argv[1]?.endsWith('trophies.ts')) {
	const roll = trophies()
	// (written as the repository's formatter would have it, so that it passes its check as it comes)
	const { format, resolveConfig } = await import('prettier')
	const file = join(import.meta.dirname, '../src/menu/trophies.json')
	const put = async (path: string, value: unknown) =>
		writeFile(path, await format(JSON.stringify(value), { ...(await resolveConfig(path)), filepath: path }))
	await put(file, roll)
	const shapes: Record<string, Shape> = {}
	for (const trophy of roll) shapes[trophy.id] = await trophyShape(trophy)
	await put(join(import.meta.dirname, '../src/menu/trophyShapes.json'), shapes)
	console.log(
		`${roll.length} trophies: ${(Object.keys(RACES) as Race[]).map((people) => `${people} ${roll.filter((each) => each.people === people).length}`).join(', ')}`
	)
}
