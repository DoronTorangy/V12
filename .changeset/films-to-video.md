---
'@v12-engine/client': minor
'@v12-engine/editor': minor
'@v12-engine/create': minor
---

A cinematic made into a video: `client.cinematics.record('intro', { width, height, fps, quality })` gives an MP4 (H.264 and AAC) of it, drawn frame by frame with the page's time held still in between, so it never stutters, with everything heard and the lines and title cards over the picture; `recordTo` hands a long one over in pieces as it is made. From the command line, `v12 film <page> [cinematic] --out film.mp4 --size 1920x1080 --fps 60` opens the game in Chrome and writes the file, also of a page that plays its film by itself. The editor's Cinematic panel has a button for it. A script that gets ready before it begins says so with `cut.begins()`, and the video starts there.
