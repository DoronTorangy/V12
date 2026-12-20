import { isObject } from '@v12-engine/engine'

/*
 * Plain data written as TypeScript, for what the editor's Copy as code puts on the clipboard (`fxCode`, `cinematicCode`)
 */

/** What a string cannot hold as it is between quotes */
const ESCAPES: Record<string, string> = { '\\': '\\\\', "'": "\\'", '\n': '\\n', '\r': '\\r', '\u2028': '\\u2028', '\u2029': '\\u2029' }

/** A string written as code: in single quotes, on one line */
const quoted = (text: string) => `'${text.replace(/[\\'\n\r\u2028\u2029]/g, (char) => ESCAPES[char])}'`

/**
 * A key of an object written in code: as it is where it may be, quoted where not
 *
 * @internal
 */
export const codeKey = (name: string) => (/^[A-Za-z_$][\w$]*$/.test(name) ? name : quoted(name))

/**
 * A value written as TypeScript: objects with keys unquoted where they may be, a tab in at each level
 *
 * @internal
 */
export function codeValue(value: unknown, indent: string): string {
	if (Array.isArray(value)) {
		const flat = value.every((each) => typeof each !== 'object' || each === null)
		if (flat) return `[${value.map((each) => codeValue(each, indent)).join(', ')}]`
		return `[\n${value.map((each) => `${indent}\t${codeValue(each, `${indent}\t`)}`).join(',\n')}\n${indent}]`
	}
	if (isObject(value)) {
		const entries = Object.entries(value).filter(([, each]) => each !== undefined)
		if (!entries.length) return '{}'
		return `{\n${entries.map(([name, each]) => `${indent}\t${codeKey(name)}: ${codeValue(each, `${indent}\t`)}`).join(',\n')}\n${indent}}`
	}
	return typeof value === 'string' ? quoted(value) : JSON.stringify(value)
}
