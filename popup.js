const GEMMA4_URL = "https://gemma4.io/";
const MAX_SELECTION_LENGTH = 12000;
const PREVIEW_LENGTH = 320;
const DEMO_TEXT = `CRISPR-Cas9 is a gene editing tool that allows researchers to make precise changes to DNA. A guide RNA finds the target sequence, and the Cas9 enzyme cuts the DNA at that location. The cell then repairs the break, which can disable a gene or introduce a new sequence. Researchers use CRISPR in medicine, agriculture, and basic biology.`;
const isExtensionContext = typeof chrome !== "undefined" && !!chrome.tabs && !!chrome.scripting;

const MODES = [
  {
    key: "explain-page",
    badge: "EP",
    title: "Explain This Page",
    subtitle: "Understand what this text means",
    buildPrompt: (selectedText) => `You are a clear and practical explainer.

Explain the selected text from a web page as if I just encountered it for the first time.

Please provide:
1. A one-sentence takeaway
2. A plain-English explanation
3. Why this matters
4. What I should read or do next

Selected text:
"""
${selectedText}
"""`,
  },
  {
    key: "summarize-text",
    badge: "ST",
    title: "Summarize Text",
    subtitle: "Pull out the main ideas fast",
    buildPrompt: (selectedText) => `You are a brilliant reading assistant.

Read the selected text carefully and do the following:
1. Give me a concise summary
2. List the 5 most important ideas or arguments
3. Point out anything unclear, unsupported, or worth questioning
4. Wait for my follow-up questions

Selected text:
"""
${selectedText}
"""`,
  },
  {
    key: "analyze-code",
    badge: "AC",
    title: "Analyze Code",
    subtitle: "Explain code, errors, or docs",
    buildPrompt: (selectedText) => `You are an expert programming assistant.

Analyze the selected text.

If it is code:
- Explain what it does
- Identify likely bugs, risks, or weak spots
- Suggest improvements

If it is an error message, stack trace, or technical output:
- Explain the likely root cause
- Propose concrete fixes
- Suggest what to check next

Output format:
- What this is
- Key issue or insight
- Suggested next step

Selected text:
"""
${selectedText}
"""`,
  },
  {
    key: "translate-english",
    badge: "TE",
    title: "Translate to English",
    subtitle: "Translate with nuance intact",
    buildPrompt: (selectedText) => `You are a multilingual communication expert.

Translate the selected text into natural, clear English.

Then provide:
1. A faithful translation
2. A polished alternative version
3. Short notes on important wording or cultural nuances

Selected text:
"""
${selectedText}
"""`,
  },
  {
    key: "explain-technical",
    badge: "XT",
    title: "Explain Technical Text",
    subtitle: "Break down dense technical material",
    buildPrompt: (selectedText) => `You are a world-class science and technical tutor.

Explain the selected text step by step in a way an intelligent beginner can understand.

Include:
1. What this means in plain language
2. Key concepts and terminology
3. A simple analogy
4. What matters most in practice

Selected text:
"""
${selectedText}
"""`,
  },
  {
    key: "research-brief",
    badge: "RB",
    title: "Create Research Brief",
    subtitle: "Turn text into a structured brief",
    buildPrompt: (selectedText) => `You are a research assistant.

Turn the selected text into a structured research brief.

Output format:
- Topic
- Core claim
- Evidence or supporting points
- Open questions
- Risks, limitations, or caveats
- Suggested next steps

Selected text:
"""
${selectedText}
"""`,
  },
];

const state = {
  selectedMode: MODES[0].key,
  selectedText: "",
  prompt: "",
};

const elements = {
  selectionHint: document.querySelector("#selection-hint"),
  selectionPreview: document.querySelector("#selection-preview"),
  modeGrid: document.querySelector("#mode-grid"),
  generatedPrompt: document.querySelector("#generated-prompt"),
  statusMessage: document.querySelector("#status-message"),
  refreshButton: document.querySelector("#refresh-selection"),
  copyOnlyButton: document.querySelector("#copy-only"),
  copyOpenButton: document.querySelector("#copy-open"),
};

document.addEventListener("DOMContentLoaded", async () => {
  renderModes();
  bindEvents();
  bindStorageListener();
  bindRuntimeListener();
  const hydrated = await hydrateSelection();
  if (!hydrated) {
    await refreshSelection();
  }
});

function bindEvents() {
  elements.refreshButton.addEventListener("click", refreshSelection);
  elements.copyOnlyButton.addEventListener("click", () => copyPrompt(false));
  elements.copyOpenButton.addEventListener("click", () => copyPrompt(true));
}

function renderModes() {
  const fragment = document.createDocumentFragment();

  MODES.forEach((mode) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "mode-button";
    button.setAttribute("role", "listitem");
    button.setAttribute("aria-label", mode.title);
    button.dataset.mode = mode.key;

    if (mode.key === state.selectedMode) {
      button.classList.add("is-selected");
    }

    button.innerHTML = `
      <span class="mode-badge" aria-hidden="true">${mode.badge}</span>
      <span class="mode-body">
        <span class="mode-title">${mode.title}</span>
        <span class="mode-subtitle">${mode.subtitle}</span>
      </span>
    `;

    button.addEventListener("click", () => {
      state.selectedMode = mode.key;
      updateModeSelection();
      syncPrompt();
    });

    fragment.appendChild(button);
  });

  elements.modeGrid.replaceChildren(fragment);
}

function updateModeSelection() {
  const buttons = elements.modeGrid.querySelectorAll(".mode-button");
  buttons.forEach((button) => {
    button.classList.toggle("is-selected", button.dataset.mode === state.selectedMode);
  });
}

async function refreshSelection() {
  setStatus("Reading selected text...");
  disableActions(true);

  try {
    const selectedText = await getSelectedTextFromActiveTab();
    const hadExistingText = Boolean(state.selectedText);

    if (!selectedText.trim()) {
      if (hadExistingText) {
        setStatus("No new selection found. Showing the latest captured text.");
        return;
      }

      applySelectedText("");
      setStatus("No selected text found on the current page.");
      return;
    }

    applySelectedText(selectedText);

    if (selectedText.length > MAX_SELECTION_LENGTH) {
      setStatus(`Selected text was trimmed to ${MAX_SELECTION_LENGTH.toLocaleString()} characters.`);
    } else {
      setStatus("Selected text captured.");
    }
  } catch (error) {
    if (state.selectedText) {
      setStatus("Could not read a new selection. Showing the latest captured text.");
    } else {
      applySelectedText("");
      setStatus(error.message || "Could not read selected text from this page.");
    }
  } finally {
    disableActions(false);
  }
}

function syncPrompt() {
  const mode = MODES.find((item) => item.key === state.selectedMode) || MODES[0];
  state.prompt = state.selectedText ? mode.buildPrompt(state.selectedText) : "";
  elements.generatedPrompt.value = state.prompt;
  const disabled = !state.prompt;
  elements.copyOnlyButton.disabled = disabled;
  elements.copyOpenButton.disabled = disabled;
}

function disableActions(disabled) {
  elements.refreshButton.disabled = disabled;
  const modeButtons = elements.modeGrid.querySelectorAll(".mode-button");
  modeButtons.forEach((button) => {
    button.disabled = disabled;
  });
  if (disabled) {
    elements.copyOnlyButton.disabled = true;
    elements.copyOpenButton.disabled = true;
  } else if (state.prompt) {
    elements.copyOnlyButton.disabled = false;
    elements.copyOpenButton.disabled = false;
  }
}

async function copyPrompt(openGemma4) {
  if (!state.prompt) {
    setStatus("Select text first, then choose a prompt mode.");
    return;
  }

  try {
    await navigator.clipboard.writeText(state.prompt);
    setStatus(openGemma4 ? "Prompt copied. Opening Gemma4..." : "Prompt copied.", true);

    if (openGemma4) {
      if (isExtensionContext) {
        await chrome.tabs.create({ url: GEMMA4_URL });
      } else {
        window.open(GEMMA4_URL, "_blank", "noopener,noreferrer");
      }
      window.close();
    }
  } catch (error) {
    setStatus(error.message || "Copy failed. Please try again.");
  }
}

async function getSelectedTextFromActiveTab() {
  if (!isExtensionContext) {
    return getDemoText();
  }

  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });

  if (!tab || typeof tab.id !== "number") {
    throw new Error("Could not find an active tab.");
  }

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
        return text;
      };

      if (!window.__gemma4SelectionCacheBound) {
        document.addEventListener("selectionchange", updateCache, true);
        document.addEventListener("mouseup", updateCache, true);
        document.addEventListener("keyup", updateCache, true);
        window.__gemma4SelectionCacheBound = true;
      }

      return updateCache() || window.__gemma4SelectionCache || "";
    },
  });

  const liveSelection = typeof result === "string" ? result : "";
  if (liveSelection) {
    await chrome.storage.session.set({ gemma4SelectedText: liveSelection });
    return liveSelection;
  }

  const stored = await chrome.storage.session.get("gemma4SelectedText");
  return typeof stored.gemma4SelectedText === "string" ? stored.gemma4SelectedText : "";
}

function getDemoText() {
  const params = new URLSearchParams(window.location.search);
  return params.get("text") || DEMO_TEXT;
}

function normalizeSelectedText(text) {
  const normalized = String(text || "")
    .replace(/\r\n/g, "\n")
    .replace(/\u00a0/g, " ")
    .trim();

  if (!normalized) {
    return "";
  }

  if (normalized.length <= MAX_SELECTION_LENGTH) {
    return normalized;
  }

  return `${normalized.slice(0, MAX_SELECTION_LENGTH).trim()}\n\n[Truncated after ${MAX_SELECTION_LENGTH} characters]`;
}

function buildPreview(text) {
  if (text.length <= PREVIEW_LENGTH) {
    return text;
  }

  return `${text.slice(0, PREVIEW_LENGTH).trim()}...`;
}

async function hydrateSelection() {
  if (!isExtensionContext) {
    return false;
  }

  const runtimeHydrated = await hydrateSelectionFromRuntime();
  if (runtimeHydrated) {
    return true;
  }

  return hydrateSelectionFromSession();
}

async function hydrateSelectionFromRuntime() {
  if (!chrome.runtime?.sendMessage) {
    return false;
  }

  try {
    const response = await chrome.runtime.sendMessage({
      type: "gemma4:get-latest-selected-text",
    });
    if (typeof response?.text === "string" && response.text.trim()) {
      applySelectedText(response.text);
      setStatus("Loaded your latest selected text.");
      return true;
    }
  } catch (error) {
    console.debug("Failed to read latest selected text from background:", error);
  }

  return false;
}

async function hydrateSelectionFromSession() {
  if (!chrome.storage?.session) {
    return false;
  }

  try {
    const stored = await chrome.storage.session.get("gemma4SelectedText");
    if (typeof stored.gemma4SelectedText === "string" && stored.gemma4SelectedText.trim()) {
      applySelectedText(stored.gemma4SelectedText);
      setStatus("Loaded your latest selected text.");
      return true;
    }
  } catch (error) {
    console.debug("Failed to read cached selection:", error);
  }

  return false;
}

function bindStorageListener() {
  if (!isExtensionContext || !chrome.storage?.onChanged) {
    return;
  }

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "session" || !changes.gemma4SelectedText) {
      return;
    }

    const nextValue = typeof changes.gemma4SelectedText.newValue === "string"
      ? changes.gemma4SelectedText.newValue
      : "";
    applySelectedText(nextValue);
    if (nextValue.trim()) {
      setStatus("Selected text loaded from the page.");
    }
  });
}

function bindRuntimeListener() {
  if (!isExtensionContext || !chrome.runtime?.onMessage) {
    return;
  }

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type !== "gemma4:selected-text-updated") {
      return;
    }

    const text = typeof message.text === "string" ? message.text : "";
    applySelectedText(text);
    if (text.trim()) {
      setStatus("Selected text loaded from the page.");
    }
  });
}

function applySelectedText(text) {
  state.selectedText = normalizeSelectedText(text);
  syncPrompt();

  if (!state.selectedText) {
    elements.selectionHint.hidden = false;
    elements.selectionPreview.textContent = "";
    elements.selectionPreview.classList.add("is-empty");
    return;
  }

  elements.selectionHint.hidden = true;
  elements.selectionPreview.classList.remove("is-empty");
  elements.selectionPreview.textContent = buildPreview(state.selectedText);
}

function setStatus(message, isSuccess = false) {
  if (typeof message === "string" && message.includes("cannot be scripted")) {
    message = "This Chrome page does not allow text capture. Try the extension on a normal website.";
  }
  elements.statusMessage.textContent = message;
  elements.statusMessage.classList.toggle("is-success", isSuccess);
}
