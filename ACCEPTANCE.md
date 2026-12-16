## 复习页编辑与删除

在临时牌组中，分别从题面和答案面编辑当前笔记并保存，确认卡片内容更新且仍停在原来的一面。打开删除确认并取消，确认仍可评分。用两张卡的笔记验证只删除当前卡片，删除最后一张时确认弹窗提示会一并删除笔记。

## 2.4.0 右侧边栏验收

1. 打开一个已有对话，点击左侧 **Anki-AI**。工作区应作为右侧边栏标签页打开，主界面仍显示当前对话。
2. 切换到其他主面板或关闭右侧边栏后，再次点击 **Anki-AI**；应聚焦或重新打开同一个 Anki 标签页，不产生重复标签。
3. 在没有当前对话的主界面再次点击 **Anki-AI**；应在主界面打开工作区，作为回退。
4. 在右侧边栏中检查概览、牌组、浏览、制卡、复习、导入导出和同步入口，并调整侧栏宽度确认滚动和控件可达。

## 2.3.0 工作区验收

从概览进入复习，再切换牌组、浏览或制卡。检查学习日统计、评分与撤销后的进度，以及热力图下方的 AnkiWeb 同步入口。

# Installation and live acceptance checklist

Automated checks use isolated temporary collections and localhost test services. They do not establish that a particular live installation, AnkiWeb account or cloud connection works. See [verification](<VERIFICATION.md>) for the tested scope. Do not publish collection contents, credentials or account-bearing screenshots when reporting a problem.

## Installation and upgrade

1. Wait for any sync to finish. In your authenticated DSH plugin manager, disable Anki and wait for its Python worker to exit; closing only its tab is insufficient on Windows.
2. Install the release archive through the manager, re-enable Anki, and follow its actual refresh/restart instructions. Do not manually replace profile/package-manager files or delete a collection to fix an installation error. Version 2.0.0 bundles CPython, the headless Anki core and its Python dependencies, so no separate Anki/Python installation is needed: leave `pythonPath` and `ankiPackages` empty. A `runtime-missing` or `core-missing` error in this version means the archive is incomplete — reinstall the full `.tgz` rather than installing Anki separately.
3. Open Anki-AI with a current conversation and verify that the workspace opens in the right Sidebar; open it without a selected conversation and verify that it falls back to the main panel. It must use its own independent workspace collection, not an Anki desktop profile. The workspace should offer browsing, adding notes, review and synchronization.
4. Browse a long result list with multiline Chinese/English text and long names. Check that rows do not overlap and that the last result remains reachable, including in a narrow sidebar or enlarged view. The Anki page must stay within its hosting panel (right Sidebar or main fallback): scroll the results to the last row without scrolling the whole page; pagination should stay visible. Independently scroll the editor to Save, expand the deck panel's create/manage controls, and scroll Add/Review/Import-export/Sync content to their bottom controls. Resize the DSH window and repeat. Check that the redesign shows only real values: counts from your collection, the actual deck in the editor context strip, and no placeholder timestamps or invented connectivity claims. DSH's own left navigation belongs to the host and is not part of this plugin.

## AnkiWeb authentication and synchronization

1. Open the AnkiWeb sync panel beneath the Overview heatmap and verify the login form and auto-sync checkbox.
2. Enter credentials privately on that page, never in chat. Check for login/progress or a safe failure message.
3. If full synchronization is requested, verify the account and choose the intended permitted direction. For an empty local collection that should receive an existing cloud collection, choose **download from AnkiWeb**. Upload replaces the cloud collection; do not choose it unless that replacement is intended. The overwrite-warning checkbox is mandatory.
4. Wait for both collection and media completion. Check decks and a representative media card. With auto-sync enabled, edit a test note in Browse across a sync interval and verify that it can still be saved. Return to the focused Overview and verify that the pending changes sync.
5. Logout and confirm that the page returns to signed-out state. Do not include credentials or authentication state in screenshots.

## Version 1.2.0: default type and deck deletion

1. Open Anki → 添加笔记 and check that the initial type is **问答题（输入答案）**, its English equivalent, or a renamed typed-answer model. A manual selection should survive Refresh. If that type is absent, the plugin uses an existing fallback; it does not silently create a model.
2. Select a deck. **删除牌组…** is below Rename. Inspect its preview: selected/descendant decks, cards and orphaned notes to delete, and filtered cards merely returned to their original decks. **Cancel** must change nothing. Default ID-1, including a parent containing it, is protected.
3. Delete only when intended: export a backup first if needed, then type the exact full original deck name and confirm. This cannot be undone using review Undo and may synchronize to AnkiWeb. For an optional demonstration, use a new empty throwaway deck rather than an existing study deck.

Follow [README](<README.md>) for backup/upgrade precautions and supported limitations. Failed or cancelled synchronization may partially change local or cloud state; a local backup cannot restore overwritten cloud data.

## Rich text fields (2.1.0)

In Add, select text, press Ctrl+B and paste a screenshot at the caret. Save and reopen the note in Browse. Confirm that bold text and the inline image survive, then use the HTML source button to check the image filename. Save an edit and verify the result during review.

## macOS install

Import the test tarball into the DSH plugin manager on an Intel or Apple Silicon Mac and keep both runtime overrides empty. Add a note, paste an image, save and review the card. Restart DSH to check the note and media again. If testing sync, sign in through the owner UI, restart DSH to confirm the workspace account persists, and sign out.
