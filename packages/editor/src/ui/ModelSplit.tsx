import { createEffect, createMemo, createResource, createSignal, For, on, onCleanup, onMount, Show } from 'solid-js'
import { Portal } from 'solid-js/web'
import { makeModelStage } from '#editor/editor/modelStages'
import { showForTests } from '@v12-engine/client/common'
import { cutOut, fileNameOf, type ModelFileData, type ModelFormat, readModel } from '#editor/gltfFiles'
import type { PanelClient } from '#editor/editor/panels'
import type { ModelStage } from '#editor/editor/ModelStage'
import { Button, Dialog, TextField, useOverlayMount } from '@v12-engine/client/kit'
import { cn } from '@v12-engine/client/kit'
import { Checkbox, Select } from '@v12-engine/client/kit'
import { TreeView } from '@v12-engine/client/kit'
import { SearchField } from '@v12-engine/client/kit'
import { Icon } from './icons'
import { overLeaving } from './Lingering'
import { drawnAs, findParts, openAtFirst, type PartNode, partsById, partsOf, pathTo, trianglesOf } from '#editor/editor/modelParts'
import { control, input, labelButton, note, removeButton, row, rowName, subject } from './shared'

const count = (n: number) => n.toLocaleString('en-US')

/** A model to write out of the one split: a part by its node, or several together, under a name, as a GLB or a glTF */
interface Piece {
	/** The nodes, by the index the file gives each */
	nodes: number[]
	name: string
	format: ModelFormat
	/** Joined into one mesh, their places baked in, rather than kept as the nodes they were */
	merge: boolean
	/** The first part's label, as the tree has it, and how many more */
	label: string
	triangles: number
}

/**
 * Where a model is split into models of its parts: the model on a stage, its parts as a tree beside it; a part
 * picked in either (lit in the view, shown alone when asked), or several with Ctrl or Shift held, named, and added
 * as a GLB or a glTF to the pieces to write; as many as wanted, then written at once where imported models go
 * (`EditorClient.writeModels`). Each piece is its nodes with everything under them, as they stood to each other,
 * stood at the origin, with nothing the rest used, joined into one mesh when asked (`cutOut`)
 */
export function ModelSplit(props: { client: PanelClient; src: string; onClose: () => void; onDone?: (paths: string[]) => void }) {
	let canvas!: HTMLCanvasElement
	const [stage, setStage] = createSignal<ModelStage>()
	const [failed, setFailed] = createSignal('')
	const [anatomy] = createResource(
		() => props.src,
		(src) => props.client.modelAnatomy(src)
	)
	const [bytes] = createResource(
		() => props.src,
		(src) => props.client.modelBytes(src)
	)
	const parts = createMemo(() => (anatomy() ? partsOf(anatomy()!) : []))
	const byId = createMemo(() => partsById(parts()))
	const [expanded, setExpanded] = createSignal<string[]>([])
	// opened a frame after the tree is there: a branch open as it is made, in a dialog just opened, is drawn shut
	createEffect(on(parts, (all) => void requestAnimationFrame(() => setExpanded(openAtFirst(all)))))
	/** What is typed to find a part */
	const [words, setWords] = createSignal('')
	const found = createMemo(() => findParts(parts(), words()))
	const tree = createMemo(() =>
		TreeView.createTreeCollection<PartNode>({
			nodeToValue: (node) => node.id,
			nodeToString: (node) => node.label,
			rootNode: { id: 'model', label: '', children: found().parts }
		})
	)
	/** The parts picked: nodes of the file (a primitive picked stands for its node), in the order picked */
	const [picked, setPicked] = createSignal<string[]>([])
	const pickedParts = () => picked().flatMap((id) => byId().get(id) ?? [])
	const pickedPart = () => pickedParts()[0]
	const [alone, setAlone] = createSignal(false)
	const [name, setName] = createSignal('')
	const [format, setFormat] = createSignal<ModelFormat>('glb')
	const [merge, setMerge] = createSignal(false)
	const [pieces, setPieces] = createSignal<Piece[]>([])
	const [working, setWorking] = createSignal(false)
	const [message, setMessage] = createSignal('')
	const [into, setInto] = createSignal<'game' | 'map'>(props.client.project.has() && props.client.assets.folder ? 'game' : 'map')

	/** The node a pick stands for: a primitive's, the node above it */
	const nodeOf = (id: string): string | undefined => {
		if (!id.startsWith('p:')) return id
		const above = pathTo(parts(), id.slice('p:'.length))
		return [...above].reverse().find((each) => each.startsWith('n:'))
	}
	/** Picks, as the tree says them: the nodes, in the order picked, those picked before staying first */
	const pick = (ids: readonly string[]) => {
		const nodes = [...new Set(ids.flatMap((id) => nodeOf(id) ?? []))]
		const before = picked().filter((id) => nodes.includes(id))
		setPicked([...before, ...nodes.filter((id) => !before.includes(id))])
		const part = pickedPart()
		setName(part ? fileNameOf(part.label) : '')
	}
	/** A pick in the view: one, or added to those picked with Ctrl or Shift held (picked again, taken out) */
	const pickOne = (id: string | undefined, held: { ctrl: boolean; shift: boolean }) => {
		if (!id) return pick(held.ctrl || held.shift ? picked() : [])
		if (!(held.ctrl || held.shift)) return pick([id])
		const node = nodeOf(id)
		pick(node && picked().includes(node) ? picked().filter((each) => each !== node) : [...picked(), id])
	}
	createEffect(() =>
		stage()?.outline(
			pickedParts().flatMap((part) => drawnAs(part)),
			alone()
		)
	)

	/** The indexes the file gives the picked nodes */
	const nodeIndexes = () => pickedParts().flatMap((part) => (part.node ? [part.node.index] : []))
	const taken = (file: string) => pieces().some((piece) => `${piece.name}.${piece.format}` === file)
	const add = () => {
		const parts = pickedParts()
		const nodes = nodeIndexes()
		if (!parts.length || !nodes.length) return
		const file = fileNameOf(name())
		if (taken(`${file}.${format()}`)) return setMessage(`${file}.${format()} is in the pieces already`)
		const label = parts.length > 1 ? `${parts[0].label} +${parts.length - 1}` : parts[0].label
		setPieces([
			...pieces(),
			{
				nodes,
				name: file,
				format: format(),
				merge: merge() && nodes.length > 1,
				label,
				triangles: parts.reduce((sum, part) => sum + trianglesOf(part), 0)
			}
		])
		setMessage('')
	}
	const remove = (piece: Piece) => setPieces(pieces().filter((each) => each !== piece))

	const save = async () => {
		const data = bytes()
		if (!data || !pieces().length) return
		setWorking(true)
		setMessage('')
		try {
			const document = await readModel(new Uint8Array(data))
			const models: ModelFileData[] = []
			for (const piece of pieces())
				models.push({
					name: `${piece.name}.${piece.format}`,
					data: await cutOut(document, piece.nodes, piece.format, piece.name, { merge: piece.merge })
				})
			const paths = await props.client.writeModels(models, into())
			props.client.say(`Written from ${props.src}: ${paths.join(', ')}`)
			props.onDone?.(paths)
			props.onClose()
		} catch (error) {
			setMessage(`Not written: ${error instanceof Error ? error.message : String(error)}`)
		} finally {
			setWorking(false)
		}
	}

	onMount(() => {
		let gone = false
		void makeModelStage(props.client, canvas, { onDemand: true, wheel: 'zooms' }, () => gone).then(async (stageMade) => {
			if (!stageMade) return
			const made = stageMade.stage
			made.setGuides(false)
			made.onPick((mesh, held) => {
				if (!mesh) return pickOne(undefined, held)
				const path = pathTo(parts(), mesh)
				if (!path.length) return
				setExpanded([...new Set([...expanded(), ...path.slice(0, -1)])])
				pickOne(path[path.length - 1], held)
			})
			setStage(made)
			// for a look from the console, and the browser tests
			if (props.client.runtime.dev) (window as unknown as { splitStage?: ModelStage }).splitStage = made
			showForTests('splitStage', made)
			try {
				await made.setModel({ src: props.src, scale: 1, hide: [] })
				made.frame()
			} catch (error) {
				setFailed(error instanceof Error ? error.message : String(error))
			}
			resized = new ResizeObserver(() => {
				stageMade.resize()
				made.invalidate()
			})
			resized.observe(canvas)
		})
		let resized: ResizeObserver | undefined
		onCleanup(() => {
			gone = true
			resized?.disconnect()
			stage()?.dispose()
		})
	})

	return (
		<Dialog.Root open lazyMount unmountOnExit onOpenChange={(details) => !details.open && props.onClose()} onRequestDismiss={overLeaving}>
			<Portal mount={useOverlayMount()}>
				<Dialog.Backdrop />
				<Dialog.Positioner>
					<Dialog.Content
						size='xl'
						class='grid! h-[min(90vh,820px)] w-[min(96vw,1240px)] max-w-[min(96vw,1240px)]! grid-cols-[1fr_380px] gap-3! p-3! text-[13px]'
						data-model-split={props.src}
					>
						<div class='relative min-h-0'>
							<canvas ref={canvas} class='block size-full outline-none' />
							<p class={`${note} absolute bottom-2 left-2 bg-[#0008] px-2`}>
								A click picks a part, with Ctrl held another with it; drag to turn the view, the wheel comes closer
							</p>
							<Show when={failed()}>
								<p class='absolute top-2 left-2 text-[#e9a35b]'>It could not be drawn: {failed()}</p>
							</Show>
						</div>
						<div class='grid min-h-0 grid-rows-[auto_minmax(120px,1fr)_auto_auto] gap-2'>
							<div class='flex items-center justify-between gap-2'>
								<Dialog.Title class={cn(subject, 'my-0 min-w-0 truncate')} data-tip={props.src}>
									Split {props.src.slice(props.src.lastIndexOf('/') + 1)}
								</Dialog.Title>
								<Button variant='bare' class={control} onClick={() => props.onClose()} tip='Close (Esc)'>
									×
								</Button>
							</div>
							<div class='min-h-0 overflow-y-auto rounded-panel border border-border bg-panel-deep p-1'>
								<SearchField
									size='sm'
									value={words()}
									onValue={setWords}
									placeholder='Find a part'
									aria-label='Find a part'
									class='mb-1'
									data-split-search
								/>
								<Show
									when={anatomy()}
									fallback={<p class={note}>{anatomy.error ? `Its file could not be read: ${String(anatomy.error)}` : 'Reading its file…'}</p>}
								>
									<TreeView.Root
										collection={tree()}
										expandedValue={words() ? found().open : expanded()}
										onExpandedChange={(details) => !words() && setExpanded(details.expandedValue)}
										selectionMode='multiple'
										selectedValue={picked()}
										onSelectionChange={(details) => pick(details.selectedValue)}
									>
										<TreeView.Tree aria-label='Its parts' data-split-parts>
											<For each={tree().rootNode.children ?? []}>
												{(node, index) => (
													<TreeView.Node
														node={node}
														indexPath={[index()]}
														label={(part) => (
															<span class='flex min-w-0 items-baseline gap-1.5'>
																<span class='truncate'>{part.label}</span>
																<Show when={trianglesOf(part)}>
																	<span class={cn(note, 'mt-0 flex-none')}>{count(trianglesOf(part))} ▲</span>
																</Show>
															</span>
														)}
													/>
												)}
											</For>
										</TreeView.Tree>
									</TreeView.Root>
								</Show>
							</div>
							<div class='grid gap-1.5' data-split-piece>
								<Show
									when={pickedPart()}
									fallback={
										<p class={note}>
											Pick a part, in the view or the tree: it becomes a model of its own, stood at the origin. Several, with Ctrl held, become one
											model, as they stand to each other.
										</p>
									}
								>
									{(part) => (
										<>
											<p class={cn(note, 'mt-0')} data-split-picked={pickedParts().length}>
												{pickedParts().length > 1
													? `${pickedParts().length} parts (${pickedParts()
															.map((each) => each.label)
															.join(
																', '
															)}): ${count(pickedParts().reduce((sum, each) => sum + trianglesOf(each), 0))} triangles, as they stand to each other`
													: `${part().label}: ${count(trianglesOf(part()))} triangles with everything under it`}
											</p>
											<div class='mb-1.5 grid grid-cols-[auto_1fr_96px] items-center gap-1.5'>
												<span class={rowName}>File name</span>
												<TextField
													variant='bare'
													class={`${input} w-full min-w-0`}
													value={name()}
													onInput={(event) => setName(event.currentTarget.value)}
													data-split-name
												/>
												<Select
													size='sm'
													class='min-w-0'
													value={format()}
													options={[
														{ value: 'glb', label: '.glb' },
														{ value: 'gltf', label: '.gltf' }
													]}
													onValue={(value) => setFormat(value as ModelFormat)}
												/>
											</div>
											<div class={row}>
												<Checkbox checked={alone()} onValue={setAlone}>
													Show it alone
												</Checkbox>
												<Show when={pickedParts().length > 1}>
													<Checkbox
														checked={merge()}
														onValue={setMerge}
														data-tip='Joined into one mesh, a primitive for each material, their places baked into the vertices; as the nodes they were when not'
														data-split-merge
													>
														As one mesh
													</Checkbox>
												</Show>
												<Button variant='bare' class={cn(labelButton, 'ml-auto')} disabled={!fileNameOf(name())} onClick={add} data-split-add>
													<Icon name='add' size={14} />
													Add to the pieces
												</Button>
											</div>
										</>
									)}
								</Show>
							</div>
							<div class='grid gap-1.5' data-split-pieces>
								<p class={cn(rowName, 'mt-1')}>Pieces to write{pieces().length ? ` (${pieces().length})` : ''}</p>
								<Show when={pieces().length} fallback={<p class={cn(note, 'mt-0')}>None yet.</p>}>
									<ul class='max-h-[160px] overflow-y-auto'>
										<For each={pieces()}>
											{(piece) => (
												<li class='flex items-center gap-2 py-0.5' data-split-written={`${piece.name}.${piece.format}`}>
													<span class='min-w-0 flex-1 truncate'>
														{piece.name}.{piece.format}
													</span>
													<span class={cn(note, 'mt-0 flex-none')}>
														{piece.label}
														{piece.merge ? ', one mesh' : ''} · {count(piece.triangles)} ▲
													</span>
													<Button variant='bare' class={removeButton} aria-label={`Take ${piece.name} out`} onClick={() => remove(piece)}>
														<Icon name='delete' size={14} />
													</Button>
												</li>
											)}
										</For>
									</ul>
								</Show>
								<div class={row}>
									<Show when={props.client.project.has() && props.client.assets.folder}>
										<Select
											size='sm'
											class='w-[150px]'
											value={into()}
											options={[
												{ value: 'game', label: `Into ${props.client.assets.folder}` },
												{ value: 'map', label: 'Brought by the map' }
											]}
											onValue={(value) => setInto(value as 'game' | 'map')}
										/>
									</Show>
									<Button
										variant='bare'
										class={cn(labelButton, 'ml-auto')}
										disabled={!pieces().length || working() || !bytes()}
										onClick={() => void save()}
										data-split-save
									>
										<Icon name='save' size={14} />
										{working() ? 'Writing…' : `Save ${pieces().length ? `${pieces().length} model${pieces().length === 1 ? '' : 's'}` : ''}`}
									</Button>
								</div>
								<Show when={message()}>
									<p class={cn(note, 'mt-0 text-[#e9a35b]')}>{message()}</p>
								</Show>
							</div>
						</div>
					</Dialog.Content>
				</Dialog.Positioner>
			</Portal>
		</Dialog.Root>
	)
}
