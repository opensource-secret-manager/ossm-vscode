# Changelog

## 0.3.0

- See what's protected: registered secrets get a dotted red underline and masked `[[MASKED-…]]` tokens a green highlight, each with a hover hint. The status bar shows `OSSM <count>` for projects that use OSSM; click it to list secrets. Turn off with `ossm.showIndicators`.
- The bundled CLI reports positions only (`ossm scan`), so secret values are never sent to the extension.
- **OSSM: Register .env Values** — right-click a `.env` file and pick the keys to register. Numbers, `true`/`false` and values under 6 characters start unchecked, since registering them would replace every occurrence in the project. Only key names are shown or logged.
- Bundle OSSM core 0.3.0.

## 0.2.2

- Fix "OSSM binary is missing": the 0.2.1 package was published without the bundled OSSM CLI. This release includes OSSM core 0.2.1.

## 0.2.1

- Right-click selected text to register, mask or unmask secrets.
- Apply selection changes in the editor with Undo support, without saving files automatically.
- Copy for AI keeps only selected ranges and hides all unselected content in the clipboard copy.
- Initialize the secret store automatically when registering a secret.
- Bundle OSSM core 0.2.1 and a new logo; clarify sharing controls in the Marketplace description.

## 0.1.0

- Bundle OSSM core 0.2.0 per platform.
- Register secrets via stdin and selected editor text.
- Initialize, list, preview, mask and restore files or folders.
- Require trusted workspaces and prevent overwriting unsaved editor changes.
