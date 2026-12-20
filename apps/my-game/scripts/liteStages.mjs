// The editor's model stages (`ModelStage` on Babylon, `packages/editor/src/lite/modelStage.ts` on the renderer of our
// own): each of the eight panels that has one opened on a model of the packs, its clip played where it has clips, a
// picture of it. Run by `liteEditor.mjs` on each path after its edits (`modelStages(page, lite, check, shot)`).

/** A skinned model of the packs with clips, and one without */
const FIGURE = 'characters/mage.glb'
const STILL = 'nature/boulder.glb'

/** In the page: the stage a panel shows to its tests (`showForTests`), what it says of itself */
const stageOf = (name) => {
	const stage = window.__v12?.[name]
	if (!stage) return undefined
	const clips = stage.shown?.character.animations.map((group) => group.name) ?? []
	return { shown: !!stage.shown, clips: clips.length, bones: stage.bones?.().length ?? 0, gone: stage.gone }
}

/** In the page: plays a clip of the stage's model, a walk or an idle where it has one; says which, and its pose then */
const playOn = async (name) => {
	const stage = window.__v12[name]
	const clips = stage.shown?.character.animations.map((group) => group.name) ?? []
	const clip = clips.find((each) => /walk/i.test(each)) ?? clips.find((each) => /idle/i.test(each)) ?? clips[0]
	if (!clip) return undefined
	stage.play(clip)
	await new Promise((done) => setTimeout(done, 300))
	return { clip, pose: JSON.stringify(stage.poseOf()) }
}

export async function modelStages(page, lite, check, shot) {
	const wait = (ms) => page.waitForTimeout(ms)
	const until = (name, timeout = 30_000) => page.waitForFunction((name) => !!window.__v12?.[name]?.shown, name, { timeout }).then(() => true, () => false)
	const played = async (name, step) => {
		// (the pose a moment later is another: the clip goes on)
		const play = await page.evaluate(playOn, name)
		const later = play && (await wait(400), await page.evaluate((name) => JSON.stringify(window.__v12[name].poseOf()), name))
		check(step, !!play && !!later && later !== play.pose, play ? `${play.clip}` : 'no clip')
	}

	// the Animation panel: the model, its bones drawn, a clip played, a bone picked and its rings found
	await page.evaluate(() => window.__v12.editor.dock.open('animation'))
	await wait(1000)
	await page.evaluate((src) => window.__v12.editor.panels.api('animation').open({ src }), FIGURE)
	const animation = await until('animationStage')
	const facts = await page.evaluate(stageOf, 'animationStage')
	check('stages: the Animation panel shows the model', animation, facts ? `${facts.clips} clips, ${facts.bones} bones` : 'no stage')
	if (animation) {
		await played('animationStage', 'stages: a clip plays on the Animation panel')
		const posed = await page.evaluate(async () => {
			const stage = window.__v12.animationStage
			const bone = stage.bones().find((each) => /arm|hand/i.test(each.name))?.name ?? stage.bones()[1]?.name
			stage.play(undefined)
			stage.setShowBones(true, { seeThrough: false })
			stage.pickBone(bone)
			stage.poseBone(bone, 'turn')
			await new Promise((done) => setTimeout(done, 300))
			return { bone, handle: stage.handleAt(), point: stage.bonePoint(bone), before: stage.boneOf(bone)?.rotation }
		})
		await wait(300)
		await shot('stage-animation')
		// the ring dragged a little round the joint: the bone turns, and the panel hears of it as it is let go
		let turned = false
		if (posed.handle) {
			const box = await page.evaluate(() => {
				const canvas = document.querySelector('[data-animation-stage] canvas, canvas[data-animation-stage]') ?? window.__v12.animationStage.canvas
				const rect = canvas?.getBoundingClientRect()
				return rect && { x: rect.left, y: rect.top }
			})
			if (box) {
				const { x, y, about } = posed.handle
				const angle = Math.atan2(y - about.y, x - about.x)
				const radius = Math.hypot(x - about.x, y - about.y)
				await page.mouse.move(box.x + x, box.y + y)
				await wait(100)
				await page.mouse.down()
				for (let i = 1; i <= 8; i++) {
					const a = angle + i * 0.08
					await page.mouse.move(box.x + about.x + Math.cos(a) * radius, box.y + about.y + Math.sin(a) * radius)
					await wait(40)
				}
				await page.mouse.up()
				await wait(300)
				const after = await page.evaluate((bone) => window.__v12.animationStage.boneOf(bone)?.rotation, posed.bone)
				turned = !!after && after.some((value, i) => Math.abs(value - posed.before[i]) > 1e-3)
			}
		}
		check('stages: a bone turned by its ring', turned, `${posed.bone}${posed.handle ? '' : ': no handle found'}`)
		await shot('stage-animation-posed')
	}
	await page.evaluate(() => window.__v12.editor.dock.close?.('animation'))

	// the Assets panel's details: the model picked, on the details' stage; then Set up as a unit, and Split
	await page.evaluate((file) => window.__v12.editor.openAssets(`models/${file}`), FIGURE)
	const asset = await until('assetStage')
	check('stages: the asset’s details show the model', asset)
	if (asset) {
		await wait(800)
		await played('assetStage', 'stages: a clip plays on the asset’s details')
		await shot('stage-asset')
	}
	const panel = page.locator('[data-assets-panel]')
	const setupButton = panel.getByRole('button', { name: 'Set up as a unit…' })
	if (await setupButton.count()) {
		await setupButton.first().click()
		await page.locator('[data-model-setup]').waitFor({ timeout: 20_000 }).catch(() => {})
		await wait(4000)
		const shown = await page.evaluate(() => {
			const canvas = document.querySelector('[data-model-setup] canvas')
			return !!canvas && canvas.width > 10
		})
		check('stages: Set up as a unit draws the model', shown)
		await shot('stage-setup')
		await page.keyboard.press('Escape')
		await wait(800)
	} else check('stages: Set up as a unit draws the model', false, 'no button')

	// Split into models: the dialog's stage
	await page.evaluate((file) => window.__v12.editor.openAssets(`models/${file}`), STILL)
	await wait(1500)
	const splitButton = panel.getByRole('button', { name: /Split/ })
	if (await splitButton.count()) {
		await splitButton.first().click()
		const split = await until('splitStage')
		check('stages: Split shows the model', split)
		await wait(800)
		await shot('stage-split')
		await page.keyboard.press('Escape')
		await wait(800)
	} else check('stages: Split shows the model', false, 'no button')

	// the model's view in the Inspector
	await page.evaluate((src) => window.__v12.editor.inspectModel({ model: { src, scale: 1 }, title: 'mage', as: 'unit' }), FIGURE)
	const view = await until('modelStage')
	check('stages: the model’s view in the Inspector', view)
	if (view) {
		await played('modelStage', 'stages: a clip plays in the model’s view')
		await shot('stage-model-view')
	}
	await page.evaluate(() => window.__v12.editor.inspectModel(undefined))

	// the Unit HUD, the Words and the Effects panels: a unit type of the game over their stages
	for (const [id, name, step] of [
		['unitHud', 'hudStage', 'the Unit HUD panel'],
		['floats', 'floatsStage', 'the Words panel'],
		['fx', 'fxStage', 'the Effects panel']
	]) {
		await page.evaluate((id) => window.__v12.editor.dock.open(id), id)
		const made = await page.waitForFunction((name) => !!window.__v12?.[name], name, { timeout: 30_000 }).then(() => true, () => false)
		await wait(2500)
		if (id === 'floats') await page.evaluate(() => window.__v12.floatsPreview?.fire?.('damage'))
		if (id === 'fx')
			await page.evaluate(() => {
				const editor = window.__v12.editor
				const name = Object.keys(editor.view.fx?.defs ?? {})[0]
				if (name) editor.panels.api('fx').reveal(name)
			})
		await wait(1200)
		const facts = await page.evaluate((name) => {
			const stage = window.__v12[name]
			return stage && { shown: !!stage.shown, effects: name === 'fxStage' ? stage.effects().list().length : undefined }
		}, name)
		check(`stages: ${step}`, made && !!facts, facts ? JSON.stringify(facts) : 'no stage')
		await shot(`stage-${id}`)
		await page.evaluate((id) => window.__v12.editor.dock.close?.(id), id)
	}
	if (lite) {
		const missing = await page.evaluate(() => window.__v12.editor.stage.missing.filter((each) => /stage|model|look|effect|bone|lamp|part/i.test(each)))
		console.log(`  on the model stages, not on the lite path yet:\n${missing.map((each) => `    - ${each}`).join('\n')}`)
	}
}
