/**
 * Takes a file into a group of the package, checked and credited, and writes the manifest, the index and the credits
 * again (see `adding.mjs`, and README.md for the conventions):
 *
 *   npm run add -w @v12-engine/assets -- <group> <file> [options]
 *
 *   --as <path>            its path in its kind's folder (units/orc.glb); <group>/<its name> when not said
 *   --kind <kind>          model, sound, music, texture, icon, image: by its extension when not said
 *   --author <who>         who made it, for a file no credit of the group is about yet
 *   --licence <licence>    CC0-1.0, CC-BY-4.0, CC-BY-3.0, OFL-1.1 or MIT
 *   --work <name>          what it is part of (a pack), --url <where from>, --note <words>
 *   --group-name <name>    makes the group, with --group-description <words>
 *   --no-optimize          a model as it is, with what it does not use
 *   --no-lod               no lighter levels made beside a model (none for gear, weapons, items and clips anyway)
 *   --lod                  levels made for a model of one of those groups too
 *   --replace              writes over the file there is at its path
 */
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { addFile } from './adding.mjs'

const { values, positionals } = parseArgs({
	allowPositionals: true,
	options: {
		as: { type: 'string' },
		kind: { type: 'string' },
		author: { type: 'string' },
		licence: { type: 'string' },
		license: { type: 'string' },
		work: { type: 'string' },
		url: { type: 'string' },
		note: { type: 'string' },
		'group-name': { type: 'string' },
		'group-description': { type: 'string' },
		'no-optimize': { type: 'boolean' },
		'no-lod': { type: 'boolean' },
		lod: { type: 'boolean' },
		replace: { type: 'boolean' }
	}
})
const [group, file] = positionals
if (!group || !file) {
	console.error('usage: npm run add -w @v12-engine/assets -- <group> <file> [--as path] [--author who --licence CC0-1.0] (see scripts/add.mjs)')
	process.exit(1)
}
try {
	const licence = values.licence ?? values.license
	// npm runs a workspace's script in its folder: a path is from where npm was run
	const added = await addFile(resolve(process.env.INIT_CWD ?? process.cwd(), file), group, {
		as: values.as,
		kind: values.kind,
		credit: values.author || licence ? { author: values.author, licence, work: values.work, url: values.url, note: values.note } : undefined,
		group: values['group-name'] ? { name: values['group-name'], description: values['group-description'] } : undefined,
		optimize: !values['no-optimize'],
		levels: values['no-lod'] ? false : values.lod ? true : undefined,
		replace: values.replace
	})
	const kb = (bytes) => `${Math.round(bytes / 1024)} KB`
	console.log(`${added.path}: ${added.kind}, ${kb(added.bytes)}${added.bytes !== added.before ? ` (${kb(added.before)} as it came)` : ''}`)
	if (added.entry?.size)
		console.log(`  ${added.entry.size.join(' × ')} of its units${added.entry.animations ? `, animations: ${added.entry.animations.join(', ')}` : ''}`)
	if (added.name) console.log(`  in code: import { ${added.name.split('.')[0]} } from '@v12-engine/assets', then ${added.name}`)
	for (const note of added.notes) console.log(`  note: ${note}`)
} catch (error) {
	console.error(error instanceof Error ? error.message : String(error))
	process.exit(1)
}
