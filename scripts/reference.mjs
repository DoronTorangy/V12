/**
 * The API reference, from the doc model `npm run api -- --reference` makes (`temp/api-model/*.api.json`): a page a name
 * of each entry, its members as sections of that page (X8a). API Documenter wrote a page a member too, 15,092 pages
 * for a 16-minute, 8 GB docs build; a page a name is about a fifth of it.
 *
 *     docs/api/index.md                   the core: every entry's `@public` names with their summaries, then the entries
 *     docs/api/<entry>/index.md           an entry's names: its core first, then the rest (Advanced) by kind
 *
 * The core tier (AP3) is what is `@public`: the names a game meets first (`scripts/api.mjs` says how they were
 * chosen); what is `@beta` is Advanced, and badged so on its page.
 *     docs/api/<entry>/<name>.md          a name: its signature, its doc, then a section a member (`#member`)
 *     docs/api/sidebar.json               the entries, for the site's sidebar (`docs/.vitepress/config.ts`)
 *
 * An anchor is the member's name, as it is written (`#spawn`, `#constructor`); a second signature of the same name is
 * `#spawn-2`. A page's name is the name, but where two names of an entry differ only by case (`economy`, `Economy`),
 * the second is `<name>-<kind>` (`Economy-class`): a page of a disk that does not tell case apart is one page. So is a
 * name `index`, which is the entry's page
 *
 *     node scripts/reference.mjs [models] [out]
 */
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ApiItemKind, ApiModel, ReleaseTag } from '@microsoft/api-extractor-model'

const root = fileURLToPath(new URL('..', import.meta.url))

/** The kinds an entry's page lists, in this order, with their headings */
const KINDS = [
	[ApiItemKind.Class, 'Classes'],
	[ApiItemKind.Interface, 'Interfaces'],
	[ApiItemKind.Function, 'Functions'],
	[ApiItemKind.Variable, 'Values'],
	[ApiItemKind.TypeAlias, 'Types'],
	[ApiItemKind.Enum, 'Enums'],
	[ApiItemKind.Namespace, 'Namespaces']
]

/** An entry as the site names it: `engine`, `engine-ai`, `client-hud` (the doc model's package is `@v12-engine/engine-ai`) */
const entryOf = (pkg) => pkg.name.replace(/^@v12-engine\//, '')

/** What a name is promised, as its doc comment says */
const tagOf = (item) =>
	item.releaseTag === ReleaseTag.Public
		? 'public'
		: item.releaseTag === ReleaseTag.Beta
			? 'beta'
			: item.releaseTag === ReleaseTag.Alpha
				? 'alpha'
				: ''

/** Whether a name, or a member, is in the reference: not what is `@internal`, which the published types leave out (FE1) */
const shown = (item) => item.releaseTag !== ReleaseTag.Internal

/**
 * Text for VitePress (so Vue) outside code: a `<` that is a type's (`Record<string, T>`) is text, not a tag, and `{{`
 * is not Vue's
 */
const safe = (text) => text.replace(/</g, '&lt;').replace(/\{\{/g, '&#123;&#123;')

/** Writes the reference of the doc models in `models` into `out`, and gives what it wrote, for the build to say */
export function writeReference(models = join(root, 'temp/api-model'), out = join(root, 'docs/api')) {
	const model = new ApiModel()
	for (const file of readdirSync(models)
		.filter((name) => name.endsWith('.api.json'))
		.sort())
		model.loadPackage(join(models, file))
	rmSync(out, { recursive: true, force: true })
	mkdirSync(out, { recursive: true })

	// where each name's page is, first: a link in any page goes to it
	const pages = new Map()
	for (const pkg of model.packages) {
		const entry = entryOf(pkg)
		// an entry's own page is its index
		const taken = new Set(['index'])
		for (const item of pkg.entryPoints[0].members.filter(shown)) {
			let file = item.displayName
			if (taken.has(file.toLowerCase())) file = `${file}-${item.kind.toLowerCase()}`
			taken.add(file.toLowerCase())
			pages.set(item, `/api/${entry}/${file}`)
		}
	}

	/** Where a link of a doc comment goes: a name's page, a member's section of it; none where nothing is found */
	function linkOf(item) {
		for (let at = item; at; at = at.parent) {
			const page = pages.get(at)
			if (page) return at === item ? page : `${page}#${anchorOf(item)}`
		}
		return undefined
	}

	/** The section of a member on its owner's page: its name, and which of its signatures */
	function anchorOf(member) {
		const same = member.parent.members.filter((each) => each.displayName === member.displayName)
		const index = same.indexOf(member)
		const name = member.kind === ApiItemKind.Constructor ? 'constructor' : member.displayName
		return (index > 0 ? `${name}-${index + 1}` : name).replace(/[^\w$-]/g, '_')
	}

	/** A doc comment's nodes as Markdown */
	function render(node, context) {
		if (!node) return ''
		switch (node.kind) {
			case 'PlainText':
				return safe(node.text)
			case 'EscapedText':
				return safe(node.decodedText)
			case 'SoftBreak':
				return ' '
			case 'CodeSpan':
				return `\`${node.code}\``
			case 'FencedCode':
				return `\n\n\`\`\`${node.language || 'ts'}\n${node.code.replace(/\n$/, '')}\n\`\`\`\n\n`
			case 'Paragraph':
				return `${node.nodes
					.map((each) => render(each, context))
					.join('')
					.trim()}\n\n`
			case 'LinkTag': {
				if (node.urlDestination) return `[${safe(node.linkText || node.urlDestination)}](${node.urlDestination})`
				const found = node.codeDestination && model.resolveDeclarationReference(node.codeDestination, context).resolvedApiItem
				const text = node.linkText || node.codeDestination?.emitAsTsdoc().replace(/^[^#]*#/, '') || ''
				const link = found && linkOf(found)
				return link ? `[\`${text}\`](${link})` : `\`${text}\``
			}
			case 'HtmlStartTag':
			case 'HtmlEndTag':
				return ''
			default:
				return node.getChildNodes
					? node
							.getChildNodes()
							.map((each) => render(each, context))
							.join('')
					: ''
		}
	}

	/** An item's doc: its summary, its remarks, its parameters and what it gives, its examples, what replaced it */
	function docOf(item, level) {
		const comment = item.tsdocComment
		if (!comment) return ''
		const parts = []
		if (comment.deprecatedBlock) parts.push(`::: warning Deprecated\n${render(comment.deprecatedBlock.content, item).trim()}\n:::`)
		parts.push(render(comment.summarySection, item).trim())
		if (comment.remarksBlock) parts.push(render(comment.remarksBlock.content, item).trim())
		const params = comment.params.blocks.map((block) => `- \`${block.parameterName}\`: ${render(block.content, item).trim()}`)
		if (params.length) parts.push(`${'#'.repeat(level)} Parameters\n\n${params.join('\n')}`)
		if (comment.returnsBlock) parts.push(`${'#'.repeat(level)} Returns\n\n${render(comment.returnsBlock.content, item).trim()}`)
		for (const block of comment.customBlocks)
			if (block.blockTag.tagName === '@example') parts.push(`${'#'.repeat(level)} Example\n\n${render(block.content, item).trim()}`)
		return parts.filter(Boolean).join('\n\n')
	}

	/** An item's own declaration, as code */
	const signatureOf = (item) => (item.excerpt?.text.trim() ? `\`\`\`ts\n${item.excerpt.text.trim()}\n\`\`\`` : '')

	/** The first sentence or so of an item's summary, on one line, for a list */
	const summaryOf = (item) =>
		item.tsdocComment ? render(item.tsdocComment.summarySection, item).replace(/\s+/g, ' ').replace(/\|/g, '\\|').trim() : ''

	const badge = (item) => (tagOf(item) && tagOf(item) !== 'public' ? ` <Badge type="warning" text="${tagOf(item)}" />` : '')

	/** A name's page: its declaration and doc, then each member a section with its own anchor */
	function pageOf(item, entry) {
		const lines = [`# ${item.displayName}${badge(item)}`, '', `${item.kind} of [\`@v12-engine/${entry.replace('-', '/')}\`](/api/${entry}/)`, '']
		lines.push(signatureOf(item), '', docOf(item, 2), '')
		const members = item.members?.filter((member) => member.kind !== ApiItemKind.EntryPoint && shown(member)) ?? []
		if (members.length) {
			lines.push('## Members', '')
			for (const member of members) {
				const name = member.kind === ApiItemKind.Constructor ? 'constructor' : member.displayName
				const own = tagOf(member) === tagOf(item) ? '' : badge(member)
				// the anchor its own element: the site's headings take no attributes (`markdown.attrs` is off for the types' braces)
				lines.push(`<a id="${anchorOf(member)}"></a>`, '', `### ${safe(name)}${own}`, '', signatureOf(member), '', docOf(member, 4), '')
			}
		}
		return `${lines
			.join('\n')
			.replace(/\n{3,}/g, '\n\n')
			.trim()}\n`
	}

	const written = { pages: 0, entries: [], widest: [], core: [] }
	const sidebar = []
	for (const pkg of [...model.packages].sort((a, b) => entryOf(a).localeCompare(entryOf(b)))) {
		const entry = entryOf(pkg)
		const items = pkg.entryPoints[0].members.filter(shown)
		mkdirSync(join(out, entry), { recursive: true })
		const index = [`# @v12-engine/${entry.replace('-', '/')}`, '', docOf(pkg, 2), '']
		const byName = (a, b) => a.displayName.localeCompare(b.displayName)
		const core = items.filter((item) => tagOf(item) === 'public').sort(byName)
		const kindOf = (item) => ({ Variable: 'value', TypeAlias: 'type' })[item.kind] ?? item.kind.toLowerCase()
		if (core.length) {
			index.push('## Core', '', 'What a game meets first.', '', '| Name | Kind | What |', '| --- | --- | --- |')
			for (const item of core) index.push(`| [${item.displayName}](${pages.get(item)}) | ${kindOf(item)} | ${summaryOf(item)} |`)
			index.push('')
			written.core.push([entry, core])
		}
		const advanced = items.filter((item) => tagOf(item) !== 'public')
		if (advanced.length && core.length) index.push('## Advanced', '')
		const level = core.length ? '###' : '##'
		for (const [kind, heading] of KINDS) {
			const ofKind = advanced.filter((item) => item.kind === kind).sort(byName)
			if (!ofKind.length) continue
			index.push(`${level} ${heading}`, '', '| Name | What |', '| --- | --- |')
			for (const item of ofKind) index.push(`| [${item.displayName}](${pages.get(item)})${badge(item)} | ${summaryOf(item)} |`)
			index.push('')
		}
		writeFileSync(
			join(out, entry, 'index.md'),
			`${index
				.join('\n')
				.replace(/\n{3,}/g, '\n\n')
				.trim()}\n`
		)
		for (const item of items) {
			writeFileSync(join(root, 'docs', `${pages.get(item)}.md`), pageOf(item, entry))
			written.pages++
			const members = item.members?.length ?? 0
			if (members) written.widest.push([`${entry}/${item.displayName}`, members])
		}
		written.entries.push([entry, items.length])
		sidebar.push({ text: `@v12-engine/${entry.replace('-', '/')}`, link: `/api/${entry}/` })
	}
	const list = written.entries.map(([entry, count]) => `| [\`@v12-engine/${entry.replace('-', '/')}\`](/api/${entry}/) | ${count} |`)
	const core = written.core.flatMap(([entry, names]) => [
		`### \`@v12-engine/${entry.replace('-', '/')}\``,
		'',
		'| Name | What |',
		'| --- | --- |',
		...names.map((item) => `| [${item.displayName}](${pages.get(item)}) | ${summaryOf(item)} |`),
		''
	])
	writeFileSync(
		join(out, 'index.md'),
		`# API reference\n\nA page a name, made from the doc comments ([Entry points](/api-entries) says what each entry is for).\n\n## Core\n\nThe ${written.core.reduce((sum, [, names]) => sum + names.length, 0)} names a game meets first: its rules, its world, its view, its app and its editor. They are \`@public\`: kept, and a change to one goes in a changeset.\n\n${core.join('\n')}\n## Advanced\n\nEverything else, by entry: \`@beta\`, which may still change.\n\n| Entry | Names |\n| --- | --- |\n${list.join('\n')}\n`
	)
	writeFileSync(join(out, 'sidebar.json'), `${JSON.stringify(sidebar, null, '\t')}\n`)
	written.widest.sort((a, b) => b[1] - a[1])
	written.widest = written.widest.slice(0, 8)
	written.core = written.core.reduce((sum, [, names]) => sum + names.length, 0)
	return written
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
	const [models, out] = process.argv.slice(2)
	const written = writeReference(models, out)
	console.log(`The reference: ${written.pages} pages of ${written.entries.length} entries, in docs/api/`)
	console.log(`The widest (members on one page): ${written.widest.map(([name, count]) => `${name} ${count}`).join(', ')}`)
}
