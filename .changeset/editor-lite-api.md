---
'@v12-engine/editor': minor
---

The editor's `/lite` and `/scene` entries have API reports, every name with a release tag and a doc comment (`createEditorStage`, `EditorLiteStage`, `EditorStageOptions`, `EditorLiteSource`), and `@v12-engine/render` is a dependency: its lite entry imports it. Deprecated, kept until the major version that takes Babylon out: `EditorClient`, `EditorOptions`, `IdleHost`, `ModelStage` and `CameraPathMeshes`, for the editor on the renderer of our own (`EditorSetup.liteEditor`, `EditorLiteStage`)
