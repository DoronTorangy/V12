---
'@v12-engine/client': patch
---

The client reads which models have lighter levels before it makes the scenery: it no longer asks for levels that are not there (404s at the start of a game)
