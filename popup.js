import {
  getSettings,
  maskToken,
  saveSettings
} from "./storage.js";
import { getDateString, matchesDateFilter, normalizeDateInputValue, parseDateOnly } from "./dates.js";
import {
  createPageComment,
  fetchAllTasks,
  fetchDatabasePreview,
  fetchNotes,
  fetchPageView,
  fetchParaInstances,
  fetchReviewItems,
  updateProjectPage
} from "./notionClient.js";

const SECTION_DAY_OPTIONS = [
  "ALL",
  "07:00 Learning",
  "08:00 Improving",
  "09:00 Planning",
  "10:00 Deep Working",
  "15:00 Work Closure",
  "15:30 Training",
  "16:30 Family Time",
  "20:30 Close Day"
];

const DEFAULT_STATUS_OPTIONS = ["Not started", "In progress", "Waiting on", "Done"];

const ICONS = {
  open: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`,
  postpone: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18"/><path d="M8 3v4M16 3v4"/><path d="M12 14h6"/><path d="M15 11l3 3-3 3"/></svg>`,
  save: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z"/><path d="M17 21v-8H7v8"/><path d="M7 3v5h8"/></svg>`,
  page: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3.5h6.5L17.5 8v12.5H7V3.5Z"/><path d="M13.4 3.6V8h4.1"/></svg>`,
  plus: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>`
};

const STATUS_TONE_CLASSES = [
  "token-status-todo",
  "token-status-progress",
  "token-status-waiting",
  "token-status-done",
  "token-status-default"
];

const POSTPONE_HIGHLIGHT = {
  warnAfter: 3,
  alertAfter: 5
};

const SECTION_DAY_THEMES = {
  ALL: "section-tone-all",
  "07:00 Learning": "section-tone-learning",
  "08:00 Improving": "section-tone-improving",
  "09:00 Planning": "section-tone-planning",
  "10:00 Deep Working": "section-tone-deep",
  "15:00 Work Closure": "section-tone-work",
  "15:30 Training": "section-tone-training",
  "16:30 Family Time": "section-tone-family",
  "20:30 Close Day": "section-tone-close"
};

const EMPTY_NOTES_SCHEMA = {
  titleProperty: "Name",
  paraProperty: "PARA",
  dateProperty: "Date Created",
  dateType: "date",
  statusProperty: "Status",
  statusType: "status",
  statusOptions: []
};

const SECTION_THEME_CLASSES = [
  "section-tone-default",
  "section-tone-all",
  "section-tone-learning",
  "section-tone-improving",
  "section-tone-planning",
  "section-tone-deep",
  "section-tone-work",
  "section-tone-training",
  "section-tone-family",
  "section-tone-close"
];

const PAGE_TITLE = "Moje Centrum Skuteczności";

const openSettingsBtn = document.getElementById("openSettingsBtn");
const dbTitle = document.getElementById("dbTitle");
const dashboard = document.getElementById("dashboard");
const workspaceChrome = document.getElementById("workspaceChrome");
const taskPanel = document.getElementById("taskPanel");
const settingsPanel = document.getElementById("settingsPanel");
const settingsHintEl = document.getElementById("settingsHint");
const tasksToggle = document.getElementById("tasksToggle");
const dailyPagesToggle = document.getElementById("dailyPagesToggle");
const projectsToggle = document.getElementById("projectsToggle");
const projectsBody = document.getElementById("projectsBody");
const projectsEmpty = document.getElementById("projectsEmpty");
const projectsCaption = document.getElementById("projectsCaption");
const projectViewTabs = document.getElementById("projectViewTabs");
const projectsFilter = document.getElementById("projectsFilter");
const areasToggle = document.getElementById("areasToggle");
const areaViewTabs = document.getElementById("areaViewTabs");
const areasView = document.getElementById("areasView");
const areasCaption = document.getElementById("areasCaption");
const areasEmpty = document.getElementById("areasEmpty");
const areasGallery = document.getElementById("areasGallery");
const areasListWrap = document.getElementById("areasListWrap");
const areasBody = document.getElementById("areasBody");
const weeklyReviewList = document.getElementById("weeklyReviewList");
const weeklyReviewEmpty = document.getElementById("weeklyReviewEmpty");
const quarterlyReviewList = document.getElementById("quarterlyReviewList");
const quarterlyReviewEmpty = document.getElementById("quarterlyReviewEmpty");

const refreshBtn = document.getElementById("refreshBtn");
const refreshNotesBtn = document.getElementById("refreshNotesBtn");
const newItemBtn = document.getElementById("newItemBtn");
const newNoteBtn = document.getElementById("newNoteBtn");
const newTaskActionBtn = document.getElementById("newTaskActionBtn");
const newNoteActionBtn = document.getElementById("newNoteActionBtn");
const newDailyActionBtn = document.getElementById("newDailyActionBtn");
const taskViewTabs = document.getElementById("taskViewTabs");
const noteViewTabs = document.getElementById("noteViewTabs");
const taskFilters = document.getElementById("taskFilters");
const noteFilters = document.getElementById("noteFilters");
const tasksFilter = document.getElementById("tasksFilter");
const sectionFilter = document.getElementById("sectionFilter");
const statusFilterDropdown = document.getElementById("statusFilterDropdown");
const statusFilterBtn = document.getElementById("statusFilterBtn");
const statusFilterMenu = document.getElementById("statusFilterMenu");
const paraFilter = document.getElementById("paraFilter");
const tasksSort = document.getElementById("tasksSort");
const todayTasksBody = document.getElementById("todayTasksBody");
const todayEmpty = document.getElementById("todayEmpty");
const todayCaption = document.getElementById("todayCaption");

const notesFilter = document.getElementById("notesFilter");
const notesParaFilter = document.getElementById("notesParaFilter");
const notesBody = document.getElementById("notesBody");
const notesEmpty = document.getElementById("notesEmpty");
const notesCaption = document.getElementById("notesCaption");
const notesListSection = document.getElementById("notesListSection");
const noteReader = document.getElementById("noteReader");
const noteReaderTitle = document.getElementById("noteReaderTitle");
const noteReaderCaption = document.getElementById("noteReaderCaption");
const noteReaderBody = document.getElementById("noteReaderBody");
const noteReaderNotionLink = document.getElementById("noteReaderNotionLink");
const closeNoteReaderBtn = document.getElementById("closeNoteReaderBtn");
const editNoteBtn = document.getElementById("editNoteBtn");
const saveNoteContentBtn = document.getElementById("saveNoteContentBtn");
const cancelNoteEditBtn = document.getElementById("cancelNoteEditBtn");
const noteEditor = document.getElementById("noteEditor");
const noteFormatHelp = document.getElementById("noteFormatHelp");
const projectReader = document.getElementById("projectReader");
const projectReaderTitle = document.getElementById("projectReaderTitle");
const projectReaderIcon = document.getElementById("projectReaderIcon");
const projectReaderCaption = document.getElementById("projectReaderCaption");
const projectReaderTabs = document.getElementById("projectReaderTabs");
const projectReaderOpis = document.getElementById("projectReaderOpis");
const projectReaderList = document.getElementById("projectReaderList");
const projectReaderNotionLink = document.getElementById("projectReaderNotionLink");
const closeProjectReaderBtn = document.getElementById("closeProjectReaderBtn");
const editProjectBtn = document.getElementById("editProjectBtn");
const saveProjectBtn = document.getElementById("saveProjectBtn");
const cancelProjectEditBtn = document.getElementById("cancelProjectEditBtn");
const projectTitleInput = document.getElementById("projectTitleInput");
const newNoteModal = document.getElementById("newNoteModal");
const newNoteName = document.getElementById("newNoteName");
const newNotePara = document.getElementById("newNotePara");
const newNoteStatus = document.getElementById("newNoteStatus");
const newNoteBody = document.getElementById("newNoteBody");
const closeNewNoteModalBtn = document.getElementById("closeNewNoteModalBtn");
const cancelNewNoteBtn = document.getElementById("cancelNewNoteBtn");
const saveNewNoteBtn = document.getElementById("saveNewNoteBtn");

const tokenInput = document.getElementById("token");
const databaseIdInput = document.getElementById("databaseId");
const paraDatabaseIdInput = document.getElementById("paraDatabaseId");
const notesDatabaseIdInput = document.getElementById("notesDatabaseId");
const weeklyReviewDatabaseIdInput = document.getElementById("weeklyReviewDatabaseId");
const quarterlyReviewDatabaseIdInput = document.getElementById("quarterlyReviewDatabaseId");
const saveSettingsBtn = document.getElementById("saveSettingsBtn");
const testBtn = document.getElementById("testBtn");
const toastEl = document.getElementById("toast");

let toastTimer;
let settingsOpen = false;
let activeView = "tasks";
let allTasksCache = [];
let allNotesCache = [];
let tasksLoaded = false;
let notesLoaded = false;
let notesSchemaCache = { ...EMPTY_NOTES_SCHEMA };
let statusOptionsCache = [];
let paraItemsCache = [];
let selectedStatusValues = new Set();
const paraNameById = new Map();
let openNoteItem = null;
let openNoteText = "";
let noteEditMode = false;
let openProjectItem = null;
let openProjectPage = null;
let projectEditMode = false;
let paraDatabaseIdCache = "";
let projectCommentList = null;
let projectTabRequest = 0;
const projectDatabaseCache = new Map();

init().catch((error) => {
  showToast(error.message || "Failed to initialize popup.", "fail");
});

openSettingsBtn.addEventListener("click", () => setSettingsPanelOpen(!settingsOpen));
refreshBtn.addEventListener("click", async () => {
  await fetchAndRenderTasks();
});
refreshNotesBtn.addEventListener("click", async () => {
  await fetchAndRenderNotes();
});
newItemBtn.addEventListener("click", () => {
  openTasksAndCreate();
});
newNoteBtn.addEventListener("click", () => {
  openNotesAndCreate();
});
newTaskActionBtn.addEventListener("click", () => openTasksAndCreate());
newNoteActionBtn.addEventListener("click", () => openNotesAndCreate());
newDailyActionBtn.addEventListener("click", () => openNotesAndCreate());
document.querySelectorAll(".toggle-block").forEach((block) => {
  const summary = block.querySelector(".toggle-summary");
  summary?.addEventListener("click", () => {
    setToggleOpen(block, !block.classList.contains("is-open"));
  });
});
document.querySelectorAll(".mock-action").forEach((btn) => {
  btn.addEventListener("click", () => {
    const toggleId = btn.dataset.open;
    if (toggleId) {
      const block = document.getElementById(toggleId);
      if (block) {
        setToggleOpen(block, true);
        block.scrollIntoView({ block: "nearest" });
      }
    }
    if (btn.dataset.toast) {
      showToast(btn.dataset.toast, "ok");
    }
  });
});
bindViewTabs(taskViewTabs, tasksFilter, () => renderFilteredTasks());
bindViewTabs(noteViewTabs, notesFilter, () => renderFilteredNotes());
bindViewTabs(projectViewTabs, projectsFilter, () => renderProjectsTable());
bindViewTabs(areaViewTabs, areasView, () => renderAreasView());
closeNewNoteModalBtn.addEventListener("click", () => closeNewNoteModal());
cancelNewNoteBtn.addEventListener("click", () => closeNewNoteModal());
saveNewNoteBtn.addEventListener("click", () => saveNewNote());
newNoteModal.addEventListener("click", (event) => {
  if (event.target === newNoteModal) {
    closeNewNoteModal();
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") {
    return;
  }

  if (!newNoteModal.classList.contains("hidden")) {
    closeNewNoteModal();
  }

  if (projectEditMode) {
    setProjectEditMode(false);
  }

  closeSectionDropdowns();
  closeDbMenu();
});
closeNoteReaderBtn.addEventListener("click", () => closeNoteReader());
closeProjectReaderBtn.addEventListener("click", () => closeProjectReader());
editProjectBtn.addEventListener("click", () => setProjectEditMode(true));
cancelProjectEditBtn.addEventListener("click", () => setProjectEditMode(false));
saveProjectBtn.addEventListener("click", () => saveProjectEdits());
projectTitleInput.addEventListener("input", () => syncProjectSaveState());
projectReader.addEventListener("input", () => {
  if (projectEditMode) syncProjectSaveState();
});
projectReader.addEventListener("change", () => {
  if (projectEditMode) syncProjectSaveState();
});
editNoteBtn.addEventListener("click", () => setNoteEditMode(true));
cancelNoteEditBtn.addEventListener("click", () => setNoteEditMode(false));
saveNoteContentBtn.addEventListener("click", () => saveOpenNoteContent());
noteEditor.addEventListener("input", () => syncNoteContentSaveState());

tasksFilter.addEventListener("change", () => renderFilteredTasks());
sectionFilter.addEventListener("change", () => {
  syncFilterChipState(sectionFilter);
  renderFilteredTasks();
});
paraFilter.addEventListener("change", () => {
  syncFilterChipState(paraFilter);
  renderFilteredTasks();
});
tasksSort.addEventListener("change", () => renderFilteredTasks());
notesFilter.addEventListener("change", () => renderFilteredNotes());
notesParaFilter.addEventListener("change", () => {
  syncFilterChipState(notesParaFilter);
  renderFilteredNotes();
});

statusFilterBtn.addEventListener("click", (event) => {
  event.stopPropagation();
  toggleStatusMenu();
});

statusFilterMenu.addEventListener("click", (event) => {
  event.stopPropagation();
});

statusFilterMenu.addEventListener("change", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLInputElement) || target.type !== "checkbox") {
    return;
  }

  if (target.checked) {
    selectedStatusValues.add(target.value);
  } else {
    selectedStatusValues.delete(target.value);
  }

  updateStatusFilterButtonLabel();
  renderFilteredTasks();
});

document.addEventListener("click", () => {
  closeStatusMenu();
  closeSectionDropdowns();
  closeDbMenu();
});

window.addEventListener("resize", () => {
  closeSectionDropdowns();
  closeStatusMenu();
});
window.addEventListener(
  "scroll",
  (event) => {
    if (event.target?.closest?.(".section-dropdown-menu, .multi-dropdown-menu")) {
      return;
    }
    closeSectionDropdowns();
    closeStatusMenu();
  },
  true
);

saveSettingsBtn.addEventListener("click", async () => {
  const token = tokenInput.value.trim();
  const databaseId = databaseIdInput.value.trim();
  const paraDatabaseId = paraDatabaseIdInput.value.trim();
  const notesDatabaseId = notesDatabaseIdInput.value.trim();
  const weeklyReviewDatabaseId = weeklyReviewDatabaseIdInput.value.trim();
  const quarterlyReviewDatabaseId = quarterlyReviewDatabaseIdInput.value.trim();

  if (!token || !databaseId || !paraDatabaseId) {
    showToast("Token, task DB ID, and PARA DB ID are required.", "fail");
    return;
  }

  await saveSettings({
    token,
    databaseId,
    paraDatabaseId,
    notesDatabaseId,
    weeklyReviewDatabaseId,
    quarterlyReviewDatabaseId
  });
  settingsHintEl.textContent = `Saved token: ${maskToken(token)}`;
  showToast("Settings updated.", "ok");

  await loadParaItems();
  await fetchAndRenderTasks();
  await loadWeeklyReview();
  await loadQuarterlyReview();
  if (notesDatabaseId) {
    await fetchAndRenderNotes();
  }
  setSettingsPanelOpen(false);
});

testBtn.addEventListener("click", async () => {
  const token = tokenInput.value.trim();
  if (!token) {
    showToast("Enter token in Settings first.", "fail");
    return;
  }

  try {
    await sendMessage({ type: "notion:testConnection", token });
    showToast("Connection successful.", "ok");
  } catch (error) {
    showToast(error.message || "Connection failed.", "fail");
  }
});

async function init() {
  document.body.classList.add("tab-mode");
  mountFormatHelp();
  renderActiveView();

  const settings = await getSettings();
  tokenInput.value = settings.token;
  databaseIdInput.value = settings.databaseId;
  paraDatabaseIdInput.value = settings.paraDatabaseId;
  notesDatabaseIdInput.value = settings.notesDatabaseId;
  weeklyReviewDatabaseIdInput.value = settings.weeklyReviewDatabaseId;
  quarterlyReviewDatabaseIdInput.value = settings.quarterlyReviewDatabaseId;
  settingsHintEl.textContent = settings.token
    ? `Saved token: ${maskToken(settings.token)}`
    : "Token not configured yet.";

  await loadParaItems();
  await fetchAndRenderTasks();
  await loadWeeklyReview();
  await loadQuarterlyReview();
  await fetchAndRenderNotes();
}

function setSettingsPanelOpen(open) {
  settingsOpen = open;
  settingsPanel.classList.toggle("hidden", !open);
  settingsPanel.setAttribute("aria-hidden", String(!open));
  openSettingsBtn.setAttribute("aria-label", open ? "Close settings" : "Settings");
  openSettingsBtn.title = open ? "Close settings" : "Settings";
  if (open) {
    closeNoteReader();
    closeNewNoteModal();
    clearProjectReader();
  }
  renderActiveView();
}

function setActiveView(view) {
  activeView = view;
  if (view !== "notes") {
    closeNoteReader();
    closeNewNoteModal();
  }
  renderActiveView();

  if (view === "notes") {
    fetchAndRenderNotes();
  }
}

function renderActiveView() {
  const readingNote = Boolean(openNoteItem);
  const readingProject = Boolean(openProjectItem) && !readingNote;

  dbTitle.textContent = settingsOpen ? "Settings" : readingNote ? openNoteItem.title || "Note" : PAGE_TITLE;
  dashboard.classList.toggle("hidden", settingsOpen || readingNote || readingProject);
  noteReader.classList.toggle("hidden", settingsOpen || !readingNote);
  noteReader.setAttribute("aria-hidden", String(settingsOpen || !readingNote));
  projectReader.classList.toggle("hidden", settingsOpen || !readingProject);
  projectReader.setAttribute("aria-hidden", String(settingsOpen || !readingProject));
}

function setToggleOpen(block, open) {
  if (!block) {
    return;
  }

  const summary = block.querySelector(".toggle-summary");
  const body = block.querySelector(".toggle-body");
  block.classList.toggle("is-open", open);
  summary?.setAttribute("aria-expanded", String(open));
  body?.classList.toggle("hidden", !open);

  if (open && block === tasksToggle) {
    activeView = "tasks";
  }
  if (open && block === dailyPagesToggle) {
    activeView = "notes";
    fetchAndRenderNotes();
  }
  if (open && block === projectsToggle) {
    renderProjectsTable();
  }
  if (open && block === areasToggle) {
    renderAreasView();
  }
}

function openToggle(block) {
  setToggleOpen(block, true);
}

async function openTasksAndCreate() {
  activeView = "tasks";
  openToggle(tasksToggle);
  await fetchAndRenderTasks();
  focusCreateRow();
}

async function openNotesAndCreate() {
  activeView = "notes";
  openToggle(dailyPagesToggle);
  await fetchAndRenderNotes();
  openNewNoteModal();
}

async function loadParaItems() {
  const settings = await getSettings();

  paraDatabaseIdCache = settings.paraDatabaseId || "";
  if (!settings.token || !settings.paraDatabaseId) {
    paraItemsCache = [];
    paraNameById.clear();
    populateIdSelect(paraFilter, [], "PARA");
    populateIdSelect(notesParaFilter, [], "PARA");
    renderProjectsTable();
    renderAreasView();
    return;
  }

  try {
    const response = {
      data: await fetchParaInstances(settings.token, settings.paraDatabaseId)
    };

    const uniqueItems = Array.from(
      new Map(
        (response.data.items || [])
          .filter((item) => Boolean(item?.id && item?.title?.trim()))
          .map((item) => [
            item.id,
            {
              ...item,
              title: item.title.trim(),
              icon: item.icon || "",
              iconUrl: item.iconUrl || "",
              iconUrls: item.iconUrls || []
            }
          ])
      ).values()
    );

    paraItemsCache = uniqueItems;
    paraNameById.clear();
    for (const item of uniqueItems) {
      paraNameById.set(item.id, item.title);
    }

    populateIdSelect(paraFilter, uniqueItems, "PARA");
    populateIdSelect(notesParaFilter, uniqueItems, "PARA");
    renderProjectsTable();
    renderAreasView();
  } catch (error) {
    paraItemsCache = [];
    paraNameById.clear();
    populateIdSelect(paraFilter, [], "PARA");
    populateIdSelect(notesParaFilter, [], "PARA");
    renderProjectsTable();
    renderAreasView();
    showToast(error.message || "Failed to load PARA options.", "fail");
  }
}

async function loadWeeklyReview() {
  const settings = await getSettings();
  await loadReviewSection({
    listEl: weeklyReviewList,
    emptyEl: weeklyReviewEmpty,
    reviewId: settings.weeklyReviewDatabaseId,
    missingMessage: "Set weekly review ID in Settings to load items.",
    failLabel: "Failed to load weekly review.",
    swatch: "green"
  });
}

async function loadQuarterlyReview() {
  const settings = await getSettings();
  await loadReviewSection({
    listEl: quarterlyReviewList,
    emptyEl: quarterlyReviewEmpty,
    reviewId: settings.quarterlyReviewDatabaseId,
    missingMessage: "Set quarterly review ID in Settings to load items.",
    failLabel: "Failed to load quarterly review.",
    swatch: "pink"
  });
}

async function loadReviewSection({ listEl, emptyEl, reviewId, missingMessage, failLabel, swatch }) {
  if (!listEl) {
    return;
  }

  const settings = await getSettings();
  if (!settings.token || !reviewId) {
    renderReviewList(listEl, emptyEl, [], missingMessage, swatch);
    return;
  }

  try {
    const result = await fetchReviewItems(settings.token, reviewId);
    const items = pickWeeklyReviewItems(result.items || []);
    renderReviewList(
      listEl,
      emptyEl,
      items,
      items.length ? "" : "No review items found on that page or database.",
      swatch
    );
  } catch (error) {
    renderReviewList(listEl, emptyEl, [], error.message || failLabel, swatch);
    showToast(error.message || failLabel, "fail");
  }
}

function pickWeeklyReviewItems(items) {
  const all = (items || []).filter((item) => Boolean(item?.id && item?.title?.trim()));
  if (!all.length) {
    return [];
  }

  if (all.length <= 40) {
    return sortWeeklyReviewItems(all);
  }

  const thisWeek = all.filter((item) => item.date && matchesDateFilter(item.date, "this_week"));
  if (thisWeek.length) {
    return sortWeeklyReviewItems(thisWeek, "date");
  }

  return sortWeeklyReviewItems(all, "date").slice(0, 20);
}

function sortWeeklyReviewItems(items, mode = "title") {
  return items.slice().sort((a, b) => {
    if (mode === "date") {
      const da = normalizeDateInputValue(a.date);
      const db = normalizeDateInputValue(b.date);
      if (da !== db) {
        return db.localeCompare(da);
      }
    }

    const na = Number((a.title.match(/^(\d+)/) || [])[1]);
    const nb = Number((b.title.match(/^(\d+)/) || [])[1]);
    if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) {
      return na - nb;
    }

    return a.title.localeCompare(b.title, "pl", { sensitivity: "base" });
  });
}

function renderReviewList(listEl, emptyEl, items, emptyMessage, swatch) {
  listEl.innerHTML = "";

  if (!items.length) {
    if (emptyEl) {
      emptyEl.textContent = emptyMessage || "No review pages.";
      emptyEl.classList.remove("hidden");
    }
    return;
  }

  emptyEl?.classList.add("hidden");
  for (const item of items) {
    listEl.appendChild(buildReviewListItem(item, swatch));
  }
}

function buildReviewListItem(item, swatch = "green") {
  const li = document.createElement("li");
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "page-list-btn";
  btn.classList.toggle("is-checked", Boolean(item.checked));
  btn.disabled = !item.url;
  btn.title = item.title;

  const icon = document.createElement("span");
  icon.className = "page-list-icon";
  applyPageIcon(icon, item, swatch === "pink" ? "pink" : "swatch");

  const label = document.createElement("span");
  label.textContent = item.title || "Untitled";

  btn.append(icon, label);
  btn.addEventListener("click", () => openNotionPage(item.url));
  li.appendChild(btn);
  return li;
}

function matchesParaCategory(item, patterns) {
  return String(item?.category || "")
    .split(",")
    .map((part) => part.trim())
    .some((part) => {
      const stripped = part.replace(/^[^\p{L}\p{N}]+/u, "").trim();
      return patterns.some((pattern) => pattern.test(part) || pattern.test(stripped));
    });
}

function isParaProject(item) {
  return matchesParaCategory(item, [/^projects?$/i, /^projekt(y)?$/i]);
}

function isParaArea(item) {
  return matchesParaCategory(item, [/^areas?$/i, /^obszar(y)?$/i]);
}

function getParaProjects() {
  return paraItemsCache
    .filter(isParaProject)
    .slice()
    .sort((a, b) => a.title.localeCompare(b.title, "pl", { sensitivity: "base" }));
}

function normalizeChoiceLabel(value) {
  return String(value || "")
    .trim()
    .replace(/^[^\p{L}\p{N}]+/u, "")
    .trim()
    .toLowerCase();
}

function matchesProjectStatusFilter(item, mode) {
  if (!mode || mode === "all") {
    return true;
  }

  const key = normalizeChoiceLabel(item.status);

  if (mode === "active") {
    return /^(active|aktywny|aktywne)$/i.test(key);
  }
  if (mode === "inactive") {
    return /^(inactive|nieaktywny|nieaktywne)$/i.test(key);
  }
  if (mode === "someday") {
    return /someday|maybe|kiedyś|może/.test(key);
  }
  if (mode === "done") {
    return /^(done|complete|completed|ukończon[aey]?)$/i.test(key);
  }

  return true;
}

function renderProjectsTable() {
  if (!projectsBody) {
    return;
  }

  const allProjects = getParaProjects();
  const mode = projectsFilter?.value || "all";
  const projects = allProjects.filter((item) => matchesProjectStatusFilter(item, mode));
  projectsBody.innerHTML = "";

  if (projectsCaption) {
    if (!paraItemsCache.length) {
      projectsCaption.textContent = "Set token and PARA DB ID in Settings to load projects.";
    } else if (!allProjects.length) {
      const categories = uniqueParaCategories();
      projectsCaption.textContent = categories.length
        ? `No Category Project in ${paraItemsCache.length} PARA items. Found: ${categories.join(", ")}`
        : `Loaded ${paraItemsCache.length} PARA items, but none have Category.`;
    } else if (projects.length === allProjects.length) {
      projectsCaption.textContent = `${allProjects.length} projects`;
    } else {
      projectsCaption.textContent = `${projects.length} of ${allProjects.length} projects`;
    }
  }

  if (!projects.length) {
    if (projectsEmpty) {
      projectsEmpty.textContent = allProjects.length
        ? "No projects in this view."
        : "No projects with Category Project.";
      projectsEmpty.classList.remove("hidden");
    }
    return;
  }

  projectsEmpty?.classList.add("hidden");
  for (const item of projects) {
    projectsBody.appendChild(buildProjectRow(item));
  }
}

function uniqueParaCategories() {
  return Array.from(
    new Set(paraItemsCache.map((item) => (item.category || "").trim()).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b, "pl", { sensitivity: "base" }));
}

function getParaAreas() {
  return paraItemsCache
    .filter(isParaArea)
    .slice()
    .sort((a, b) => a.title.localeCompare(b.title, "pl", { sensitivity: "base" }));
}

const SKIP_AREA_GROUP_KEYS = /^(category|categories|kategoria|status|deadline)$/i;
const AREA_GROUP_ORDER = ["po pracy", "praca"];

function getAreaGroupValue(item) {
  if (item.group) {
    return item.group;
  }

  const choices = item.choices || {};
  const entries = Object.entries(choices).filter(([name]) => !SKIP_AREA_GROUP_KEYS.test(name));
  const byName = entries.find(([name]) => /group|context|kontekst|sfera|domain|domena|życie|zycie/i.test(name));
  if (byName) {
    return byName[1];
  }
  const byValue = entries.find(([, value]) => /praca|po pracy|after work|work|life/i.test(value));
  return byValue ? byValue[1] : "";
}

function sortAreaGroupNames(names) {
  return names.sort((a, b) => {
    const ka = normalizeChoiceLabel(a);
    const kb = normalizeChoiceLabel(b);
    const ia = ka ? AREA_GROUP_ORDER.indexOf(ka) : -1;
    const ib = kb ? AREA_GROUP_ORDER.indexOf(kb) : -1;
    if (ia !== -1 || ib !== -1) {
      if (ia === -1) {
        return 1;
      }
      if (ib === -1) {
        return -1;
      }
      return ia - ib;
    }
    if (!a) {
      return 1;
    }
    if (!b) {
      return -1;
    }
    return a.localeCompare(b, "pl", { sensitivity: "base" });
  });
}

function groupParaAreas(items) {
  const groups = new Map();
  for (const item of items) {
    const name = getAreaGroupValue(item);
    if (!groups.has(name)) {
      groups.set(name, []);
    }
    groups.get(name).push(item);
  }

  return sortAreaGroupNames(Array.from(groups.keys())).map((name) => ({
    name,
    items: groups.get(name)
  }));
}

function areaGroupTone(name) {
  const key = normalizeChoiceLabel(name);
  if (key === "praca") {
    return "brown";
  }
  if (key.includes("po pracy") || key.includes("życie") || key.includes("life")) {
    return "green";
  }
  return "blue";
}

function renderAreasView() {
  if (!areasGallery && !areasBody) {
    return;
  }

  const areas = getParaAreas();
  const mode = areasView?.value || "gallery";
  const isGallery = mode !== "list";

  if (areasCaption) {
    if (!paraItemsCache.length) {
      areasCaption.textContent = "Set token and PARA DB ID in Settings to load areas.";
    } else if (!areas.length) {
      const categories = uniqueParaCategories();
      areasCaption.textContent = categories.length
        ? `No Category Area in ${paraItemsCache.length} PARA items. Found: ${categories.join(", ")}`
        : `Loaded ${paraItemsCache.length} PARA items, but none have Category.`;
    } else {
      areasCaption.textContent = `${areas.length} areas`;
    }
  }

  areasGallery?.classList.toggle("hidden", !isGallery || !areas.length);
  areasListWrap?.classList.toggle("hidden", isGallery || !areas.length);

  if (!areas.length) {
    if (areasEmpty) {
      areasEmpty.textContent = "No areas with Category Area.";
      areasEmpty.classList.remove("hidden");
    }
    if (areasGallery) {
      areasGallery.innerHTML = "";
    }
    if (areasBody) {
      areasBody.innerHTML = "";
    }
    return;
  }

  areasEmpty?.classList.add("hidden");

  if (isGallery) {
    renderAreasGallery(areas);
    return;
  }

  renderAreasList(areas);
}

function renderAreasGallery(areas) {
  if (!areasGallery) {
    return;
  }

  areasGallery.innerHTML = "";
  const groups = groupParaAreas(areas);
  const showHeads = groups.length > 1 || Boolean(groups[0]?.name);

  for (const group of groups) {
    areasGallery.appendChild(buildAreaGroup(group.name, group.items, showHeads));
  }
}

function buildAreaGroup(name, items, showHead) {
  const section = document.createElement("section");
  section.className = "area-group is-open";

  if (showHead) {
    const head = document.createElement("button");
    head.type = "button";
    head.className = "area-group-head";

    const chip = document.createElement("span");
    chip.className = `area-group-chip is-${areaGroupTone(name)}`;
    chip.textContent = name || "No group";
    head.appendChild(chip);
    head.addEventListener("click", () => {
      section.classList.toggle("is-open");
    });
    section.appendChild(head);
  }

  const grid = document.createElement("div");
  grid.className = "area-cards";
  for (const item of items) {
    grid.appendChild(buildAreaCard(item));
  }
  section.appendChild(grid);
  return section;
}

function buildAreaCard(item) {
  const card = document.createElement("button");
  card.type = "button";
  card.className = "area-card";
  card.disabled = !item.url;
  card.title = item.title || "Untitled";

  const icon = document.createElement("span");
  icon.className = "area-card-icon";
  applyPageIcon(icon, item);

  const label = document.createElement("span");
  label.className = "area-card-title";
  label.textContent = item.title || "Untitled";

  card.append(icon, label);
  card.addEventListener("click", () => openNotionPage(item.url));
  return card;
}

function renderAreasList(areas) {
  if (!areasBody) {
    return;
  }

  areasBody.innerHTML = "";
  for (const item of areas) {
    areasBody.appendChild(buildAreaRow(item));
  }
}

function buildAreaRow(item) {
  const row = document.createElement("tr");
  const group = document.createElement("span");
  const groupName = getAreaGroupValue(item);
  group.className = `area-group-chip is-${areaGroupTone(groupName)}`;
  group.textContent = groupName || "";

  const status = document.createElement("span");
  applyStatusTone(status, item.status || "");
  status.textContent = item.status || "Empty";

  const openBtn = createIconButton("open", "Open in Notion");
  openBtn.disabled = !item.url;
  openBtn.addEventListener("click", () => openNotionPage(item.url));

  row.appendChild(wrapReadOnlyTitleTd(item.title, item));
  row.appendChild(wrapTd(group));
  row.appendChild(wrapTd(status));
  row.appendChild(wrapActionCell(openBtn));
  return row;
}

const TAB_ICONS = {
  opis: `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.4 12.4 10 3.6l2.1 1.2-6.6 8.8-2.5.4.4-2.6Z" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg>`,
  tasks: `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4.2h10M3 8h10M3 11.8h6.2" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>`,
  notes: `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.8h5.2L12 5.6v7.6H4V2.8Z" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M9.1 2.9V5.7H12" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>`,
  bookmark: `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.2 2.8h7.6v10.4L8 10.6 4.2 13.2V2.8Z" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg>`
};

const PROP_ICONS = {
  select: `<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.2" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>`,
  status: `<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.2" fill="none" stroke="currentColor" stroke-width="1.3"/><circle cx="8" cy="8" r="2" fill="currentColor"/></svg>`,
  date: `<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2.4" y="3.2" width="11.2" height="10" rx="1.4" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M2.4 6.2h11.2M5.2 2.2v2.2M10.8 2.2v2.2" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>`,
  relation: `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.2 4.2H4.4A1.6 1.6 0 0 0 2.8 5.8v4.4A1.6 1.6 0 0 0 4.4 11.8h1.8M9.8 4.2h1.8a1.6 1.6 0 0 1 1.6 1.6v4.4a1.6 1.6 0 0 1-1.6 1.6H9.8M6 8h4" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>`,
  people: `<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="5.4" r="2.1" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M3.6 12.4c.5-2.2 2.1-3.3 4.4-3.3s3.9 1.1 4.4 3.3" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>`,
  checkbox: `<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="3" width="10" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M5.2 8.1 7.1 10l3.7-4.2" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  url: `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.6 8.8a2.6 2.6 0 0 0 3.7.1l1.6-1.6a2.6 2.6 0 0 0-3.7-3.7L7.2 4.6" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/><path d="M9.4 7.2a2.6 2.6 0 0 0-3.7-.1L4.1 8.7a2.6 2.6 0 0 0 3.7 3.7l1-1" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>`,
  number: `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.2 2.8 4.6 13.2M11.4 2.8 9.8 13.2M3 6.2h10M2.6 10h10" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>`,
  text: `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.2 4.2h9.6M3.2 8h9.6M3.2 11.8h6" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>`
};

const VISIBLE_PROPERTY_COUNT = 6;
const NOTION_PILL_COLORS = ["default", "gray", "brown", "orange", "yellow", "green", "blue", "purple", "pink", "red"];

function buildProjectRow(item) {
  const row = document.createElement("tr");
  const status = document.createElement("span");
  applyStatusTone(status, item.status || "");
  status.textContent = item.status || "Empty";

  const category = document.createElement("span");
  category.textContent = item.category || "";

  const deadline = document.createElement("span");
  const formatted = formatDisplayDate(item.date);
  deadline.textContent = formatted || "";
  deadline.classList.toggle("is-empty", !formatted);

  const openBtn = createIconButton("open", "Open project");
  openBtn.addEventListener("click", () => openProjectReader(item));

  row.appendChild(wrapProjectTitleTd(item));
  row.appendChild(wrapTd(status));
  row.appendChild(wrapTd(category));
  row.appendChild(wrapTd(deadline));
  row.appendChild(wrapActionCell(openBtn));
  return row;
}

function wrapProjectTitleTd(item) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "title-open";
  button.title = item.title || "Untitled";

  const icon = document.createElement("span");
  icon.className = "page-icon";
  applyPageIcon(icon, item);

  const label = document.createElement("span");
  label.className = "title-text";
  label.textContent = item.title || "Untitled";

  button.append(icon, label);
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    openProjectReader(item);
  });
  return wrapTd(button);
}

function clearProjectReader() {
  openProjectItem = null;
  openProjectPage = null;
  projectCommentList = null;
  projectTabRequest += 1;
  projectDatabaseCache.clear();
  resetProjectEditChrome();
  projectReader.classList.add("hidden");
  projectReader.setAttribute("aria-hidden", "true");
  projectReaderOpis.replaceChildren();
  projectReaderList.replaceChildren();
  projectReaderTabs.replaceChildren();
  projectReaderCaption.textContent = "";
}

function resetProjectEditChrome() {
  projectEditMode = false;
  editProjectBtn.classList.remove("hidden");
  editProjectBtn.disabled = !openProjectPage;
  saveProjectBtn.classList.add("hidden");
  saveProjectBtn.classList.remove("is-ready");
  saveProjectBtn.disabled = true;
  cancelProjectEditBtn.classList.add("hidden");
  projectReaderTitle.classList.remove("hidden");
  projectTitleInput.classList.add("hidden");
  projectTitleInput.value = "";
}

function closeProjectReader() {
  clearProjectReader();
  openToggle(projectsToggle);
  renderActiveView();
}

async function openProjectReader(item) {
  const settings = await getSettings();
  if (!settings.token) {
    showToast("Open Settings and save your Notion token.", "fail");
    return;
  }

  closeNoteReader({ restoreNotes: false, render: false });
  openProjectItem = item;
  openProjectPage = null;
  paraDatabaseIdCache = settings.paraDatabaseId || paraDatabaseIdCache;
  resetProjectEditChrome();
  editProjectBtn.disabled = true;
  projectCommentList = null;
  projectDatabaseCache.clear();
  projectReaderTitle.textContent = item.title || "Untitled";
  projectReaderIcon.replaceChildren();
  applyPageIcon(projectReaderIcon, item);
  projectReaderTabs.replaceChildren();
  projectReaderOpis.replaceChildren();
  projectReaderList.replaceChildren();
  projectReaderList.classList.add("hidden");
  projectReaderOpis.classList.remove("hidden");
  projectReaderCaption.textContent = "Loading project...";

  if (item.url) {
    projectReaderNotionLink.href = item.url;
    projectReaderNotionLink.classList.remove("hidden");
  } else {
    projectReaderNotionLink.href = "#";
    projectReaderNotionLink.classList.add("hidden");
  }

  renderActiveView();

  try {
    const [page] = await Promise.all([
      fetchPageView(settings.token, item.id),
      tasksLoaded ? null : fetchAndRenderTasks(),
      notesLoaded ? null : fetchAndRenderNotes()
    ]);

    if (openProjectItem?.id !== item.id) {
      return;
    }

    openProjectPage = page;
    projectReaderTitle.textContent = page.title || item.title || "Untitled";
    applyPageIcon(projectReaderIcon, page.icon || page.iconUrl ? page : item);
    if (page.url) {
      projectReaderNotionLink.href = page.url;
      projectReaderNotionLink.classList.remove("hidden");
    }
    projectReaderCaption.textContent = "";
    editProjectBtn.disabled = false;
    renderProjectPage(page);
  } catch (error) {
    if (openProjectItem?.id !== item.id) {
      return;
    }
    projectReaderCaption.textContent = "Could not load project content.";
    showToast(error.message || "Failed to load project.", "fail");
  }
}

function collectChildDatabases(blocks, found = []) {
  for (const block of blocks || []) {
    if (block.type === "child_database") {
      found.push(block);
    }
    if (block.children?.length) {
      collectChildDatabases(block.children, found);
    }
  }
  return found;
}

function projectTabsFor(page) {
  const databases = collectChildDatabases(page.blocks);
  const findDb = (pattern) => databases.find((block) => pattern.test(normalizeChoiceLabel(block.text)));
  const tasksDb = findDb(/^(zadania|tasks?)$/);
  const notesDb = findDb(/^(notatki|notes?)$/);
  const readDb = findDb(/read.?later|do przeczytania|przeczyta/);
  const claimed = new Set([tasksDb?.id, notesDb?.id, readDb?.id].filter(Boolean));

  const tabs = [
    { id: "opis", label: "Opis", kind: "opis", icon: "opis" },
    {
      id: "zadania",
      label: tasksDb?.text || "Zadania",
      kind: "tasks",
      databaseId: tasksDb?.id || "",
      icon: "tasks"
    },
    {
      id: "notatki",
      label: notesDb?.text || "Notatki",
      kind: "notes",
      databaseId: notesDb?.id || "",
      icon: "notes"
    },
    {
      id: "read-later",
      label: readDb?.text || "Read-Later",
      kind: "readlater",
      databaseId: readDb?.id || "",
      icon: "bookmark"
    }
  ];

  for (const block of databases) {
    if (claimed.has(block.id)) {
      continue;
    }
    tabs.push({
      id: block.id,
      label: block.text || "Database",
      kind: "database",
      databaseId: block.id,
      icon: "tasks"
    });
  }

  return tabs;
}

function renderProjectPage(page) {
  const tabs = projectTabsFor(page);
  projectReaderTabs.replaceChildren();

  for (const tab of tabs) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "project-tab";
    button.dataset.tab = tab.id;
    const icon = document.createElement("span");
    icon.innerHTML = TAB_ICONS[tab.icon] || TAB_ICONS.tasks;
    button.append(icon, document.createTextNode(tab.label));
    button.addEventListener("click", () => selectProjectTab(tab));
    projectReaderTabs.appendChild(button);
  }

  selectProjectTab(tabs[0]);
}

function selectProjectTab(tab) {
  const request = ++projectTabRequest;
  projectReaderTabs.querySelectorAll(".project-tab").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.tab === tab.id);
  });

  const showingOpis = tab.kind === "opis";
  projectReaderOpis.classList.toggle("hidden", !showingOpis);
  projectReaderList.classList.toggle("hidden", showingOpis);

  if (showingOpis) {
    if (!projectReaderOpis.childElementCount && openProjectPage) {
      fillProjectOpis(openProjectPage);
    }
    return;
  }

  showProjectTabList(tab, request);
}

function fillProjectOpis(page) {
  const editing = projectEditMode;
  projectReaderOpis.replaceChildren();
  projectReaderOpis.appendChild(renderProjectProperties(page.properties || [], editing));
  projectReaderOpis.appendChild(document.createElement("hr"));
  projectReaderOpis.appendChild(renderProjectDiscussions(page));
  projectReaderOpis.appendChild(document.createElement("hr"));

  const article = document.createElement("article");
  article.className = "note-reader-body project-body";
  renderProjectBlocks(article, page.blocks || [], { openedToggle: false, editing });
  if (editing) {
    article.appendChild(createAppendField(page.id));
  } else if (!article.childElementCount) {
    const empty = document.createElement("p");
    empty.className = "note-empty-content";
    empty.textContent = "This project has no content yet.";
    article.appendChild(empty);
  }
  projectReaderOpis.appendChild(article);
}

function propertyIconName(type) {
  if (type === "status") return "status";
  if (type === "select" || type === "multi_select") return "select";
  if (type === "date" || type === "created_time" || type === "last_edited_time") return "date";
  if (type === "relation" || type === "rollup") return "relation";
  if (type === "people") return "people";
  if (type === "checkbox") return "checkbox";
  if (type === "url" || type === "email") return "url";
  if (type === "number" || type === "unique_id") return "number";
  return "text";
}

function notionPillColor(color) {
  const key = String(color || "default").toLowerCase();
  return NOTION_PILL_COLORS.includes(key) ? key : "default";
}

function formatPropertyDate(value) {
  const text = String(value || "");
  if (!text) {
    return "";
  }
  if (text.includes("→")) {
    return text
      .split("→")
      .map((part) => formatDisplayDate(part.trim()) || part.trim())
      .join(" → ");
  }
  return formatDisplayDate(text) || text;
}

function renderProjectProperties(properties, editing = false) {
  const section = document.createElement("section");
  section.className = "project-properties";

  const label = document.createElement("h3");
  label.className = "project-kicker";
  label.textContent = "Properties";
  section.appendChild(label);

  const visible = properties.slice(0, VISIBLE_PROPERTY_COUNT);
  const hidden = properties.slice(VISIBLE_PROPERTY_COUNT);
  for (const prop of visible) {
    section.appendChild(buildPropertyRow(prop, editing));
  }

  if (!hidden.length) {
    return section;
  }

  const extra = document.createElement("div");
  extra.className = editing ? "" : "hidden";
  for (const prop of hidden) {
    extra.appendChild(buildPropertyRow(prop, editing));
  }

  const button = document.createElement("button");
  button.type = "button";
  button.className = "project-more-btn";
  const syncLabel = () => {
    const open = !extra.classList.contains("hidden");
    button.textContent = open ? "Hide properties" : `${hidden.length} more properties`;
  };
  button.addEventListener("click", () => {
    extra.classList.toggle("hidden");
    syncLabel();
  });
  syncLabel();
  section.append(extra, button);
  return section;
}

function buildPropertyRow(prop, editing = false) {
  const row = document.createElement("div");
  row.className = "prop-row";

  const name = document.createElement("div");
  name.className = "prop-name";
  const icon = document.createElement("span");
  icon.className = "prop-icon";
  icon.innerHTML = PROP_ICONS[propertyIconName(prop.type)] || PROP_ICONS.text;
  const nameText = document.createElement("span");
  nameText.textContent = prop.name;
  name.append(icon, nameText);

  const value = document.createElement("div");
  value.className = "prop-value";
  const editor = editing ? buildPropertyEditor(prop) : null;
  if (editor) {
    value.appendChild(editor);
    row.append(name, value);
    return row;
  }

  if (prop.pills?.length) {
    for (const pill of prop.pills) {
      value.appendChild(buildPropertyPill(pill));
    }
  } else if (prop.href) {
    const link = document.createElement("a");
    link.href = prop.href;
    link.target = "_blank";
    link.rel = "noreferrer";
    link.textContent = prop.text || prop.href;
    value.appendChild(link);
  } else if (prop.empty) {
    const empty = document.createElement("span");
    empty.className = "prop-empty";
    empty.textContent = "Empty";
    value.appendChild(empty);
  } else if (
    prop.type === "date" ||
    prop.type === "created_time" ||
    prop.type === "last_edited_time" ||
    prop.type === "formula"
  ) {
    value.textContent = formatPropertyDate(prop.text) || prop.text;
  } else {
    value.textContent = prop.text;
  }

  row.append(name, value);
  return row;
}

function buildPropertyPill(item) {
  const pill = document.createElement("span");
  pill.className = `prop-pill is-${notionPillColor(item.color)}`;
  if (item.relation) {
    pill.classList.add("is-relation");
  }
  if (item.dot) {
    const dot = document.createElement("span");
    dot.className = "prop-dot";
    pill.appendChild(dot);
  }
  if (item.relation || item.icon || item.iconUrl) {
    const icon = document.createElement("span");
    icon.className = "page-icon";
    applyPageIcon(icon, item);
    pill.appendChild(icon);
  }
  pill.appendChild(document.createTextNode(item.label || "Untitled"));
  return pill;
}

function renderProjectDiscussions(page) {
  const section = document.createElement("section");
  const label = document.createElement("h3");
  label.className = "project-kicker";
  label.textContent = "Discussions";

  const list = document.createElement("div");
  list.className = "comment-list";
  projectCommentList = list;
  for (const comment of page.comments || []) {
    list.appendChild(buildProjectComment(comment));
  }

  const form = document.createElement("form");
  form.className = "comment-form";
  const avatar = document.createElement("span");
  avatar.className = "comment-avatar";
  avatar.textContent = page.viewerInitial || "•";
  const input = document.createElement("input");
  input.type = "text";
  input.placeholder = "Add a comment...";
  input.setAttribute("aria-label", "Add a comment");
  form.append(avatar, input);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    submitProjectComment(input);
  });

  section.append(label, list, form);
  return section;
}

function buildProjectComment(comment) {
  const row = document.createElement("div");
  row.className = "comment-row";

  const avatar = document.createElement("span");
  avatar.className = "comment-avatar";
  const author = comment.author || "Comment";
  avatar.textContent = author.trim().charAt(0).toUpperCase() || "•";

  const body = document.createElement("div");
  body.className = "comment-body";
  const meta = document.createElement("div");
  meta.className = "comment-meta";
  const when = formatPropertyDate(comment.createdTime);
  meta.textContent = when ? `${author} · ${when}` : author;
  const text = document.createElement("div");
  setMultilineText(text, comment.text || "");
  body.append(meta, text);
  row.append(avatar, body);
  return row;
}

async function submitProjectComment(input) {
  const text = input.value.trim();
  if (!text || !openProjectItem) {
    return;
  }

  const settings = await getSettings();
  if (!settings.token) {
    showToast("Open Settings and save your Notion token.", "fail");
    return;
  }

  input.disabled = true;
  try {
    const comment = await createPageComment(settings.token, openProjectItem.id, text);
    input.value = "";
    projectCommentList?.appendChild(buildProjectComment(comment));
    showToast("Comment added.", "ok");
  } catch (error) {
    showToast(error.message || "Could not add comment.", "fail");
  } finally {
    input.disabled = false;
    input.focus();
  }
}

function tasksForProject(projectId) {
  return allTasksCache.filter((task) => (task.paraRelationIds || []).includes(projectId));
}

function notesForProject(projectId) {
  return allNotesCache.filter((note) => (note.paraRelationIds || []).includes(projectId));
}

async function showProjectTabList(tab, request) {
  projectReaderList.replaceChildren();
  const loading = document.createElement("p");
  loading.className = "hint";
  loading.textContent = "Loading...";
  projectReaderList.appendChild(loading);

  try {
    const loaded = await loadProjectTabRows(tab);
    if (request !== projectTabRequest) {
      return;
    }
    renderProjectRows(loaded.rows, loaded.emptyText, loaded.hasMore);
  } catch (error) {
    if (request !== projectTabRequest) {
      return;
    }
    projectReaderList.replaceChildren();
    const message = document.createElement("p");
    message.className = "hint";
    message.textContent = "Could not load this view.";
    projectReaderList.appendChild(message);
    showToast(error.message || "Failed to load view.", "fail");
  }
}

async function loadProjectTabRows(tab) {
  const projectId = openProjectItem?.id || "";
  const emptyText =
    tab.kind === "notes"
      ? "No notes linked to this project."
      : tab.kind === "readlater"
        ? "No read-later items on this project."
        : "No tasks linked to this project.";

  if (tab.kind === "tasks") {
    const related = tasksForProject(projectId).map((task) => ({
      id: task.id,
      title: task.title,
      icon: "",
      iconUrl: "",
      status: task.status,
      date: task.doOn,
      url: task.url
    }));
    if (related.length || !tab.databaseId) {
      return { rows: related, emptyText, hasMore: false };
    }
  }

  if (tab.kind === "notes") {
    const related = notesForProject(projectId).map((note) => ({
      id: note.id,
      title: note.title,
      icon: "",
      iconUrl: "",
      status: note.status,
      date: note.date,
      url: note.url
    }));
    if (related.length || !tab.databaseId) {
      return { rows: related, emptyText, hasMore: false };
    }
  }

  if (!tab.databaseId) {
    return { rows: [], emptyText, hasMore: false };
  }

  if (!projectDatabaseCache.has(tab.databaseId)) {
    const settings = await getSettings();
    const preview = await fetchDatabasePreview(settings.token, tab.databaseId);
    projectDatabaseCache.set(tab.databaseId, preview);
  }

  const preview = projectDatabaseCache.get(tab.databaseId) || { rows: [], hasMore: false };
  return { rows: preview.rows || [], emptyText, hasMore: Boolean(preview.hasMore) };
}

function renderProjectRows(rows, emptyText, hasMore) {
  projectReaderList.replaceChildren();
  if (!rows.length) {
    const empty = document.createElement("p");
    empty.className = "hint";
    empty.textContent = emptyText;
    projectReaderList.appendChild(empty);
    return;
  }

  const wrap = document.createElement("div");
  wrap.className = "today-table-wrap";
  const table = document.createElement("table");
  table.className = "today-table";
  const head = document.createElement("thead");
  const headRow = document.createElement("tr");
  for (const label of ["Name", "Status", "Date"]) {
    const th = document.createElement("th");
    th.textContent = label;
    headRow.appendChild(th);
  }
  head.appendChild(headRow);

  const body = document.createElement("tbody");
  for (const item of rows) {
    body.appendChild(buildProjectLinkedRow(item));
  }
  table.append(head, body);
  wrap.appendChild(table);
  projectReaderList.appendChild(wrap);

  if (hasMore) {
    const more = document.createElement("p");
    more.className = "hint";
    more.textContent = "Showing the first 100 items.";
    projectReaderList.appendChild(more);
  }
}

function buildProjectLinkedRow(item) {
  const row = document.createElement("tr");
  const status = document.createElement("span");
  if (item.status) {
    applyStatusTone(status, item.status);
    status.textContent = item.status;
  } else {
    status.className = "prop-empty";
    status.textContent = "Empty";
  }

  const date = document.createElement("span");
  const formatted = formatDisplayDate(item.date);
  date.textContent = formatted || "";
  date.classList.toggle("is-empty", !formatted);

  row.appendChild(wrapReadOnlyTitleTd(item.title, item));
  row.appendChild(wrapTd(status));
  row.appendChild(wrapTd(date));
  if (item.url) {
    row.style.cursor = "pointer";
    row.addEventListener("click", () => openNotionPage(item.url));
  }
  return row;
}

function isProjectToggle(block) {
  if (!block) {
    return false;
  }
  if (block.type === "toggle") {
    return true;
  }
  return Boolean(block.toggleable) && ["heading_1", "heading_2", "heading_3"].includes(block.type);
}

function renderProjectBlocks(container, blocks, state) {
  const flags = state || { openedToggle: false };
  let index = 0;
  const items = blocks || [];

  while (index < items.length) {
    const block = items[index];

    if (block.type === "child_database") {
      index += 1;
      continue;
    }

    if (block.type === "bulleted_list_item" || block.type === "numbered_list_item") {
      const listType = block.type;
      const list = document.createElement(listType === "numbered_list_item" ? "ol" : "ul");
      while (index < items.length && items[index].type === listType) {
        const li = document.createElement("li");
        if (flags.editing) {
          li.appendChild(createProjectBlockEditor(items[index]));
        } else {
          setMultilineText(li, items[index].text || "");
        }
        if (items[index].children?.length) {
          const nested = document.createElement("div");
          renderProjectBlocks(nested, items[index].children, flags);
          if (nested.childElementCount) {
            li.appendChild(nested);
          }
        }
        list.appendChild(li);
        index += 1;
      }
      container.appendChild(list);
      continue;
    }

    if (block.type === "column_list" || block.type === "column" || block.type === "synced_block") {
      renderProjectBlocks(container, block.children || [], flags);
      index += 1;
      continue;
    }

    if (isProjectToggle(block)) {
      const open = !flags.openedToggle || flags.editing;
      flags.openedToggle = true;
      container.appendChild(createProjectToggle(block, open, flags));
      index += 1;
      continue;
    }

    if (flags.editing && isEditableProjectBlock(block)) {
      container.appendChild(createProjectBlockEditor(block));
      if (block.children?.length) {
        const nested = document.createElement("div");
        renderProjectBlocks(nested, block.children, flags);
        if (nested.childElementCount) {
          container.appendChild(nested);
        }
      }
      index += 1;
      continue;
    }

    const node = createNoteBlockNode(block);
    if (node) {
      container.appendChild(node);
    }
    index += 1;
  }
}

function createProjectToggle(block, open, flags) {
  const details = document.createElement("details");
  details.className = `notion-toggle notion-toggle-${block.type}`;
  details.open = open;

  const summary = document.createElement("summary");
  if (flags.editing) {
    summary.appendChild(createProjectBlockEditor(block));
    summary.addEventListener("click", (event) => {
      if (event.target.closest("textarea, input")) {
        event.preventDefault();
      }
    });
  } else {
    setMultilineText(summary, block.text || "Untitled");
  }

  const body = document.createElement("div");
  body.className = "notion-toggle-body";
  renderProjectBlocks(body, block.children || [], flags);
  if (flags.editing) {
    body.appendChild(createAppendField(block.id));
  }

  details.append(summary, body);
  return details;
}

function isEditableProjectBlock(block) {
  return [
    "paragraph",
    "heading_1",
    "heading_2",
    "heading_3",
    "bulleted_list_item",
    "numbered_list_item",
    "to_do",
    "toggle",
    "quote",
    "callout",
    "code"
  ].includes(block?.type);
}

function createProjectBlockEditor(block) {
  const input = document.createElement("textarea");
  input.className = `project-block-input is-${block.type}`;
  input.value = block.text || "";
  input.dataset.blockId = block.id || "";
  input.dataset.blockType = block.type;
  input.dataset.original = block.text || "";
  input.dataset.toggleable = block.toggleable ? "true" : "false";
  input.dataset.language = block.language || "";
  input.rows = Math.min(8, Math.max(1, String(block.text || "").split("\n").length));
  input.addEventListener("input", () => {
    input.rows = Math.min(8, Math.max(1, input.value.split("\n").length));
  });

  if (block.type !== "to_do") {
    return input;
  }

  const wrap = document.createElement("div");
  wrap.className = "project-todo-edit";
  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.checked = Boolean(block.checked);
  checkbox.dataset.todoCheck = "true";
  input.dataset.originalChecked = block.checked ? "true" : "false";
  wrap.append(checkbox, input);
  return wrap;
}

function createAppendField(parentId) {
  const input = document.createElement("textarea");
  input.className = "project-block-input is-paragraph is-append";
  input.placeholder = "Add a paragraph...";
  input.dataset.appendParent = parentId || "";
  input.rows = 1;
  input.addEventListener("input", () => {
    input.rows = Math.min(6, Math.max(1, input.value.split("\n").length));
  });
  return input;
}

function sameNotionId(left, right) {
  return String(left || "").replace(/-/g, "").toLowerCase() === String(right || "").replace(/-/g, "").toLowerCase();
}

function relationChoices(prop) {
  const current = (prop.pills || [])
    .filter((pill) => pill.id)
    .map((pill) => ({ id: pill.id, title: pill.label || "Untitled" }));
  const namedPara = /^para$/i.test(prop.name || "");
  const sameDatabase = prop.relationDatabaseId && paraDatabaseIdCache && sameNotionId(prop.relationDatabaseId, paraDatabaseIdCache);
  if (!namedPara && !sameDatabase) {
    return current;
  }

  const byId = new Map(current.map((item) => [item.id, item]));
  for (const item of paraItemsCache) {
    if (item?.id && !byId.has(item.id)) {
      byId.set(item.id, { id: item.id, title: item.title || "Untitled" });
    }
  }
  return [...byId.values()].sort((a, b) => a.title.localeCompare(b.title, "pl", { sensitivity: "base" }));
}

function buildPropertyEditor(prop) {
  if (!prop?.editKind || prop.editKind === "readonly") {
    return null;
  }

  if (prop.editKind === "select" || prop.editKind === "status") {
    const select = document.createElement("select");
    select.className = "prop-editor";
    stampPropertyEditor(select, prop, prop.editValue || "");
    select.appendChild(buildOption("", "Empty"));
    const options = prop.options?.length ? prop.options : [];
    for (const option of options) {
      select.appendChild(buildOption(option.name, option.name));
    }
    if (prop.editValue && ![...select.options].some((option) => option.value === prop.editValue)) {
      select.appendChild(buildOption(prop.editValue, prop.editValue));
    }
    select.value = prop.editValue || "";
    return select;
  }

  if (prop.editKind === "multi_select") {
    const box = document.createElement("div");
    box.className = "prop-checks";
    stampPropertyEditor(box, prop, [...(prop.editValue || [])].sort());
    const selected = new Set(prop.editValue || []);
    const options = prop.options?.length ? prop.options : (prop.editValue || []).map((name) => ({ name }));
    for (const option of options) {
      const label = document.createElement("label");
      const input = document.createElement("input");
      input.type = "checkbox";
      input.value = option.name;
      input.checked = selected.has(option.name);
      label.append(input, document.createTextNode(option.name));
      box.appendChild(label);
    }
    return box;
  }

  if (prop.editKind === "relation") {
    const select = document.createElement("select");
    select.className = "prop-editor";
    const ids = prop.editValue || [];
    stampPropertyEditor(select, prop, ids);
    select.appendChild(buildOption("", "Empty"));
    for (const choice of relationChoices(prop)) {
      select.appendChild(buildOption(choice.id, choice.title));
    }
    if (ids[0] && ![...select.options].some((option) => option.value === ids[0])) {
      const current = (prop.pills || []).find((pill) => pill.id === ids[0]);
      select.appendChild(buildOption(ids[0], current?.label || "Untitled"));
    }
    select.value = ids[0] || "";
    return select;
  }

  if (prop.editKind === "date") {
    const input = document.createElement("input");
    input.type = "date";
    input.className = "prop-editor";
    input.value = prop.editValue || "";
    if (prop.editEnd) {
      input.dataset.editEnd = prop.editEnd;
    }
    stampPropertyEditor(input, prop, prop.editValue || "");
    return input;
  }

  if (prop.editKind === "checkbox") {
    const input = document.createElement("input");
    input.type = "checkbox";
    input.className = "prop-editor";
    input.checked = Boolean(prop.editValue);
    stampPropertyEditor(input, prop, Boolean(prop.editValue));
    return input;
  }

  if (prop.editKind === "number") {
    const input = document.createElement("input");
    input.type = "text";
    input.inputMode = "decimal";
    input.className = "prop-editor";
    input.value = prop.editValue ?? "";
    stampPropertyEditor(input, prop, prop.editValue ?? "");
    return input;
  }

  const input = document.createElement(prop.type === "rich_text" ? "textarea" : "input");
  input.className = "prop-editor";
  if (input.tagName === "TEXTAREA") {
    input.rows = 2;
  } else if (prop.type === "url") {
    input.type = "url";
  } else {
    input.type = "text";
  }
  input.value = prop.editValue ?? "";
  stampPropertyEditor(input, prop, prop.editValue ?? "");
  return input;
}

function stampPropertyEditor(editor, prop, original) {
  editor.dataset.propName = prop.name;
  editor.dataset.propType = prop.type;
  editor.dataset.editKind = prop.editKind;
  editor.dataset.original = JSON.stringify(original);
}

function readPropertyEditor(editor) {
  const kind = editor.dataset.editKind;
  if (kind === "multi_select") {
    return [...editor.querySelectorAll("input:checked")].map((input) => input.value).sort();
  }
  if (kind === "checkbox") {
    return Boolean(editor.checked);
  }
  if (kind === "relation") {
    const picked = editor.value;
    const original = JSON.parse(editor.dataset.original || "[]");
    if (!picked) {
      return [];
    }
    if (original[0] === picked) {
      return original;
    }
    return [picked];
  }
  if (kind === "number") {
    return editor.value.trim();
  }
  return editor.value;
}

function collectChangedProperties() {
  const changed = [];
  projectReaderOpis.querySelectorAll("[data-prop-name]").forEach((editor) => {
    const current = readPropertyEditor(editor);
    const original = JSON.parse(editor.dataset.original || "null");
    if (JSON.stringify(current) === JSON.stringify(original)) {
      return;
    }
    const editEnd = editor.dataset.editEnd || "";
    changed.push({
      name: editor.dataset.propName,
      type: editor.dataset.propType,
      editValue: current,
      editEnd: editor.dataset.propType === "date" && editEnd && editEnd >= String(current || "") ? editEnd : ""
    });
  });
  return changed;
}

function collectChangedBlocks() {
  const changed = [];
  projectReaderOpis.querySelectorAll("[data-block-id]").forEach((input) => {
    const type = input.dataset.blockType;
    const checked = type === "to_do" ? Boolean(input.parentElement?.querySelector("[data-todo-check]")?.checked) : false;
    const originalChecked = input.dataset.originalChecked === "true";
    if (input.value === (input.dataset.original || "") && checked === originalChecked) {
      return;
    }
    changed.push({
      id: input.dataset.blockId,
      type,
      text: input.value,
      checked,
      toggleable: input.dataset.toggleable === "true",
      language: input.dataset.language || ""
    });
  });
  return changed;
}

function collectAppendBlocks() {
  return [...projectReaderOpis.querySelectorAll("[data-append-parent]")]
    .map((input) => ({ parentId: input.dataset.appendParent, text: input.value }))
    .filter((item) => item.parentId && item.text.trim());
}

function projectEditsDirty() {
  if (!projectEditMode || !openProjectPage) {
    return false;
  }
  if (projectTitleInput.value.trim() !== (openProjectPage.title || "")) {
    return true;
  }
  return collectChangedProperties().length > 0 || collectChangedBlocks().length > 0 || collectAppendBlocks().length > 0;
}

function syncProjectSaveState() {
  const dirty = projectEditsDirty();
  saveProjectBtn.disabled = !dirty;
  saveProjectBtn.classList.toggle("is-ready", dirty);
}

function setProjectEditMode(editing) {
  if (!openProjectPage) {
    return;
  }

  projectEditMode = Boolean(editing);
  editProjectBtn.classList.toggle("hidden", projectEditMode);
  saveProjectBtn.classList.toggle("hidden", !projectEditMode);
  cancelProjectEditBtn.classList.toggle("hidden", !projectEditMode);
  projectReaderTitle.classList.toggle("hidden", projectEditMode);
  projectTitleInput.classList.toggle("hidden", !projectEditMode);
  projectReaderOpis.classList.remove("hidden");
  projectReaderList.classList.add("hidden");
  projectReaderTabs.querySelectorAll(".project-tab").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.tab === "opis");
  });

  if (projectEditMode) {
    projectTitleInput.value = openProjectPage.title || "";
  } else {
    projectReaderTitle.textContent = openProjectPage.title || "Project";
  }

  projectReaderOpis.replaceChildren();
  fillProjectOpis(openProjectPage);
  syncProjectSaveState();
  if (projectEditMode) {
    projectTitleInput.focus();
    projectTitleInput.setSelectionRange(projectTitleInput.value.length, projectTitleInput.value.length);
  }
}

function syncProjectListItem(page) {
  const item = paraItemsCache.find((entry) => entry.id === page.id || entry.id === openProjectItem?.id);
  if (!item) {
    return;
  }

  item.title = page.title || item.title;
  const status = (page.properties || []).find((prop) => prop.type === "status" || /^status$/i.test(prop.name));
  const deadline = (page.properties || []).find((prop) => /^(deadline|termin)$/i.test(prop.name));
  const category = (page.properties || []).find((prop) => /^(category|kategoria)$/i.test(prop.name));
  if (status) {
    item.status = status.editValue || "";
  }
  if (deadline) {
    item.date = deadline.editValue || "";
  }
  if (category) {
    item.category = category.editValue || category.pills?.[0]?.label || "";
  }
  renderProjectsTable();
}

async function saveProjectEdits() {
  if (!openProjectPage || !openProjectItem) {
    return;
  }

  const title = projectTitleInput.value.trim();
  if (!title) {
    showToast("Project title is required.", "fail");
    return;
  }

  const settings = await getSettings();
  if (!settings.token) {
    showToast("Open Settings and save your Notion token.", "fail");
    return;
  }

  const pageId = openProjectPage.id;
  saveProjectBtn.disabled = true;
  projectReaderCaption.textContent = "Saving project...";

  try {
    const page = await updateProjectPage(settings.token, pageId, {
      title,
      titleChanged: title !== (openProjectPage.title || ""),
      titleProperty: openProjectPage.titleProperty || "Name",
      properties: collectChangedProperties(),
      blocks: collectChangedBlocks(),
      append: collectAppendBlocks()
    });

    if (openProjectItem?.id !== pageId && openProjectPage?.id !== pageId) {
      return;
    }

    openProjectPage = page;
    projectReaderTitle.textContent = page.title || title;
    applyPageIcon(projectReaderIcon, page.icon || page.iconUrl ? page : openProjectItem);
    syncProjectListItem(page);
    setProjectEditMode(false);
    projectReaderCaption.textContent = "";
    showToast("Project updated.", "ok");
  } catch (error) {
    projectReaderCaption.textContent = "Could not save project.";
    showToast(error.message || "Failed to save project.", "fail");
    syncProjectSaveState();
  }
}

function wrapReadOnlyTitleTd(title, item = {}) {
  const wrap = document.createElement("div");
  wrap.className = "title-cell";

  const icon = document.createElement("span");
  icon.className = "page-icon";
  applyPageIcon(icon, item);

  const label = document.createElement("span");
  label.className = "title-text";
  label.textContent = title || "Untitled";

  wrap.append(icon, label);
  return wrapTd(wrap);
}

async function loadIconAsBlob(url) {
  if (!url) {
    return "";
  }

  const response = await fetch(url, { referrerPolicy: "no-referrer" });
  if (!response.ok) {
    return "";
  }

  const blob = await response.blob();
  if (!blob || !blob.type.startsWith("image")) {
    const text = await blob.text().catch(() => "");
    if (text.includes("<svg")) {
      return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
    }
    return "";
  }

  return URL.createObjectURL(blob);
}

function themedIconUrl(url) {
  if (!url || !/notion\.so\/icons/i.test(url)) {
    return url;
  }

  try {
    const parsed = new URL(url);
    const dark = window.matchMedia?.("(prefers-color-scheme: dark)")?.matches;
    parsed.searchParams.set("mode", dark ? "dark" : "light");
    return parsed.toString();
  } catch {
    return url;
  }
}

function applyPageIcon(el, item = {}, emptyMode = "page") {
  const glyph = String(item.icon || "").trim();
  const showGlyph = Boolean(glyph) && glyph !== "🔗";

  const showFallback = () => {
    el.replaceChildren();
    if (showGlyph) {
      el.textContent = glyph;
      return;
    }
    if (emptyMode === "swatch" || emptyMode === "pink") {
      el.classList.add("page-swatch", emptyMode === "pink" ? "pink" : "green");
      return;
    }
    el.innerHTML = ICONS.page;
  };

  const iconUrls = Array.from(
    new Set([...(item.iconUrls || []), item.iconUrl].filter(Boolean).map((url) => themedIconUrl(url)))
  );

  if (iconUrls.length) {
    const img = document.createElement("img");
    let index = 0;
    img.alt = "";
    img.referrerPolicy = "no-referrer";
    img.decoding = "async";
    img.addEventListener("error", () => {
      index += 1;
      if (index < iconUrls.length) {
        img.src = iconUrls[index];
        return;
      }
      showFallback();
    });
    img.src = iconUrls[0];
    el.replaceChildren(img);
    return;
  }

  showFallback();
}

function openNotionPage(url) {
  if (!url) {
    return;
  }

  if (chrome?.tabs?.create) {
    chrome.tabs.create({ url });
    return;
  }

  window.open(url, "_blank", "noopener");
}

function sendMessage(payload) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(payload, (response) => {
      const runtimeError = chrome.runtime.lastError;
      if (runtimeError) {
        reject(new Error(runtimeError.message));
        return;
      }

      if (!response) {
        reject(new Error("No response from extension background."));
        return;
      }

      if (!response.ok) {
        reject(new Error(response.error || "Request failed."));
        return;
      }

      resolve(response);
    });
  });
}

async function getTaskSettings() {
  const settings = await getSettings();
  if (!settings.token || !settings.databaseId) {
    showToast("Open Settings and save token + task database ID.", "fail");
    return null;
  }

  return settings;
}

function mountFormatHelp() {
  const template = document.getElementById("noteFormatHelpTemplate");
  if (!template) {
    return;
  }

  [noteFormatHelp, document.getElementById("newNoteFormatHelp")].forEach((host) => {
    if (!host) {
      return;
    }

    host.replaceChildren(template.content.cloneNode(true));
  });
}

function showToast(text, type = "ok") {
  toastEl.textContent = text;
  toastEl.classList.remove("hidden", "ok", "fail");
  toastEl.classList.add(type);

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.textContent = "";
    toastEl.classList.add("hidden");
    toastEl.classList.remove("ok", "fail");
  }, 2800);
}

async function fetchAndRenderTasks() {
  const settings = await getSettings();

  if (!settings.token || !settings.databaseId) {
    allTasksCache = [];
    tasksLoaded = false;
    statusOptionsCache = [];
    populateSectionFilter([]);
    populateStatusFilter([]);
    renderFilteredTasks();
    todayCaption.textContent = "Set token and task DB ID in Settings to load tasks.";
    return;
  }

  try {
    const result = await fetchAllTasks(settings.token, settings.databaseId);

    allTasksCache = result.items || [];
    tasksLoaded = true;
    statusOptionsCache = result.statusConfig?.options || [];

    populateSectionFilter(allTasksCache);
    populateStatusFilter(allTasksCache);
    populateIdSelect(paraFilter, paraItemsCache, "PARA");
    renderFilteredTasks();
  } catch (error) {
    allTasksCache = [];
    tasksLoaded = false;
    statusOptionsCache = [];
    populateSectionFilter([]);
    populateStatusFilter([]);
    renderFilteredTasks();
    todayCaption.textContent = "Could not load tasks.";
    showToast(error.message || "Failed to fetch tasks.", "fail");
  }
}

async function fetchAndRenderNotes() {
  const settings = await getSettings();

  if (!settings.token || !settings.notesDatabaseId) {
    allNotesCache = [];
    notesLoaded = false;
    notesSchemaCache = { ...EMPTY_NOTES_SCHEMA };
    populateIdSelect(notesParaFilter, paraItemsCache, "PARA");
    renderFilteredNotes();
    notesCaption.textContent = "Set Daily Pages ID in Settings to load pages.";
    return;
  }

  try {
    const result = await fetchNotes(settings.token, settings.notesDatabaseId);

    allNotesCache = result.items || [];
    notesLoaded = true;
    notesSchemaCache = result.schema || notesSchemaCache;
    populateIdSelect(notesParaFilter, paraItemsCache, "PARA");
    renderFilteredNotes();
  } catch (error) {
    allNotesCache = [];
    notesLoaded = false;
    renderFilteredNotes();
    notesCaption.textContent = "Could not load notes.";
    showToast(error.message || "Failed to fetch notes.", "fail");
  }
}

function renderFilteredNotes() {
  const selectedParaId = notesParaFilter.value;
  const filtered = allNotesCache.filter((note) => {
    if (!matchesDateFilter(note.date, notesFilter.value)) {
      return false;
    }

    if (selectedParaId && !(note.paraRelationIds || []).includes(selectedParaId)) {
      return false;
    }

    return true;
  });

  notesCaption.textContent = "";
  renderNotesTable(filtered);
}

function renderNotesTable(items) {
  notesBody.innerHTML = "";

  if (!items || items.length === 0) {
    notesEmpty.classList.remove("hidden");
    return;
  }

  notesEmpty.classList.add("hidden");

  for (const item of items) {
    notesBody.appendChild(buildEditableNoteRow(item));
  }
}

function isNotesDateEditable() {
  return notesSchemaCache.dateType === "date";
}

function getNoteStatusOptions() {
  return uniqueNamedOptions(notesSchemaCache.statusOptions);
}

function buildNoteStatusSelect(selectedValue) {
  return buildChoiceSelect(getNoteStatusOptions(), selectedValue);
}

function buildEditableNoteRow(item) {
  const row = document.createElement("tr");

  const titleInput = createTitleInput(item.title || "", "Untitled");
  const paraSelect = buildParaSelect((item.paraRelationIds && item.paraRelationIds[0]) || "");
  const statusSelect = buildNoteStatusSelect(item.status || "");
  const dateInput = buildDateInput(item.date);
  if (!isNotesDateEditable()) {
    dateInput.querySelector("input")?.setAttribute("disabled", "true");
  }

  const saveBtn = createIconButton("save", "Save");
  saveBtn.disabled = true;

  const original = {
    title: (item.title || "").trim(),
    paraRelationId: (item.paraRelationIds && item.paraRelationIds[0]) || "",
    status: item.status || "",
    date: normalizeDateInputValue(item.date)
  };

  const current = () => ({
    title: titleInput.value.trim(),
    paraRelationId: paraSelect.value,
    status: statusSelect.value,
    date: dateInput.value
  });

  const syncSaveState = () => {
    const now = current();
    const changed =
      now.title !== original.title ||
      now.paraRelationId !== original.paraRelationId ||
      now.status !== original.status ||
      now.date !== original.date;
    saveBtn.disabled = !changed || !now.title;
  };

  [titleInput, paraSelect, statusSelect, dateInput].forEach((inputEl) => {
    inputEl.addEventListener("input", syncSaveState);
    inputEl.addEventListener("change", syncSaveState);
  });

  saveBtn.addEventListener("click", async () => {
    const settings = await getSettings();
    if (!settings.token || !settings.notesDatabaseId) {
      showToast("Open Settings and save token + Daily Pages ID.", "fail");
      return;
    }

    const nextValues = current();
    saveBtn.disabled = true;

    try {
      await sendMessage({
        type: "notion:updateNoteFields",
        token: settings.token,
        notesDatabaseId: settings.notesDatabaseId,
        pageId: item.id,
        note: {
          title: nextValues.title,
          paraRelationId: nextValues.paraRelationId,
          statusName: nextValues.status,
          date: nextValues.date
        }
      });

      showToast("Note updated.", "ok");
      await fetchAndRenderNotes();
    } catch (error) {
      showToast(error.message || "Update failed.", "fail");
      syncSaveState();
    }
  });

  const openBtn = createIconButton("open", "Open note");
  openBtn.addEventListener("click", () => {
    openNoteReader(item);
  });

  row.appendChild(wrapTitleTd(titleInput));
  row.appendChild(wrapTd(statusSelect));
  row.appendChild(wrapTd(dateInput));
  row.appendChild(wrapTd(paraSelect));
  row.appendChild(wrapActionCell(openBtn, saveBtn));

  return row;
}

async function openNoteReader(item) {
  clearProjectReader();
  const settings = await getSettings();
  if (!settings.token) {
    showToast("Open Settings and save your Notion token.", "fail");
    return;
  }

  openNoteItem = item;
  openNoteText = "";
  notesListSection.classList.add("hidden");
  noteReader.classList.remove("hidden");
  noteReader.setAttribute("aria-hidden", "false");
  noteReaderTitle.textContent = item.title || "Untitled";
  noteReaderBody.replaceChildren();
  setNoteEditMode(false);
  editNoteBtn.disabled = true;
  noteReaderCaption.textContent = "Loading note content...";
  renderActiveView();

  if (item.url) {
    noteReaderNotionLink.href = item.url;
    noteReaderNotionLink.classList.remove("hidden");
  } else {
    noteReaderNotionLink.href = "#";
    noteReaderNotionLink.classList.add("hidden");
  }

  try {
    const response = await sendMessage({
      type: "notion:fetchNoteContent",
      token: settings.token,
      pageId: item.id
    });

    showLoadedNote(response.data.blocks || [], response.data.text || "");
  } catch (error) {
    editNoteBtn.disabled = true;
    noteReaderCaption.textContent = "Could not load note content.";
    showToast(error.message || "Failed to load note content.", "fail");
  }
}

function showLoadedNote(blocks, text) {
  openNoteText = text || "";
  noteEditor.value = openNoteText;
  noteReaderCaption.textContent = "";
  noteReaderBody.replaceChildren();
  renderNoteBlocks(noteReaderBody, blocks);
  editNoteBtn.disabled = false;

  if (!noteReaderBody.childElementCount) {
    const empty = document.createElement("p");
    empty.className = "note-empty-content";
    empty.textContent = "This note has no content yet.";
    noteReaderBody.appendChild(empty);
  }
}

function setNoteEditMode(editing) {
  noteEditMode = Boolean(editing && openNoteItem);
  noteReaderBody.classList.toggle("hidden", noteEditMode);
  noteEditor.classList.toggle("hidden", !noteEditMode);
  editNoteBtn.classList.toggle("hidden", noteEditMode || !openNoteItem);
  saveNoteContentBtn.classList.toggle("hidden", !noteEditMode);
  cancelNoteEditBtn.classList.toggle("hidden", !noteEditMode);
  noteFormatHelp.classList.toggle("hidden", !noteEditMode);

  if (noteEditMode) {
    noteEditor.value = openNoteText;
    noteReaderCaption.textContent = "";
    noteEditor.focus();
    syncNoteContentSaveState();
  } else {
    noteEditor.value = openNoteText;
    if (openNoteItem) {
      noteReaderCaption.textContent = "";
    }
    syncNoteContentSaveState();
  }
}

function syncNoteContentSaveState() {
  const dirty = noteEditMode && noteEditor.value !== openNoteText;
  saveNoteContentBtn.disabled = !dirty;
  saveNoteContentBtn.classList.toggle("is-ready", dirty);
}

async function saveOpenNoteContent() {
  if (!openNoteItem) {
    return;
  }

  const settings = await getSettings();
  if (!settings.token) {
    showToast("Open Settings and save your Notion token.", "fail");
    return;
  }

  const text = noteEditor.value;
  saveNoteContentBtn.disabled = true;
  noteReaderCaption.textContent = "Saving note...";

  try {
    const response = await sendMessage({
      type: "notion:replaceNoteContent",
      token: settings.token,
      pageId: openNoteItem.id,
      text
    });

    showLoadedNote(response.data.blocks || [], response.data.text || text);
    setNoteEditMode(false);
    showToast("Note content saved.", "ok");
  } catch (error) {
    noteReaderCaption.textContent = "Could not save note content.";
    showToast(error.message || "Failed to save note content.", "fail");
  } finally {
    syncNoteContentSaveState();
  }
}

function closeNoteReader({ restoreNotes = true, render = true } = {}) {
  setNoteEditMode(false);
  openNoteItem = null;
  openNoteText = "";
  noteEditor.value = "";
  editNoteBtn.disabled = false;
  noteReader.classList.add("hidden");
  noteReader.setAttribute("aria-hidden", "true");
  notesListSection.classList.remove("hidden");
  noteReaderBody.replaceChildren();
  noteReaderCaption.textContent = "";
  if (restoreNotes) {
    openToggle(dailyPagesToggle);
  }
  if (render) {
    renderActiveView();
  }
}

function getJournalNoteName() {
  return `[${getDateString()}] `;
}

function populateNewNoteSelects() {
  populateIdSelect(newNotePara, paraItemsCache, "PARA");
  newNoteStatus.innerHTML = "";
  newNoteStatus.appendChild(buildOption("", "Status"));
  getNoteStatusOptions().forEach((value) => {
    newNoteStatus.appendChild(buildOption(value, value));
  });
}

async function openNewNoteModal() {
  const settings = await getSettings();
  if (!settings.token || !settings.notesDatabaseId) {
    showToast("Open Settings and save token + Daily Pages ID.", "fail");
    return;
  }

  populateNewNoteSelects();
  newNoteName.value = getJournalNoteName();
  newNotePara.value = "";
  newNoteStatus.value = "";
  newNoteBody.value = "";

  newNoteModal.classList.remove("hidden");
  newNoteModal.setAttribute("aria-hidden", "false");

  requestAnimationFrame(() => {
    newNoteName.focus();
    const cursor = newNoteName.value.length;
    newNoteName.setSelectionRange(cursor, cursor);
  });
}

function closeNewNoteModal() {
  newNoteModal.classList.add("hidden");
  newNoteModal.setAttribute("aria-hidden", "true");
  saveNewNoteBtn.disabled = false;
}

async function saveNewNote() {
  const settings = await getSettings();
  if (!settings.token || !settings.notesDatabaseId) {
    showToast("Open Settings and save token + Daily Pages ID.", "fail");
    return;
  }

  const title = newNoteName.value.trim() || `[${getDateString()}]`;
  const body = newNoteBody.value;
  saveNewNoteBtn.disabled = true;

  try {
    const created = await sendMessage({
      type: "notion:createNote",
      token: settings.token,
      notesDatabaseId: settings.notesDatabaseId,
      note: {
        title,
        paraRelationId: newNotePara.value,
        statusName: newNoteStatus.value,
        date: isNotesDateEditable() ? getDateString() : ""
      }
    });

    if (body.trim()) {
      await sendMessage({
        type: "notion:replaceNoteContent",
        token: settings.token,
        pageId: created.data.id,
        text: body
      });
    }

    closeNewNoteModal();
    showToast("Note created.", "ok");
    await fetchAndRenderNotes();

    const createdItem = allNotesCache.find((item) => item.id === created.data.id) || {
      id: created.data.id,
      title,
      url: created.data.url || "",
      paraRelationIds: newNotePara.value ? [newNotePara.value] : [],
      status: newNoteStatus.value,
      date: getDateString()
    };

    await openNoteReader(createdItem);
  } catch (error) {
    showToast(error.message || "Note save failed.", "fail");
    saveNewNoteBtn.disabled = false;
  }
}

function renderNoteBlocks(container, blocks) {
  let index = 0;
  const items = blocks || [];

  while (index < items.length) {
    const block = items[index];

    if (block.type === "bulleted_list_item" || block.type === "numbered_list_item") {
      const listType = block.type;
      const list = document.createElement(listType === "numbered_list_item" ? "ol" : "ul");
      while (index < items.length && items[index].type === listType) {
        list.appendChild(createListItem(items[index]));
        index += 1;
      }
      container.appendChild(list);
      continue;
    }

    const node = createNoteBlockNode(block);
    if (node) {
      container.appendChild(node);
    }
    index += 1;
  }
}

function setMultilineText(el, text) {
  el.replaceChildren();
  const lines = String(text ?? "").split("\n");

  lines.forEach((line, index) => {
    if (index > 0) {
      el.appendChild(document.createElement("br"));
    }
    el.appendChild(document.createTextNode(line));
  });
}

function createNoteBlockNode(block) {
  const type = block?.type;
  const text = block?.text || "";

  if (type === "divider") {
    return document.createElement("hr");
  }

  if (type === "table") {
    return createNoteTable(block.children || []);
  }

  if (type === "table_row") {
    return null;
  }

  if (type === "to_do") {
    const wrap = document.createElement("label");
    wrap.className = "todo-item";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = Boolean(block.checked);
    checkbox.disabled = true;
    const span = document.createElement("span");
    setMultilineText(span, text);
    wrap.appendChild(checkbox);
    wrap.appendChild(span);
    appendNoteChildren(wrap, block.children);
    return wrap;
  }

  if (type === "code") {
    const pre = document.createElement("pre");
    pre.textContent = text;
    return pre;
  }

  if (type === "quote" || type === "callout") {
    const quote = document.createElement("blockquote");
    setMultilineText(quote, text);
    appendNoteChildren(quote, block.children);
    return quote;
  }

  const headingMap = {
    heading_1: "h1",
    heading_2: "h2",
    heading_3: "h3"
  };

  const tagName = headingMap[type] || "p";
  const el = document.createElement(tagName);

  if (type === "paragraph" && !text) {
    el.className = "blank-line";
    el.appendChild(document.createElement("br"));
    return el;
  }

  setMultilineText(el, text || (type === "paragraph" ? "" : `[${type}]`));
  appendNoteChildren(el, block.children);
  return el;
}

function createListItem(block) {
  const li = document.createElement("li");
  setMultilineText(li, block.text || "");
  appendNoteChildren(li, block.children);
  return li;
}

function appendNoteChildren(parent, children) {
  if (!children || children.length === 0) {
    return;
  }

  const nested = document.createElement("div");
  renderNoteBlocks(nested, children);
  if (nested.childElementCount) {
    parent.appendChild(nested);
  }
}

function createNoteTable(rows) {
  const table = document.createElement("table");
  rows.forEach((row, index) => {
    const tr = document.createElement("tr");
    (row.cells || []).forEach((cell) => {
      const cellEl = document.createElement(index === 0 ? "th" : "td");
      setMultilineText(cellEl, cell);
      tr.appendChild(cellEl);
    });
    table.appendChild(tr);
  });
  return table.childElementCount ? table : null;
}

function isDoneStatus(status) {
  return /^(done|complete|completed)$/i.test(status || "");
}

function matchesTaskDateFilter(task, mode) {
  if (mode === "today") {
    const today = getDateString();
    const date = normalizeDateInputValue(task.doOn);
    if (date === today) {
      return true;
    }
    return Boolean(date) && date < today && !isDoneStatus(task.status);
  }

  return matchesDateFilter(task.doOn, mode);
}

function renderFilteredTasks() {
  const selectedSection = sectionFilter.value;
  const selectedStatuses = getSelectedStatuses();
  const selectedParaId = paraFilter.value;
  const sortMode = tasksSort.value;

  const filtered = allTasksCache.filter((task) => {
    if (!matchesTaskDateFilter(task, tasksFilter.value)) {
      return false;
    }

    if (selectedSection && (task.sectionDay || "") !== selectedSection) {
      return false;
    }

    if (selectedStatuses.length > 0 && !selectedStatuses.includes(task.status || "")) {
      return false;
    }

    if (selectedParaId && !(task.paraRelationIds || []).includes(selectedParaId)) {
      return false;
    }

    return true;
  });

  todayCaption.textContent =
    filtered.length === allTasksCache.length
      ? `${allTasksCache.length} tasks`
      : `${filtered.length} of ${allTasksCache.length} tasks`;
  renderTodayTasksTable(sortTasks(filtered, sortMode));
}

function sortTasks(tasks, mode) {
  const sorted = [...(tasks || [])];

  sorted.sort((a, b) => {
    if (mode === "section_asc") {
      return compareText(a.sectionDay, b.sectionDay);
    }

    if (mode === "para_asc") {
      const aParaId = (a.paraRelationIds && a.paraRelationIds[0]) || "";
      const bParaId = (b.paraRelationIds && b.paraRelationIds[0]) || "";
      const aPara = paraNameById.get(aParaId) || "";
      const bPara = paraNameById.get(bParaId) || "";
      return compareText(aPara, bPara);
    }

    if (mode === "status_asc") {
      return compareText(a.status, b.status);
    }

    const aDate = parseDateOnly(a.doOn || "");
    const bDate = parseDateOnly(b.doOn || "");

    if (!aDate && !bDate) {
      return 0;
    }

    if (!aDate) {
      return 1;
    }

    if (!bDate) {
      return -1;
    }

    const diff = aDate.getTime() - bDate.getTime();
    return mode === "do_on_desc" ? -diff : diff;
  });

  return sorted;
}

function compareText(a, b) {
  return (a || "").localeCompare(b || "", undefined, { sensitivity: "base", numeric: true });
}

function getSelectedStatuses() {
  return Array.from(selectedStatusValues);
}

function renderTodayTasksTable(items) {
  todayTasksBody.innerHTML = "";

  if (!items || items.length === 0) {
    todayEmpty.classList.remove("hidden");
  } else {
    todayEmpty.classList.add("hidden");
    for (const item of items) {
      todayTasksBody.appendChild(buildEditableTaskRow(item));
    }
  }

  todayTasksBody.appendChild(buildCreateRow());
}

function buildCreateRow() {
  const row = document.createElement("tr");
  row.className = "create-row";

  const titleInput = createTitleInput("", "New task");
  const sectionSelect = buildSectionSelect("", "Sekcja dnia");
  const paraSelect = buildParaSelect("");
  paraSelect.options[0].textContent = "Empty";
  const statusSelect = buildStatusSelect(getDefaultTaskStatus());
  const dueInput = buildDateInput(getDateString());

  const saveBtn = createIconButton("save", "Save");
  saveBtn.disabled = true;

  const allRequiredInputs = [titleInput, sectionSelect, paraSelect];
  const syncSaveState = () => {
    const isReady = allRequiredInputs.every((el) => el.value.trim());
    saveBtn.disabled = !isReady;
  };

  for (const inputEl of allRequiredInputs) {
    inputEl.addEventListener("input", syncSaveState);
    inputEl.addEventListener("change", syncSaveState);
  }

  saveBtn.addEventListener("click", async () => {
    const settings = await getTaskSettings();
    if (!settings) {
      return;
    }

    saveBtn.disabled = true;

    try {
      await sendMessage({
        type: "notion:createTask",
        token: settings.token,
        databaseId: settings.databaseId,
        task: {
          sectionDay: sectionSelect.value,
          title: titleInput.value.trim(),
          paraRelationId: paraSelect.value,
          dueDate: dueInput.value || getDateString(),
          statusName: statusSelect.value.trim() || getDefaultTaskStatus()
        }
      });

      showToast("Task created.", "ok");
      await fetchAndRenderTasks();
    } catch (error) {
      showToast(error.message || "Task save failed.", "fail");
      syncSaveState();
    }
  });

  row.appendChild(wrapTitleTd(titleInput, true));
  row.appendChild(wrapTd(statusSelect));
  row.appendChild(wrapTd(dueInput));
  row.appendChild(wrapTd(sectionSelect));
  row.appendChild(wrapTd(paraSelect));
  row.appendChild(wrapActionCell(saveBtn));

  return row;
}

function buildEditableTaskRow(item) {
  const row = document.createElement("tr");

  const titleInput = createTitleInput(item.title || "", "Untitled");
  const sectionSelect = buildSectionSelect(item.sectionDay || "");
  const paraSelect = buildParaSelect((item.paraRelationIds && item.paraRelationIds[0]) || "");
  const statusSelect = buildStatusSelect(item.status || "");
  const dueInput = buildDateInput(item.doOn);

  const saveBtn = createIconButton("save", "Save");
  saveBtn.disabled = true;

  const original = {
    sectionDay: item.sectionDay || "",
    title: (item.title || "").trim(),
    paraRelationId: (item.paraRelationIds && item.paraRelationIds[0]) || "",
    status: item.status || "",
    dueDate: normalizeDateInputValue(item.doOn)
  };

  const current = () => ({
    sectionDay: sectionSelect.value,
    title: titleInput.value.trim(),
    paraRelationId: paraSelect.value,
    status: statusSelect.value,
    dueDate: dueInput.value
  });

  const syncSaveState = () => {
    const now = current();
    const changed =
      now.sectionDay !== original.sectionDay ||
      now.title !== original.title ||
      now.paraRelationId !== original.paraRelationId ||
      now.status !== original.status ||
      now.dueDate !== original.dueDate;

    saveBtn.disabled = !changed || !now.title || !now.status;
  };

  [titleInput, sectionSelect, paraSelect, statusSelect, dueInput].forEach((inputEl) => {
    inputEl.addEventListener("input", syncSaveState);
    inputEl.addEventListener("change", syncSaveState);
  });

  saveBtn.addEventListener("click", async () => {
    const settings = await getTaskSettings();
    if (!settings) {
      return;
    }

    const nextValues = current();
    saveBtn.disabled = true;

    try {
      await sendMessage({
        type: "notion:updateTaskFields",
        token: settings.token,
        databaseId: settings.databaseId,
        pageId: item.id,
        task: {
          title: nextValues.title,
          sectionDay: nextValues.sectionDay,
          paraRelationId: nextValues.paraRelationId,
          statusName: nextValues.status,
          dueDate: nextValues.dueDate
        }
      });

      showToast("Task updated.", "ok");
      await fetchAndRenderTasks();
    } catch (error) {
      showToast(error.message || "Update failed.", "fail");
      syncSaveState();
    }
  });

  const postponeBtn = createIconButton("postpone", "Postpone 1 day");
  postponeBtn.addEventListener("click", async () => {
    const settings = await getTaskSettings();
    if (!settings) {
      return;
    }

    postponeBtn.disabled = true;

    try {
      await sendMessage({
        type: "notion:postponeTask",
        token: settings.token,
        databaseId: settings.databaseId,
        pageId: item.id,
        task: {
          dueDate: dueInput.value || item.doOn,
          counter: item.counter
        }
      });

      showToast("Task postponed by 1 day.", "ok");
      await fetchAndRenderTasks();
    } catch (error) {
      showToast(error.message || "Postpone failed.", "fail");
      postponeBtn.disabled = false;
    }
  });

  applyPostponeHighlight(row, item.counter);

  row.appendChild(wrapTitleTd(titleInput));
  row.appendChild(wrapTd(statusSelect));
  row.appendChild(wrapTd(dueInput));
  row.appendChild(wrapTd(sectionSelect));
  row.appendChild(wrapTd(paraSelect));
  row.appendChild(wrapActionCell(postponeBtn, saveBtn));

  return row;
}

function applyPostponeHighlight(row, counter) {
  row.classList.remove("postpone-warn", "postpone-alert");

  const highlightClass = postponeHighlightClass(counter);
  if (highlightClass) {
    row.classList.add(highlightClass);
  }
}

function postponeHighlightClass(counter) {
  const value = Number(counter) || 0;

  if (value > POSTPONE_HIGHLIGHT.alertAfter) {
    return "postpone-alert";
  }

  if (value > POSTPONE_HIGHLIGHT.warnAfter) {
    return "postpone-warn";
  }

  return "";
}

function wrapTd(child) {
  const td = document.createElement("td");
  td.appendChild(child);
  return td;
}

function createTitleInput(value, placeholder) {
  const input = document.createElement("input");
  input.type = "text";
  input.className = "title-input";
  input.value = value;
  input.placeholder = placeholder;
  return input;
}

function wrapTitleTd(input, isCreate = false) {
  const wrap = document.createElement("div");
  wrap.className = "title-cell";

  const icon = document.createElement("span");
  icon.className = "page-icon";
  icon.innerHTML = isCreate ? ICONS.plus : ICONS.page;

  wrap.append(icon, input);
  return wrapTd(wrap);
}

function formatDisplayDate(value) {
  const date = parseDateOnly(value);
  if (!date) {
    return "";
  }

  return date.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric"
  });
}

function openDatePicker(input) {
  if (input.disabled || typeof input.showPicker !== "function") {
    return;
  }

  try {
    input.showPicker();
  } catch {
    input.focus();
  }
}

function buildDateInput(value) {
  const wrap = document.createElement("div");
  wrap.className = "date-cell";

  const input = document.createElement("input");
  input.type = "date";
  input.className = "date-input";
  input.value = normalizeDateInputValue(value);

  const label = document.createElement("span");
  label.className = "date-label";

  const syncLabel = () => {
    const formatted = formatDisplayDate(input.value);
    label.textContent = formatted || "Empty";
    label.classList.toggle("is-empty", !formatted);
  };

  const publish = (type) => {
    syncLabel();
    wrap.dispatchEvent(new Event(type, { bubbles: true }));
  };

  input.addEventListener("input", () => publish("input"));
  input.addEventListener("change", () => publish("change"));
  wrap.addEventListener("click", () => openDatePicker(input));

  Object.defineProperty(wrap, "value", {
    get() {
      return input.value;
    },
    set(next) {
      input.value = next || "";
      syncLabel();
    }
  });

  syncLabel();
  wrap.append(label, input);
  return wrap;
}

function getStatusToneClass(value) {
  const key = (value || "").toLowerCase();
  if (key.includes("progress")) {
    return "token-status-progress";
  }
  if (key.includes("wait")) {
    return "token-status-waiting";
  }
  if (key.includes("done") || key.includes("complete")) {
    return "token-status-done";
  }
  if (key.includes("not start") || key.includes("to-do") || key.includes("todo") || key.includes("to do")) {
    return "token-status-todo";
  }
  return "token-status-default";
}

function applyStatusTone(el, value) {
  el.classList.remove(...STATUS_TONE_CLASSES);
  el.classList.add("status-select", getStatusToneClass(value));
}

function createIconButton(action, label) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = `icon-btn icon-btn-${action}`;
  btn.setAttribute("aria-label", label);
  btn.title = label;
  btn.innerHTML = ICONS[action];
  return btn;
}

function wrapActionCell(...buttons) {
  const actions = document.createElement("div");
  actions.className = "row-actions";
  buttons.forEach((btn) => actions.appendChild(btn));
  return wrapTd(actions);
}

function getSectionTheme(value) {
  return SECTION_DAY_THEMES[value] || "section-tone-default";
}

function applySectionTone(el, value) {
  el.classList.remove(...SECTION_THEME_CLASSES);
  el.classList.add(getSectionTheme(value));
}

function closeSectionDropdowns(exceptRoot = null) {
  document.querySelectorAll(".section-dropdown.is-open").forEach((root) => {
    if (root !== exceptRoot) {
      root._closeSectionMenu?.();
    }
  });
}

function positionSectionMenu(trigger, menu) {
  const rect = trigger.getBoundingClientRect();
  const menuWidth = Math.max(rect.width, 210);
  const left = Math.min(rect.left, window.innerWidth - menuWidth - 8);

  menu.style.left = `${Math.max(8, left)}px`;
  menu.style.top = `${rect.bottom + 4}px`;
  menu.style.width = `${menuWidth}px`;
}

function buildSectionSelect(selectedValue, emptyLabel = "Empty") {
  const root = document.createElement("div");
  root.className = "section-dropdown";

  let currentValue = selectedValue || "";
  const choices = [{ value: "", label: emptyLabel }, ...SECTION_DAY_OPTIONS.map((value) => ({ value, label: value }))];

  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "section-select";
  trigger.setAttribute("aria-haspopup", "listbox");
  trigger.setAttribute("aria-expanded", "false");

  const menu = document.createElement("div");
  menu.className = "section-dropdown-menu hidden";
  menu.setAttribute("role", "listbox");

  const syncTrigger = () => {
    const selected = choices.find((choice) => choice.value === currentValue) || choices[0];
    trigger.textContent = selected.label;
    applySectionTone(trigger, currentValue);
  };

  const emitChange = () => {
    root.dispatchEvent(new Event("input", { bubbles: true }));
    root.dispatchEvent(new Event("change", { bubbles: true }));
  };

  const closeMenu = () => {
    menu.classList.add("hidden");
    root.classList.remove("is-open");
    trigger.setAttribute("aria-expanded", "false");
    if (menu.parentElement === document.body) {
      menu.remove();
    }
  };

  const openMenu = () => {
    closeStatusMenu();
    closeSectionDropdowns(root);
    document.body.appendChild(menu);
    menu.classList.remove("hidden");
    root.classList.add("is-open");
    trigger.setAttribute("aria-expanded", "true");
    positionSectionMenu(trigger, menu);
  };

  choices.forEach((choice) => {
    const optionBtn = document.createElement("button");
    optionBtn.type = "button";
    optionBtn.className = "section-option";
    optionBtn.setAttribute("role", "option");
    optionBtn.dataset.value = choice.value;
    optionBtn.textContent = choice.label;
    applySectionTone(optionBtn, choice.value);

    optionBtn.addEventListener("click", (event) => {
      event.stopPropagation();
      currentValue = choice.value;
      syncTrigger();
      closeMenu();
      emitChange();
    });

    menu.appendChild(optionBtn);
  });

  trigger.addEventListener("click", (event) => {
    event.stopPropagation();
    if (root.classList.contains("is-open")) {
      closeMenu();
      return;
    }
    openMenu();
  });

  menu.addEventListener("click", (event) => event.stopPropagation());

  Object.defineProperty(root, "value", {
    get() {
      return currentValue;
    },
    set(next) {
      currentValue = next || "";
      syncTrigger();
    }
  });

  root._closeSectionMenu = closeMenu;
  syncTrigger();
  root.appendChild(trigger);
  return root;
}

function buildParaSelect(selectedValue) {
  const select = document.createElement("select");
  select.className = "para-select";
  select.appendChild(buildOption("", "Empty"));

  for (const item of paraItemsCache) {
    select.appendChild(buildOption(item.id, formatParaLabel(item)));
  }

  if (selectedValue) {
    select.value = selectedValue;
  }

  return select;
}

function buildStatusSelect(selectedValue) {
  return buildChoiceSelect(getStatusOptions(), selectedValue);
}

function uniqueNamedOptions(values) {
  const options = Array.from(new Set((values || []).filter(Boolean)));
  return options.length ? options : DEFAULT_STATUS_OPTIONS;
}

function buildChoiceSelect(options, selectedValue) {
  const select = document.createElement("select");
  select.className = "status-select";

  for (const value of options) {
    select.appendChild(buildOption(value, value));
  }

  if (selectedValue && !options.includes(selectedValue)) {
    select.appendChild(buildOption(selectedValue, selectedValue));
  }

  if (selectedValue) {
    select.value = selectedValue;
  }

  applyStatusTone(select, select.value);
  select.addEventListener("change", () => applyStatusTone(select, select.value));

  return select;
}

function buildOption(value, label) {
  const option = document.createElement("option");
  option.value = value;
  option.textContent = label;
  return option;
}

function getStatusOptions() {
  return uniqueNamedOptions(statusOptionsCache);
}

function getDefaultTaskStatus() {
  const options = getStatusOptions();
  const notStarted = options.find((value) => value.toLowerCase() === "not started");
  return notStarted || options[0] || "Not started";
}

function populateSectionFilter(tasks) {
  const previous = sectionFilter.value;
  const sections = Array.from(
    new Set([
      ...SECTION_DAY_OPTIONS,
      ...(tasks || []).map((task) => task.sectionDay).filter((value) => Boolean(value))
    ])
  ).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  sectionFilter.innerHTML = "";
  sectionFilter.appendChild(buildOption("", "Sekcja dnia"));
  sections.forEach((value) => sectionFilter.appendChild(buildOption(value, value)));

  if (sections.includes(previous)) {
    sectionFilter.value = previous;
  }
  syncFilterChipState(sectionFilter);
}

function populateStatusFilter(tasks) {
  const previous = new Set(getSelectedStatuses());
  const statuses = Array.from(
    new Set([
      ...getStatusOptions(),
      ...(tasks || []).map((task) => task.status).filter((value) => Boolean(value))
    ])
  ).sort((a, b) => a.localeCompare(b));

  selectedStatusValues = new Set(Array.from(previous).filter((value) => statuses.includes(value)));
  statusFilterMenu.innerHTML = "";

  for (const value of statuses) {
    const label = document.createElement("label");
    label.className = "multi-option";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.value = value;
    checkbox.checked = selectedStatusValues.has(value);

    const text = document.createElement("span");
    text.textContent = value;

    label.appendChild(checkbox);
    label.appendChild(text);
    statusFilterMenu.appendChild(label);
  }

  updateStatusFilterButtonLabel();
}

function positionStatusMenu() {
  const rect = statusFilterBtn.getBoundingClientRect();
  const menuWidth = Math.max(rect.width, 220);
  const left = Math.min(rect.left, window.innerWidth - menuWidth - 8);

  statusFilterMenu.style.position = "fixed";
  statusFilterMenu.style.left = `${Math.max(8, left)}px`;
  statusFilterMenu.style.top = `${rect.bottom + 4}px`;
  statusFilterMenu.style.width = `${menuWidth}px`;
  statusFilterMenu.style.zIndex = "50";
}

function toggleStatusMenu() {
  const isOpen = !statusFilterMenu.classList.contains("hidden");
  if (isOpen) {
    closeStatusMenu();
    return;
  }

  closeSectionDropdowns();
  document.body.appendChild(statusFilterMenu);
  statusFilterMenu.classList.remove("hidden");
  statusFilterBtn.setAttribute("aria-expanded", "true");
  positionStatusMenu();
}

function closeStatusMenu() {
  statusFilterMenu.classList.add("hidden");
  statusFilterBtn.setAttribute("aria-expanded", "false");
  if (statusFilterDropdown && statusFilterMenu.parentElement === document.body) {
    statusFilterDropdown.appendChild(statusFilterMenu);
  }
}

function updateStatusFilterButtonLabel() {
  const selected = getSelectedStatuses();
  statusFilterBtn.classList.toggle("is-filled", selected.length > 0);
  if (selected.length === 0) {
    statusFilterBtn.textContent = "Status";
    return;
  }

  statusFilterBtn.textContent = `Status: ${selected.join(", ")}`;
}

function syncFilterChipState(selectEl) {
  selectEl.classList.toggle("is-filled", Boolean(selectEl.value));
}

function bindViewTabs(nav, selectEl, onChange) {
  if (!nav || !selectEl) {
    return;
  }

  nav.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-filter]");
    if (!btn || !nav.contains(btn)) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    const next = btn.getAttribute("data-filter") || "";
    selectEl.value = next;
    nav.querySelectorAll(".view-tab").forEach((tab) => {
      tab.classList.toggle("is-active", tab === btn);
    });
    onChange();
  });
}

function closeDbMenu() {}

function focusCreateRow() {
  const input = document.querySelector(".create-row .title-input");
  if (!input) {
    return;
  }

  input.focus();
  input.scrollIntoView({ block: "nearest" });
}

function populateIdSelect(selectEl, items, emptyLabel) {
  const previous = selectEl.value;
  selectEl.innerHTML = "";
  selectEl.appendChild(buildOption("", emptyLabel));

  (items || []).forEach((item) => {
    selectEl.appendChild(buildOption(item.id, formatParaLabel(item)));
  });

  if ((items || []).some((entry) => entry.id === previous)) {
    selectEl.value = previous;
  }
  syncFilterChipState(selectEl);
}

function formatParaLabel(item) {
  const icon = item?.icon?.trim();
  const title = item?.title || "Untitled";
  return icon ? `${icon} ${title}` : title;
}
