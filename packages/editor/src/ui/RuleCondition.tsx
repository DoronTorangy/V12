import { createSignal, Index, Show } from 'solid-js'
import type { AiConditionData, AiRange, AiWhose } from '@v12-engine/engine/ai'
import { Button, cn, TextArea } from '@v12-engine/client/kit'
import { addButton, input, note, removeButton } from './shared'
import { ChoiceRow, NumberRow, TextRow } from './rows'
import { Icon } from './icons'

/**
 * The names a rule's condition and actions pick from: the map's regions, places (points, regions, named things),
 * objectives and players; the game's unit types, resources, prefabs; the view's cinematics and speakers
 */
export interface RuleNames {
	regions: string[]
	places: string[]
	units: { value: string; label: string }[]
	objectives: string[]
	resources: { value: string; label: string }[]
	players: { value: string; label: string }[]
	prefabs: { value: string; label: string }[]
	cinematics: string[]
	speakers: string[]
	/** The map's units that have a name, a line's `unit` (who says it) among them */
	named?: { value: string; label: string }[]
}

/** The forms of condition the editor lays out as fields; the rest are written as JSON (`other`) */
const FORMS = [
	{ value: 'region', label: 'Units in a region' },
	{ value: 'units', label: 'So many units' },
	{ value: 'time', label: 'Time into the game' },
	{ value: 'objective', label: 'An objective’s status' },
	{ value: 'told', label: 'A word told to the rules' },
	{ value: 'underAttack', label: 'Under attack' },
	{ value: 'resource', label: 'Resources' },
	{ value: 'hero', label: 'A hero' },
	{ value: 'difficulty', label: 'Difficulty' },
	{ value: 'chance', label: 'Chance' },
	{ value: 'all', label: 'All of these' },
	{ value: 'any', label: 'Any of these' },
	{ value: 'not', label: 'Not' },
	{ value: 'other', label: 'Another form, as JSON' }
] as const

type Form = (typeof FORMS)[number]['value']

const WHOSE = [
	{ value: 'mine', label: 'Mine' },
	{ value: 'enemy', label: 'An enemy’s' },
	{ value: 'ally', label: 'An ally’s' }
]

const STATUS = [
	{ value: 'open', label: 'Open' },
	{ value: 'done', label: 'Done' },
	{ value: 'failed', label: 'Failed' }
]

/** A choice standing for nothing picked, as a Select wants a value */
const ANY = '*'

/** The form a condition is in: by its one key, `other` for a form the editor does not lay out */
export function formOf(when: AiConditionData): Form {
	const keys = Object.keys(when ?? {})
	const key = keys.length === 1 ? keys[0] : undefined
	return FORMS.some((form) => form.value === key && key !== 'other') ? (key as Form) : 'other'
}

/** A condition of a form as it starts out, with the map's first names in it */
export function blankCondition(form: Form, names: RuleNames): AiConditionData {
	switch (form) {
		case 'region':
			return { region: { name: names.regions[0] ?? '' } }
		case 'units':
			return { units: { of: 'enemy', min: 1 } }
		case 'time':
			return { time: { after: 60 } }
		case 'objective':
			return { objective: { id: names.objectives[0] ?? '', status: 'done' } }
		case 'told':
			return { told: 'word' }
		case 'underAttack':
			return { underAttack: true }
		case 'resource':
			return { resource: { id: names.resources[0]?.value ?? '', min: 500 } }
		case 'hero':
			return { hero: { alive: true } }
		case 'difficulty':
			return { difficulty: 'hard' }
		case 'chance':
			return { chance: 0.5 }
		case 'all':
			return { all: [] }
		case 'any':
			return { any: [] }
		case 'not':
			return { not: { time: { after: 60 } } }
		case 'other':
			return { seen: {} }
	}
}

/** What a condition says, in a line, for a rule's heading */
export function conditionWords(when: AiConditionData): string {
	const form = formOf(when)
	const data = (when as Record<string, unknown>)[form]
	switch (form) {
		case 'region': {
			const { name, of, min, max } = data as { name: string; of?: AiWhose; min?: number; max?: number }
			return `${count(min, max, 'a unit', 'units')}${of && of !== 'mine' ? ` of ${of === 'enemy' ? 'an enemy' : 'an ally'}` : ''} in ${name || '?'}`
		}
		case 'units': {
			const { type, of, near, min, max } = data as { type?: string; of?: AiWhose; near?: string; min?: number; max?: number }
			return `${count(min, max, type ?? 'a unit', type ? `${type}s` : 'units')} of ${of === 'enemy' ? 'an enemy' : of === 'ally' ? 'an ally' : 'mine'}${near ? ` near ${near}` : ''}`
		}
		case 'time': {
			const { after, before } = data as { after?: number; before?: number }
			return (
				`${after !== undefined ? `${after}s in` : ''}${after !== undefined && before !== undefined ? ', ' : ''}${before !== undefined ? `before ${before}s` : ''}` ||
				'any time'
			)
		}
		case 'objective': {
			const { id, status } = data as { id: string; status: string | string[] }
			return `${id || '?'} is ${Array.isArray(status) ? status.join(' or ') : status}`
		}
		case 'told':
			return `told “${String(data)}”`
		case 'underAttack':
			return 'under attack'
		case 'resource': {
			const { id, min, max } = data as { id: string } & AiRange
			return `${count(min, max, id, id)}`
		}
		case 'hero':
			return 'a hero'
		case 'difficulty':
			return `on ${Array.isArray(data) ? data.join(' or ') : String(data)}`
		case 'chance':
			return `${Math.round(Number(data) * 100)}% chance`
		case 'all':
			return `all of ${(data as unknown[]).length}`
		case 'any':
			return `any of ${(data as unknown[]).length}`
		case 'not':
			return `not ${conditionWords(data as AiConditionData)}`
		case 'other':
			return Object.keys(when ?? {}).join(', ') || 'nothing'
	}
}

const count = (min: number | undefined, max: number | undefined, one: string, many: string) =>
	min === undefined && max === undefined
		? one
		: `${min !== undefined ? `${min}${max !== undefined ? '–' : ' or more'}` : 'up to '}${max !== undefined ? max : ''} ${min === 1 && max === undefined ? one : many}`

/** A range's fields, each left out for no bound */
function RangeRows(props: { value: AiRange; onChange: (range: AiRange) => void }) {
	return (
		<>
			<NumberRow
				label='At least'
				hint='So many or more: one, when neither bound is given'
				value={props.value.min}
				placeholder='any'
				min={0}
				onChange={(min) => props.onChange({ ...props.value, min })}
			/>
			<NumberRow
				label='At most'
				hint='So many or fewer'
				value={props.value.max}
				placeholder='any'
				min={0}
				onChange={(max) => props.onChange({ ...props.value, max })}
			/>
		</>
	)
}

/** A field left out of plain data where it is undefined */
const without = <T extends object>(data: T): T => Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined)) as T

/**
 * A condition of the computer players' language (`AiConditionData`, `docs/ai/scripting.md`) as fields: its form picked, the
 * form's fields, the conditions inside `all`, `any` and `not` the same way; a form the editor does not lay out as
 * JSON. Each change is handed back whole
 */
export function ConditionEditor(props: { value: AiConditionData; names: RuleNames; onChange: (value: AiConditionData) => void; depth?: number }) {
	const form = () => formOf(props.value)
	const data = <T,>(): T => (props.value as Record<string, unknown>)[form()] as T
	const set = (value: unknown) => props.onChange({ [form()]: value } as unknown as AiConditionData)
	const depth = () => props.depth ?? 0
	// what was typed for the JSON form, kept while it does not read
	const [typed, setTyped] = createSignal<string>()
	const [bad, setBad] = createSignal(false)
	const json = () => typed() ?? JSON.stringify(props.value)
	const changeForm = (next: string) => {
		setTyped(undefined)
		setBad(false)
		props.onChange(blankCondition(next as Form, props.names))
	}
	const list = () => (form() === 'all' || form() === 'any' ? data<AiConditionData[]>() : [])
	return (
		<div class={cn('grid gap-0.5', depth() > 0 && 'rounded border border-border p-1.5')} data-condition={depth()}>
			<ChoiceRow
				label={depth() ? 'And' : 'When'}
				hint='The form of the condition: what it asks of the game'
				value={form()}
				options={[...FORMS]}
				onChange={changeForm}
			/>
			<Show when={form() === 'region'}>
				{(() => {
					const asked = () => data<{ name: string; of?: AiWhose; type?: string } & AiRange>()
					return (
						<>
							<ChoiceRow
								label='Region'
								hint='A region of the map, by name: yes while so many units stand in it'
								value={asked().name}
								options={props.names.regions.map((name) => ({ value: name, label: name }))}
								onChange={(name) => set({ ...asked(), name })}
							/>
							<ChoiceRow
								label='Whose'
								hint='Whose units count: the player’s own when left out'
								value={asked().of ?? 'mine'}
								options={WHOSE}
								onChange={(of) => set({ ...asked(), of })}
							/>
							<ChoiceRow
								label='Type'
								hint='Units of one type only, or any'
								value={asked().type ?? ANY}
								options={[{ value: ANY, label: 'Any' }, ...props.names.units]}
								onChange={(type) => set(without({ ...asked(), type: type === ANY ? undefined : type }))}
							/>
							<RangeRows value={asked()} onChange={(range) => set(without({ ...asked(), ...range }))} />
						</>
					)
				})()}
			</Show>
			<Show when={form() === 'units'}>
				{(() => {
					const asked = () => data<{ type?: string; of?: AiWhose; near?: string; within?: number } & AiRange>()
					return (
						<>
							<ChoiceRow
								label='Type'
								hint='Units of one type only, or any'
								value={asked().type ?? ANY}
								options={[{ value: ANY, label: 'Any' }, ...props.names.units]}
								onChange={(type) => set(without({ ...asked(), type: type === ANY ? undefined : type }))}
							/>
							<ChoiceRow
								label='Whose'
								hint='Whose units count: the player’s own, an enemy’s in sight, an ally’s'
								value={asked().of ?? 'mine'}
								options={WHOSE}
								onChange={(of) => set({ ...asked(), of })}
							/>
							<ChoiceRow
								label='Near'
								hint='Only those near a place of the map: a point, a region, something named'
								value={typeof asked().near === 'string' ? asked().near : ANY}
								options={[{ value: ANY, label: 'Anywhere' }, ...props.names.places.map((name) => ({ value: name, label: name }))]}
								onChange={(near) => set(without({ ...asked(), near: near === ANY ? undefined : near }))}
							/>
							<Show when={asked().near !== undefined}>
								<NumberRow
									label='Within'
									hint='How near, in cells: 16 when left out'
									value={asked().within}
									placeholder='16'
									min={1}
									onChange={(within) => set(without({ ...asked(), within }))}
								/>
							</Show>
							<RangeRows value={asked()} onChange={(range) => set(without({ ...asked(), ...range }))} />
						</>
					)
				})()}
			</Show>
			<Show when={form() === 'time'}>
				{(() => {
					const asked = () => data<{ after?: number; before?: number }>()
					return (
						<>
							<NumberRow
								label='After'
								hint='Seconds into the game, from which it holds'
								value={asked().after}
								placeholder='start'
								min={0}
								onChange={(after) => set(without({ ...asked(), after }))}
							/>
							<NumberRow
								label='Before'
								hint='Seconds into the game, until which it holds'
								value={asked().before}
								placeholder='ever'
								min={0}
								onChange={(before) => set(without({ ...asked(), before }))}
							/>
						</>
					)
				})()}
			</Show>
			<Show when={form() === 'objective'}>
				{(() => {
					const asked = () => data<{ id: string; status: string | string[] }>()
					return (
						<>
							<ChoiceRow
								label='Objective'
								hint='An objective of the map’s, by id (the Objectives panel)'
								value={asked().id}
								options={props.names.objectives.map((id) => ({ value: id, label: id }))}
								onChange={(id) => set({ ...asked(), id })}
							/>
							<ChoiceRow
								label='Status'
								hint='Yes while the player’s objective is open, done or failed'
								value={Array.isArray(asked().status) ? asked().status[0] : asked().status}
								options={STATUS}
								onChange={(status) => set({ ...asked(), status })}
							/>
						</>
					)
				})()}
			</Show>
			<Show when={form() === 'told'}>
				<TextRow
					label='Word'
					hint='A word the rules are told (tellRules in code, or a timer of a rule’s going off): yes at the check after'
					value={data<string>()}
					placeholder='bell'
					onChange={(word) => set(word ?? '')}
				/>
			</Show>
			<Show when={form() === 'underAttack'}>
				{(() => {
					const asked = () =>
						data<true | { seconds?: number; near?: string; reach?: number }>() === true
							? {}
							: data<{ seconds?: number; near?: string; reach?: number }>()
					const change = (next: { seconds?: number; near?: string; reach?: number }) => set(Object.keys(without(next)).length ? without(next) : true)
					return (
						<>
							<NumberRow
								label='Within'
								hint='Seconds within which its own were hit: 5 when left out'
								value={asked().seconds}
								placeholder='5'
								min={1}
								onChange={(seconds) => change({ ...asked(), seconds })}
							/>
							<ChoiceRow
								label='Near'
								hint='Only hits near a place of the map'
								value={asked().near ?? ANY}
								options={[{ value: ANY, label: 'Anywhere' }, ...props.names.places.map((name) => ({ value: name, label: name }))]}
								onChange={(near) => change({ ...asked(), near: near === ANY ? undefined : near })}
							/>
						</>
					)
				})()}
			</Show>
			<Show when={form() === 'resource'}>
				{(() => {
					const asked = () => data<{ id: string } & AiRange>()
					return (
						<>
							<ChoiceRow
								label='Resource'
								hint='Which of the game’s resources'
								value={asked().id}
								options={props.names.resources}
								onChange={(id) => set({ ...asked(), id })}
							/>
							<RangeRows value={asked()} onChange={(range) => set(without({ ...asked(), ...range }))} />
						</>
					)
				})()}
			</Show>
			<Show when={form() === 'hero'}>
				{(() => {
					const asked = () => data<{ type?: string; alive?: boolean; level?: AiRange }>()
					return (
						<>
							<ChoiceRow
								label='Type'
								hint='A hero of one type, or any'
								value={asked().type ?? ANY}
								options={[{ value: ANY, label: 'Any' }, ...props.names.units]}
								onChange={(type) => set(without({ ...asked(), type: type === ANY ? undefined : type }))}
							/>
							<ChoiceRow
								label='Alive'
								hint='Alive, dead, or either'
								value={asked().alive === undefined ? ANY : asked().alive ? 'yes' : 'no'}
								options={[
									{ value: ANY, label: 'Either' },
									{ value: 'yes', label: 'Alive' },
									{ value: 'no', label: 'Dead' }
								]}
								onChange={(alive) => set(without({ ...asked(), alive: alive === ANY ? undefined : alive === 'yes' }))}
							/>
							<NumberRow
								label='Level at least'
								hint='Of this level or higher'
								value={asked().level?.min}
								placeholder='any'
								min={1}
								onChange={(min) => set(without({ ...asked(), level: min === undefined ? undefined : { ...asked().level, min } }))}
							/>
						</>
					)
				})()}
			</Show>
			<Show when={form() === 'difficulty'}>
				<TextRow
					label='Difficulty'
					hint='The difficulty the player the rule is asked as plays on (normal when none is set); several with commas'
					value={Array.isArray(data<string | string[]>()) ? (data<string[]>() as string[]).join(', ') : data<string>()}
					placeholder='hard'
					onChange={(value) => {
						const list = (value ?? '')
							.split(',')
							.map((each) => each.trim())
							.filter(Boolean)
						set(list.length > 1 ? list : (list[0] ?? ''))
					}}
				/>
			</Show>
			<Show when={form() === 'chance'}>
				<NumberRow
					label='Chance'
					hint='How often it is yes, 0 to 1: the same game says the same'
					value={data<number>()}
					min={0}
					max={1}
					step={0.05}
					onChange={(chance) => set(chance ?? 0)}
				/>
			</Show>
			<Show when={form() === 'all' || form() === 'any'}>
				<div class='grid gap-1' data-conditions>
					<Index each={list()}>
						{(each, index) => (
							<div class='grid grid-cols-[1fr_auto] items-start gap-1'>
								<ConditionEditor
									value={each()}
									names={props.names}
									depth={depth() + 1}
									onChange={(value) => set(list().map((kept, i) => (i === index ? value : kept)))}
								/>
								<Button
									variant='bare'
									class={`${removeButton} mt-1`}
									aria-label='Remove the condition'
									data-tip='Take this condition away'
									onClick={() => set(list().filter((_kept, i) => i !== index))}
								>
									<Icon name='delete' size={14} />
								</Button>
							</div>
						)}
					</Index>
					<Button
						variant='bare'
						class={`${addButton} w-full`}
						data-add-condition
						onClick={() => set([...list(), blankCondition('time', props.names)])}
					>
						<Icon name='add' size={14} /> Add a condition
					</Button>
				</div>
			</Show>
			<Show when={form() === 'not'}>
				<ConditionEditor value={data<AiConditionData>()} names={props.names} depth={depth() + 1} onChange={(value) => set(value)} />
			</Show>
			<Show when={form() === 'other'}>
				<TextArea
					variant='bare'
					class={`${input} min-h-[56px] font-mono text-[12px]`}
					aria-label='Condition as JSON'
					spellcheck={false}
					value={json()}
					onInput={(e) => {
						setTyped(e.currentTarget.value)
						try {
							const parsed = JSON.parse(e.currentTarget.value) as unknown
							if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error('not an object')
							setBad(false)
							props.onChange(parsed as AiConditionData)
						} catch {
							setBad(true)
						}
					}}
					onBlur={() => !bad() && setTyped(undefined)}
				/>
				<p class={cn(note, bad() && 'text-danger')}>
					{bad()
						? 'Not JSON yet: an object of one form, as docs/ai/scripting.md lists them'
						: 'Any form of docs/ai/scripting.md: seen, supply, wave, report, component, is'}
				</p>
			</Show>
		</div>
	)
}
