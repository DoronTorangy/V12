/*
 * A title card (campaign plan CI3): a title, words under it, in a look of those registered, faded in as it is put up and
 * out before it goes. Plain DOM, so that every cinematic has it: the `ui` lane's part `title` (`TITLE_CARD`, the view's
 * entry's own of the name over it), and the kit's `TitleCard` for a screen of the game's own
 */

/**
 * How a title card is laid out: where on the screen, and the classes of its title and of the words under it
 *
 * @beta
 */
export interface TitleLook {
	/** The card's box over the picture: where it stands */
	place: string
	/** CSS classes of the title's text */
	title: string
	/** CSS classes of the words under the title */
	subtitle: string
}

const looks = new Map<string, TitleLook>([
	// in the middle, big: a film's name
	[
		'title',
		{
			place: 'place-content-center text-center',
			title: 'font-display text-[64px] leading-none font-bold text-accent',
			subtitle: 'mt-3 text-[20px] text-foreground/85'
		}
	],
	// a chapter: the small line over the big one, in the middle
	[
		'chapter',
		{
			place: 'place-content-center text-center',
			title: 'font-display text-[44px] leading-none font-bold text-foreground',
			subtitle: 'order-first mb-2 text-[15px] tracking-[0.35em] text-accent uppercase'
		}
	],
	// low on the left: who and where
	[
		'lower-third',
		{
			place: 'content-end justify-start pb-[12vh] pl-[7vw] text-left',
			title: 'font-display text-[34px] leading-tight font-bold text-foreground',
			subtitle: 'text-[17px] text-accent'
		}
	]
])

/**
 * A look of title card by its name, for a card's `style`: in the place of one of the client's (`title`, `chapter`,
 * `lower-third`), or one of the game's own
 *
 * @beta
 */
export function registerTitleLook(name: string, look: TitleLook): void {
	looks.set(name, look)
}

/**
 * The looks of title card there are, by name
 *
 * @beta
 */
export const titleLooks = (): string[] => [...looks.keys()]

/**
 * What a title card shows: its title, the words under it, its look by name (`title` when left out), and the seconds it
 * fades in and out (half a second each when left out); `for`, how long it is up, for when to fade out
 *
 * @beta
 */
export interface TitleCardProps {
	/** The title's text; left out shows none */
	title?: string
	/** The words under the title; left out shows none */
	subtitle?: string
	/** The name of the title look to lay the card out by (`registerTitleLook`); `title` when left out */
	style?: string
	/** Seconds the card takes to fade in; half a second when left out */
	in?: number
	/** Seconds the card takes to fade out; half a second when left out */
	out?: number
	/** Seconds the card stays up, counted from when it is put up; the fade-out starts `out` seconds before it ends */
	for?: number
}

/**
 * The clock a title card fades on where it is not the page's: a cinematic's (`cut.timers`), which pauses, slows and
 * seeks with it
 *
 * @beta
 */
export interface TitleClock {
	after(seconds: number, run: () => void): number
	tween(seconds: number, step: (t: number) => void): number
	cancel(id: number): boolean
}

/**
 * Puts a title card into an element, faded in as it is put up and out `out` seconds before its `for` is up: on the
 * `clock` given (a cinematic's), else by the browser's animations (`Element.animate`). Gives back what takes it away
 *
 * @beta
 */
export function mountTitleCard(element: HTMLElement, props: TitleCardProps, clock?: TitleClock): () => void {
	const look = looks.get(props.style ?? 'title') ?? looks.get('title')!
	const fadeIn = Math.max(0, props.in ?? 0.5)
	const fadeOut = Math.max(0, props.out ?? 0.5)
	const card = document.createElement('div')
	card.className = `pointer-events-none absolute inset-0 grid ${look.place}`
	card.dataset.titleCard = props.style ?? 'title'
	card.style.textShadow = '0 0 3px rgb(0 0 0 / 0.9), 0 2px 14px rgb(0 0 0 / 0.85)'
	const column = document.createElement('div')
	column.className = 'flex flex-col'
	for (const [key, words] of [
		['title', props.title],
		['subtitle', props.subtitle]
	] as const) {
		if (!words) continue
		const line = document.createElement('span')
		line.className = look[key]
		line.textContent = words
		line.dataset[key === 'title' ? 'titleCardTitle' : 'titleCardSubtitle'] = ''
		column.append(line)
	}
	card.append(column)
	element.append(card)
	// faded in, and out before its time is up: on the cinematic's clock where it is in one, else by the browser
	const span = props.for
	const outAt = span !== undefined && fadeOut > 0 && span > fadeOut ? span - fadeOut : undefined
	const fades: Animation[] = []
	const timers: number[] = []
	const opacity = (value: number) => (card.style.opacity = String(value))
	if (clock) {
		if (fadeIn > 0) (opacity(0), timers.push(clock.tween(fadeIn, opacity)))
		if (outAt !== undefined) timers.push(clock.after(outAt, () => timers.push(clock.tween(fadeOut, (t) => opacity(1 - t)))))
	} else if (typeof card.animate === 'function') {
		if (fadeIn > 0) fades.push(card.animate([{ opacity: 0 }, { opacity: 1 }], { duration: fadeIn * 1000, easing: 'ease', fill: 'backwards' }))
		if (outAt !== undefined)
			fades.push(card.animate([{ opacity: 1 }, { opacity: 0 }], { delay: outAt * 1000, duration: fadeOut * 1000, easing: 'ease', fill: 'forwards' }))
	}
	return () => {
		for (const fade of fades) fade.cancel()
		for (const timer of timers) clock?.cancel(timer)
		card.remove()
	}
}
