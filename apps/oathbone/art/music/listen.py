"""
A page to hear the music by: chapter by chapter, what each piece is for, and marks to keep it or to ask for another.

  <python> listen.py

writes `listen.html` beside this (not in the repository). It is served by the game's own server:
http://localhost:3527/art/music/listen.html
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True

from build import BUILT, LISTEN
from candidates import FIRST, MOMENTS
from pieces import CALLS, CHAPTERS, PIECES

PAGE = '''<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>Oathbone: the music</title>
<style>
	:root { color-scheme: dark }
	body { margin: 0 auto; max-width: 980px; padding: 24px 24px 120px; background: #16171a; color: #d9d6cf; font: 15px/1.45 system-ui, sans-serif }
	h1 { font-size: 24px; margin: 0 0 6px }
	h2 { font-size: 18px; margin: 40px 0 8px; padding-bottom: 6px; border-bottom: 1px solid #3a3c42 }
	h3 { font-size: 15px; margin: 20px 8px 2px }
	p { max-width: 70ch; color: #aaa69c }
	.row { display: grid; grid-template-columns: minmax(240px, 1fr) 320px 170px; gap: 16px; align-items: center; padding: 9px 8px; border-radius: 6px }
	.row:hover { background: #1f2125 }
	.name { font-weight: 600 }
	.about { display: block; color: #a19d93; font-size: 13.5px; font-weight: 400 }
	.marks { display: flex; gap: 6px }
	audio { width: 100%; height: 36px }
	button { font: inherit; font-size: 13px; padding: 5px 10px; border: 1px solid #44474e; border-radius: 5px; background: #26282d; color: inherit; cursor: pointer }
	button:hover { background: #33363d }
	button:focus-visible { outline: 2px solid #d8a657 }
	button[aria-pressed=true] { background: #d8a657; border-color: #d8a657; color: #16171a }
	.bar { position: fixed; inset: auto 0 0; background: #1f2125; border-top: 1px solid #3a3c42; padding: 12px 24px; display: flex; gap: 12px; align-items: center; justify-content: center }
	@media (max-width: 860px) { .row { grid-template-columns: 1fr } }
</style>
<h1>The music</h1>
<p>Made of recorded notes, voices, drums and iron. Under "To choose" there are three ways for each of five moments: mark the one you want.
The way that is in the game now is named. Below, chapter by chapter, what each piece is for: mark it to keep it, or to get another. The marks
stay in this browser; "Copy the marks" gives them as text to send back.</p>
<main></main>
<div class="bar"><span id="count"></span><button id="copy">Copy the marks</button><span id="said" role="status"></span></div>
<script>
const DATA = __DATA__
const marks = JSON.parse(localStorage.getItem('music-marks') ?? '{}')
const make = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text ?? '', className: cls ?? '' })
const main = document.querySelector('main')
const names = []
const shows = []
const refresh = () => {
	for (const show of shows) show()
	document.querySelector('#count').textContent = `${names.filter(name => marks[name]).length} of ${names.length} marked`
}
// (only one plays at a time)
document.addEventListener('play', event => {
	for (const one of document.querySelectorAll('audio')) if (one !== event.target) one.pause()
}, true)
function choice(name, value, label) {
	const one = make('button', label)
	one.onclick = () => {
		if (marks[name] === value) delete marks[name]
		else marks[name] = value
		localStorage.setItem('music-marks', JSON.stringify(marks))
		refresh()
	}
	shows.push(() => one.setAttribute('aria-pressed', String(marks[name] === value)))
	return one
}
function row(title, about, path, seconds, ...buttons) {
	const line = make('div', '', 'row')
	const name = make('div', title, 'name')
	name.append(make('span', about, 'about'))
	const audio = make('audio')
	Object.assign(audio, { controls: true, preload: 'none', src: path })
	audio.setAttribute('aria-label', title)
	const box = make('div', '', 'marks')
	box.append(...buttons)
	line.append(name, audio, box)
	return line
}
main.append(make('h2', 'To choose: three ways for each'))
for (const moment of DATA.moments) {
	names.push(moment.name)
	main.append(make('h3', moment.title))
	for (const way of moment.ways)
		main.append(row(`${way.letter.toUpperCase()}${way.taken ? ' (in the game now)' : ''}`, way.about, way.path, way.seconds, choice(moment.name, way.letter, `Take ${way.letter.toUpperCase()}`)))
	const none = make('div', '', 'row')
	none.append(make('div'), make('div'), choice(moment.name, 'none', 'None of them'))
	main.append(none)
}
for (const chapter of DATA.chapters) {
	main.append(make('h2', chapter.title))
	if (chapter.about) main.append(make('p', chapter.about))
	for (const piece of chapter.pieces) {
		names.push(piece.name)
		main.append(row(piece.name, piece.about, piece.path, piece.seconds, choice(piece.name, 'keep', 'Keep'), choice(piece.name, 'other', 'Another')))
	}
}
refresh()
document.querySelector('#copy').onclick = async () => {
	const text = names.filter(name => marks[name]).map(name => `${name}: ${marks[name]}`).join('\\n') || 'nothing marked'
	const said = document.querySelector('#said')
	try {
		await navigator.clipboard.writeText(text)
		said.textContent = 'Copied'
	} catch {
		prompt('The marks, to copy:', text)
	}
}
</script>
</html>
'''


def main():
	with open(BUILT) as file:
		built = json.load(file)
	moments = []
	for moment, ways in FIRST.items():
		title, taken = MOMENTS[moment]
		found = []
		for letter, _ in ways:
			one = built.get('candidates', {}).get(f'{moment}-{letter}')
			if one and os.path.exists(os.path.join(LISTEN, f'{moment}-{letter}.mp3')):
				path = f"listen/{moment}-{letter}.mp3?{one['bytes']}"
				found.append({'letter': letter, 'about': one['about'], 'path': path, 'seconds': one['seconds'], 'taken': letter == taken})
		moments.append({'name': f'choose {moment}', 'title': title, 'ways': found})
	chapters = []
	for key, (title, about) in CHAPTERS.items():
		mine = []
		for name, piece in PIECES.items():
			one = built.get('pieces', {}).get(name)
			if piece['chapter'] == key and one:
				mine.append({'name': name, 'about': piece['for'], 'path': f"/sounds/{'' if name in CALLS else 'music/'}{name}.mp3?{one['bytes']}", 'seconds': one['seconds']})
		chapters.append({'title': title, 'about': about, 'pieces': mine})
	with open(os.path.join(HERE, 'listen.html'), 'w') as file:
		file.write(PAGE.replace('__DATA__', json.dumps({'moments': moments, 'chapters': chapters}, ensure_ascii=False)))
	print(sum(len(one['ways']) for one in moments), 'ways to choose from,', sum(len(one['pieces']) for one in chapters), 'pieces on the page')


if __name__ == '__main__':
	main()
