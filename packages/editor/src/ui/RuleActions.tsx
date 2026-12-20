import { Show } from 'solid-js'
import type { MessageRef, MissionActionData, PlayerId } from '@v12-engine/engine'
import { ChoiceRow, NumberRow, TextRow, ToggleRow } from './rows'
import type { RuleNames } from './RuleCondition'
import { SpeakerFace, type SpeakerPreviewEditor } from './PortraitPreview'

/** The kinds of action, as the panel names them */
export const ACTION_KINDS = [
	{ value: 'objective', label: 'An objective' },
	{ value: 'say', label: 'Say a line' },
	{ value: 'cinematic', label: 'Play a cinematic' },
	{ value: 'spawn', label: 'Spawn a prefab' },
	{ value: 'tell', label: 'Tell a computer' },
	{ value: 'relation', label: 'Set a relation' },
	{ value: 'timer', label: 'Start a timer' },
	{ value: 'win', label: 'Win' },
	{ value: 'lose', label: 'Lose' }
] as const

type Kind = (typeof ACTION_KINDS)[number]['value']

/** The kind of an action, by its one key */
export const kindOf = (action: MissionActionData): Kind => Object.keys(action)[0] as Kind

/** The key of words as the field shows it: their key, without the params a file may give them */
const keyOf = (text: MessageRef | undefined): string => (text === undefined ? '' : typeof text === 'string' ? text : text.key)

/** A choice standing for nothing picked, as a Select wants a value */
const ANY = '*'

/** What an action does, in a few words, for a rule's heading */
export function actionWords(action: MissionActionData): string {
	if ('objective' in action) return `${action.objective.do ?? 'give'} ${action.objective.id || '?'}`
	if ('say' in action) return `say ${keyOf(action.say.text) || '…'}`
	if ('cinematic' in action) return `play ${action.cinematic.id || '?'}`
	if ('spawn' in action)
		return `spawn ${action.spawn.prefab || '?'} at ${typeof action.spawn.at === 'string' ? action.spawn.at : `(${action.spawn.at.x}, ${action.spawn.at.z})`}`
	if ('tell' in action) return `tell player ${action.tell.computer} “${action.tell.word}”`
	if ('relation' in action)
		return `${action.relation.a} and ${action.relation.b} ${action.relation.how === 'ally' ? 'allies' : action.relation.how === 'enemy' ? 'enemies' : 'neutral'}`
	if ('timer' in action) return `timer ${action.timer.id} ${action.timer.seconds}s`
	if ('win' in action) return 'win'
	return 'lose'
}

/** Who an action is for, as the field shows it: everyone a person plays (left out), or one player */
function ToRow(props: { value: PlayerId[] | undefined; names: RuleNames; hint: string; onChange: (to: PlayerId[] | undefined) => void }) {
	return (
		<ChoiceRow
			label='For'
			hint={props.hint}
			value={props.value?.length ? String(props.value[0]) : ANY}
			options={[{ value: ANY, label: 'Every player a person plays' }, ...props.names.players]}
			onChange={(to) => props.onChange(to === ANY ? undefined : [Number(to)])}
		/>
	)
}

/** A field left out of plain data where it is undefined */
const without = <T extends object>(data: T): T => Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined)) as T

const PLAYER_HINT = 'A player of the map, by their place in the Players panel'

/**
 * One action of a rule as fields (`MissionActionData`): its kind picked, and the kind's fields, each from the names the
 * map and the game have (an objective, a region, a prefab, a cinematic, a speaker, a player). Each change is handed
 * back whole
 */
export function ActionEditor(props: {
	value: MissionActionData
	names: RuleNames
	blank: (kind: Kind) => MissionActionData
	onChange: (value: MissionActionData) => void
	/** The editor a line's speaker is shown from, talking (DL1): none in a test */
	speakers?: SpeakerPreviewEditor
}) {
	const kind = () => kindOf(props.value)
	const data = <T,>(): T => (props.value as unknown as Record<string, T>)[kind()]
	const set = (value: unknown) => props.onChange({ [kind()]: value } as unknown as MissionActionData)
	const player = (value: PlayerId | undefined) => (value === undefined ? ANY : String(value))
	return (
		<div class='grid gap-0.5'>
			<ChoiceRow
				label='Do'
				hint='What the rule does: one of the kinds the rules know'
				value={kind()}
				options={[...ACTION_KINDS]}
				onChange={(next) => props.onChange(props.blank(next as Kind))}
			/>
			<Show when={kind() === 'objective'}>
				{(() => {
					const asked = () => data<{ id: string; do?: 'give' | 'complete' | 'fail'; to?: PlayerId[]; reason?: MessageRef }>()
					return (
						<>
							<ChoiceRow
								label='Objective'
								hint='An objective of the map’s, by id (the Objectives panel): one given by a rule, to give; any, to complete or fail'
								value={asked().id}
								options={props.names.objectives.map((id) => ({ value: id, label: id }))}
								onChange={(id) => set({ ...asked(), id })}
							/>
							<ChoiceRow
								label='What'
								hint='Give it (as the Objectives panel’s “by a rule”), or complete or fail one the player has'
								value={asked().do ?? 'give'}
								options={[
									{ value: 'give', label: 'Give' },
									{ value: 'complete', label: 'Complete' },
									{ value: 'fail', label: 'Fail' }
								]}
								onChange={(what) => set(without({ ...asked(), do: what === 'give' ? undefined : what }))}
							/>
							<Show when={asked().do === 'fail'}>
								<TextRow
									label='Why'
									hint='Why it failed: a message key, or the words, for the defeat screen'
									value={keyOf(asked().reason)}
									placeholder='none'
									onChange={(reason) => set(without({ ...asked(), reason }))}
								/>
							</Show>
							<ToRow value={asked().to} names={props.names} hint='Whose objective' onChange={(to) => set(without({ ...asked(), to }))} />
						</>
					)
				})()}
			</Show>
			<Show when={kind() === 'say'}>
				{(() => {
					const asked = () => data<{ speaker: string; text: MessageRef; seconds?: number; to?: PlayerId[]; unit?: string; emotion?: string }>()
					return (
						<>
							<Show
								when={props.names.speakers.length}
								fallback={
									<TextRow
										label='Speaker'
										hint='Who says it: a speaker’s id, of the view’s (GameView.cinematics.speakers)'
										value={asked().speaker}
										placeholder='commander'
										onChange={(speaker) => set({ ...asked(), speaker: speaker ?? '' })}
									/>
								}
							>
								<ChoiceRow
									label='Speaker'
									hint='Who says it: a speaker of the view’s (GameView.cinematics.speakers)'
									value={asked().speaker}
									options={props.names.speakers.map((id) => ({ value: id, label: id }))}
									onChange={(speaker) => set({ ...asked(), speaker })}
								/>
							</Show>
							<TextRow
								label='Words'
								hint='A message key the game has words for (GameView.hud.messages), or the words themselves'
								value={keyOf(asked().text)}
								placeholder='line.gate, or Hold the gate'
								onChange={(text) => set({ ...asked(), text: text ?? '' })}
							/>
							<NumberRow
								label='Seconds'
								hint='How long it stays: the game’s usual when left out'
								value={asked().seconds}
								placeholder='usual'
								min={1}
								onChange={(seconds) => set(without({ ...asked(), seconds }))}
							/>
							<ToRow value={asked().to} names={props.names} hint='Who hears it' onChange={(to) => set(without({ ...asked(), to }))} />
							<ChoiceRow
								label='Said by'
								hint='A unit of the map’s, by its name: its face talks in the portrait box as the line is said; the speaker’s portrait when left out'
								value={asked().unit ?? ANY}
								options={[{ value: ANY, label: 'The speaker’s portrait' }, ...(props.names.named ?? [])]}
								onChange={(unit) => set(without({ ...asked(), unit: unit === ANY ? undefined : unit }))}
							/>
							<TextRow
								label='Mood'
								hint='How it is said (angry, whisper): the face talks in the clip its look gives the mood'
								value={asked().emotion}
								placeholder='none'
								onChange={(emotion) => set(without({ ...asked(), emotion }))}
							/>
							<Show when={props.speakers}>
								{(editor) => <SpeakerFace editor={editor()} speaker={asked().speaker} unit={asked().unit} emotion={asked().emotion} />}
							</Show>
						</>
					)
				})()}
			</Show>
			<Show when={kind() === 'cinematic'}>
				{(() => {
					const asked = () => data<{ id: string; to?: PlayerId[]; hold?: boolean; skippable?: boolean }>()
					return (
						<>
							<ChoiceRow
								label='Cinematic'
								hint='One of the game’s cinematics, by id (the Cinematic panel’s files, GameView.cinematics.defs)'
								value={asked().id}
								options={props.names.cinematics.map((id) => ({ value: id, label: id }))}
								onChange={(id) => set({ ...asked(), id })}
							/>
							<ToggleRow
								label='The game waits'
								hint='The game holds while it plays, in single player'
								value={asked().hold === true}
								onChange={(hold) => set(without({ ...asked(), hold: hold || undefined }))}
							/>
							<ToggleRow
								label='Can be skipped'
								hint='The player may skip it'
								value={asked().skippable !== false}
								onChange={(skippable) => set(without({ ...asked(), skippable: skippable ? undefined : false }))}
							/>
							<ToRow
								value={asked().to}
								names={props.names}
								hint='Whose screens: everyone’s when left out'
								onChange={(to) => set(without({ ...asked(), to }))}
							/>
						</>
					)
				})()}
			</Show>
			<Show when={kind() === 'spawn'}>
				{(() => {
					const asked = () => data<{ prefab: string; at: string | { x: number; z: number }; owner?: PlayerId; facing?: number }>()
					return (
						<>
							<ChoiceRow
								label='Prefab'
								hint='One of the game’s prefabs (Rules.prefabs, the editor’s prefab files)'
								value={asked().prefab}
								options={props.names.prefabs}
								onChange={(prefab) => set({ ...asked(), prefab })}
							/>
							<ChoiceRow
								label='At'
								hint='Where its middle goes: a point or a region of the map, or something placed and named'
								value={typeof asked().at === 'string' ? (asked().at as string) : undefined}
								options={props.names.places.map((name) => ({ value: name, label: name }))}
								onChange={(at) => set({ ...asked(), at })}
							/>
							<ChoiceRow
								label='Owner'
								hint='Whose its units are: neutral when left out'
								value={player(asked().owner)}
								options={[{ value: ANY, label: 'Neutral' }, ...props.names.players]}
								onChange={(owner) => set(without({ ...asked(), owner: owner === ANY ? undefined : Number(owner) }))}
							/>
						</>
					)
				})()}
			</Show>
			<Show when={kind() === 'tell'}>
				{(() => {
					const asked = () => data<{ computer: PlayerId; word: string; data?: unknown }>()
					return (
						<>
							<ChoiceRow
								label='Computer'
								hint={`${PLAYER_HINT}: one the computer plays`}
								value={String(asked().computer)}
								options={props.names.players}
								onChange={(computer) => set({ ...asked(), computer: Number(computer) })}
							/>
							<TextRow
								label='Word'
								hint='What it is told: attack, defend, retreat, hold, pause, or a word of the brain’s own rules'
								value={asked().word}
								placeholder='attack'
								onChange={(word) => set({ ...asked(), word: word ?? '' })}
							/>
							<ChoiceRow
								label='At'
								hint='Where, for attack and defend: a place of the map'
								value={typeof (asked().data as { at?: unknown })?.at === 'string' ? ((asked().data as { at: string }).at as string) : ANY}
								options={[{ value: ANY, label: 'As the brain sees fit' }, ...props.names.places.map((name) => ({ value: name, label: name }))]}
								onChange={(at) => set(without({ ...asked(), data: at === ANY ? undefined : { at } }))}
							/>
						</>
					)
				})()}
			</Show>
			<Show when={kind() === 'relation'}>
				{(() => {
					const asked = () => data<{ a: PlayerId; b: PlayerId; how: 'ally' | 'enemy' | 'neutral' }>()
					return (
						<>
							<ChoiceRow
								label='Player'
								hint={PLAYER_HINT}
								value={String(asked().a)}
								options={props.names.players}
								onChange={(a) => set({ ...asked(), a: Number(a) })}
							/>
							<ChoiceRow
								label='And'
								hint={PLAYER_HINT}
								value={String(asked().b)}
								options={props.names.players}
								onChange={(b) => set({ ...asked(), b: Number(b) })}
							/>
							<ChoiceRow
								label='Are'
								hint='What the two are to each other from now on, whatever their teams'
								value={asked().how}
								options={[
									{ value: 'ally', label: 'Allies' },
									{ value: 'enemy', label: 'Enemies' },
									{ value: 'neutral', label: 'Neutral' }
								]}
								onChange={(how) => set({ ...asked(), how })}
							/>
						</>
					)
				})()}
			</Show>
			<Show when={kind() === 'timer'}>
				{(() => {
					const asked = () => data<{ id: string; seconds: number; label?: MessageRef; to?: PlayerId[] }>()
					return (
						<>
							<TextRow
								label='Id'
								hint='Its name: the word the rules are told as it goes off (a rule “when told” it fires)'
								value={asked().id}
								placeholder='bell'
								onChange={(id) => set({ ...asked(), id: id ?? '' })}
							/>
							<NumberRow
								label='Seconds'
								hint='How long until it goes off'
								value={asked().seconds}
								min={1}
								onChange={(seconds) => set({ ...asked(), seconds: seconds ?? 1 })}
							/>
							<TextRow
								label='Shown as'
								hint='Counted down on the players’ screens under these words (a message key, or the words); not shown when left out'
								value={keyOf(asked().label)}
								placeholder='not shown'
								onChange={(label) => set(without({ ...asked(), label }))}
							/>
							<ToRow value={asked().to} names={props.names} hint='Whose screens count it down' onChange={(to) => set(without({ ...asked(), to }))} />
						</>
					)
				})()}
			</Show>
			<Show when={kind() === 'win' || kind() === 'lose'}>
				<ToRow
					value={data<true | { to?: PlayerId[] }>() === true ? undefined : data<{ to?: PlayerId[] }>().to}
					names={props.names}
					hint={kind() === 'win' ? 'Whose team wins' : 'Who is out of the game'}
					onChange={(to) => set(to ? { to } : true)}
				/>
			</Show>
		</div>
	)
}
