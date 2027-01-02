/**
 * The Vigil: everybody picks a hero and a vow, one after another, with the ring where the two sides will meet dim behind it (`places/arena.ts`). The match is
 * put up meanwhile. As the last is sworn in the screen gives way, the camera goes down between the two lines, and from there straight into the match
 */
import { inputDevice } from '@v12-engine/client'
import type { Scene, SceneOpenContext } from '@v12-engine/client/app'
import { PadGlyph } from '@v12-engine/client/kit'
import { createEffect, createMemo, createSignal, For, type JSX, on, onCleanup, onMount, Show } from 'solid-js'
import { PLACES } from '../../heroes/index'
import type { Pick } from '../../match'
import { centuriesIcons } from '../../look/icons'
import { vows } from '../../vows'
import type { Picks } from '../draft'
import { AbilityPicture } from '../faces'
import { face, keep, kept, kitOf, madeFor, nameOf, partOf, PLACE_IDS, placeOf, TITLES } from '../kit'
import { LORE } from '../lore'
import { PlaceSign } from '../marks'
import { laid } from '../page'
import { betterPlace, createPick, type Picking, type Row, TURN, vowWanted, WHOLE } from '../pick'
import { arena, arenaStage, type Line, TIMES } from '../places/arena'
import { fieldStage } from '../places/field'
import { setUp } from '../playing'
import { type Kind, played } from './home'
import './vigil.css'

type Sound = (name: string, volume?: number) => void

const ALL = PLACE_IDS.flatMap((place) => PLACES[place].map(({ unit }) => unit.id))
const vowOf = (id: string | undefined) => vows.find((vow) => vow.id === id)
const vowIcon = (id: string) => (centuriesIcons.abilities as Record<string, string>)[id]
/** Milliseconds the match waits after the screen is there, so that its own coming in is not disturbed; and after a change of places */
const SETTLES = 700
/** Milliseconds from the last oath to when the match may come, and how long the screen takes to leave */
const MEETS = TIMES.stands * 1000 + 1500
const LEAVES = 700

/** One seat of a side: its place, who sits there, whom they play and with what */
function Seat(props: { row: Row; pick: Picking; alone: boolean; sound: Sound }): JSX.Element {
	const { pick } = props
	const place = () => PLACE_IDS[props.row.place]
	const turn = () => pick.turn() === props.row.seat
	/** The other side's are known once they are sworn in */
	const hero = () => (props.row.line === 'ours' || props.row.at === 'sworn' ? props.row.hero : undefined)
	const open = () => props.row.line === 'ours' && pick.open(props.row.place)
	return (
		<li data-seat={props.row.seat} data-at={props.row.at} classList={{ 'rcc-turn': turn(), 'rcc-you': props.row.you }}>
			<span class='rcc-medal'>
				<Show when={hero()} fallback={<PlaceSign place={props.alone ? 'all' : place()} />}>
					{(id) => <img src={face(id())} alt='' draggable={false} />}
				</Show>
			</span>
			<Show when={props.row.vow}>
				{(vow) => <img class='rcc-vow-sign' src={vowIcon(vow())} alt={vowOf(vow())?.name} title={vowOf(vow())?.name} draggable={false} />}
			</Show>
			<div>
				<Show when={turn()}>
					<em>Choosing</em>
				</Show>
				<b>{hero() && props.row.at === 'sworn' ? nameOf(hero()!) : props.alone ? 'The lane' : TITLES[place()]}</b>
				<span>{props.row.at === 'sworn' && !props.alone ? `${props.row.who} · ${TITLES[place()]}` : props.row.who}</span>
			</div>
			<Show when={turn()}>
				<strong>{props.row.you ? pick.left() : pick.turnLeft()}</strong>
			</Show>
			<Show when={open()}>
				<button
					type='button'
					class='rcc-trade'
					aria-label={`Play ${TITLES[place()].toLowerCase()} instead`}
					onClick={() => (props.sound('press-iron', 0.5), pick.sits(props.row.place))}
				>
					Take
				</button>
			</Show>
		</li>
	)
}

/** All who can be picked, found by their place or their name */
function Heroes(props: {
	pick: Picking
	sound: Sound
	search: (field: HTMLInputElement) => void
	shows: (shown: () => string[]) => void
	lock: () => void
}): JSX.Element {
	const { pick } = props
	const [only, setOnly] = createSignal<(typeof PLACE_IDS)[number]>()
	const [byPlace, setByPlace] = createSignal(false)
	const [typed, setTyped] = createSignal('')
	const shown = createMemo(() => {
		const words = typed().trim().toLowerCase()
		const some = ALL.filter(
			(id) =>
				(!only() || madeFor(id) === only()) && (!words || nameOf(id).toLowerCase().includes(words) || LORE[id].role.toLowerCase().includes(words))
		)
		return byPlace() ? some : some.sort((a, b) => nameOf(a).localeCompare(nameOf(b)))
	})
	props.shows(shown)
	let list: HTMLDivElement | undefined
	createEffect(
		on([pick.hand, shown], ([hero]) => list?.querySelector(`[data-hero='${hero}']`)?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }))
	)
	return (
		<section class='rcc-grid' aria-label='Heroes' inert={pick.sworn()}>
			<div class='rcc-sift'>
				<div role='group' aria-label='Made for' data-pad-tabs>
					<For each={PLACE_IDS}>
						{(place) => (
							<button
								type='button'
								data-place={place}
								title={TITLES[place]}
								aria-label={TITLES[place]}
								aria-pressed={only() === place}
								onClick={() => (props.sound('hover', 0.5), setOnly((was) => (was === place ? undefined : place)))}
							>
								<PlaceSign place={place} />
							</button>
						)}
					</For>
				</div>
				<button type='button' class='rcc-sort' data-sort onClick={() => setByPlace((was) => !was)}>
					{byPlace() ? 'Sorted by place' : 'Sorted by name'}
				</button>
				<input
					ref={props.search}
					type='search'
					placeholder='Search'
					aria-label='Search'
					spellcheck={false}
					autocomplete='off'
					value={typed()}
					onInput={(event) => setTyped(event.currentTarget.value)}
				/>
			</div>
			<div class='rcc-all' ref={list} data-pad-picks>
				<For each={shown()} fallback={<p>Nobody by that name</p>}>
					{(id) => (
						<button
							type='button'
							data-hero={id}
							title={pick.holder(id) ? `${nameOf(id)} is taken by ${pick.holder(id)!.who}` : undefined}
							aria-pressed={pick.hand() === id}
							disabled={!pick.free(id) && pick.hand() !== id}
							onClick={() => (props.sound('press-iron', 0.35), pick.choose(id))}
							onDblClick={props.lock}
							onPointerEnter={() => pick.free(id) && props.sound('hover', 0.25)}
						>
							<img src={face(id)} alt='' draggable={false} />
							<span>{nameOf(id)}</span>
						</button>
					)}
				</For>
			</div>
		</section>
	)
}

/** The ring round the heroes: two hoops of iron with a notch for every third degree */
const Hoop = (): JSX.Element => (
	<svg class='rcc-hoop' viewBox='-100 -100 200 200' aria-hidden='true'>
		<circle r='99' />
		<circle r='91' stroke-width='5' pathLength='360' stroke-dasharray='0.5 2.5' />
		<circle r='84.5' stroke-width='1.1' />
		<circle r='82.6' />
	</svg>
)

export interface VigilProps {
	kind: Kind
	goTo: SceneOpenContext['goTo']
	sound: Sound
	/** Whether the screen is whole and in sight: what is heavy waits for it */
	there?: () => boolean
}

export function Vigil(props: VigilProps): JSX.Element {
	/** Alone against one on the one lane: nobody stands beside */
	const alone = props.kind.map === 'lane'
	const [at, setAt] = createSignal<'pick' | 'leaves' | 'arena'>('pick')
	const [share, setShare] = createSignal(0)
	const [note, setNote] = createSignal<string>()
	const [versus, setVersus] = createSignal(false)
	/** All ten are seen at once: of those further back only the name is said */
	const [whole, setWhole] = createSignal(false)
	const timers: ReturnType<typeof setTimeout>[] = []
	const later = (run: () => void, wait: number) => void timers.push(setTimeout(run, wait))
	let search: HTMLInputElement | undefined
	let shown: () => string[] = () => []
	const plates = new Map<string, HTMLElement>()

	// ---- the match, put up behind
	let settle: (picks: Picks | undefined) => void = () => {}
	let pass: () => void = () => {}
	/** The seat the match is being put up for */
	let putFor: number | undefined
	/** The player is on the way out: this screen stays a moment until the next has come, and must not ask for a match any more */
	let left = false
	const putUp = () => {
		const me = pick.you().seat
		if (left || putFor === me) return
		// (one put up for another seat is let go)
		settle(undefined)
		pass()
		putFor = me
		setShare(0)
		const sworn = new Promise<Picks | undefined>((done) => (settle = done))
		const gate = new Promise<void>((done) => (pass = done))
		setUp({ map: 'tithefield', me, picks: {}, ...props.kind, sworn, gate, likely: pick.likely, tells: (share) => putFor === me && setShare(share) })
		props.goTo({ id: 'match' })
	}

	// ---- the pick
	/** (who is expected as the pick is made is said to the ring at once, below) */
	let arenaReady = false
	const lineIn = (row: Row) => [row.line, alone ? placeOf(kept().hero) : row.place] as const
	const pick = createPick({
		alone,
		mine: kept(),
		expects: (row, hero) => arenaReady && arena.expects(...lineIn(row), hero),
		swears(row) {
			arena.stands(...lineIn(row), row.hero)
			props.sound(row.you ? 'bell' : 'press-stone', row.you ? 0.8 : 0.5)
		},
		over: (picks) => meets(picks)
	})
	const ownPlace = () => (alone ? placeOf(kept().hero) : pick.own())
	/** The ring, for the place the player has: whoever is sworn in already comes back to it */
	const ring = () => {
		arena.opens(ownPlace())
		for (const { row, hero } of pick.meant()) arena.expects(...lineIn(row), hero)
		for (const row of pick.rows) if (row.at === 'sworn') arena.stands(...lineIn(row), row.hero)
		arena.stands('ours', ownPlace(), pick.hand())
	}
	ring()
	arenaReady = true
	createEffect(on(pick.hand, (hero) => arena.stands('ours', ownPlace(), hero), { defer: true }))
	/** The vow the place wants is put in one's hand, and that is said */
	const serves = () => {
		const { vow, place } = pick.you()
		const wanted = alone ? undefined : vowWanted(place, vow!)
		if (!wanted) return setNote(undefined)
		pick.vows(wanted)
		setNote(
			wanted === 'rc.claim'
				? `${vowOf(vow)!.name} is swapped for Claim: the jungle is slow work without it`
				: `Claim is swapped for ${vowOf(wanted)!.name}: there is little to claim outside the jungle`
		)
	}
	serves()
	createEffect(
		on(
			pick.own,
			() => {
				serves()
				ring()
				if (putFor !== undefined) later(putUp, SETTLES)
			},
			{ defer: true }
		)
	)
	createEffect(() => (props.there?.() ?? true) && later(() => at() === 'pick' && putFor === undefined && putUp(), SETTLES))
	/** A place their hero is made for and the player has not */
	const better = () => (alone || pick.sworn() ? undefined : betterPlace(pick.hand(), pick.own()))

	const lock = () => {
		if (left || pick.sworn()) return
		const mine: Pick = { hero: pick.hand(), vow: pick.you().vow! }
		if (!pick.lock()) return
		keep(mine)
		played(props.kind)
	}

	// ---- the two sides face to face
	let began = Infinity
	const ready = () => share() >= 1
	function meets(picks: Picks) {
		// (the time may have run out on who had not chosen)
		const { hero, vow } = pick.you()
		keep({ hero: hero!, vow: vow! })
		played(props.kind)
		putUp()
		settle(picks)
		setAt('leaves')
		began = performance.now()
		later(() => setAt('arena'), LEAVES)
		later(() => setVersus(true), TIMES.turns * 1000 - 500)
		later(() => setVersus(false), TIMES.turns * 1000 + 1500)
		later(() => setWhole(true), TIMES.stands * 1000 - 1400)
		later(() => ready() && pass(), MEETS)
		arena.meets((line, place, x, y, scale, clear) => {
			const plate = plates.get(`${line} ${place}`)
			if (!plate) return
			const shows = clear > 0.01
			if (shows) plate.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`
			const opacity = shows ? clear.toFixed(2) : '0'
			if (plate.style.opacity !== opacity) plate.style.opacity = opacity
		})
	}
	createEffect(() => ready() && performance.now() - began >= MEETS && pass())

	// ---- the keys
	createEffect(
		on(
			() => props.there?.(),
			(there) => there && left && leave(),
			{ defer: true }
		)
	)
	const back = () => {
		if (left) return
		left = true
		// (still coming in: the home screen's world is not let go of yet, and would be made anew)
		if (!(props.there?.() ?? true)) return
		leave()
	}
	const leave = () => {
		for (const timer of timers) clearTimeout(timer)
		pick.stop()
		props.sound('back', 0.8)
		props.goTo({ id: 'home' })
	}
	/** How many stand in a row: as many as the window has room for */
	const inRow = () => {
		const list = search?.closest('.rcc-grid')?.querySelector('.rcc-all')
		return (
			(list &&
				getComputedStyle(list)
					.gridTemplateColumns.split(' ')
					.filter((each) => parseFloat(each)).length) ||
			1
		)
	}
	const walk = (by: number) => {
		const all = shown()
		if (!all.length) return
		let to = all.indexOf(pick.hand())
		if (to < 0) return pick.choose(all.find(pick.free) ?? pick.hand())
		// (past whoever is taken, and not round the end)
		do to += by
		while (all[to] && !pick.free(all[to]))
		if (all[to]) pick.choose(all[to])
	}
	const ARROWS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }
	const heard = (event: KeyboardEvent): boolean => {
		if (event.metaKey || event.ctrlKey || event.altKey) return false
		const { key } = event
		if (at() !== 'pick') {
			if ((key === ' ' || key === 'Enter') && ready()) pass()
			return key === ' ' || key === 'Enter' || key === 'Escape'
		}
		const typing = event.target === search
		if (key === 'Escape') {
			if (search?.value) {
				search.value = ''
				search.dispatchEvent(new InputEvent('input', { bubbles: true }))
			} else back()
			return true
		}
		if (pick.sworn()) return false
		if (key in ARROWS && !(typing && search!.value && (key === 'ArrowLeft' || key === 'ArrowRight')))
			return (walk(ARROWS[key] * (key === 'ArrowUp' || key === 'ArrowDown' ? inRow() : 1)), true)
		if (key === 'Enter') {
			const on = (event.target as HTMLElement).closest?.('button')
			if (on && !on.matches('[data-hero], [data-swear]')) return false
			if (typing && !shown().includes(pick.hand())) pick.choose(shown().find(pick.free) ?? pick.hand())
			else lock()
			return true
		}
		// (whoever begins to write is looking for somebody)
		if (!typing && /^\p{L}$/u.test(key)) search?.focus()
		return false
	}
	onMount(() => {
		const listens = (event: KeyboardEvent) => {
			if (!heard(event)) return
			event.preventDefault()
			event.stopImmediatePropagation()
		}
		addEventListener('keydown', listens, true)
		onCleanup(() => removeEventListener('keydown', listens, true))
	})
	document.documentElement.dataset.rccSworn = ''
	onCleanup(() => {
		for (const timer of timers) clearTimeout(timer)
		delete document.documentElement.dataset.rccSworn
		pick.stop()
		arena.leaves()
		settle(undefined)
		pass()
	})

	const title = () => (pick.sworn() ? 'The others are still choosing' : pick.turn() === pick.you().seat ? 'Lock in your hero' : 'Choose your hero')
	const side = (line: Line) => pick.rows.filter((row) => row.line === line)
	return (
		<main class='rcc-vigil' data-at={at()}>
			<Show when={at() !== 'arena'}>
				<div class='rcc-pick' inert={at() !== 'pick'}>
					<Hoop />
					<header>
						<h1>{title()}</h1>
						<div class='rcc-clock' classList={{ 'rcc-late': pick.left() <= 10 }} style={{ '--whole': `${WHOLE}s` }}>
							<i />
							<strong role='timer'>{pick.left()}</strong>
							<i />
						</div>
					</header>
					<button type='button' class='rcc-back' data-pad-back onClick={back}>
						Back
					</button>
					<For each={['ours', 'theirs'] as const}>
						{(line) => (
							<section class={`rcc-side rcc-${line}`} style={{ '--turn': `${TURN}s` }}>
								<h2>{line === 'ours' ? 'Your side' : 'The other side'}</h2>
								<ol>
									<For each={side(line)}>{(row) => <Seat row={row} pick={pick} alone={alone} sound={props.sound} />}</For>
								</ol>
							</section>
						)}
					</For>
					<Heroes pick={pick} sound={props.sound} search={(field) => (search = field)} shows={(all) => (shown = all)} lock={lock} />
					<div class='rcc-hint' aria-live='polite'>
						<Show
							when={better() !== undefined}
							fallback={
								<Show when={note()}>
									{(text) => (
										<p>
											{text()}{' '}
											<button type='button' aria-label='Close' onClick={() => setNote(undefined)}>
												×
											</button>
										</p>
									)}
								</Show>
							}
						>
							<p>
								{`${nameOf(pick.hand())} is made for ${TITLES[PLACE_IDS[better()!]].toLowerCase()}`}
								<Show when={pick.open(better()!)}>
									<button type='button' data-better onClick={() => pick.sits(better()!)}>
										Play there
									</button>
								</Show>
							</p>
						</Show>
					</div>
					<footer>
						<ul aria-label='Abilities'>
							<For each={kitOf(partOf(pick.hand()))}>
								{({ id, key, name, says }) => (
									<li tabIndex={0}>
										<AbilityPicture id={id} letter={key} />
										<div role='tooltip'>
											<b>{name}</b>
											<small>{key || 'Passive'}</small>
											<p>{says}</p>
										</div>
									</li>
								)}
							</For>
						</ul>
						<button type='button' class='rcc-key' data-swear data-pad='Start' disabled={pick.sworn()} onClick={lock}>
							{pick.sworn() ? 'Locked in' : 'Lock in'}
						</button>
						<ul aria-label='Vow'>
							<For each={vows}>
								{(one) => (
									<li>
										<button
											type='button'
											data-vow={one.id}
											aria-label={one.name}
											aria-pressed={pick.you().vow === one.id}
											disabled={pick.sworn()}
											onClick={() => (props.sound('press-iron', 0.4), setNote(undefined), pick.vows(one.id))}
										>
											<img class='rcc-ability' src={vowIcon(one.id)} alt='' draggable={false} />
										</button>
										<div role='tooltip'>
											<b>{one.name}</b>
											<small>{`${one.cooldown} s`}</small>
											<p>{one.description}</p>
										</div>
									</li>
								)}
							</For>
						</ul>
						<p>{`${nameOf(pick.hand())}, ${LORE[pick.hand()].role.toLowerCase()}`}</p>
						<p>{`Vow: ${vowOf(pick.you().vow)?.name}`}</p>
					</footer>
					<ol class='rcc-said-lines' aria-live='polite'>
						<For each={pick.said()}>
							{({ who, line, text }) => (
								<li>
									<b class={`rcc-${line}`}>{who}</b> {text}
								</li>
							)}
						</For>
					</ol>
				</div>
			</Show>
			<Show when={at() !== 'pick'}>
				<div class='rcc-meet'>
					<For each={pick.rows}>
						{(row) => (
							<div
								class={`rcc-plate rcc-${row.line}`}
								classList={{ 'rcc-you': row.you, 'rcc-far': whole() && (row.place - pick.own() + 5) % 5 > 1 }}
								ref={(plate) => plates.set(lineIn(row).join(' '), plate)}
							>
								<div>
									<b>{nameOf(row.hero!)}</b>
									<span>
										{row.who}
										<img src={vowIcon(row.vow!)} alt='' />
										{vowOf(row.vow)?.name}
									</span>
								</div>
							</div>
						)}
					</For>
					<div class='rcc-versus' classList={{ 'rcc-on': versus() }}>
						<b class='rcc-ours'>{alone ? nameOf(pick.hand()) : 'The Sworn'}</b>
						<i>versus</i>
						<b class='rcc-theirs'>{alone ? nameOf(side('theirs')[0].hero!) : 'The Forsworn'}</b>
					</div>
					<div class='rcc-loads' classList={{ 'rcc-ready': ready() }}>
						<div>
							<i style={{ transform: `scaleX(${share()})` }} />
						</div>
						<span>
							{ready() ? (
								inputDevice() === 'gamepad' ? (
									<>
										<PadGlyph button='A' /> To the field
									</>
								) : (
									'Space: to the field'
								)
							) : (
								'The field is being made ready'
							)}
						</span>
					</div>
				</div>
			</Show>
		</main>
	)
}

export const vigilScene: Scene<{ kind?: Kind }> = {
	id: 'vigil',
	name: 'The Vigil',
	names: [{ id: 'home' }, { id: 'match' }],
	open(element, context) {
		const [there, setThere] = createSignal(false)
		void context.warm?.('match')
		/** The match is put up over this screen, out of sight, while there is still much to press here: the app would not let it be pressed any more */
		const goTo = ((...to: Parameters<typeof context.goTo>) => {
			context.goTo(...to)
			element.closest('[data-scene-layer]')?.removeAttribute('inert')
		}) as SceneOpenContext['goTo']
		return laid(element, context, {
			...arenaStage,
			title: 'The Vigil',
			frame: 0.3,
			keeps: [fieldStage.world.id],
			onShown: () => setThere(true),
			screen: () => <Vigil kind={context.args.kind ?? {}} goTo={goTo} sound={(name, volume) => arenaStage.stage.sound(name, volume)} there={there} />
		})
	}
}
