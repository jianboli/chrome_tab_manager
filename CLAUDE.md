# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

A Chrome Extension (Manifest V3) for tab management. No build system — plain HTML/CSS/JS loaded directly by Chrome. The entire UI lives in three files: `popup.html`, `popup.css`, `popup.js`.

## Development Workflow

There is no build step. To test changes:
1. Open `chrome://extensions/` in Chrome
2. Enable "Developer mode"
3. Click "Load unpacked" and select this directory
4. After code changes, click the refresh icon on the extension card in `chrome://extensions/`

## Chrome APIs Used

- `chrome.tabs` — query, move, update tabs
- `chrome.tabGroups` — read group metadata (title, color)
- `chrome.windows` — get all windows, focus a window
- `chrome.storage.local` — persist window names across sessions (key: `windowNames`, value: `{ [windowId]: string }`)

## Architecture

Everything runs in the popup context (`popup.js`). There is no background service worker.

**Data flow on load:**
1. `DOMContentLoaded` triggers `popup()`
2. `popup()` reads saved window names from `chrome.storage.local`, then calls `chrome.windows.getAll` to build the UI
3. For each window, `chrome.tabs.query` fetches tabs; tabs are bucketed into `tabGroups` (by `tab.groupId`) and `tabCounter` (by `tab.title`, for duplicate detection)
4. `displayGroup()` renders individual tab `<li>` elements with duplicate-count CSS classes (`tab-item-dup1` through `tab-item-dup4`)
5. `update_group_info()` fetches real group title/color via `chrome.tabGroups.get` and applies inline styles

**Key behaviors:**
- Duplicate detection is title-based, scoped per window
- Tab group `groupId = -1` means ungrouped (shown as "Ungrouped")
- Window IDs are used as HTML element IDs; group elements use `"${windowId},${groupId}"` as their ID
- The current window and its active tab's group are auto-expanded on load
- Sort (`sortTabByNameWithinGroup`) operates on the current window only, sorting within each pinned/groupId chunk to preserve group boundaries

**Window naming:** Stored in `chrome.storage.local` under `windowNames[windowId]`. Saving an empty name deletes the entry and reverts to "Window {id}".
