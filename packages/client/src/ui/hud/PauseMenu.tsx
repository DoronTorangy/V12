import { createEffect, createMemo, For, Match, on, onCleanup, Show, Switch } from 'solid-js'
import type { HudClient } from '#client/client/hudClient'
import { SETTING_SECTIONS, type SettingDef, type SettingsLike } from '#client/client/settings'
import { PRESET_LABELS, slownessWords } from '#client/client/quality'
import {
	Button,
	Dialog,
	Label,
	NumberField,
	ScreenTransition,
	Select,
	Slider,
	Stagger,
	Text,
	TextField,
	Toggle,
	useUiSound
} from '#client/ui/kit/index'
import { ColorField } from '#client/ui/kit/fields.tsx'
import { buttonSounds } from '#client/ui/kit/motion.tsx'
import { KeysList } from './Keys'
import { actionApplies } from '#client/client/gameActions'
import { SavesList } from './Saves'
import { useWords } from '#client/ui/words'
import { ScoreBoard } from './Score'
import { Pages } from './Pages'

/**
 * The client's pause menu (`client.menu`): its lines (Resume, Settings, Keys, Save and load, Score, Pause the game, Give up, the game's own, Restart, Leave),
 * and the screens they open. In a dialog over the game, in its element; Esc goes back and then closes it, as the
 * client's keys have it. It moves (UX1): the dialog comes in and goes, its lines one after another, a screen of it slides
 * over the one before (`ScreenTransition`); the game's sounds as it opens and closes and its lines are pressed (`GameView.hud.sounds`)
 *
 * @beta
 */
export function PauseMenuScreen(props: { client: HudClient }) {
	const menu = props.client.menu
	const words = useWords()
	const sound = useUiSound()
	// (on the client's element, for what a game's stylesheet does to all behind the menu)
	createEffect(() => props.client.root.toggleAttribute('data-menu-open', menu.open()))
	onCleanup(() => props.client.root.removeAttribute('data-menu-open'))
	createEffect(on(menu.open, (open) => sound(open ? 'open' : 'close'), { defer: true }))
	// the keyboard stays in the menu as it goes from one screen to another: what had it went with the screen, and Esc
	// would no longer reach the dialog. Its own box, not the first of the page's (another client's, an editor's own, RV29)
	let box: HTMLDivElement | undefined
	createEffect(
		on(
			menu.page,
			() =>
				queueMicrotask(() => {
					// (the screen coming, not the one going)
					if (box && !box.contains(box.ownerDocument.activeElement))
						[...box.querySelectorAll<HTMLElement>('button, [tabindex]:not([tabindex="-1"])')].find((each) => !each.closest('[inert]'))?.focus()
				}),
			{ defer: true }
		)
	)
	/** On pages, with their names beside them (`GameSettings.pages`) */
	const wide = () => !!props.client.settings.pages && (menu.page() === 'settings' || menu.page() === 'keys')
	const title = () => words.text(menu.page() === 'main' ? 'ui.menu.title' : `ui.menu.${menu.page()}`)
	return (
		<Dialog
			open={menu.open()}
			onClose={() => menu.close()}
			// Esc goes back out of a screen of it first, then closes it: Ark's own would close it at once
			ark={{
				onEscapeKeyDown: (event) => {
					event.preventDefault()
					if (menu.page() !== 'main') menu.go('main')
					else menu.close()
				}
			}}
			title={
				<span class='flex items-center gap-2'>
					{title()}
					<Show when={menu.pauses && menu.page() === 'main'}>
						<Text kind='note'>{words.text('ui.menu.waits')}</Text>
					</Show>
				</span>
			}
			class={
				menu.page() === 'score'
					? 'data-[scope=dialog]:max-w-4xl'
					: wide()
						? 'data-[scope=dialog]:max-w-3xl'
						: menu.page() === 'keys'
							? 'data-[scope=dialog]:max-w-2xl'
							: menu.page() === 'settings'
								? 'max-w-lg'
								: 'max-w-sm'
			}
			footer={
				<Show when={menu.page() !== 'main'}>
					<Button onClick={() => menu.go('main')}>{words.text('ui.back')}</Button>
				</Show>
			}
		>
			<div ref={box} data-pause-menu={menu.page()}>
				<ScreenTransition screen={menu.page()}>
					{(page) => (
						<Switch>
							<Match when={page === 'settings'}>
								<SettingsList client={props.client} />
							</Match>
							<Match when={page === 'keys'}>
								<KeysList
									keys={props.client.keys}
									paged={!!props.client.settings.pages}
									applies={(def) => actionApplies(def, props.client.session.registry)}
								/>
							</Match>
							<Match when={page === 'saves' && props.client.saves}>{(saves) => <SavesList saves={saves()} />}</Match>
							<Match when={page === 'score'}>
								<ScoreBoard client={props.client} />
							</Match>
							<Match when={page === 'surrender'}>
								<div class='grid gap-3' data-surrender>
									<p class='text-[14px]'>{words.text('ui.menu.surrender.ask')}</p>
									<Button
										variant='danger'
										onClick={() => {
											props.client.endings.surrender()
											menu.close()
										}}
									>
										{words.text('ui.menu.surrender')}
									</Button>
								</div>
							</Match>
							<Match when={page === 'main'}>
								<Stagger class='grid gap-2' {...buttonSounds(sound)}>
									<For each={menu.entries()}>
										{(entry) => (
											<Button
												size='lg'
												class='w-full'
												variant={entry.id === 'resume' ? 'primary' : 'default'}
												data-autofocus={entry.id === 'resume' ? '' : undefined}
												data-entry={entry.id}
												disabled={entry.disabled}
												onClick={() => menu.run(entry)}
											>
												{entry.label}
											</Button>
										)}
									</For>
								</Stagger>
							</Match>
						</Switch>
					)}
				</ScreenTransition>
			</div>
		</Dialog>
	)
}

/**
 * The settings, each with the kit's field for its kind, under the heading of its section, or on the pages the game lays
 * them out on (`GameSettings.pages`): a game's while it runs (`client`), or kept with no game running (`settings`, a
 * `StoredSettings` for a screen before the game)
 *
 * @beta
 */
export function SettingsList(props: { client?: HudClient; settings?: SettingsLike }) {
	const settings = props.settings ?? props.client?.settings
	if (!settings) throw new Error('SettingsList: a client, or the settings to list')
	const words = useWords()
	const sections = createMemo(() => {
		const by = new Map<string, SettingDef[]>()
		for (const def of settings.list()) {
			// not one for some games only, where it is not theirs: a game speed where the player holds the pace
			if (!settings.shown(def)) continue
			const section = def.section ?? 'game'
			by.set(section, [...(by.get(section) ?? []), def])
		}
		// the client's sections first, in their order, then the game's own
		const known = SETTING_SECTIONS.filter((section) => by.has(section))
		return [...known, ...[...by.keys()].filter((section) => !(SETTING_SECTIONS as readonly string[]).includes(section))].map((section) => ({
			section,
			defs: by.get(section)!
		}))
	})
	const test = () => <Show when={props.client?.quality && props.client}>{(client) => <TestLine client={client()} />}</Show>
	const back = () => (
		<div class='flex justify-end'>
			<Button size='sm' variant='ghost' onClick={() => settings.reset()}>
				{words.text('ui.settings.reset')}
			</Button>
		</div>
	)
	const slow = () => <Show when={props.client}>{(client) => <SlowLine client={client()} />}</Show>
	if (settings.pages) {
		const listed = settings.pages
		const on = new Set(listed.flatMap((page) => page.settings))
		const pages = createMemo(() => {
			const shown = settings.list().filter((def) => settings.shown(def))
			const rest = shown.filter((def) => !on.has(def.id))
			return [
				...listed.map((page) => ({
					id: page.id,
					label: words.textOr(`setting.page.${page.id}`, page.label ?? page.id),
					defs: page.settings.flatMap((id) => shown.find((def) => def.id === id) ?? []),
					below: page.below
				})),
				{ id: 'more', label: words.text('ui.settings.more'), defs: rest, below: undefined }
			].filter((page) => page.defs.length || page.below)
		})
		return (
			<div data-settings='pages'>
				{slow()}
				<Pages pages={pages()} label={words.text('ui.menu.settings')}>
					{(page) => (
						<>
							<For each={page().defs}>{(def) => <SettingRow settings={settings} def={def} steps />}</For>
							{page().below?.(props.client)}
							<Show when={page().id === 'more'}>
								{test()}
								{back()}
							</Show>
						</>
					)}
				</Pages>
			</div>
		)
	}
	return (
		// no scroll of its own: what holds it scrolls (the menu's dialog, the settings screen's page), one scrollbar
		<div class='grid gap-4' data-settings>
			{slow()}
			{test()}
			<For each={sections()}>
				{(group) => (
					<section class='grid gap-2'>
						<Text kind='heading'>{words.textOr(`setting.section.${group.section}`, group.section)}</Text>
						<For each={group.defs}>{(def) => <SettingRow settings={settings} def={def} />}</For>
					</section>
				)}
			</For>
			{back()}
		</div>
	)
}

/** The game keeps missing its frame budget: said, with the lower preset to put on (`client.quality.slow`) */
function SlowLine(props: { client: HudClient }) {
	const { quality } = props.client
	const words = useWords()
	return (
		<Show when={quality?.slow()}>
			{(lower) => (
				<div class='flex items-center gap-3 rounded border border-border bg-panel-deep px-3 py-2' data-slow>
					<span class='flex-1 text-[14px]'>
						{words.text('ui.settings.slow', {
							why: quality.slowness()?.pass ? ` (${slownessWords(quality.slowness()!)})` : '',
							preset: words.textOr(`setting.quality.${lower()}`, PRESET_LABELS[lower()])
						})}
					</span>
					<Button size='sm' variant='primary' onClick={() => quality.set(lower())}>
						{words.text('ui.settings.slow.use', { preset: words.textOr(`setting.quality.${lower()}`, PRESET_LABELS[lower()]) })}
					</Button>
				</div>
			)}
		</Show>
	)
}

/** The graphics test: a flight over the map at the quality that is set, and what it says (`client.quality.testGraphics`) */
function TestLine(props: { client: HudClient }) {
	const { quality } = props.client
	const words = useWords()
	const label = (preset: keyof typeof PRESET_LABELS) => words.textOr(`setting.quality.${preset}`, PRESET_LABELS[preset])
	const said = () => {
		const result = quality.test()
		if (result === 'running') return words.text('ui.settings.test.running')
		if (!result) return ''
		const fields = { fps: Math.round(result.fps), low: Math.round(result.low), preset: label(result.preset), better: label(result.verdict) }
		return words.text(result.keeps ? 'ui.settings.test.keeps' : 'ui.settings.test.lower', fields)
	}
	/** The test, once it found a lower preset better */
	const lowerTest = () => {
		const result = quality.test()
		return result && result !== 'running' && !result.keeps ? result : undefined
	}
	return (
		<div class='flex items-center gap-3 rounded border border-border bg-panel-deep px-3 py-2' data-graphics-test>
			<span class='flex-1 text-[14px]' data-tip={words.text('ui.settings.test.hint')}>
				{said() || words.text('ui.settings.test.hint')}
			</span>
			<Show when={lowerTest()}>
				{(result) => (
					<Button size='sm' variant='primary' onClick={() => quality.set(result().verdict)}>
						{words.text('ui.settings.slow.use', { preset: label(result().verdict) })}
					</Button>
				)}
			</Show>
			<Button size='sm' disabled={quality.test() === 'running'} onClick={() => void quality.testGraphics()}>
				{words.text('ui.settings.test')}
			</Button>
		</div>
	)
}

/** A choice of so many at most is gone through with an arrow on each side (`steps`); one of more opens its list */
const STEPPED = 6

function SettingRow(props: { settings: SettingsLike; def: SettingDef; steps?: boolean }) {
	const { settings } = props
	const def = props.def
	const value = () => settings.get(def.id)
	// in the player's language, where it has words for the setting (`setting.<id>`, `.hint`, `.<option>`): as it is defined else
	const words = useWords()
	const label = () => words.textOr(`setting.${def.id}`, def.label)
	const hint = () => (def.hint === undefined ? undefined : words.textOr(`setting.${def.id}.hint`, def.hint))
	const options = (choice: Extract<SettingDef, { kind: 'choice' }>) =>
		def.id === 'language'
			? choice.options
			: choice.options.map((option) => ({ ...option, label: words.textOr(`setting.${def.id}.${option.value}`, option.label) }))
	if (props.steps && def.kind === 'choice' && def.options.length <= STEPPED) {
		const at = () => def.options.findIndex((option) => option.value === value())
		const step = (by: number) => settings.set(def.id, def.options[(at() + by + def.options.length) % def.options.length].value)
		return (
			// (no label round it: a press on the words would press the first arrow)
			<div role='group' aria-label={label()} class='grid grid-cols-[1fr_minmax(0,220px)] items-center gap-3' data-tip={hint()} data-setting={def.id}>
				<span class='text-[14px]'>{label()}</span>
				<span class='flex items-center justify-between gap-2' data-stepper>
					<Button size='sm' variant='ghost' aria-label={words.text('ui.settings.previous', { name: label() })} onClick={() => step(-1)}>
						‹
					</Button>
					<output class='text-[14px]'>{options(def)[at()]?.label}</output>
					<Button size='sm' variant='ghost' aria-label={words.text('ui.settings.next', { name: label() })} onClick={() => step(1)}>
						›
					</Button>
				</span>
			</div>
		)
	}
	return (
		<Label class='grid grid-cols-[1fr_minmax(0,220px)] items-center gap-3' data-tip={hint()} data-setting={def.id}>
			<span class='text-[14px]'>{label()}</span>
			<Switch>
				<Match when={def.kind === 'toggle' && def}>
					<span class='justify-self-end'>
						<Toggle on={value() as boolean} onValue={(on) => settings.set(def.id, on)} label={label()} />
					</span>
				</Match>
				<Match when={def.kind === 'number' && def}>
					{(number) =>
						number().max - number().min <= 1000 ? (
							<Slider
								value={value() as number}
								min={number().min}
								max={number().max}
								step={number().step ?? 1}
								show={number().show ?? ((shown) => String(shown))}
								onValue={(shown) => settings.set(def.id, shown)}
								aria-label={label()}
							/>
						) : (
							<NumberField
								size='sm'
								value={value() as number}
								min={number().min}
								max={number().max}
								onValue={(shown) => settings.set(def.id, shown)}
							/>
						)
					}
				</Match>
				<Match when={def.kind === 'text'}>
					<TextField size='sm' aria-label={label()} value={value() as string} onChange={(event) => settings.set(def.id, event.currentTarget.value)} />
				</Match>
				<Match when={def.kind === 'color'}>
					<span class='justify-self-end'>
						<ColorField value={value() as string} onCommit={(picked) => settings.set(def.id, picked)} />
					</span>
				</Match>
				<Match when={def.kind === 'choice' && def}>
					{(choice) => (
						<Select
							size='sm'
							aria-label={label()}
							value={value() as string}
							options={options(choice())}
							onValue={(picked) => settings.set(def.id, picked)}
						/>
					)}
				</Match>
			</Switch>
		</Label>
	)
}
