// Precomputed contrast for the fixed set of Chrome tab-group color names.
// Avoids per-call DOM creation + forced synchronous layout in getContrastColor.
const CONTRAST_COLOR_MAP = {
    grey:   'white',
    blue:   'white',
    red:    'white',
    yellow: 'black',
    green:  'white',
    pink:   'black',
    purple: 'white',
    cyan:   'black',
    orange: 'black',
};

// Memoize any color name we haven't precomputed so we only pay the DOM cost once.
const contrastColorCache = {};
const CONFIG = {
    // GitHub orgs where only the repo name is shown (owner omitted) in tab group labels
    githubShortOwners: ['linkedin-multiproduct'],
};

function updateReadingListInfo() {
    chrome.readingList.query({}, function(entries) {
        const infoEl = document.getElementById('readingListInfo');
        const unread = entries.filter(e => !e.hasBeenRead).length;
        const total = entries.length;
        if (total > 0) {
            infoEl.innerHTML = '';

            const countSpan = document.createElement('span');
            countSpan.textContent = `📚 ${unread} unread · ${total} total saved`;
            infoEl.appendChild(countSpan);

            const copyBtn = document.createElement('button');
            copyBtn.className = 'copy-list-btn';
            copyBtn.textContent = 'Copy List';
            copyBtn.addEventListener('click', function() {
                const lines = entries.map(e => `- [${e.title}](${e.url})`).join('\n');
                const text = `# Reading List (${total} items)\n\n${lines}`;
                navigator.clipboard.writeText(text).then(function() {
                    copyBtn.textContent = 'Copied!';
                    setTimeout(() => copyBtn.textContent = 'Copy List', 1500);
                });
            });
            infoEl.appendChild(copyBtn);

            infoEl.classList.add('has-items');
        } else {
            infoEl.classList.remove('has-items');
        }
    });
}

function getContrastColor(colorName) {
    const precomputed = CONTRAST_COLOR_MAP[colorName];
    if (precomputed) return precomputed;
    if (contrastColorCache[colorName]) return contrastColorCache[colorName];

    // Fallback: resolve the color via the browser for names we don't know.
    var dummyElement = document.createElement('div');
    dummyElement.style.color = colorName;
    document.body.appendChild(dummyElement);

    var computedColor = window.getComputedStyle(dummyElement).color;
    document.body.removeChild(dummyElement);

    var match = computedColor.match(/\d+/g);
    var r = parseInt(match[0], 10);
    var g = parseInt(match[1], 10);
    var b = parseInt(match[2], 10);

    var luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    var result = luminance > 0.6 ? 'black' : 'white';

    contrastColorCache[colorName] = result;
    return result;
  }


function update_group_info(groupElement, groupId)
{
    const groupIDInt = parseInt(groupId);
    if (groupIDInt > 0){
        chrome.tabGroups.get(groupIDInt, function(grp) {
            const titleSpan = groupElement.querySelector('.group-title-text');
            if (titleSpan) titleSpan.textContent = grp.title;
            groupElement.style.backgroundColor = grp.color;
            groupElement.style.color = getContrastColor(grp.color);
        });
    }
}


function displayGroup(tabGroups, groupId, tabCounter){
    const groupElement = document.createElement('ul');

    const tabGroupTabs = tabGroups[groupId];
    for (const tab of tabGroupTabs) {
        const tabId =  tab.id;
        const tabElement = document.createElement('li');
        //tabElement.textContent = tab.url;

        //highlight the tabs with the same names
        if(!tabCounter[tab.title] || tabCounter[tab.title].length == 1) {
            tabElement.className = 'tab-item tab-item-dup1';
        } else if (tabCounter[tab.title].length == 2) {
            tabElement.className = 'tab-item tab-item-dup2';
        } else if (tabCounter[tab.title].length == 3) {
            tabElement.className = 'tab-item tab-item-dup3';
        } else {
            tabElement.className = 'tab-item tab-item-dup4';
        }

        const titleSpan = document.createElement('span');
        titleSpan.className = 'tab-title-text';
        titleSpan.textContent = tab.title;
        tabElement.appendChild(titleSpan);

        const saveBtn = document.createElement('button');
        saveBtn.className = 'save-tab-btn';
        saveBtn.textContent = '🔖';
        saveBtn.title = 'Save to Reading List & close';
        saveBtn.addEventListener('click', function(e) {
            e.stopPropagation();
            chrome.readingList.addEntry({ title: tab.title, url: tab.url, hasBeenRead: false }, function() {
                chrome.tabs.remove(tabId, function() {
                    tabElement.remove();
                    updateReadingListInfo();
                });
            });
        });
        tabElement.appendChild(saveBtn);

        const closeBtn = document.createElement('button');
        closeBtn.className = 'close-tab-btn';
        closeBtn.textContent = '×';
        closeBtn.title = 'Close tab';
        closeBtn.addEventListener('click', function(e) {
            e.stopPropagation();
            chrome.tabs.remove(tabId, function() {
                tabElement.remove();
            });
        });
        tabElement.appendChild(closeBtn);

        tabElement.setAttribute('data-tab-id', tabId);
        tabElement.addEventListener('click', function() {
            for (const tab1 of tabCounter[tab.title]) {
                switchTab(tab1.id);
            }
            switchTab(tabId);
        });
        groupElement.appendChild(tabElement);
    }
    return groupElement;
}

function popup() {
    // Get saved window names first
    chrome.storage.local.get(['windowNames'], function(result) {
        const windowNames = result.windowNames || {};

        // Get all windows
        chrome.windows.getAll({ populate: true }, function (windows) {
            var tabListContainer = document.getElementById('tabList');

            windows.forEach(function (window) {
                //Create a details element
                var windowCollapsible = document.createElement('details');
                windowCollapsible.id = window.id;
                tabListContainer.append(windowCollapsible);

                // Create a collapsible heading for the window
                var windowHeading = document.createElement('summary');
                windowHeading.className = "window-heading";

                // Create title text span
                var titleSpan = document.createElement('span');
                titleSpan.className = 'window-title-text';
                var savedName = windowNames[window.id];
                titleSpan.textContent = savedName ? savedName : 'Window ' + window.id;
                windowHeading.appendChild(titleSpan);

                // Create edit button
                var editBtn = document.createElement('button');
                editBtn.className = 'edit-window-btn';
                editBtn.innerHTML = '✎'; // Edit icon
                editBtn.title = 'Rename Window';

                // Edit button event listener
                editBtn.addEventListener('click', function(e) {
                    e.preventDefault();
                    e.stopPropagation(); // Prevent toggling details

                    // Switch to edit mode
                    var input = document.createElement('input');
                    input.type = 'text';
                    input.className = 'window-name-input';
                    input.value = titleSpan.textContent;

                    // Replace span with input
                    titleSpan.replaceWith(input);
                    editBtn.style.display = 'none';
                    input.focus();

                    // Save function
                    function saveName() {
                        var newName = input.value.trim();
                        if (newName) {
                            windowNames[window.id] = newName;
                        } else {
                            delete windowNames[window.id];
                            newName = 'Window ' + window.id;
                        }

                        // Update storage
                        chrome.storage.local.set({ windowNames: windowNames }, function() {
                            // Revert to text
                            titleSpan.textContent = newName;
                            input.replaceWith(titleSpan);
                            editBtn.style.display = '';
                        });
                    }

                    // Handle save on enter or blur
                    input.addEventListener('keydown', function(keyEvent) {
                        if (keyEvent.key === 'Enter') {
                            saveName();
                        }
                    });

                    input.addEventListener('blur', saveName);

                    // Prevent click on input from toggling details
                    input.addEventListener('click', function(inputEvent) {
                        inputEvent.preventDefault();
                        inputEvent.stopPropagation();
                    });
                });

                windowHeading.appendChild(editBtn);
                windowCollapsible.appendChild(windowHeading);


                // Create a div for each window
                var windowUl = document.createElement("ul");
                windowCollapsible.appendChild(windowUl)

                // Create a list for each window
                var grpList = document.createElement('div');
                grpList.className = 'grp-list';

                // Populate the list with tabs.
                // `window.tabs` is already populated by the surrounding
                // chrome.windows.getAll({ populate: true }) call above, so
                // there's no need for a second chrome.tabs.query round trip
                // per window.
                var tabs = window.tabs;
                var tabGroups = {};
                var tabCounter = {};
                tabs.forEach(function (tab) {
                    if (!tabGroups[tab.groupId]) {
                        tabGroups[tab.groupId] = [];
                    }
                    tabGroups[tab.groupId].push(tab);
                    if (!tabCounter[tab.title]) {
                        tabCounter[tab.title] = [];
                    }
                    tabCounter[tab.title].push(tab);
                });

                const groupIds = Array.from(new Set(tabs.map(tab => tab.groupId)));
                groupIds.sort((a, b) =>
                    (a === chrome.tabGroups.TAB_GROUP_ID_NONE) -
                    (b === chrome.tabGroups.TAB_GROUP_ID_NONE)
                );
                for (const groupId of groupIds) {
                    //create group div
                    var groupDiv = document.createElement('details');
                    groupDiv.className = 'group';
                    groupDiv.id = window.id + "," + groupId;

                    // Create a heading for the groups
                    var groupHeading = document.createElement('summary');
                    groupHeading.className = 'group-heading';

                    var groupTitleSpan = document.createElement('span');
                    groupTitleSpan.className = 'group-title-text';
                    groupTitleSpan.textContent = 'Ungrouped';
                    groupHeading.appendChild(groupTitleSpan);

                    var saveGroupBtn = document.createElement('button');
                    saveGroupBtn.className = 'save-group-btn';
                    saveGroupBtn.textContent = '🔖';
                    saveGroupBtn.title = 'Save all to Reading List & close';
                    saveGroupBtn.addEventListener('click', async function(e) {
                        e.preventDefault();
                        e.stopPropagation();
                        const groupTabs = tabGroups[groupId].filter(t => !t.pinned);
                        await Promise.all(groupTabs.map(tab =>
                            new Promise(resolve => chrome.readingList.addEntry(
                                { title: tab.title, url: tab.url, hasBeenRead: false }, resolve))
                        ));
                        await new Promise(resolve => chrome.tabs.remove(groupTabs.map(t => t.id), resolve));
                        groupDiv.remove();
                        updateReadingListInfo();
                    });
                    groupHeading.appendChild(saveGroupBtn);

                    var dumpGroupBtn = document.createElement('button');
                    dumpGroupBtn.className = 'dump-group-btn';
                    dumpGroupBtn.textContent = '📄';
                    dumpGroupBtn.title = 'Dump group content to Markdown file';
                    dumpGroupBtn.addEventListener('click', async function(e) {
                        e.preventDefault();
                        e.stopPropagation();
                        const originalText = dumpGroupBtn.textContent;
                        dumpGroupBtn.textContent = '⏳';
                        dumpGroupBtn.disabled = true;
                        try {
                            const groupName = groupTitleSpan.textContent || 'Ungrouped';
                            await dumpGroupToMarkdown(tabGroups[groupId], groupName);
                            dumpGroupBtn.textContent = '✓';
                        } catch (err) {
                            console.error('Dump failed:', err);
                            dumpGroupBtn.textContent = '⚠️';
                        } finally {
                            setTimeout(() => {
                                dumpGroupBtn.textContent = originalText;
                                dumpGroupBtn.disabled = false;
                            }, 1500);
                        }
                    });
                    groupHeading.appendChild(dumpGroupBtn);
                    groupDiv.appendChild(groupHeading);

                    // Create a list for each group
                    var tabList = document.createElement('div');
                    tabList.className = 'tab-list';
                    groupElement = displayGroup(tabGroups, groupId, tabCounter);
                    tabList.appendChild(groupElement);
                    groupDiv.appendChild(tabList);
                    grpList.appendChild(groupDiv);
                    update_group_info(groupHeading, groupId);
                }
                // Append the list to the window div
                windowUl.appendChild(grpList);
            });
        });

        //update the current window and current tab to expand it
        chrome.windows.getCurrent({}, function (currentWindow) {
            chrome.tabs.query({ active: true, windowId: currentWindow.id }, function (currentTabs) {
                var winEl = document.getElementById(currentWindow.id);
                if(winEl) winEl.setAttribute('open', true);

                var currentWindowId = currentWindow.id;
                if(currentTabs.length > 0) {
                    var groupId = currentTabs[0].groupId;
                    if(groupId != -1){ // not in a group
                        var groupEl = document.getElementById(currentWindowId + "," + groupId);
                        if(groupEl) groupEl.setAttribute('open', true);
                    }
                }
            });
        });
    });
}

async function sortTabByNameWithinGroup() {
  // Get all open tabs in the current window
  const tabs = await chrome.tabs.query({ currentWindow: true });

  const pinnedTabs = [];
  const ungroupedTabs = [];
  const groupedTabs = new Map();
  for (const tab of tabs) {
    if (tab.pinned) {
      pinnedTabs.push(tab);
    } else if (tab.groupId === chrome.tabGroups.TAB_GROUP_ID_NONE) {
      ungroupedTabs.push(tab);
    } else {
      if (!groupedTabs.has(tab.groupId)) {
        groupedTabs.set(tab.groupId, []);
      }
      groupedTabs.get(tab.groupId).push(tab);
    }
  }

  const groups = await Promise.all(
    Array.from(groupedTabs.keys(), groupId => chrome.tabGroups.get(groupId))
  );
  groups.sort((a, b) => a.title.localeCompare(b.title));

  let currentIndex = 0;
  async function moveSortedTabs(tabsToSort) {
    tabsToSort.sort((a, b) => a.title.localeCompare(b.title));
    for (const tab of tabsToSort) {
      await chrome.tabs.move(tab.id, { index: currentIndex });
      currentIndex++;
    }
  }

  // Chrome requires pinned tabs to remain before all groups and unpinned tabs.
  await moveSortedTabs(pinnedTabs);
  for (const group of groups) {
    await chrome.tabGroups.move(group.id, { index: currentIndex });
    await moveSortedTabs(groupedTabs.get(group.id));
  }
  await moveSortedTabs(ungroupedTabs);
}

// ---------- Group content dump ----------

// Runs inside each target tab. Extracts main readable text.
function extractPageContent() {
    function cleanText(t) {
        return (t || '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
    }
    // Try common article containers first
    const selectors = ['article', 'main', '[role="main"]', '.post', '.entry-content', '.article-content'];
    for (const sel of selectors) {
        const el = document.querySelector(sel);
        if (el && el.innerText && el.innerText.trim().length > 200) {
            return {
                title: document.title,
                url: location.href,
                content: cleanText(el.innerText),
                extractedFrom: sel,
            };
        }
    }
    // Fallback: body, but strip nav/footer/aside/script/style
    const clone = document.body ? document.body.cloneNode(true) : null;
    if (clone) {
        clone.querySelectorAll('script,style,noscript,nav,footer,aside,header,form,iframe').forEach(n => n.remove());
        return {
            title: document.title,
            url: location.href,
            content: cleanText(clone.innerText),
            extractedFrom: 'body',
        };
    }
    return { title: document.title, url: location.href, content: '', extractedFrom: 'none' };
}

async function extractTabContent(tab) {
    // Skip non-http(s) tabs (chrome://, chrome-extension://, file://, etc.)
    if (!/^https?:\/\//i.test(tab.url || '')) {
        return { title: tab.title, url: tab.url, content: '', extractedFrom: 'skipped (non-http)' };
    }
    try {
        const results = await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: extractPageContent,
        });
        if (results && results[0] && results[0].result) return results[0].result;
        return { title: tab.title, url: tab.url, content: '', extractedFrom: 'no-result' };
    } catch (err) {
        return { title: tab.title, url: tab.url, content: '', extractedFrom: 'error: ' + (err && err.message ? err.message : String(err)) };
    }
}

function sanitizeFilename(name) {
    return (name || 'group').replace(/[^\w\-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'group';
}

async function dumpGroupToMarkdown(tabs, groupName) {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const parts = [];
    parts.push(`# Tab Group Dump: ${groupName}`);
    parts.push(`\nGenerated: ${new Date().toString()}`);
    parts.push(`Tabs: ${tabs.length}\n`);
    parts.push('## Index\n');
    tabs.forEach((t, i) => parts.push(`${i + 1}. [${t.title}](${t.url})`));
    parts.push('\n---\n');

    // Extract sequentially to be gentle on memory (some pages are huge)
    for (let i = 0; i < tabs.length; i++) {
        const tab = tabs[i];
        const data = await extractTabContent(tab);
        parts.push(`\n## ${i + 1}. ${data.title || tab.title}`);
        parts.push(`\n**URL:** ${data.url || tab.url}`);
        parts.push(`**Extracted from:** \`${data.extractedFrom}\`\n`);
        parts.push(data.content || '_(no content extracted)_');
        parts.push('\n\n---\n');
    }

    const markdown = parts.join('\n');
    const blob = new Blob([markdown], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const filename = `tab-dump_${sanitizeFilename(groupName)}_${timestamp}.md`;
    await new Promise((resolve, reject) => {
        chrome.downloads.download({ url, filename, saveAs: true }, (downloadId) => {
            if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
            else resolve(downloadId);
        });
    });
    // Revoke later; give Chrome time to read the blob
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

async function moveDuplicatesToNewWindow() {
    const allTabs = await chrome.tabs.query({});

    const titleMap = {};
    for (const tab of allTabs) {
        if (tab.pinned) continue;
        if (!titleMap[tab.title]) titleMap[tab.title] = [];
        titleMap[tab.title].push(tab);
    }

    const tabsToMove = [];
    for (const title in titleMap) {
        if (titleMap[title].length > 1) {
            tabsToMove.push(...titleMap[title].slice(1));
        }
    }

    if (tabsToMove.length === 0) return;

    const newWindow = await chrome.windows.create({ tabId: tabsToMove[0].id });
    if (tabsToMove.length > 1) {
        const remainingIds = tabsToMove.slice(1).map(t => t.id);
        await chrome.tabs.move(remainingIds, { windowId: newWindow.id, index: -1 });
    }

    document.getElementById('tabList').innerHTML = '';
    popup();
}

// Button event handlers
document.getElementById('refreshBtn').addEventListener('click', function() {
    document.getElementById('tabList').innerHTML = '';
    popup();
  });

document.getElementById('sortBtn').addEventListener('click', async function() {
    document.getElementById('tabList').innerHTML = '';
    await sortTabByNameWithinGroup();
    popup();
});

document.getElementById('expandBtn').addEventListener('click', function() {
    var detailsElements = document.querySelectorAll('details');
    detailsElements.forEach(function(details) {
        details.setAttribute('open', true);
    });
});

document.getElementById('moveDupesBtn').addEventListener('click', async function() {
    await moveDuplicatesToNewWindow();
});

function normalizeGithubGroupTitle(title) {
    return title.replace(/^linkedin-(?=[^/]+\/[^/]+)/i, '');
}

async function groupGithubTabsByRepo() {
    const windowTabs = await chrome.tabs.query({ currentWindow: true });
    if (windowTabs.length === 0) return;
    const currentWindowId = windowTabs[0].windowId;

    // Map existing tab-group titles to their group IDs so we can reuse them.
    const existingGroups = await chrome.tabGroups.query({ windowId: currentWindowId });
    const titleToGroupId = {};
    for (const g of existingGroups) {
        if (!g.title) continue;
        const title = normalizeGithubGroupTitle(g.title);
        if (title !== g.title) {
            await chrome.tabGroups.update(g.id, { title });
        }
        titleToGroupId[title] = g.id;
    }

    // Insertion index for newly created groups: right after the last tab that
    // already belongs to a group, so new groups sit behind the last existing group.
    let insertIndex = -1;
    for (const t of windowTabs) {
        if (t.groupId !== -1 && t.index > insertIndex) insertIndex = t.index;
    }
    insertIndex += 1;

    // Collect ungrouped GitHub tabs bucketed by repo.
    const repoMap = {};
    for (const tab of windowTabs) {
        if (tab.groupId !== -1) continue;
        try {
            const url = new URL(tab.url);
            if (url.hostname !== 'github.com') continue;
            const parts = url.pathname.split('/').filter(Boolean);
            if (parts.length < 2) continue;
            const repo = normalizeGithubGroupTitle(
                CONFIG.githubShortOwners.includes(parts[0]) ? parts[1] : `${parts[0]}/${parts[1]}`
            );
            if (!repoMap[repo]) repoMap[repo] = [];
            repoMap[repo].push(tab.id);
        } catch (e) { /* skip invalid URLs */ }
    }

    for (const [repo, tabIds] of Object.entries(repoMap)) {
        if (titleToGroupId[repo] !== undefined) {
            // Reuse existing group with the same title instead of creating a duplicate.
            await chrome.tabs.group({ groupId: titleToGroupId[repo], tabIds });
        } else {
            const groupId = await chrome.tabs.group({ tabIds });
            await chrome.tabGroups.update(groupId, { title: repo });
            try {
                await chrome.tabGroups.move(groupId, { index: insertIndex });
            } catch (e) { /* if move fails, leave group where Chrome placed it */ }
            titleToGroupId[repo] = groupId;
            insertIndex += tabIds.length;
        }
    }

    document.getElementById('tabList').innerHTML = '';
    popup();
}

document.getElementById('groupGithubBtn').addEventListener('click', async function() {
    await groupGithubTabsByRepo();
});

document.getElementById('collapseBtn').addEventListener('click', function() {
    var detailsElements = document.querySelectorAll('details');
    detailsElements.forEach(function(details) {
      details.removeAttribute('open');
    });
});



function switchTab(tabId) {
    chrome.tabs.get(tabId, function(tab) {
        var windowId = tab.windowId;
        chrome.windows.update(windowId, { focused: true }, function () {
        });
    });
    // Focus on the specified tab within the window
    chrome.tabs.update(tabId, { active: true });
}

function switchTabGroup(groupId) {
  chrome.tabs.query({ currentWindow: true, groupId }, function(tabs) {
    if (tabs.length > 0) {
      chrome.tabs.update(tabs[0].id, { active: true });
    }
  });
}


document.addEventListener('DOMContentLoaded', function() {
    popup();
    updateReadingListInfo();
});
