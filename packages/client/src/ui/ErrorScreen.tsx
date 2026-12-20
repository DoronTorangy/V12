import { createComponent, createSignal, type JSX, onCleanup, onMount, Show } from 'solid-js'
import type { WorldSave } from '@v12-engine/engine'
import { type CrashReport, crashReportText, downloadCrashReport, type ErrorActions } from '#client/client/crash'
import { Button, Collapsible } from './kit'
import { Mounted } from './kit/Own'
import { loading as loadingLook } from './kit/classes'
import { cn } from './kit/cn'
import type { Words } from '#client/client/language'
import { useWords } from './words'

/**
 * How a game's error screen looks, shown when it could not be loaded or stopped (`CrashReport.kind`). Each way takes
 * more of it over than the last:
 * - **declared**: the words (`title`, `text`) and the background, the client's screen around them
 * - **in code**: the same words worked out from the report (`(report) => …`)
 * - **a component** (`component`) in the place of the client's (`ErrorScreen`, which it can wrap)
 * - **an element** of the game's own (`mount`): any HTML, any framework
 *
 * @beta
 */
export interface ErrorLook {
	/** The heading: "Melee could not be loaded", "The game stopped" when left out */
	title?: string | ((report: CrashReport) => string)
	/** What is said under it: the report's message when left out */
	text?: string | ((report: CrashReport) => string)
	/** The background (CSS) of a game that could not be loaded. A stopped game's last picture shows, darkened, behind the rest */
	background?: string
	/** A screen of the game's own, in place of the client's */
	component?: (props: ErrorScreenProps) => JSX.Element
	/** Draws the whole screen into `element`. Returns what takes it away */
	mount?: (element: HTMLElement, report: CrashReport, actions: ErrorActions) => () => void
}

/**
 * What the error screen is given: the game's name, the report of why it stopped, the actions, and the game's look of it
 *
 * @beta
 */
export interface ErrorScreenProps {
	/** What the game is called */
	name: string
	/** Why the game could not be loaded or stopped: its kind and message */
	report: CrashReport
	/** What the screen's buttons do, as the app gives them */
	actions: ErrorActions
	/** The game's declared look of the screen; the client's own words when left out */
	look?: ErrorLook
}

const said = (words: string | ((report: CrashReport) => string) | undefined, report: CrashReport) =>
	typeof words === 'function' ? words(report) : words

/** The heading the client gives each kind of stop */
function titleOf(words: Words, name: string, report: CrashReport): string {
	switch (report.kind) {
		case 'load':
			return words.text('ui.error.load', { game: words.text(name) })
		case 'device':
			return words.text('ui.error.device')
		default:
			return words.text('ui.error.stopped')
	}
}

/** The message under a heading that already says the game stopped: the reason alone */
function reasonOf(report: CrashReport): string {
	const rest = report.message.replace(/^The game stopped: /, '')
	return rest.charAt(0).toUpperCase() + rest.slice(1)
}

/**
 * The client's error screen: what happened in a sentence, and the buttons there are for it (load again, the last
 * save, out). A game that could not be loaded gets it in the place of its loading screen; a game that stopped, over
 * its last picture
 *
 * @beta
 */
export function ErrorScreen(props: ErrorScreenProps) {
	const words = useWords()
	const [last, setLast] = createSignal<{ label: string; save: WorldSave }>()
	onMount(() => {
		let gone = false
		props.actions.lastSave().then(
			(found) => !gone && found && setLast(found),
			() => undefined
		)
		onCleanup(() => {
			gone = true
		})
	})
	const loading = () => props.report.kind === 'load'
	return (
		<div
			class={cn(loadingLook(), 'pointer-events-auto z-30', !loading() && 'bg-black/55')}
			style={loading() ? { background: props.look?.background ?? 'var(--vg-background)' } : undefined}
			role='alertdialog'
			aria-label={said(props.look?.title, props.report) ?? titleOf(words, props.name, props.report)}
			data-error-screen={props.report.kind}
		>
			<div class={cn('max-w-[560px] min-w-[380px] px-10 pt-[26px] pb-7', !loading() && 'panel animate-hud-in')}>
				<h1 class={cn('text-danger', loading() ? 'mb-1.5' : 'text-[40px] leading-none font-bold tracking-[0.02em]')}>
					{said(props.look?.title, props.report) ?? titleOf(words, props.name, props.report)}
				</h1>
				<p class={loading() ? '' : 'mt-3 mb-5 font-text text-[16px] text-muted-foreground'}>
					{said(props.look?.text, props.report) ?? reasonOf(props.report)}
				</p>
				<div class='mt-5 flex justify-center gap-2.5'>
					<Button onClick={() => props.actions.loadAgain()}>
						{words.text(props.report.kind === 'rules' ? 'ui.error.playAgain' : 'ui.error.loadAgain')}
					</Button>
					<Show when={last()}>
						{(from) => <Button onClick={() => props.actions.restart(from().save)}>{words.text('ui.error.loadSave', { save: from().label })}</Button>}
					</Show>
					<Show when={props.actions.back}>{(back) => <Button onClick={() => back().run()}>{words.text(back().label)}</Button>}</Show>
				</div>
				<Details report={props.report} />
			</div>
		</div>
	)
}

/**
 * The report itself, folded away (RV79): what threw and where, the game and its tick, the last things said; copied
 * whole, or downloaded with the game's save and replay where it has them, for whoever looks into it
 */
function Details(props: { report: CrashReport }) {
	const words = useWords()
	const [copied, setCopied] = createSignal(false)
	const report = () => props.report
	const summary = () => {
		const { error, where, game, tick, logs } = report()
		const lines = [
			`${game.name}${game.version ? ` ${game.version}` : ''}${tick !== undefined ? `, tick ${tick}` : ''}`,
			...(where ? [`in ${where}`] : []),
			...(error ? [`${error.name}: ${error.message}`, ...(error.stack ? [error.stack] : [])] : []),
			...logs.slice(-12).map((entry) => `[${entry.level}] ${entry.category}: ${entry.message}`)
		]
		return lines.join('\n')
	}
	const copy = () => {
		void navigator.clipboard?.writeText(crashReportText(report())).then(
			() => setCopied(true),
			() => undefined
		)
	}
	return (
		<Collapsible.Root class='mt-4 text-start' data-crash-details>
			<Collapsible.Trigger class='justify-center text-muted-foreground'>
				<Collapsible.Indicator>▸</Collapsible.Indicator>
				{words.text('ui.error.details')}
			</Collapsible.Trigger>
			<Collapsible.Content>
				<pre class='scroll-thin mt-2 max-h-[180px] overflow-auto rounded-panel bg-panel-deep p-2 font-mono text-[11px] whitespace-pre-wrap text-muted-foreground'>
					{summary()}
				</pre>
				<div class='mt-2 flex items-center justify-center gap-2'>
					<Button size='sm' onClick={copy}>
						{words.text(copied() ? 'ui.error.copied' : 'ui.error.copy')}
					</Button>
					<Button size='sm' onClick={() => downloadCrashReport(report())}>
						{words.text(report().save || report().replay ? 'ui.error.downloadAll' : 'ui.error.download')}
					</Button>
				</div>
			</Collapsible.Content>
		</Collapsible.Root>
	)
}

/** The error screen as the game says: its own element, its own component, or the client's with its words */
export function ErrorView(props: ErrorScreenProps) {
	const look = props.look
	const { mount } = look ?? {}
	if (mount)
		return (
			<Mounted
				class='pointer-events-auto absolute inset-0 z-30'
				data-error-screen={props.report.kind}
				mount={(element) => mount(element, props.report, props.actions)}
			/>
		)
	if (look?.component) return createComponent(look.component, props)
	return <ErrorScreen {...props} />
}
