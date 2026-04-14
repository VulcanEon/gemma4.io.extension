const MENU_ID = "gemma4-send-selection";
let latestSelectedText = "";

async function persistSelectedText(text) {
  latestSelectedText = typeof text === "string" ? text : "";
  try {
    await chrome.storage.session.set({
      gemma4SelectedText: latestSelectedText,
    });
  } catch (error) {
    console.debug("Failed to persist selected text:", error);
  }
}

async function enableActionClickOpen() {
  try {
    await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  } catch (error) {
    console.error("Failed to enable side panel action behavior:", error);
  }
}

function ensureContextMenu() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_ID,
      title: 'Send selected text to Gemma4 Page-to-Prompt',
      contexts: ['selection'],
    });
  });
}

chrome.runtime.onInstalled.addListener(() => {
  enableActionClickOpen();
  ensureContextMenu();
});

chrome.runtime.onStartup.addListener(() => {
  enableActionClickOpen();
});

enableActionClickOpen();

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab || typeof tab.id !== "number" || typeof tab.windowId !== "number") {
    return;
  }

  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        const readSelection = () => {
          const activeElement = document.activeElement;
          if (
            activeElement instanceof HTMLTextAreaElement ||
            (activeElement instanceof HTMLInputElement &&
              /^(?:text|search|url|tel|password)$/i.test(activeElement.type))
          ) {
            const start = activeElement.selectionStart ?? 0;
            const end = activeElement.selectionEnd ?? 0;
            return activeElement.value.slice(start, end).trim();
          }

          return window.getSelection?.()?.toString().trim() || "";
        };

        const updateCache = () => {
          const text = readSelection();
          if (text) {
            window.__gemma4SelectionCache = text;
          }
        };

        if (!window.__gemma4SelectionCacheBound) {
          document.addEventListener("selectionchange", updateCache, true);
          document.addEventListener("mouseup", updateCache, true);
          document.addEventListener("keyup", updateCache, true);
          window.__gemma4SelectionCacheBound = true;
        }

        updateCache();
        return window.__gemma4SelectionCache || "";
      },
    });

    await persistSelectedText(typeof result === "string" ? result : "");
  } catch (error) {
    console.debug("Failed to capture selection before opening side panel:", error);
  }
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== MENU_ID) {
    return;
  }

  const selectedText = typeof info.selectionText === "string" ? info.selectionText.trim() : "";

  if (!tab || typeof tab.id !== "number" || typeof tab.windowId !== "number") {
    return;
  }

  latestSelectedText = selectedText;

  chrome.storage.session
    .set({ gemma4SelectedText: selectedText })
    .catch((error) => {
      console.debug("Failed to persist selected text from context menu:", error);
    });

  chrome.runtime
    .sendMessage({
      type: "gemma4:selected-text-updated",
      text: selectedText,
    })
    .catch(() => {});
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "gemma4:get-latest-selected-text") {
    sendResponse({ text: latestSelectedText });
    return true;
  }

  return false;
});
