/**
 * The pick before a match as it goes: who sits where, whose turn it is and for how long, who is taken, and what was said. The computers take their turns as
 * people would, one after another; the player has the last of them, and may be done long before. Once everybody is sworn in it is over
 */
import { batch, createMemo, createSignal } from 'solid-js'
import { createStore } from 'solid-js/store'
import type { Pick } from '../match'
import { SIDES } from '../numbers'
import { drawn, type Picks, vowDrawn, VOWS_FOR } from './draft'
import { madeFor, nameOf, PLACE_IDS, placeOf } from './kit'
import type { Line } from './places/arena'

export interface Row {
	line: Line
	/** Its place on the side, and its seat in the match */
	place: number
	seat: number
	/** Who plays */
	who: string
	you: boolean
	/** Waits for its turn, has it, or is done */
	at: 'waits' | 'picks' | 'sworn'
	/** Who it has in hand, known to those of its own side; once sworn, to everybody */
	hero?: string | undefined
	vow?: string | undefined
}

/** Seconds the whole pick takes at most, and a turn of it */
export const WHOLE = 45
export const TURN = 8
/** How long a computer thinks, from and to in milliseconds; and once the player is done and waits for the rest */
const THINKS = [1900, 3300] as const
const HURRIES = [480, 820] as const
const FIRST = 1500

const LINE_SEATS: Record<Line, readonly number[]> = { ours: SIDES.sworn.seats, theirs: SIDES.forsworn.seats }

export interface PickOptions {
	/** One against one, on the one lane */
	alone?: boolean
	/** Who was played last, and with which vow */
	mine: Pick
	random?: () => number
	/** Who is to be expected somewhere, said before they are there */
	expects?: (row: Row, hero: string) => void
	/** Somebody is done */
	swears?: (row: Row) => void
	/** Everybody is */
	over: (picks: Picks) => void
}

export type Picking = ReturnType<typeof createPick>

export function createPick({ alone = false, mine, random = Math.random, expects, swears, over }: PickOptions) {
	const places = alone ? [0] : [...PLACE_IDS.keys()]
	const [rows, setRows] = createStore<Row[]>([])
	const [hand, setHand] = createSignal(mine.hero)
	const [left, setLeft] = createSignal(WHOLE)
	const [turnLeft, setTurnLeft] = createSignal(TURN)
	const [turn, setTurn] = createSignal(-1)
	const [said, setSaid] = createSignal<readonly { id: number; who?: string; line?: Line; text: string }[]>([])
	/** Who each computer means to play: nobody twice, and never whom the player has in hand */
	const means = new Map<number, string>()
	const timers = new Set<ReturnType<typeof setTimeout>>()
	const later = (run: () => void, wait: number) => {
		const timer = setTimeout(() => (timers.delete(timer), run()), wait)
		timers.add(timer)
	}
	let lines = 0
	const says = (text: string, row?: Row) => setSaid((was) => [...was.slice(-6), { id: lines++, text, ...(row && { who: row.who, line: row.line }) }])
	const between = ([from, to]: readonly [number, number]) => from + random() * (to - from)

	const you = createMemo(() => rows.find((row) => row.you))
	const own = () => you()?.place ?? 0
	const sworn = () => you()?.at === 'sworn'
	const holder = (hero: string) => rows.find((row) => row.at === 'sworn' && row.hero === hero)
	const setRow = (seat: number, next: Partial<Row>) => setRows((row) => row.seat === seat, next)
	const at = (seat: number) => rows.find((row) => row.seat === seat)!
	// (on the one lane anybody may be met)
	const draws = (row: Row) =>
		drawn(alone ? Math.floor(random() * PLACE_IDS.length) : row.place, random, [
			hand(),
			...means.values(),
			...rows.flatMap((other) => (other.at === 'sworn' && other.hero ? [other.hero] : []))
		])
	const plan = (row: Row) => {
		means.delete(row.seat)
		const hero = draws(row)
		means.set(row.seat, hero)
		expects?.(row, hero)
	}

	/** Puts everybody in their seats, the player in the one of a place */
	const seat = (own: number) => {
		means.clear()
		let computers = 0
		setRows(
			(['ours', 'theirs'] as const).flatMap((line) =>
				places.map((place): Row => {
					const you = line === 'ours' && place === own
					return {
						line,
						place,
						seat: LINE_SEATS[line][place],
						you,
						who: you ? 'You' : `Computer ${++computers}`,
						at: 'waits',
						...(you && { hero: hand(), vow: mine.vow })
					}
				})
			)
		)
		for (const row of rows) if (!row.you) plan(row)
	}
	seat(alone ? 0 : placeOf(mine.hero))

	const mixed = (all: number[]) => {
		const from = [...all]
		return all.map(() => from.splice(Math.floor(random() * from.length), 1)[0])
	}
	/** Whose turn is when, by seat: the other side begins, then two and two, and the player is the last */
	let order: number[] = []
	const orders = () => {
		const [ours, theirs] = (['ours', 'theirs'] as const).map((line) =>
			mixed(rows.filter((row) => row.line === line && !row.you).map(({ seat }) => seat))
		)
		order = alone ? [...theirs, you()!.seat] : [...[0, 1, 1, 0, 0, 1, 1, 0, 0].map((side) => (side ? ours : theirs).shift()!), you()!.seat]
	}
	orders()

	const swear = (row: Row, hero: string, vow: string) => {
		setRow(row.seat, { at: 'sworn', hero, vow })
		means.delete(row.seat)
		says(`locked in ${nameOf(hero)}`, row)
		swears?.(at(row.seat))
		if (rows.every((each) => each.at === 'sworn')) {
			stop()
			over(Object.fromEntries(rows.map((each) => [each.seat, { hero: each.hero!, vow: each.vow! }])))
		}
	}
	let going: (() => void) | undefined
	const next = () => {
		going = undefined
		const index = order.findIndex((seat) => at(seat).at !== 'sworn')
		if (index < 0) return
		const row = at(order[index])
		setTurn(row.seat)
		setTurnLeft(TURN)
		setRow(row.seat, { at: 'picks' })
		if (row.you) return
		const wait = between(sworn() ? HURRIES : THINKS)
		// (whom the player took meanwhile, or holds, somebody else does not take)
		const sure = () => {
			const hero = means.get(row.seat)
			if (!hero || hero === hand() || holder(hero)) plan(row)
			return means.get(row.seat)!
		}
		if (row.line === 'ours') later(() => at(row.seat).at === 'picks' && setRow(row.seat, { hero: sure() }), wait * 0.45)
		const done = () => {
			if (going !== done) return
			going = undefined
			swear(row, sure(), vowDrawn(alone ? placeOf(means.get(row.seat)) : row.place, random))
			next()
		}
		going = done
		later(done, wait)
	}
	const clock = setInterval(() => {
		setLeft((was) => Math.max(0, was - 1))
		setTurnLeft((was) => Math.max(0, was - 1))
		if (!left()) lock()
	}, 1000)
	const stop = () => {
		clearInterval(clock)
		for (const timer of timers) clearTimeout(timer)
		timers.clear()
		setTurn(-1)
	}
	for (const [index, row] of rows.filter(({ line }) => line === 'ours').entries()) later(() => says('joined', at(row.seat)), 150 + index * 190)
	later(next, FIRST)

	/** The player is done */
	function lock(): boolean {
		const row = you()!
		if (row.at === 'sworn' || holder(hand())) return false
		swear(row, hand(), row.vow!)
		// (whoever is thinking has thought enough)
		const thinking = going
		if (thinking) later(thinking, between(HURRIES))
		return true
	}
	return {
		rows,
		you: () => you()!,
		own,
		hand,
		left,
		turn,
		turnLeft,
		said,
		sworn,
		/** Who has a hero already, where somebody does */
		holder,
		free: (hero: string) => !holder(hero),
		choose(hero: string) {
			if (sworn() || holder(hero)) return
			setHand(hero)
			setRow(you()!.seat, { hero })
			// (a computer that meant to play them means somebody else now)
			for (const row of rows) if (!row.you && means.get(row.seat) === hero) plan(row)
		},
		vows: (vow: string) => void (!sworn() && setRow(you()!.seat, { vow })),
		/** Whether the player may have another place of their side: who has it has not chosen yet */
		open: (place: number) => !alone && !sworn() && rows.some((row) => row.line === 'ours' && !row.you && row.place === place && row.at === 'waits'),
		/** Changes places with a computer of one's own side */
		sits: (place: number) =>
			batch(() => {
				const mine = { ...you()! }
				const other = { ...rows.find((row) => row.line === 'ours' && row.place === place)! }
				setRow(mine.seat, { you: false, who: other.who, at: 'waits', hero: undefined, vow: undefined })
				setRow(other.seat, { you: true, who: 'You', at: mine.at, hero: mine.hero, vow: mine.vow })
				order = order.map((seat) => (seat === mine.seat ? other.seat : seat === other.seat ? mine.seat : seat))
				if (turn() === mine.seat) setTurn(other.seat)
				means.delete(other.seat)
				plan(at(mine.seat))
			}),
		lock,
		/** Whom the computers mean to play, and whom the player has in hand */
		likely: () => [...means.values(), ...rows.flatMap(({ hero }) => hero ?? [])],
		meant: () => rows.flatMap((row) => (means.has(row.seat) ? [{ row, hero: means.get(row.seat)! }] : [])),
		stop
	}
}

/** The vow a place wants, where the one in hand does not serve it: the jungle's, and off it again */
export function vowWanted(place: number, vow: string): string | undefined {
	const claim = VOWS_FOR.jungle[0]
	if (PLACE_IDS[place] === 'jungle') return vow === claim ? undefined : claim
	return vow === claim ? VOWS_FOR[PLACE_IDS[place]][0] : undefined
}
/** The place a hero is made for, where it is not the one the player has */
export const betterPlace = (hero: string, place: number): number | undefined => (PLACE_IDS[place] === madeFor(hero) ? undefined : placeOf(hero))
