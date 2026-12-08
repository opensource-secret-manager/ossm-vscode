# OSSM — Share the context. Keep secrets out.

Mask sensitive values before sharing code with AI. Restore them when you're done—all from the VS Code right-click menu.

**Select → Right-click → Mask → Share.**

## Your secrets, one click away

| Command | What it does |
| --- | --- |
| **Add Selection as Secret** | Register a selected API key, password, or private value. Setup happens automatically. |
| **Mask Selection** | Replace registered secrets in your selection with `[[MASKED-UUID]]` tokens. |
| **Unmask Selection** | Restore selected tokens to their original values. |
| **Copy for AI — Only Selection** | Copy only the ranges you choose. Everything outside them becomes a hidden-content marker. |

Find these commands under **OSSM** in the editor's right-click menu.

Selection edits stay in your editor until you save. Use **Ctrl+Z / Cmd+Z** to undo.

## Share exactly the context you choose

1. Select a sensitive value → **Add Selection as Secret**.
2. Select the code you want to share → **Mask Selection**.
3. Choose the relevant function or passage → **Copy for AI — Only Selection**.
4. Paste into your AI chat.

The copy includes your chosen text and hides everything outside it:

```text
[OSSM: unselected content hidden]
Your selected code, with registered secrets masked.
[OSSM: unselected content hidden]
```

Multiple selections work too. Copying leaves the original document unchanged.

**Mask first:** Copy for AI does not automatically mask secrets inside your selection. It controls the text you copy, not an AI tool's access to your files.

## Work across files and folders

Right-click a file or folder in Explorer to **Preview Masking**, **Mask File or Folder**, or **Restore File or Folder**. Save pending edits before running these commands.

## Register a whole .env at once

Right-click a `.env` file → **Register .env Values**, then check the keys to register. Numbers, `true`/`false` and values under 6 characters start unchecked—registering `PORT=3000` would replace every `3000` in the project. Only key names are shown.

## See what's protected

- Registered secrets: dotted red underline.
- Masked tokens: green highlight.
- Status bar: `OSSM 3` = three secrets registered for this project. Click to list them.

Hover either for a hint. Positions come from the bundled CLI; values never reach the extension. Turn off with the `ossm.showIndicators` setting.

## Local by design

- CLI included—no separate installation.
- Secrets stored locally, outside your project, in plaintext. Keep the store out of Git.
- Register single-line values; mask or copy entire blocks of text.
- Only registered values are masked. OSSM does not automatically detect secrets.

**Platforms:** Windows x64 · macOS Apple Silicon / Intel · Linux x64 (glibc 2.35+). For Remote SSH or WSL, use the package matching the remote environment.

[Source & issues](https://github.com/opensource-secret-manager/ossm-vscode) · [CLI](https://github.com/opensource-secret-manager/ossm-core) · [Apache-2.0 License](LICENSE)