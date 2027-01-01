/**
 * The Vigil: who to play, and the vow to take along. Whoever is pointed at in the strip steps to the brazier of their place; the others of one's side swear in
 * beside them, and once the player has sworn the other side is seen, and the match is there
 */
import type { Scene, SceneOpenContext } from '@v12-engine/client/app'
import { createEffect, createMemo, createSignal, For, type JSX, on, onCleanup, onMount, Show } from 'solid-js'
import { SIDES } from '../../numbers'
import { vows } from '../../vows'
import { everybody, friends, seatOf } from '../draft'
import { AbilityPicture, createFaces, FaceStrip } from '../faces'
import { keep, kept, kitOf, madeFor, nameOf, partOf, PLACE_IDS, placeOf, TITLES } from '../kit'
import { LORE } from '../lore'
import { keys, laid } from '../page'
import { fieldStage } from '../places/field'
import { vigil, vigilStage } from '../places/vigil'
import { setUp } from '../playing'
import { type Kind, played } from './home'

/** When each of the friends has sworn, in milliseconds from the start, and how soon after the player the last of them do */
const SWEAR = [1600, 3000, 4700, 6400]
const AFTER = 260

type At = 'choosing' | 'sworn' | 'others'

export function Vigil(props: { kind: Kind; goTo: SceneOpenContext['goTo']; sound: (name: string, volume?: number) => void }): JSX.Element {
	const faces = createFaces(kept().hero)
	const [vow, setVow] = createSignal(kept().vow)
	const [at, setAt] = createSignal<At>('choosing')
	const [against, setAgainst] = createSignal<string[]>([])
	const [told, tell] = createSignal(0)
	/** Alone against one on the one lane: nobody stands beside */
	const alone = props.kind.map === 'lane'
	const company = friends()
	/** The order the friends swear in, by their places */
	const order = PLACE_IDS.map((_, i) => i).sort(() => Math.random() - 0.5)
	const [sworn, setSworn] = createSignal<ReadonlySet<number>>(new Set<number>())
	const place = createMemo(() => placeOf(faces.hero()))
	const timers: ReturnType<typeof setTimeout>[] = []
	const later = (run: () => void, wait: number) => void timers.push(setTimeout(run, wait))
	let pass: () => void = () => {}

	vigil.empty()
	if (!alone) vigil.expects(company)
	createEffect(() => {
		const own = place()
		vigil.mine(own)
		vigil.stands(own, faces.hero())
		for (const each of PLACE_IDS.keys()) {
			if (each === own) continue
			const there = !alone && sworn().has(each)
			vigil.stands(each, there ? company[each] : undefined)
			vigil.burns(each, there)
		}
	})
	createEffect(on([place, at], ([own, now]) => vigil.burns(own, now !== 'choosing')))

	const joins = () => {
		const next = order.find((each) => each !== place() && !sworn().has(each))
		if (next !== undefined) setSworn((was) => new Set(was).add(next))
		return next !== undefined
	}
	if (!alone) for (const wait of SWEAR) later(() => at() === 'choosing' && joins(), wait)

	const swear = () => {
		if (at() !== 'choosing') return
		setAt('sworn')
		document.documentElement.dataset.rccSworn = ''
		const mine = { hero: faces.hero(), vow: vow() }
		keep(mine)
		played(props.kind)
		const me = alone ? SIDES.sworn.seats[0] : seatOf(mine.hero)
		const picks = everybody(mine)
		for (const [each, seat] of SIDES.sworn.seats.entries()) if (seat !== me) picks[seat] = { hero: company[each] }
		if (alone)
			for (const seat of [...SIDES.sworn.seats, ...SIDES.forsworn.seats]) if (seat !== me && seat !== SIDES.forsworn.seats[0]) delete picks[seat]
		if (alone) picks[me] = mine
		const gate = new Promise<void>((done) => (pass = done))
		setUp({ map: 'tithefield', me, picks, ...props.kind, gate })
		// (the match is put up behind what is still to be seen, and comes as soon as that is over)
		props.goTo({ id: 'match' })
		let wait = 0
		if (!alone) for (let left = 0; left < 4; left++) later(joins, (wait += AFTER))
		later(() => {
			setAt('others')
			const theirs = SIDES.forsworn.seats.map((seat) => picks[seat]?.hero)
			setAgainst(theirs.flatMap((hero) => hero ?? []))
			const shown = alone ? [undefined, undefined, theirs[0]] : theirs
			for (const i of against().keys()) later(() => tell(i + 1), 1500 + i * 380)
			void vigil.others(shown).then(() => later(pass, 1300))
		}, wait + 1100)
	}
	const back = () => {
		props.sound('back', 0.8)
		props.goTo({ id: 'home' })
	}
	onMount(() => {
		const silent = keys((event) => {
			const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
			if (at() !== 'choosing') return event.key === 'Enter' || event.key === ' ' || event.key === 'Escape' ? (pass(), true) : false
			if (event.key === 'Escape') back()
			else if (by) faces.setHero(faces.beside(by))
			else if (event.key === 'Enter' && !(event.target as HTMLElement).closest?.('[data-vow], .rcc-back, .rcc-places')) swear()
			else return false
			return true
		})
		onCleanup(silent)
	})
	onCleanup(() => {
		for (const timer of timers) clearTimeout(timer)
		delete document.documentElement.dataset.rccSworn
		pass()
	})
	return (
		<main class='rcc-vigil' data-at={at()}>
			<Show when={at() === 'choosing'}>
				<button type='button' class='rcc-back' onClick={back}>
					Back
				</button>
			</Show>
			<Show
				when={at() === 'others'}
				fallback={
					<>
						<header>
							<h1>{nameOf(faces.hero())}</h1>
							<p>{`${LORE[faces.hero()].role} · ${alone ? 'alone on the lane' : TITLES[madeFor(faces.hero())]}`}</p>
						</header>
						<div class='rcc-oath'>
							<ul aria-label='Abilities'>
								<For each={kitOf(partOf(faces.hero()))}>
									{({ id, key, name, says }) => (
										<li tabIndex={0}>
											<AbilityPicture id={id} letter={key} />
											<div role='tooltip'>
												<b>{name}</b>
												<p>{says}</p>
											</div>
										</li>
									)}
								</For>
							</ul>
							<div class='rcc-vow'>
								<div role='group' aria-label='Vow'>
									<For each={vows}>
										{(one) => (
											<button
												type='button'
												data-vow={one.id}
												aria-pressed={vow() === one.id}
												disabled={at() !== 'choosing'}
												onClick={() => (props.sound('press-iron', 0.4), setVow(one.id))}
											>
												{one.name}
											</button>
										)}
									</For>
								</div>
								<p>{vows.find(({ id }) => id === vow())?.description}</p>
							</div>
							<button type='button' class='rcc-key' data-swear disabled={at() !== 'choosing'} onClick={swear}>
								{at() === 'choosing' ? 'Swear in' : 'Sworn'}
							</button>
						</div>
						<FaceStrip
							faces={faces}
							onPick={(id) => faces.setHero(id)}
							onSure={(id) => (faces.setHero(id), swear())}
							sound={props.sound}
							disabled={at() !== 'choosing'}
						/>
					</>
				}
			>
				<header>
					<h1>{alone ? 'Against you' : 'The Forsworn'}</h1>
				</header>
				<ol class='rcc-against'>
					<For each={against()}>
						{(hero, i) => (
							<li classList={{ 'rcc-seen': told() > i() }} style={{ 'grid-column': alone ? 3 : undefined }}>
								{nameOf(hero)}
							</li>
						)}
					</For>
				</ol>
				<button type='button' class='rcc-plain rcc-skip' onClick={() => pass()}>
					To the field
				</button>
			</Show>
		</main>
	)
}

export const vigilScene: Scene<{ kind?: Kind }> = {
	id: 'vigil',
	name: 'The Vigil',
	names: [{ id: 'home' }, { id: 'match' }],
	open(element, context) {
		void context.warm?.('match')
		return laid(element, context, {
			...vigilStage,
			title: 'The Vigil',
			frame: 0.3,
			keeps: [fieldStage.world.id],
			screen: () => <Vigil kind={context.args.kind ?? {}} goTo={context.goTo} sound={(name, volume) => vigilStage.stage.sound(name, volume)} />
		})
	}
}
