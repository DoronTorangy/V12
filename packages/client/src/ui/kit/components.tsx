import { createRenderEffect, type JSX, onCleanup, onMount, Show, splitProps } from 'solid-js'
import { isTyping } from '#client/client/keys'
import * as look from './classes'
import { cn } from './cn'
import { type TipContent, tooltip } from './overlays'

/*
 * The kit's components, the way shadcn/ui's are: thin, unstyled underneath, their look from `classes.ts` (so from the
 * theme's variables), with `variant` and `size` to pick from and `class` to add to. Everything else given to them goes
 * to the element underneath, events and `aria-` included.
 */

type ButtonLook = NonNullable<Parameters<typeof look.button>[0]>
type FaceLook = NonNullable<Parameters<typeof look.faceButton>[0]>

/**
 * What a `Button` is given: the attributes of an HTML button, with its look (`variant`, `size`), `pressed`, a tooltip and a hotkey
 *
 * @beta
 */
export type ButtonProps = JSX.ButtonHTMLAttributes<HTMLButtonElement> & {
	/**
	 * Its look: the kit's (`default`, `primary`, `ghost`, `danger`, `chosen`), a face of the HUD's (`face`), or none
	 * but its own classes (`bare`: a button drawn as a panel, a slot, a line of a list)
	 */
	variant?: ButtonLook['variant'] | 'face' | 'bare'
	/** The kit's sizes, the faces' (`square`, `square-sm`), or `unsized` for one sized by its own classes */
	size?: ButtonLook['size'] | FaceLook['size']
	/** Lit, and said so (`aria-pressed`): a switch, a window it opens. Not a switch when left out */
	pressed?: boolean
	/** A tooltip (see `tooltip`), followed as it changes, and a key to show in it */
	tip?: TipContent
	hotkey?: string
}

/** A button's classes, by its look */
function buttonClass(props: ButtonProps): string {
	const extra = props.class as string | undefined
	if (props.variant === 'bare') return extra ?? ''
	if (props.variant === 'face') return look.faceButton({ size: props.size as FaceLook['size'], pressed: !!props.pressed, class: extra })
	return look.button({ variant: props.variant, size: props.size as ButtonLook['size'], class: extra })
}

/**
 * A button: every button of the client's, the HUD's and the editor's (U7). `variant`: default, primary, ghost,
 * danger, chosen, face, bare. `size`: sm, md, lg, icon, icon-sm, square, square-sm, unsized
 *
 * @public
 */
export function Button(props: ButtonProps) {
	const [, rest] = splitProps(props, ['variant', 'size', 'class', 'tip', 'hotkey', 'ref', 'pressed'])
	return (
		<button
			type='button'
			aria-pressed={props.pressed === undefined ? undefined : props.pressed ? 'true' : 'false'}
			{...rest}
			ref={(element: HTMLButtonElement) => {
				// the tip as it is now: one that says what a click does next follows it
				if ('tip' in props) createRenderEffect(() => tooltip(element, props.tip, { key: props.hotkey }))
				const ref = props.ref as ((element: HTMLButtonElement) => void) | undefined
				ref?.(element)
			}}
			class={buttonClass(props)}
		/>
	)
}

/**
 * Asks the player for files of their own, as the browser's file picker does: what they picked, none if they closed it
 * (`accept`: the kinds, `.json,.gz`; `multiple`: more than one)
 *
 * @beta
 */
export function pickFiles(options: { accept?: string; multiple?: boolean } = {}): Promise<File[]> {
	const input = document.createElement('input')
	input.type = 'file'
	if (options.accept) input.accept = options.accept
	input.multiple = !!options.multiple
	return new Promise((resolve) => {
		input.addEventListener('change', () => resolve([...(input.files ?? [])]), { once: true })
		input.addEventListener('cancel', () => resolve([]), { once: true })
		input.click()
	})
}

/**
 * A label of a field laid out by its own classes (`Field` is the kit's row of a form): a click on it is a click on
 * what is in it
 *
 * @public
 */
export function Label(props: JSX.LabelHTMLAttributes<HTMLLabelElement>) {
	return <label {...props} />
}

/**
 * A square button with an icon (or a letter) and a tooltip that says what it is for, also as its label
 *
 * @beta
 */
export function IconButton(props: ButtonProps & { label: string }) {
	const [, rest] = splitProps(props, ['label', 'size', 'tip'])
	return <Button size={props.size ?? 'icon'} aria-label={props.label} tip={props.tip ?? props.label} {...rest} />
}

/**
 * A panel: stone with an edge. `tone`: default, raised, flat; `selected`; `padding`: none, sm, md, lg
 *
 * @public
 */
export function Panel(props: JSX.HTMLAttributes<HTMLDivElement> & NonNullable<Parameters<typeof look.panel>[0]>) {
	const [, rest] = splitProps(props, ['tone', 'selected', 'padding', 'class'])
	return (
		<div
			{...rest}
			class={look.panel({ tone: props.tone, selected: props.selected, padding: props.padding, class: props.class as string | undefined })}
		/>
	)
}

/**
 * Words in one of the kit's kinds: title, heading, label, note, body
 *
 * @beta
 */
export function Text(props: {
	kind?: 'title' | 'heading' | 'label' | 'note' | 'body'
	as?: 'p' | 'span' | 'h1' | 'h2' | 'h3' | 'div'
	class?: string
	children: JSX.Element
}) {
	// (the `data-` attributes a caller gives are kept: the screens mark their words by them)
	const [, rest] = splitProps(props, ['kind', 'as', 'class', 'children'])
	const cls = () => look.text({ kind: props.kind, class: props.class })
	switch (props.as ?? (props.kind === 'title' ? 'h1' : props.kind === 'heading' ? 'h2' : 'span')) {
		case 'h1':
			return (
				<h1 {...rest} class={cls()}>
					{props.children}
				</h1>
			)
		case 'h2':
			return (
				<h2 {...rest} class={cls()}>
					{props.children}
				</h2>
			)
		case 'h3':
			return (
				<h3 {...rest} class={cls()}>
					{props.children}
				</h3>
			)
		case 'p':
			return (
				<p {...rest} class={cls()}>
					{props.children}
				</p>
			)
		case 'div':
			return (
				<div {...rest} class={cls()}>
					{props.children}
				</div>
			)
		default:
			return (
				<span {...rest} class={cls()}>
					{props.children}
				</span>
			)
	}
}

/**
 * A key on the keyboard, as a hint
 *
 * @beta
 */
export function Kbd(props: { children: JSX.Element; tone?: 'default' | 'accent'; class?: string }) {
	return <kbd class={look.kbd({ tone: props.tone, class: props.class })}>{props.children}</kbd>
}

/**
 * A ring that turns while something is waited for with nothing to count: a scene's code on its way, a game being
 * prepared. Only its turn changes, which the browser draws without the page's thread, so it keeps turning while the
 * page is busy
 *
 * @beta
 */
export function Spinner(props: { class?: string; label?: string }) {
	return (
		<span
			class={cn('inline-block size-6 animate-spin rounded-full border-2 border-accent-dim border-t-accent will-change-transform', props.class)}
			role='status'
			aria-label={props.label}
			data-spinner
		/>
	)
}

/**
 * A bar that fills, from `value` out of `max` (1 when left out). Only its width changes as the value does, so it is
 * fine to give it a value that changes every frame
 *
 * @public
 */
export function Meter(props: {
	value: number
	max?: number
	kind?: NonNullable<Parameters<typeof look.meterFill>[0]>['kind']
	size?: NonNullable<Parameters<typeof look.meterTrack>[0]>['size']
	/** Words over the bar */
	label?: JSX.Element
	class?: string
}) {
	const part = () => Math.max(0, Math.min(1, props.value / (props.max ?? 1)))
	return (
		<div
			class={look.meterTrack({ size: props.size, class: props.class })}
			role='progressbar'
			aria-valuemin={0}
			aria-valuemax={props.max ?? 1}
			aria-valuenow={props.value}
		>
			<div class={look.meterFill({ kind: props.kind })} style={{ width: `${part() * 100}%` }} />
			<Show when={props.label}>
				<span class='absolute inset-0 grid place-content-center text-[11px] leading-none text-foreground [text-shadow:0_1px_1px_#000]'>
					{props.label}
				</span>
			</Show>
		</div>
	)
}

/**
 * A list that can grow long, with thin scroll bars
 *
 * @public
 */
export function ScrollArea(props: JSX.HTMLAttributes<HTMLDivElement>) {
	const [, rest] = splitProps(props, ['class'])
	return <div {...rest} class={look.scrollArea({ class: props.class as string | undefined })} />
}

// ---- Fields

/**
 * A row of a form: a label, what it is about, and a note under it
 *
 * @public
 */
export function Field(props: { label: JSX.Element; note?: JSX.Element; children: JSX.Element; class?: string; inline?: boolean }) {
	return (
		<label class={cn(props.inline ? 'flex items-center justify-between gap-3' : 'grid gap-1', props.class)}>
			<span class={look.text({ kind: 'label' })}>{props.label}</span>
			{props.children}
			<Show when={props.note}>
				<span class={cn(look.text({ kind: 'note' }), props.inline && 'basis-full')}>{props.note}</span>
			</Show>
		</label>
	)
}

/**
 * Words to type
 *
 * @public
 */
export function TextField(
	props: JSX.InputHTMLAttributes<HTMLInputElement> & {
		size?: 'sm' | 'md'
		invalid?: boolean
		/** The kit's field, or none but its own classes (`bare`: a field drawn by a panel's own look) */
		variant?: 'field' | 'bare'
		onValue?: (value: string) => void
	}
) {
	const [, rest] = splitProps(props, ['size', 'invalid', 'class', 'onValue', 'onInput', 'variant'])
	return (
		<input
			type='text'
			{...rest}
			class={
				props.variant === 'bare'
					? ((props.class as string | undefined) ?? '')
					: look.field({ size: props.size, invalid: props.invalid, class: props.class as string | undefined })
			}
			onInput={(event) => {
				;(props.onInput as JSX.EventHandler<HTMLInputElement, InputEvent> | undefined)?.(event)
				props.onValue?.(event.currentTarget.value)
			}}
		/>
	)
}

/**
 * Lines of words to type: the kit's field, or none but its own classes (`bare`)
 *
 * @beta
 */
export function TextArea(props: JSX.TextareaHTMLAttributes<HTMLTextAreaElement> & { variant?: 'field' | 'bare'; onValue?: (value: string) => void }) {
	const [, rest] = splitProps(props, ['class', 'onValue', 'onInput', 'variant'])
	return (
		<textarea
			{...rest}
			class={
				props.variant === 'bare'
					? ((props.class as string | undefined) ?? '')
					: look.field({ class: cn('h-auto py-1.5', props.class as string | undefined) })
			}
			onInput={(event) => {
				;(props.onInput as JSX.EventHandler<HTMLTextAreaElement, InputEvent> | undefined)?.(event)
				props.onValue?.(event.currentTarget.value)
			}}
		/>
	)
}

/**
 * What `SearchField` takes: words typed, told of each change, with a clear button, and the keys that focus it
 *
 * @beta
 */
export type SearchFieldProps = Omit<JSX.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onInput'> & {
	value?: string
	onValue?: (value: string) => void
	size?: 'sm' | 'md'
	/**
	 * Whether Ctrl+F (⌘F) and `/` put the keyboard in it while the panel it is in has the keyboard (an element with
	 * `data-panel-root` or `data-search-scope` around it: every panel of the editor's dock). On, when left out
	 */
	shortcut?: boolean
}

/**
 * Words to type to search a list: a text field with a clear button, which Ctrl+F or `/` puts the keyboard in while
 * its panel has it, and Escape empties (then gives the keyboard back to the panel). What every list of the editor
 * that is searched by typing has over it, and a panel of a game's own (`panel.filter()`). Matching is `matchWords`,
 * `filterBy` or `rankBy`
 *
 * @public
 */
export function SearchField(props: SearchFieldProps) {
	const [, rest] = splitProps(props, ['size', 'class', 'onValue', 'shortcut', 'value'])
	let input!: HTMLInputElement
	onMount(() => {
		if (props.shortcut === false) return
		const scope = input.closest<HTMLElement>('[data-panel-root], [data-search-scope]')
		if (!scope) return
		const focus = (event: KeyboardEvent) => {
			if (event.target === input) return
			const find = (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.code === 'KeyF'
			const slash = event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey
			if (!find && !(slash && !isTyping(event.target))) return
			event.preventDefault()
			event.stopPropagation()
			input.focus()
			input.select()
		}
		scope.addEventListener('keydown', focus)
		onCleanup(() => scope.removeEventListener('keydown', focus))
	})
	const clear = () => {
		props.onValue?.('')
		input.focus()
	}
	return (
		<div class={cn('relative', props.class as string | undefined)} data-search-field>
			<input
				// what it finds, and its keys, unless it says otherwise
				data-tip={`${props.placeholder ?? 'Search'}${props.shortcut === false ? '' : ' · Ctrl+F or / to type here'} · Esc empties it`}
				type='search'
				spellcheck={false}
				autocomplete='off'
				{...rest}
				ref={input}
				value={props.value ?? ''}
				class={look.field({ size: props.size, class: 'w-full pe-7 [&::-webkit-search-cancel-button]:hidden' })}
				onInput={(event) => props.onValue?.(event.currentTarget.value)}
				onKeyDown={(event) => {
					if (event.key !== 'Escape') return
					if (props.value) {
						event.preventDefault()
						event.stopPropagation()
						props.onValue?.('')
					} else {
						const scope = input.closest<HTMLElement>('[data-panel-root]')
						if (scope) {
							event.preventDefault()
							event.stopPropagation()
							scope.focus()
						}
					}
				}}
			/>
			<Show when={props.value}>
				<button
					type='button'
					tabIndex={-1}
					aria-label='Clear'
					class='absolute top-1/2 end-1.5 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-faint-foreground hover:text-foreground'
					onClick={clear}
					data-search-clear
				>
					<svg
						xmlns='http://www.w3.org/2000/svg'
						viewBox='0 0 24 24'
						width='14'
						height='14'
						fill='none'
						stroke='currentColor'
						stroke-width='2'
						stroke-linecap='round'
					>
						<path d='M18 6 6 18' />
						<path d='m6 6 12 12' />
					</svg>
				</button>
			</Show>
		</div>
	)
}
