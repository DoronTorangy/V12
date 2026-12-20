import { createEffect, createMemo, createResource, createSignal, For, on, onCleanup, Show, untrack } from 'solid-js'
import type { MapDetail } from '@v12-engine/engine'
import type { ModelAnatomy } from '@v12-engine/client/common'
import { clientSums } from '#editor/editor/sides'
import { isNone } from '@v12-engine/client/common'
import type { ModelDef } from '@v12-engine/client'
import type { PanelClient } from '#editor/editor/panels'
import { MADE_LEVELS } from '#editor/editor/lookSettings'
import type { ModelStage } from '#editor/editor/ModelStage'
import { Button, cn, Label } from '@v12-engine/client/kit'
import { Checkbox, Select, Slider } from '@v12-engine/client/kit'
import { levelDraws, levelWhen } from './detailLevels'
import { labelButton, note, row, rowName, sliderRow, follow } from './shared'

const count = (n: number) => n.toLocaleString('en-US')
const bytes = (n: number) => (n < 1024 * 1024 ? `${(n / 1024).toFixed(0)} kB` : `${(n / 1024 / 1024).toFixed(1)} MB`)

/**
 * A model's levels of detail, in the Model view (lod-plan D9): each level as the game and this map say it, what it
 * draws (its file, its triangles and what that saves, its bytes, whether it keeps its skin); the model on the stage as
 * seen from a distance, at the level picked there, beside its full self to compare; what this map draws it with; and,
 * for a model of the game's own folder, its levels made or taken away (`npm run lod`, through the dev server)
 */
export function ModelDetail(props: {
	client: PanelClient
	model: ModelDef
	anatomy: ModelAnatomy
	stage: () => ModelStage | undefined
	/** Shows the model as it is again, full */
	reshow: () => Promise<void>
}) {
	const client = follow(props.client, 'assets', 'map')
	const src = () => props.model.src
	const levels = createMemo(() => {
		client()
		return props.client.detail.levelsOf(src())
	})
	/** The file each level draws from: the full model's at 0, a made level's, none for nothing or a picture */
	const fileOf = (index: number) =>
		props.client.detail.models?.modelOf(
			props.model,
			levels().map((info) => info.level),
			index
		)?.src
	/** The facts of each file drawn from, by its path */
	const [files] = createResource(
		() => [
			...new Set(
				levels()
					.map((_, index) => fileOf(index))
					.filter((file): file is string => !!file && file !== src())
			)
		],
		async (list) =>
			new Map(await Promise.all(list.map(async (file) => [file, await props.client.modelAnatomy(file).catch(() => undefined)] as const)))
	)
	const factsOf = (index: number): ModelAnatomy | undefined => {
		const file = fileOf(index)
		return file === src() ? props.anatomy : file ? files()?.get(file) : undefined
	}
	const full = () => props.anatomy.totals.triangles

	// seen from a distance: the level picked there, on the stage, beside the full model to compare
	const [seen, setSeen] = createSignal<number>()
	const [compare, setCompare] = createSignal(false)
	/** How tall it stands, as the stage shows it */
	const tall = () => props.stage()?.height ?? 2
	const pixels = (distance: number) => {
		const canvas = props.client.engine.getRenderingCanvas()
		const height = canvas?.clientHeight || props.client.engine.getRenderHeight()
		const fov = props.client.camera.view.fov
		return (tall() * height) / (2 * distance * Math.tan(fov / 2))
	}
	const pickedAt = (distance: number): number => {
		const scale = props.client.detail.scale
		const all = levels()
		for (let index = all.length - 1; index > 0; index--) {
			const { level } = all[index]
			if (level.from !== undefined && distance >= level.from * scale) return index
			if (level.under !== undefined && pixels(distance) <= level.under) return index
		}
		return 0
	}
	const picked = () => (seen() === undefined ? undefined : pickedAt(seen()!))
	const showAt = async (distance: number | undefined) => {
		setSeen(distance)
		const stage = props.stage()
		if (!stage) return
		// seen from a distance: one model, not the row
		if (sideBySide()) {
			setSideBySide(false)
			await stage.setRow(undefined)
		}
		if (distance === undefined) {
			await stage.setReference(undefined)
			await props.reshow()
			return
		}
		const index = pickedAt(distance)
		const file = fileOf(index)
		if (file && file !== src()) {
			stage.drawWithMaterialsOf(file, src())
			await stage.setModel({ ...props.model, src: file, hide: [] }).catch(() => props.reshow())
		} else await props.reshow()
		await stage.setReference(compare() && index > 0 ? { ...props.model } : undefined, -stage.width * 1.3)
		stage.seeFrom(distance)
	}
	// a distance picked before the stage was made (its engine starts on its own): shown once it is there, after the
	// model it shows first (the Model view's own, at full, as the stage comes: whichever loaded last stood)
	createEffect(
		on(
			() => props.stage(),
			(stage) => {
				const distance = untrack(seen)
				if (!stage || distance === undefined) return
				void props.reshow().then(() => {
					if (untrack(seen) === distance) return showAt(distance)
				})
			},
			{ defer: true }
		)
	)
	onCleanup(() => {
		void props.stage()?.setReference(undefined)
		void props.stage()?.setRow(undefined)
	})

	/** The levels that can be drawn on the stage: from a file (the full model's, or a lighter one's), by their place */
	const drawable = createMemo(() => {
		const seenFiles = new Set<string>()
		const fromLevels = levels().flatMap((info) => {
			const file = fileOf(info.index)
			// nothing, a picture, a level made in the page (in the scene only): none to draw here; a file once
			if (!file || file.includes(clientSums().MADE_HERE) || seenFiles.has(file)) return []
			seenFiles.add(file)
			return [{ index: info.index, file, label: levelDraws(info.level, info.index) }]
		})
		// and its lighter files, where nothing says to draw it with them yet
		const files = (props.client.assets.levelsOf(src()) ?? [])
			.filter((level) => !seenFiles.has(level.src))
			.map((level, i) => ({
				index: levels().length + i,
				file: level.src,
				label: level.ratio === undefined ? (level.src.split('/').pop() ?? level.src) : `${Math.round(level.ratio * 100)}% of it`
			}))
		return [...fromLevels, ...files]
	})
	/** A level looked at up close (by its place), with the camera where it is: its triangles seen, not from far */
	const [close, setClose] = createSignal(0)
	const [sideBySide, setSideBySide] = createSignal(false)
	const lookAt = async (index: number) => {
		const stage = props.stage()
		if (!stage) return
		setClose(index)
		setSeen(undefined)
		await stage.setReference(undefined)
		const file = drawable().find((level) => level.index === index)?.file
		if (!file || file === src()) await props.reshow()
		else {
			stage.drawWithMaterialsOf(file, src())
			await stage.setModel({ ...props.model, src: file, hide: [] }).catch(() => props.reshow())
			stage.frame()
		}
		if (sideBySide()) await showRow(true)
	}
	/** Every level in a row, the full model first (on the left), each lighter one to its right */
	const showRow = async (on: boolean) => {
		const stage = props.stage()
		if (!stage) return
		setSideBySide(on)
		if (on && close() !== 0) {
			setClose(0)
			setSeen(undefined)
			await stage.setReference(undefined)
			await props.reshow()
		}
		const others = drawable().filter((level) => level.file !== src())
		for (const level of others) stage.drawWithMaterialsOf(level.file, src())
		await stage.setRow(on ? others.map((level) => ({ ...props.model, src: level.file, hide: [] })) : undefined)
	}

	// what this map draws it with: the game's levels, the files made, at full
	const mapSays = () => {
		client()
		const own = props.client.map.environment?.detail?.models?.[src()]
		if (!own) return 'game'
		return own.length <= 1 ? 'full' : 'made'
	}
	const setMapSays = (value: string) => {
		const detail: MapDetail = { ...props.client.map.environment?.detail }
		const models = { ...detail.models }
		if (value === 'game') delete models[src()]
		else models[src()] = value === 'full' ? [{}] : MADE_LEVELS
		detail.models = Object.keys(models).length ? models : undefined
		if (!detail.models) delete detail.models
		props.client.edit((editor) =>
			editor.look.setEnvironment({ detail: Object.keys(detail).length ? detail : undefined }, `Levels of ${src().split('/').pop()}`)
		)
	}

	// a model of the game's own folder, or a shared one (its levels into the project's public/models): its levels made,
	// or taken away, through the dev server. Not one the map brings
	const where = () => {
		client()
		return props.client.modelFileOf(src())
	}
	const own = () => props.client.project.has() && where() !== 'map'
	const made = () => {
		client()
		return props.client.assets.levelsOf(src()) ?? []
	}
	const [working, setWorking] = createSignal(false)
	const make = async () => {
		setWorking(true)
		try {
			await makeModelLevels(props.client, src())
		} finally {
			setWorking(false)
		}
	}
	const remove = async () => {
		setWorking(true)
		try {
			await props.client.removeModelLevels(src())
		} catch (error) {
			props.client.say(`The levels were not taken away: ${error instanceof Error ? error.message : String(error)}`)
		} finally {
			setWorking(false)
		}
	}

	return (
		<div data-model-detail>
			<div class='grid grid-cols-[1fr_auto_auto_auto] items-baseline gap-x-2 gap-y-0.5 text-[12px]'>
				<span class='text-muted-foreground'>Drawn</span>
				<span class='text-right text-muted-foreground'>Triangles</span>
				<span class='text-right text-muted-foreground'>Saves</span>
				<span class='text-right text-muted-foreground'>File</span>
				<For each={levels()}>
					{(info) => {
						const facts = () => factsOf(info.index)
						// a level made in the page (`simplify`) has no file: its triangles as made
						const triangles = () =>
							isNone(info.level) ? 0 : (facts()?.totals.triangles ?? (props.client.detail.models as { madeInPage?(file: string): number | undefined } | undefined)?.madeInPage?.(fileOf(info.index) ?? ''))
						return (
							<>
								<span
									class={cn('min-w-0 truncate', { 'text-accent': picked() === info.index, 'text-[#e9a35b]': !info.available && info.index > 0 })}
									data-tip={`${fileOf(info.index) ?? 'nothing drawn'}${info.available || info.index === 0 ? '' : ': no file of it yet, drawn at the nearest level there is'}${
										facts()?.totals.bones ? `; keeps its ${facts()!.totals.bones} bones` : ''
									}`}
								>
									{levelDraws(info.level, info.index)} {levelWhen(info.level, info.index)}
								</span>
								<span class='text-right tabular-nums'>{triangles() === undefined ? '…' : count(triangles()!)}</span>
								<span class='text-right tabular-nums'>
									{info.index && triangles() !== undefined && full() ? `${Math.round((1 - triangles()! / full()) * 100)}%` : ''}
								</span>
								<span class='text-right tabular-nums'>{facts() ? bytes(facts()!.file.bytes) : ''}</span>
							</>
						)
					}}
				</For>
			</div>
			<Show when={levels().length <= 1}>
				<p class={note}>Drawn at full from any distance: neither the game nor this map gives it levels.</p>
			</Show>

			<Label class={cn(sliderRow, 'mt-2')}>
				<span class='truncate text-muted-foreground'>Seen from</span>
				<Slider
					show={() => (seen() === undefined ? 'As framed' : `${seen()} cells, ${Math.round(pixels(seen()!))} px tall`)}
					min={2}
					max={200}
					step={1}
					value={seen() ?? 2}
					onValue={(value) => void showAt(value)}
				/>
			</Label>
			<div class={row}>
				<Checkbox
					checked={compare()}
					onValue={(on) => {
						setCompare(on)
						void showAt(seen())
					}}
					disabled={seen() === undefined}
				>
					Beside its full self
				</Checkbox>
				<Show when={seen() !== undefined}>
					<Button variant='bare' class={labelButton} onClick={() => void showAt(undefined)}>
						As framed
					</Button>
				</Show>
			</div>
			<Show when={picked() !== undefined}>
				<p class={cn(note, 'mt-0')}>
					From {seen()} cells: {levelDraws(levels()[picked()!]?.level, picked()!).toLowerCase()}
					{isNone(levels()[picked()!]?.level) ? ', not drawn at all' : ''}
				</p>
			</Show>

			<Show when={drawable().length > 1}>
				<p class={cn(rowName, 'mt-2 mb-0.5')}>Up close</p>
				<div class='flex flex-wrap gap-1' data-detail-levels>
					<For each={drawable()}>
						{(level) => (
							<Button
								variant='bare'
								class={cn(labelButton, { 'border-accent! text-accent': close() === level.index && seen() === undefined && !sideBySide() })}
								tip={`${level.file}: drawn here as near as the full model is, to see what was taken out of it`}
								onClick={() => {
									if (sideBySide()) void showRow(false).then(() => lookAt(level.index))
									else void lookAt(level.index)
								}}
							>
								{level.label}
							</Button>
						)}
					</For>
				</div>
				<Checkbox checked={sideBySide()} onValue={(on) => void showRow(on)} data-detail-side-by-side>
					Every level side by side
				</Checkbox>
				<Show when={sideBySide()}>
					<p class={cn(note, 'mt-0')}>
						From the left:{' '}
						{drawable()
							.map((level) => level.label.toLowerCase())
							.join(', ')}
						.
					</p>
				</Show>
			</Show>

			<Label class={cn(row, 'mt-2')} data-tip='What this map draws it with from far, over what the game says (MapEnvironment.detail.models)'>
				<span class={`${rowName} flex-1`}>On this map</span>
				<Select
					size='sm'
					class='min-w-0 flex-1'
					value={mapSays()}
					options={[
						{ value: 'game', label: 'As the game says' },
						{ value: 'made', label: 'Lighter files (40% from 40, 15% from 80)' },
						{ value: 'full', label: 'At full always' }
					]}
					onValue={setMapSays}
				/>
			</Label>

			<p class={note}>
				{made().length
					? `${made().length} lighter files made of it: ${made()
							.map((file) => file.src.split('/').pop())
							.join(', ')}.`
					: 'No lighter files made of it.'}
				{own()
					? where() === 'shared'
						? ' A shared model’s are made into the project’s public/models, beside where it is served.'
						: ''
					: where() === 'map'
						? ' A model the map brings has none made: import it into the game’s folder for them.'
						: ' Its levels are made with npm run lod (the package’s models have theirs).'}
			</p>
			<Show when={own()}>
				<div class={row}>
					<Button variant='bare' class={labelButton} disabled={working()} onClick={() => void make()} data-detail-make-levels>
						{made().length ? 'Make its levels again' : 'Make levels'}
					</Button>
					<Show when={made().length}>
						<Button variant='bare' class={labelButton} disabled={working()} onClick={() => void remove()}>
							Remove them
						</Button>
					</Show>
				</div>
			</Show>
		</div>
	)
}

/** Makes a model's levels (`EditorClient.makeModelLevels`), and says what came of it in the status line */
export async function makeModelLevels(client: PanelClient, src: string): Promise<void> {
	try {
		const answer = await client.makeModelLevels(src)
		client.say(
			answer.levels.length
				? `Made ${answer.levels.length} levels of ${src}: ${answer.levels.map((level) => `${count(level.triangles)} triangles`).join(', ')} (of ${count(answer.full)})`
				: `${src} is too small for levels: drawn as it is from any distance`
		)
	} catch (error) {
		client.say(`The levels were not made: ${error instanceof Error ? error.message : String(error)}`)
	}
}
