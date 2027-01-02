/** The twenty-five in a low strip, all or those of one place, and what goes with a hero wherever they are shown: their abilities' pictures */
import { createEffect, createSignal, For, type JSX, on, Show } from 'solid-js'
import { PLACES } from '../heroes/index'
import { centuriesIcons } from '../look/icons'
import type { Place } from '../heroes/index'
import { face, madeFor, nameOf, PLACE_IDS, TITLES } from './kit'

const ALL = PLACE_IDS.flatMap((place) => PLACES[place].map(({ unit }) => unit.id))

/** Which are shown, and who comes next among them */
export function createFaces(first: string) {
	const [only, setOnly] = createSignal<Place | undefined>()
	const [hero, setHero] = createSignal(first)
	const shown = () => ALL.filter((id) => !only() || madeFor(id) === only())
	return {
		only,
		hero,
		setHero,
		shown,
		filter(place: Place | undefined) {
			setOnly(place)
			if (!shown().includes(hero())) setHero(shown()[0])
		},
		/** Who is so many away from the one in hand, round the end */
		beside(by: number, from = hero()): string {
			const all = shown()
			return all[(all.indexOf(from) + by + all.length) % all.length]
		}
	}
}
export type Faces = ReturnType<typeof createFaces>

export function FaceStrip(props: {
	faces: Faces
	/** What a click does, and a double click */
	onPick: (hero: string) => void
	onSure?: (hero: string) => void
	sound: (name: string, volume?: number) => void
	disabled?: boolean
}): JSX.Element {
	let strip: HTMLDivElement | undefined
	const { faces } = props
	createEffect(
		on(faces.hero, (hero) =>
			strip?.querySelector(`[data-hero='${hero}']`)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
		)
	)
	return (
		<div class='rcc-faces' inert={props.disabled}>
			<div class='rcc-places' role='group' aria-label='Place' data-pad-tabs>
				<For each={[undefined, ...PLACE_IDS]}>
					{(place) => (
						<button type='button' data-place={place ?? 'all'} aria-pressed={faces.only() === place} onClick={() => faces.filter(place)}>
							{place ? TITLES[place] : 'All'}
						</button>
					)}
				</For>
			</div>
			<div class='rcc-strip' ref={strip} role='group' aria-label='Heroes' data-pad-picks>
				<For each={faces.shown()}>
					{(id) => (
						<button
							type='button'
							data-hero={id}
							title={nameOf(id)}
							aria-label={nameOf(id)}
							aria-pressed={faces.hero() === id}
							onClick={() => props.onPick(id)}
							onDblClick={() => props.onSure?.(id)}
							onPointerEnter={() => props.sound('hover', 0.3)}
						>
							<img src={face(id)} alt='' draggable={false} />
						</button>
					)}
				</For>
			</div>
		</div>
	)
}

/** An ability's picture; its key's letter where it has none */
export function AbilityPicture(props: { id: string; letter: string }): JSX.Element {
	const [missing, setMissing] = createSignal(false)
	createEffect(
		on(
			() => props.id,
			() => setMissing(false)
		)
	)
	return (
		<Show when={!missing() && centuriesIcons.abilities[props.id]} fallback={<span class='rcc-ability rcc-bare'>{props.letter || '–'}</span>}>
			{(source) => <img class='rcc-ability' src={source()} alt='' onError={() => setMissing(true)} />}
		</Show>
	)
}
