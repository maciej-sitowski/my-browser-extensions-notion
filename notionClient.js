import { getDateString, nextPostponeState } from "./dates.js";

const NOTION_BASE_URL = "https://api.notion.com/v1";
const NOTION_VERSION = "2022-06-28";

function buildHeaders(token) {
  return {
    Authorization: `Bearer ${token}`,
    "Notion-Version": NOTION_VERSION,
    "Content-Type": "application/json"
  };
}

async function wait(ms) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function notionRequest(path, options = {}, token, attempt = 0) {
  if (!token) {
    throw new Error("Token is missing. Save your Notion token first.");
  }

  const response = await fetch(`${NOTION_BASE_URL}${path}`, {
    ...options,
    headers: {
      ...buildHeaders(token),
      ...(options.headers || {})
    }
  });

  const text = await response.text();
  let data;

  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error("Notion API returned non-JSON response.");
  }

  if (!response.ok) {
    let message = data?.message || `Notion API error (${response.status}).`;

    if (response.status === 401 || response.status === 403) {
      message = "Unauthorized token. Check token and workspace access.";
    } else if (response.status === 404) {
      message = data?.message || "Not found or not shared with the integration.";
    } else if (response.status === 429) {
      if (attempt < 4) {
        await wait(400 * (attempt + 1));
        return notionRequest(path, options, token, attempt + 1);
      }
      message = "Rate limited by Notion. Wait and retry.";
    }

    throw new Error(message);
  }

  return data;
}

async function queryDatabaseAll(token, databaseId, queryBody = {}) {
  const results = [];
  let cursor = "";
  let pages = 0;
  const maxPages = 50;

  while (pages < maxPages) {
    pages += 1;
    const body = {
      ...queryBody,
      page_size: 100
    };
    if (cursor) {
      body.start_cursor = cursor;
    }

    const payload = await notionRequest(
      `/databases/${databaseId}/query`,
      {
        method: "POST",
        body: JSON.stringify(body)
      },
      token
    );

    results.push(...(payload.results || []));

    if (!payload.has_more || !payload.next_cursor) {
      break;
    }

    cursor = payload.next_cursor;
  }

  return results;
}

function extractTitle(item) {
  if (!item || typeof item !== "object") {
    return "Untitled";
  }

  if (item.object === "page") {
    const titleProp = item.properties
      ? Object.values(item.properties).find((prop) => prop?.type === "title")
      : undefined;
    const title = titleProp?.title?.map((t) => t.plain_text).join("").trim();
    return title || "Untitled page";
  }

  if (item.object === "database") {
    const title = item.title?.map((t) => t.plain_text).join("").trim();
    return title || "Untitled database";
  }

  return item.name || "Untitled";
}

function notionNativeIconSlugs(name) {
  const raw = String(name || "")
    .trim()
    .toLowerCase();
  if (!raw) {
    return [];
  }

  return Array.from(
    new Set([raw.replace(/[\s_]+/g, "-"), raw.replace(/[\s-]+/g, "_"), raw])
  );
}

function notionNativeIconUrl(name, color) {
  const urls = notionNativeIconUrls(name, color);
  return urls[0] || "";
}

function notionNativeIconUrls(name, color) {
  const tone =
    String(color || "gray")
      .trim()
      .toLowerCase()
      .replace(/[\s_-]+/g, "") || "gray";
  const urls = [];
  for (const slug of notionNativeIconSlugs(name)) {
    urls.push(`https://www.notion.so/icons/${slug}_${tone}.svg`);
  }
  return urls;
}

function extractIcon(icon) {
  if (!icon || typeof icon !== "object") {
    return { emoji: "", url: "" };
  }

  if (icon.type === "emoji") {
    return { emoji: icon.emoji || "", url: "" };
  }

  if (icon.type === "icon") {
    const spec = icon.icon && typeof icon.icon === "object" ? icon.icon : {};
    const name = spec.name || icon.name;
    const color = spec.color || icon.color;
    const urls = notionNativeIconUrls(name, color);
    return {
      emoji: "",
      url: urls[0] || "",
      urls
    };
  }

  if (icon.type === "external") {
    return { emoji: "", url: icon.external?.url || "" };
  }

  if (icon.type === "file") {
    return { emoji: "", url: icon.file?.url || "" };
  }

  if (icon.type === "custom_emoji") {
    return { emoji: "", url: icon.custom_emoji?.url || "" };
  }

  const url =
    icon.external?.url ||
    icon.file?.url ||
    icon.custom_emoji?.url ||
    notionNativeIconUrl(icon.icon?.name || icon.name, icon.icon?.color || icon.color) ||
    icon.url ||
    "";
  return { emoji: icon.emoji || "", url };
}

function extractIconLabel(icon) {
  return extractIcon(icon).emoji;
}

function iconFields(icon) {
  const extracted = extractIcon(icon);
  const iconUrls = Array.from(
    new Set([...(extracted.urls || []), extracted.url].filter(Boolean))
  );
  return {
    icon: extracted.emoji,
    iconUrl: iconUrls[0] || extracted.url,
    iconUrls
  };
}

export async function testConnection(token) {
  const me = await notionRequest("/users/me", { method: "GET" }, token);
  return {
    ok: true,
    user: {
      id: me.id,
      name: me.name || me.bot?.owner?.user?.name || "unknown"
    }
  };
}

export async function fetchInitialData(token) {
  const payload = await notionRequest(
    "/search",
    {
      method: "POST",
      body: JSON.stringify({ page_size: 5 })
    },
    token
  );

  const items = (payload.results || []).slice(0, 5).map((item) => ({
    id: item.id,
    object: item.object,
    title: extractTitle(item),
    url: item.url || ""
  }));

  return {
    ok: true,
    count: items.length,
    items
  };
}

export async function createTask(token, databaseId, task) {
  if (!databaseId) {
    throw new Error("Database ID missing. Open settings and save your database ID.");
  }

  const title = task?.title?.trim();
  if (!title) {
    throw new Error("Task title is required.");
  }

  const dueDate = task?.dueDate?.trim() || getDateString();
  const sectionDay = task?.sectionDay?.trim();
  const paraRelationId = task?.paraRelationId?.trim();
  const statusName = task?.statusName?.trim() || "Not started";

  const properties = {
    Name: {
      title: [{ text: { content: title } }]
    }
  };

  if (dueDate) {
    properties["Do on"] = {
      date: { start: dueDate }
    };
  }

  if (sectionDay) {
    properties["Sekcja dnia"] = {
      select: { name: sectionDay }
    };
  }

  if (paraRelationId) {
    properties.PARA = {
      relation: [{ id: paraRelationId }]
    };
  }

  if (statusName) {
    const statusConfig = await getStatusPropertyConfig(token, databaseId);
    assignStatusProperty(properties, statusConfig, statusName);
  }

  const body = {
    parent: { database_id: databaseId },
    properties
  };

  const payload = await notionRequest(
    "/pages",
    {
      method: "POST",
      body: JSON.stringify(body)
    },
    token
  );

  return {
    ok: true,
    id: payload.id,
    url: payload.url || "",
    createdTime: payload.created_time || ""
  };
}

function findTitleFromProperties(properties) {
  if (!properties || typeof properties !== "object") {
    return "Untitled";
  }

  const titleProp = Object.values(properties).find((prop) => prop?.type === "title");
  const title = titleProp?.title?.map((part) => part.plain_text).join("").trim();
  return title || "Untitled";
}

function pickTextProperty(properties, key) {
  const prop = properties?.[key];
  if (!prop) {
    return "";
  }

  if (prop.type === "select") {
    return prop.select?.name || "";
  }

  if (prop.type === "status") {
    return prop.status?.name || "";
  }

  if (prop.type === "multi_select") {
    return (prop.multi_select || []).map((option) => option.name).filter(Boolean).join(", ");
  }

  if (prop.type === "rich_text") {
    return prop.rich_text?.map((part) => part.plain_text).join("") || "";
  }

  if (prop.type === "title") {
    return prop.title?.map((part) => part.plain_text).join("") || "";
  }

  if (prop.type === "formula" && prop.formula?.type === "string") {
    return prop.formula.string || "";
  }

  if (prop.type === "rollup") {
    const rollup = prop.rollup;
    if (rollup?.type === "string") {
      return rollup.string || "";
    }
    if (rollup?.type === "array") {
      return (rollup.array || [])
        .map((item) => {
          if (item.type === "select") {
            return item.select?.name || "";
          }
          if (item.type === "status") {
            return item.status?.name || "";
          }
          if (item.type === "title") {
            return item.title?.map((part) => part.plain_text).join("") || "";
          }
          if (item.type === "rich_text") {
            return item.rich_text?.map((part) => part.plain_text).join("") || "";
          }
          if (item.type === "multi_select") {
            return (item.multi_select || []).map((option) => option.name).filter(Boolean).join(", ");
          }
          return "";
        })
        .filter(Boolean)
        .join(", ");
    }
  }

  return "";
}

function findPropertyName(properties, preferredName, namePattern) {
  if (properties?.[preferredName]) {
    return preferredName;
  }

  const match = Object.entries(properties || {}).find(([name]) => namePattern.test(name));
  return match?.[0] || preferredName;
}

function pickNamedChoices(properties) {
  const choices = {};
  for (const [name, prop] of Object.entries(properties || {})) {
    if (!prop) {
      continue;
    }
    if (prop.type === "select" || prop.type === "status" || prop.type === "multi_select") {
      const value = pickTextProperty(properties, name);
      if (value) {
        choices[name] = value;
      }
    }
  }
  return choices;
}

function mapParaItem(row) {
  const properties = row.properties || {};
  const categoryKey = findPropertyName(properties, "Category", /categor(y|ies)|kategor/i);
  const statusKey = findPropertyName(properties, "Status", /^status$/i);
  const dateKey = findPropertyName(properties, "Deadline", /deadline|termin|^due$|due date|target date|end date|^date$/i);
  let groupKey = findPropertyName(
    properties,
    "Group",
    /group|context|kontekst|sfera|domain|domena|życie|zycie|life area/i
  );
  if (groupKey === categoryKey || groupKey === statusKey) {
    groupKey = "";
  }

  return {
    id: row.id,
    title: findTitleFromProperties(properties),
    ...iconFields(row.icon),
    category: pickTextProperty(properties, categoryKey),
    status: pickTextProperty(properties, statusKey),
    date: pickDateLikeProperty(properties, dateKey),
    group: pickTextProperty(properties, groupKey),
    choices: pickNamedChoices(properties),
    url: row.url || ""
  };
}

export async function fetchParaInstances(token, paraDatabaseId) {
  if (!paraDatabaseId) {
    throw new Error("PARA database ID missing. Save it in Settings.");
  }

  const rows = await queryDatabaseAll(token, paraDatabaseId);
  const items = rows.map((row) => mapParaItem(row));

  return {
    ok: true,
    count: items.length,
    items
  };
}

function mapWeeklyReviewItem(row) {
  const properties = row.properties || {};
  const dateKey = findPropertyName(properties, "Date", /week|^date$|deadline|termin/i);
  const checkboxKey = findPropertyName(properties, "Done", /^(done|complete|completed|checked|checkbox)$/i);
  const checkboxProp = properties[checkboxKey];

  return {
    id: row.id,
    title: findTitleFromProperties(properties),
    ...iconFields(row.icon),
    date: pickDateLikeProperty(properties, dateKey),
    checked: checkboxProp?.type === "checkbox" ? Boolean(checkboxProp.checkbox) : false,
    url: row.url || notionPageUrl(row.id)
  };
}

function normalizeNotionId(value) {
  const raw = String(value || "").trim();
  if (!raw) {
    return "";
  }

  const dashed = raw.match(/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/);
  if (dashed) {
    return dashed[0].toLowerCase();
  }

  const compact = raw.match(/[0-9a-fA-F]{32}/);
  if (!compact) {
    return raw;
  }

  const id = compact[0].toLowerCase();
  return `${id.slice(0, 8)}-${id.slice(8, 12)}-${id.slice(12, 16)}-${id.slice(16, 20)}-${id.slice(20)}`;
}

function notionPageUrl(id) {
  if (!id) {
    return "";
  }
  return `https://www.notion.so/${String(id).replace(/-/g, "")}`;
}

function shouldTryWeeklyReviewPage(error) {
  const message = error?.message || "";
  return /not found|could not find|not a database|is not a database|404|400|validation_error/i.test(message);
}

async function listBlockChildrenAll(token, blockId) {
  const results = [];
  let cursor = "";
  let pages = 0;

  while (pages < 20) {
    pages += 1;
    const params = new URLSearchParams({ page_size: "100" });
    if (cursor) {
      params.set("start_cursor", cursor);
    }

    const payload = await notionRequest(
      `/blocks/${blockId}/children?${params.toString()}`,
      { method: "GET" },
      token
    );

    results.push(...(payload.results || []));
    if (!payload.has_more || !payload.next_cursor) {
      break;
    }
    cursor = payload.next_cursor;
  }

  return results;
}

async function hydrateReviewPage(token, pageId, fallbackTitle) {
  try {
    const page = await notionRequest(`/pages/${pageId}`, { method: "GET" }, token);
    return {
      id: page.id,
      title: findTitleFromProperties(page.properties || {}) || fallbackTitle || "Untitled",
      ...iconFields(page.icon),
      date: "",
      checked: false,
      url: page.url || notionPageUrl(page.id)
    };
  } catch {
    return {
      id: pageId,
      title: fallbackTitle || "Untitled",
      icon: "",
      iconUrl: "",
      date: "",
      checked: false,
      url: notionPageUrl(pageId)
    };
  }
}

async function collectReviewItemsFromPage(token, pageId, depth = 0) {
  if (depth > 3) {
    return [];
  }

  const blocks = await listBlockChildrenAll(token, pageId);
  const items = [];
  const nestedTypes = new Set([
    "toggle",
    "column_list",
    "column",
    "synced_block",
    "callout",
    "quote",
    "bulleted_list_item",
    "numbered_list_item"
  ]);

  for (const block of blocks) {
    if (block.type === "child_page") {
      items.push(await hydrateReviewPage(token, block.id, block.child_page?.title || "Untitled"));
      continue;
    }

    if (block.type === "link_to_page") {
      const linkedId = block.link_to_page?.page_id || "";
      if (linkedId) {
        items.push(await hydrateReviewPage(token, linkedId, "Linked page"));
      }
      continue;
    }

    if (block.type === "to_do") {
      const title = extractRichText(block.to_do?.rich_text).trim();
      if (title) {
        items.push({
          id: block.id,
          title,
          icon: "",
          date: "",
          checked: Boolean(block.to_do?.checked),
          url: notionPageUrl(pageId)
        });
      }
      continue;
    }

    if (block.type === "child_database") {
      const rows = await queryDatabaseAll(token, block.id);
      items.push(...rows.map((row) => mapWeeklyReviewItem(row)));
      continue;
    }

    if (nestedTypes.has(block.type)) {
      items.push(...(await collectReviewItemsFromPage(token, block.id, depth + 1)));
    }
  }

  return items;
}

export async function fetchReviewItems(token, reviewId) {
  const id = normalizeNotionId(reviewId);
  if (!id) {
    throw new Error("Review ID missing. Save it in Settings.");
  }

  try {
    const rows = await queryDatabaseAll(token, id);
    return {
      ok: true,
      source: "database",
      count: rows.length,
      items: rows.map((row) => mapWeeklyReviewItem(row))
    };
  } catch (error) {
    if (!shouldTryWeeklyReviewPage(error)) {
      throw error;
    }
  }

  const items = await collectReviewItemsFromPage(token, id);
  return {
    ok: true,
    source: "page",
    count: items.length,
    items
  };
}

export async function fetchWeeklyReviewItems(token, weeklyReviewId) {
  return fetchReviewItems(token, weeklyReviewId);
}

function pickNumberProperty(properties, key) {
  const prop = properties?.[key];
  if (!prop) {
    return 0;
  }

  if (prop.type === "number" && typeof prop.number === "number") {
    return prop.number;
  }

  if (prop.type === "formula" && prop.formula?.type === "number" && typeof prop.formula.number === "number") {
    return prop.formula.number;
  }

  return 0;
}

function pickCounterValue(properties) {
  const key = findNumberPropertyName(properties, "Counter", /counter/i);
  return key ? pickNumberProperty(properties, key) : 0;
}

function findNumberPropertyName(properties, preferredName, namePattern) {
  if (properties?.[preferredName]?.type === "number" || properties?.[preferredName]?.type === "formula") {
    return preferredName;
  }

  const match = Object.entries(properties || {}).find(
    ([name, prop]) => prop?.type === "number" && namePattern.test(name)
  );

  return match?.[0] || "";
}

function mapTaskItem(row, statusConfig) {
  const properties = row.properties || {};
  return {
    id: row.id,
    title: findTitleFromProperties(properties),
    sectionDay: pickTextProperty(properties, "Sekcja dnia"),
    paraRelationIds: pickRelationIds(properties, "PARA"),
    status: pickStatusProperty(properties, statusConfig.propertyName),
    doOn: pickDateProperty(properties, "Do on"),
    counter: pickCounterValue(properties),
    url: row.url || ""
  };
}

function pickDateProperty(properties, key) {
  const prop = properties?.[key];
  if (!prop || prop.type !== "date") {
    return "";
  }

  return prop.date?.start || "";
}

function pickRelationIds(properties, key) {
  const prop = properties?.[key];
  if (!prop || prop.type !== "relation") {
    return [];
  }

  return (prop.relation || []).map((item) => item.id).filter(Boolean);
}

function pickStatusProperty(properties, key) {
  const prop = properties?.[key];
  if (!prop) {
    return "";
  }

  if (prop.type === "status") {
    return prop.status?.name || "";
  }

  if (prop.type === "select") {
    return prop.select?.name || "";
  }

  return "";
}

function extractStatusConfig(properties) {
  const props = properties || {};
  const directStatus = props.Status;
  if (directStatus?.type === "status") {
    return {
      propertyName: "Status",
      propertyType: "status",
      options: (directStatus.status?.options || []).map((option) => option.name).filter(Boolean)
    };
  }

  if (directStatus?.type === "select") {
    return {
      propertyName: "Status",
      propertyType: "select",
      options: (directStatus.select?.options || []).map((option) => option.name).filter(Boolean)
    };
  }

  const entries = Object.entries(props);
  const fallbackStatus = entries.find(([, value]) => value?.type === "status");
  if (fallbackStatus) {
    const [propertyName, property] = fallbackStatus;
    return {
      propertyName,
      propertyType: "status",
      options: (property.status?.options || []).map((option) => option.name).filter(Boolean)
    };
  }

  const fallbackSelect = entries.find(
    ([name, value]) => value?.type === "select" && /status/i.test(name)
  );
  if (fallbackSelect) {
    const [propertyName, property] = fallbackSelect;
    return {
      propertyName,
      propertyType: "select",
      options: (property.select?.options || []).map((option) => option.name).filter(Boolean)
    };
  }

  return {
    propertyName: "Status",
    propertyType: "status",
    options: []
  };
}

function assignStatusProperty(properties, statusConfig, statusName) {
  const value = statusName?.trim();
  const propertyName = statusConfig?.propertyName || statusConfig?.statusProperty;
  const propertyType = statusConfig?.propertyType || statusConfig?.statusType;
  if (!value || !propertyName) {
    return;
  }

  if (propertyType === "select") {
    properties[propertyName] = {
      select: { name: value }
    };
    return;
  }

  properties[propertyName] = {
    status: { name: value }
  };
}

const SECTION_DAY_NOTION_COLORS = {
  ALL: "red",
  "07:00 Learning": "gray",
  "08:00 Improving": "brown",
  "09:00 Planning": "orange",
  "10:00 Deep Working": "yellow",
  "15:00 Work Closure": "green",
  "15:30 Training": "blue",
  "16:30 Family Time": "purple",
  "20:30 Close Day": "default"
};

async function getDatabase(token, databaseId) {
  return notionRequest(`/databases/${databaseId}`, { method: "GET" }, token);
}

async function getStatusPropertyConfig(token, databaseId) {
  const payload = await getDatabase(token, databaseId);
  return extractStatusConfig(payload?.properties || {});
}

function buildSectionDaySelectOptions(existingOptions = []) {
  const leftover = new Map(existingOptions.map((option) => [option.name, option]));
  const options = [];

  for (const [name, color] of Object.entries(SECTION_DAY_NOTION_COLORS)) {
    const current = leftover.get(name);
    leftover.delete(name);

    if (current?.id) {
      options.push({ id: current.id, name, color });
    } else {
      options.push({ name, color });
    }
  }

  for (const current of leftover.values()) {
    options.push({
      id: current.id,
      name: current.name,
      color: current.color || "default"
    });
  }

  return options;
}

function sectionDayColorsNeedUpdate(existingOptions = []) {
  const desired = Object.entries(SECTION_DAY_NOTION_COLORS);
  const byName = new Map(existingOptions.map((option) => [option.name, option]));

  return desired.some(([name, color]) => {
    const current = byName.get(name);
    return !current || current.color !== color;
  });
}

async function ensureSectionDayOptionColors(token, databaseId, database) {
  const property = database?.properties?.["Sekcja dnia"];
  if (!property || property.type !== "select") {
    return;
  }

  const existingOptions = property.select?.options || [];
  if (!sectionDayColorsNeedUpdate(existingOptions)) {
    return;
  }

  try {
    await notionRequest(
      `/databases/${databaseId}`,
      {
        method: "PATCH",
        body: JSON.stringify({
          properties: {
            "Sekcja dnia": {
              select: {
                options: buildSectionDaySelectOptions(existingOptions)
              }
            }
          }
        })
      },
      token
    );
  } catch {
    // Color sync is best-effort and must not block loading tasks.
  }
}

export async function fetchTodayTasks(token, databaseId, dateString) {
  if (!databaseId) {
    throw new Error("Task database ID missing. Open Settings and save it.");
  }

  const database = await getDatabase(token, databaseId);
  const statusConfig = extractStatusConfig(database?.properties || {});
  await ensureSectionDayOptionColors(token, databaseId, database);

  const payload = await notionRequest(
    `/databases/${databaseId}/query`,
    {
      method: "POST",
      body: JSON.stringify({
        page_size: 100,
        filter: {
          property: "Do on",
          date: {
            equals: dateString
          }
        }
      })
    },
    token
  );

  const items = (payload.results || []).map((row) => mapTaskItem(row, statusConfig));

  return {
    ok: true,
    count: items.length,
    date: dateString,
    items
  };
}

export async function fetchAllTasks(token, databaseId) {
  if (!databaseId) {
    throw new Error("Task database ID missing. Open Settings and save it.");
  }

  const database = await getDatabase(token, databaseId);
  const statusConfig = extractStatusConfig(database?.properties || {});
  await ensureSectionDayOptionColors(token, databaseId, database);

  const rows = await queryDatabaseAll(token, databaseId);

  const items = rows.map((row) => mapTaskItem(row, statusConfig));

  return {
    ok: true,
    count: items.length,
    statusConfig,
    items
  };
}

export async function updateTaskStatus(token, databaseId, pageId, statusName) {
  if (!databaseId) {
    throw new Error("Task database ID missing. Open Settings and save it.");
  }

  if (!pageId) {
    throw new Error("Task ID is required.");
  }

  if (!statusName || !statusName.trim()) {
    throw new Error("Status value is required.");
  }

  const statusConfig = await getStatusPropertyConfig(token, databaseId);
  const value = statusName.trim();
  const properties = {};
  assignStatusProperty(properties, statusConfig, value);

  const payload = await notionRequest(
    `/pages/${pageId}`,
    {
      method: "PATCH",
      body: JSON.stringify({ properties })
    },
    token
  );

  return {
    ok: true,
    id: payload.id,
    status: value,
    propertyName: statusConfig.propertyName,
    propertyType: statusConfig.propertyType
  };
}

function parseNotesSchema(properties) {
  const props = properties || {};
  const entries = Object.entries(props);
  const titleEntry = entries.find(([, property]) => property?.type === "title");
  const paraEntry =
    entries.find(([name, property]) => property?.type === "relation" && name === "PARA") ||
    entries.find(([name, property]) => property?.type === "relation" && /para/i.test(name));
  const dateEntry =
    entries.find(([name]) => name === "Date Created") ||
    entries.find(([, property]) => property?.type === "date") ||
    entries.find(([, property]) => property?.type === "created_time");
  const statusConfig = extractStatusConfig(props);

  return {
    titleProperty: titleEntry?.[0] || "Name",
    paraProperty: paraEntry?.[0] || "PARA",
    dateProperty: dateEntry?.[0] || "Date Created",
    dateType: dateEntry?.[1]?.type || "date",
    statusProperty: statusConfig.propertyName,
    statusType: statusConfig.propertyType,
    statusOptions: statusConfig.options || []
  };
}

function pickDateLikeProperty(properties, key) {
  const prop = properties?.[key];
  if (!prop) {
    return "";
  }

  if (prop.type === "date") {
    return prop.date?.start || "";
  }

  if (prop.type === "created_time") {
    return prop.created_time || "";
  }

  if (prop.type === "last_edited_time") {
    return prop.last_edited_time || "";
  }

  return "";
}

function buildNotesSort(schema) {
  if (schema.dateType === "date" && schema.dateProperty) {
    return [
      {
        property: schema.dateProperty,
        direction: "descending"
      }
    ];
  }

  return [
    {
      timestamp: "created_time",
      direction: "descending"
    }
  ];
}

function assignNoteDateProperty(properties, schema, dateValue) {
  if (schema.dateType !== "date" || !schema.dateProperty) {
    return;
  }

  properties[schema.dateProperty] = {
    date: dateValue ? { start: dateValue } : null
  };
}

function mapNoteItem(row, schema) {
  const properties = row.properties || {};
  return {
    id: row.id,
    title: findTitleFromProperties(properties),
    paraRelationIds: schema.paraProperty ? pickRelationIds(properties, schema.paraProperty) : [],
    status: pickStatusProperty(properties, schema.statusProperty),
    date: pickDateLikeProperty(properties, schema.dateProperty) || row.created_time || "",
    url: row.url || "",
    ...iconFields(row.icon)
  };
}

export async function fetchNotes(token, notesDatabaseId) {
  const id = normalizeNotionId(notesDatabaseId);
  if (!id) {
    throw new Error("Daily Pages ID missing. Save it in Settings.");
  }

  try {
    const database = await notionRequest(`/databases/${id}`, { method: "GET" }, token);
    const schema = parseNotesSchema(database?.properties);
    const rows = await queryDatabaseAll(token, id, {
      sorts: buildNotesSort(schema)
    });
    const items = rows.map((row) => mapNoteItem(row, schema));

    return {
      ok: true,
      source: "database",
      count: items.length,
      schema,
      items
    };
  } catch (error) {
    if (!shouldTryWeeklyReviewPage(error)) {
      throw error;
    }
  }

  const pages = await collectReviewItemsFromPage(token, id);
  const items = pages.map((item) => ({
    id: item.id,
    title: item.title,
    paraRelationIds: [],
    status: "",
    date: item.date || "",
    url: item.url || "",
    icon: item.icon || "",
    iconUrl: item.iconUrl || "",
    iconUrls: item.iconUrls || []
  }));

  return {
    ok: true,
    source: "page",
    count: items.length,
    schema: parseNotesSchema({}),
    items
  };
}

export async function createNote(token, notesDatabaseId, note) {
  if (!notesDatabaseId) {
    throw new Error("Notes database ID missing. Open Settings and save it.");
  }

  const title = note?.title?.trim();
  if (!title) {
    throw new Error("Note title is required.");
  }

  const database = await notionRequest(`/databases/${notesDatabaseId}`, { method: "GET" }, token);
  const schema = parseNotesSchema(database?.properties);
  const paraRelationId = note?.paraRelationId?.trim();
  const dateValue = note?.date?.trim();

  const properties = {
    [schema.titleProperty]: {
      title: [{ text: { content: title } }]
    }
  };

  if (schema.paraProperty && paraRelationId) {
    properties[schema.paraProperty] = {
      relation: [{ id: paraRelationId }]
    };
  }

  assignStatusProperty(properties, schema, note?.statusName);
  assignNoteDateProperty(properties, schema, dateValue);

  const payload = await notionRequest(
    "/pages",
    {
      method: "POST",
      body: JSON.stringify({
        parent: { database_id: notesDatabaseId },
        properties
      })
    },
    token
  );

  return {
    ok: true,
    id: payload.id,
    url: payload.url || "",
    createdTime: payload.created_time || ""
  };
}

export async function updateNoteFields(token, notesDatabaseId, pageId, note) {
  if (!notesDatabaseId) {
    throw new Error("Notes database ID missing. Open Settings and save it.");
  }

  if (!pageId) {
    throw new Error("Note ID is required.");
  }

  const title = note?.title?.trim();
  if (!title) {
    throw new Error("Note title is required.");
  }

  const database = await notionRequest(`/databases/${notesDatabaseId}`, { method: "GET" }, token);
  const schema = parseNotesSchema(database?.properties);
  const paraRelationId = note?.paraRelationId?.trim() || "";
  const dateValue = note?.date?.trim() || "";

  const properties = {
    [schema.titleProperty]: {
      title: [{ text: { content: title } }]
    }
  };

  if (schema.paraProperty) {
    properties[schema.paraProperty] = {
      relation: paraRelationId ? [{ id: paraRelationId }] : []
    };
  }

  assignStatusProperty(properties, schema, note?.statusName);
  assignNoteDateProperty(properties, schema, dateValue);

  const payload = await notionRequest(
    `/pages/${pageId}`,
    {
      method: "PATCH",
      body: JSON.stringify({ properties })
    },
    token
  );

  return {
    ok: true,
    id: payload.id,
    url: payload.url || ""
  };
}

function extractRichText(richText) {
  return (richText || []).map((part) => part.plain_text || "").join("");
}

function mapBlock(block) {
  const type = block?.type || "unsupported";
  const data = block?.[type] || {};
  const item = {
    id: block.id,
    type,
    text: extractRichText(data.rich_text || data.title || data.caption),
    checked: Boolean(data.checked),
    toggleable: Boolean(data.is_toggleable),
    language: data.language || "",
    url: data.url || data.external?.url || data.file?.url || "",
    cells: Array.isArray(data.cells)
      ? data.cells.map((cell) => extractRichText(cell))
      : [],
    children: []
  };

  if (type === "child_page") {
    item.text = data.title || item.text || "Child page";
  }

  if (type === "child_database") {
    item.text = data.title || "Linked database";
  }

  if (type === "equation") {
    item.text = data.expression || item.text;
  }

  if (type === "bookmark" || type === "embed" || type === "link_preview") {
    item.text = item.text || item.url || type;
  }

  if (type === "image" && !item.text) {
    item.text = "Image";
  }

  return item;
}

function shouldFetchChildren(type) {
  return ![
    "child_page",
    "child_database",
    "link_to_page",
    "unsupported",
    "image",
    "video",
    "file",
    "pdf",
    "bookmark",
    "embed",
    "link_preview"
  ].includes(type);
}

async function listChildBlocks(token, blockId, maxResults = Infinity) {
  const results = [];
  let cursor = "";

  do {
    const params = new URLSearchParams({ page_size: "100" });
    if (cursor) {
      params.set("start_cursor", cursor);
    }

    const payload = await notionRequest(
      `/blocks/${blockId}/children?${params.toString()}`,
      { method: "GET" },
      token
    );

    results.push(...(payload.results || []));
    cursor = payload.has_more ? payload.next_cursor || "" : "";
  } while (cursor && results.length < maxResults);

  return results;
}

async function fetchBlockChildren(token, blockId, depth = 0) {
  if (!blockId || depth > 4) {
    return [];
  }

  const results = await listChildBlocks(token, blockId, 250);
  const items = [];

  for (const block of results) {
    const mapped = mapBlock(block);
    if (block.has_children && shouldFetchChildren(block.type)) {
      mapped.children = await fetchBlockChildren(token, block.id, depth + 1);
    }
    items.push(mapped);
  }

  return items;
}

export async function fetchNoteContent(token, pageId) {
  if (!pageId) {
    throw new Error("Note ID is required.");
  }

  const blocks = await fetchBlockChildren(token, pageId, 0);
  return {
    ok: true,
    pageId,
    blocks,
    text: blocksToEditableText(blocks)
  };
}

function propertyRank(name) {
  const key = String(name || "").trim().toLowerCase();
  const order = [
    /^(category|kategoria)$/,
    /^status$/,
    /^(deadline|termin)$/,
    /^para$/,
    /^(kontekst|context)$/,
    /^(kwarta[lł]|quarter)$/
  ];
  const index = order.findIndex((pattern) => pattern.test(key));
  return index === -1 ? order.length : index;
}

function displayPill(label, color, extra = {}) {
  return {
    label: label || "",
    color: color || "default",
    ...extra
  };
}

function mappedProperty(base, extra) {
  return {
    editKind: "readonly",
    editValue: "",
    editEnd: "",
    options: [],
    relationDatabaseId: "",
    ...base,
    ...extra
  };
}

function mapDisplayProperty(name, prop) {
  const base = {
    name,
    type: prop?.type || "unknown",
    empty: true,
    text: "",
    pills: [],
    href: ""
  };

  if (!prop) {
    return mappedProperty(base, {});
  }

  if (prop.type === "select") {
    const selected = prop.select?.name || "";
    return mappedProperty(base, {
      empty: !selected,
      pills: selected ? [displayPill(selected, prop.select?.color)] : [],
      editKind: "select",
      editValue: selected
    });
  }

  if (prop.type === "status") {
    const selected = prop.status?.name || "";
    return mappedProperty(base, {
      empty: !selected,
      pills: selected ? [displayPill(selected, prop.status?.color, { dot: true })] : [],
      editKind: "status",
      editValue: selected
    });
  }

  if (prop.type === "multi_select") {
    const pills = (prop.multi_select || [])
      .filter((option) => option?.name)
      .map((option) => displayPill(option.name, option.color));
    return mappedProperty(base, {
      empty: pills.length === 0,
      pills,
      editKind: "multi_select",
      editValue: pills.map((pill) => pill.label)
    });
  }

  if (prop.type === "relation") {
    const pills = (prop.relation || [])
      .filter((item) => item?.id)
      .map((item) => displayPill("", "blue", { id: item.id, relation: true }));
    return mappedProperty(base, {
      empty: pills.length === 0,
      pills,
      editKind: "relation",
      editValue: pills.map((pill) => pill.id)
    });
  }

  if (prop.type === "people") {
    const pills = (prop.people || []).map((person) =>
      displayPill(person.name || "Person", "default", { iconUrl: person.avatar_url || "" })
    );
    return mappedProperty(base, { empty: pills.length === 0, pills });
  }

  if (prop.type === "date") {
    const start = prop.date?.start || "";
    const end = prop.date?.end || "";
    return mappedProperty(base, {
      empty: !start,
      text: end ? `${start} → ${end}` : start,
      editKind: "date",
      editValue: start.slice(0, 10),
      editEnd: end.slice(0, 10)
    });
  }

  if (prop.type === "checkbox") {
    return mappedProperty(base, {
      empty: false,
      text: prop.checkbox ? "Yes" : "No",
      editKind: "checkbox",
      editValue: Boolean(prop.checkbox)
    });
  }

  if (prop.type === "url" || prop.type === "email") {
    const href = prop.url || prop.email || "";
    return mappedProperty(base, {
      empty: !href,
      text: href,
      href,
      editKind: "text",
      editValue: href
    });
  }

  if (prop.type === "phone_number") {
    return mappedProperty(base, {
      empty: !prop.phone_number,
      text: prop.phone_number || "",
      editKind: "text",
      editValue: prop.phone_number || ""
    });
  }

  if (prop.type === "number") {
    const empty = prop.number === null || prop.number === undefined;
    return mappedProperty(base, {
      empty,
      text: empty ? "" : String(prop.number),
      editKind: "number",
      editValue: empty ? "" : String(prop.number)
    });
  }

  if (prop.type === "formula") {
    const formula = prop.formula || {};
    if (formula.type === "boolean") {
      return mappedProperty(base, { empty: false, text: formula.boolean ? "Yes" : "No" });
    }
    if (formula.type === "number") {
      const empty = formula.number === null || formula.number === undefined;
      return mappedProperty(base, { empty, text: empty ? "" : String(formula.number) });
    }
    if (formula.type === "date") {
      const start = formula.date?.start || "";
      return mappedProperty(base, { empty: !start, text: start });
    }
    return mappedProperty(base, { empty: !formula.string, text: formula.string || "" });
  }

  if (prop.type === "unique_id") {
    const prefix = prop.unique_id?.prefix ? `${prop.unique_id.prefix}-` : "";
    const number = prop.unique_id?.number;
    const empty = number === null || number === undefined;
    return mappedProperty(base, { empty, text: empty ? "" : `${prefix}${number}` });
  }

  if (prop.type === "created_time" || prop.type === "last_edited_time") {
    return mappedProperty(base, { empty: !prop[prop.type], text: prop[prop.type] || "" });
  }

  if (prop.type === "files") {
    const names = (prop.files || [])
      .map((file) => file.name || file.external?.url || file.file?.url || "")
      .filter(Boolean);
    return mappedProperty(base, { empty: names.length === 0, text: names.join(", ") });
  }

  const text = pickTextProperty({ [name]: prop }, name);
  if (prop.type === "rich_text") {
    return mappedProperty(base, { empty: !text, text, editKind: "text", editValue: text });
  }
  return mappedProperty(base, { empty: !text, text });
}

function mapPageProperties(properties) {
  return Object.entries(properties || {})
    .filter(([, prop]) => prop && prop.type !== "title")
    .map(([name, prop]) => mapDisplayProperty(name, prop))
    .sort((a, b) => propertyRank(a.name) - propertyRank(b.name));
}

async function fillRelationTitles(token, properties) {
  const pills = [];
  for (const prop of properties) {
    if (prop.type !== "relation") {
      continue;
    }
    for (const pill of prop.pills) {
      if (pill.id) {
        pills.push(pill);
      }
    }
  }

  const ids = Array.from(new Set(pills.map((pill) => pill.id)));
  const cache = new Map();

  for (let index = 0; index < ids.length; index += 4) {
    const chunk = ids.slice(index, index + 4);
    await Promise.all(
      chunk.map(async (id) => {
        try {
          const page = await notionRequest(`/pages/${id}`, { method: "GET" }, token);
          cache.set(id, {
            title: findTitleFromProperties(page.properties || {}),
            ...iconFields(page.icon)
          });
        } catch {
          cache.set(id, { title: "Untitled", icon: "", iconUrl: "" });
        }
      })
    );
  }

  for (const pill of pills) {
    const resolved = cache.get(pill.id);
    if (!resolved) {
      continue;
    }
    pill.label = resolved.title;
    pill.icon = resolved.icon;
    pill.iconUrl = resolved.iconUrl;
  }
}

async function fetchPageComments(token, pageId) {
  try {
    const results = [];
    let cursor = "";
    let pages = 0;

    while (pages < 5) {
      pages += 1;
      const params = new URLSearchParams({ block_id: pageId, page_size: "100" });
      if (cursor) {
        params.set("start_cursor", cursor);
      }

      const payload = await notionRequest(`/comments?${params.toString()}`, { method: "GET" }, token);
      results.push(...(payload.results || []));
      if (!payload.has_more || !payload.next_cursor) {
        break;
      }
      cursor = payload.next_cursor;
    }

    return results.map((comment) => ({
      id: comment.id,
      text: extractRichText(comment.rich_text),
      createdTime: comment.created_time || "",
      author: comment.created_by?.name || ""
    }));
  } catch {
    return [];
  }
}

async function fetchViewerName(token) {
  try {
    const me = await notionRequest("/users/me", { method: "GET" }, token);
    return me.name || me.bot?.owner?.user?.name || "";
  } catch {
    return "";
  }
}

function findTitlePropertyName(properties) {
  const match = Object.entries(properties || {}).find(([, prop]) => prop?.type === "title");
  return match?.[0] || "Name";
}

function mapDatabaseFields(properties) {
  return Object.entries(properties || {}).map(([name, prop]) => {
    const type = prop?.type || "";
    const options = (prop?.[type]?.options || [])
      .map((option) => ({ name: option?.name || "", color: option?.color || "default" }))
      .filter((option) => option.name);
    return {
      name,
      type,
      options,
      relationDatabaseId: type === "relation" ? prop.relation?.database_id || "" : ""
    };
  });
}

function applyFieldSchema(properties, schema) {
  const byName = new Map((schema || []).map((field) => [field.name, field]));
  for (const prop of properties) {
    const field = byName.get(prop.name);
    if (!field) {
      continue;
    }
    prop.relationDatabaseId = field.relationDatabaseId || "";
    const options = [...(field.options || [])];
    const selected = []
      .concat(prop.editKind === "multi_select" ? prop.editValue || [] : [])
      .concat(prop.editKind === "select" || prop.editKind === "status" ? [prop.editValue] : [])
      .filter(Boolean);
    for (const name of selected) {
      if (!options.some((option) => option.name === name)) {
        options.push({ name, color: "default" });
      }
    }
    prop.options = options;
  }
}

async function fetchDatabaseFieldSchema(token, databaseId) {
  if (!databaseId) {
    return [];
  }
  try {
    const database = await notionRequest(`/databases/${databaseId}`, { method: "GET" }, token);
    return mapDatabaseFields(database?.properties);
  } catch {
    return [];
  }
}

export async function fetchPageView(token, pageId) {
  if (!pageId) {
    throw new Error("Page ID is required.");
  }

  const page = await notionRequest(`/pages/${pageId}`, { method: "GET" }, token);
  const databaseId = page.parent?.type === "database_id" ? page.parent.database_id || "" : "";
  const [blocks, comments, viewerName, schema] = await Promise.all([
    fetchBlockChildren(token, pageId, 0),
    fetchPageComments(token, pageId),
    fetchViewerName(token),
    fetchDatabaseFieldSchema(token, databaseId)
  ]);
  const properties = mapPageProperties(page.properties || {});
  applyFieldSchema(properties, schema);
  await fillRelationTitles(token, properties);
  const initial = String(viewerName || "").trim().charAt(0).toUpperCase();

  return {
    ok: true,
    id: page.id,
    title: findTitleFromProperties(page.properties || {}),
    titleProperty: findTitlePropertyName(page.properties || {}),
    databaseId,
    ...iconFields(page.icon),
    url: page.url || notionPageUrl(page.id),
    properties,
    blocks,
    comments,
    viewerInitial: initial || "•"
  };
}

function propertyUpdatePayload(prop) {
  const value = prop?.editValue;
  switch (prop?.type) {
    case "select":
      return { select: value ? { name: value } : null };
    case "status":
      return { status: value ? { name: value } : null };
    case "multi_select":
      return { multi_select: (value || []).filter(Boolean).map((name) => ({ name })) };
    case "date": {
      const start = value ? String(value).slice(0, 10) : "";
      if (!start) {
        return { date: null };
      }
      const end = prop.editEnd ? String(prop.editEnd).slice(0, 10) : "";
      return { date: end ? { start, end } : { start } };
    }
    case "relation":
      return { relation: (value || []).filter(Boolean).map((id) => ({ id })) };
    case "checkbox":
      return { checkbox: Boolean(value) };
    case "number":
      if (value === "" || value == null) {
        return { number: null };
      }
      return { number: Number(value) };
    case "url":
      return { url: value || null };
    case "email":
      return { email: value || null };
    case "phone_number":
      return { phone_number: value || null };
    case "rich_text":
      return { rich_text: toRichText(value || "") };
    default:
      return null;
  }
}

function blockUpdateBody(block) {
  if (block.type === "to_do") {
    return { to_do: { rich_text: toRichText(block.text ?? ""), checked: Boolean(block.checked) } };
  }
  if (block.type === "code") {
    return {
      code: {
        rich_text: toRichText(block.text ?? ""),
        language: block.language || "plain text"
      }
    };
  }
  const payload = { rich_text: toRichText(block.text ?? "") };
  if (block.toggleable) {
    payload.is_toggleable = true;
  }
  return { [block.type]: payload };
}

export async function updateProjectPage(token, pageId, change) {
  if (!pageId) {
    throw new Error("Page ID is required.");
  }

  const properties = {};
  if (change?.titleChanged && change.titleProperty) {
    const title = String(change.title || "").trim();
    if (!title) {
      throw new Error("Project title is required.");
    }
    properties[change.titleProperty] = { title: toRichText(title) };
  }

  for (const prop of change?.properties || []) {
    if (prop?.type === "number" && prop.editValue !== "" && prop.editValue != null && Number.isNaN(Number(prop.editValue))) {
      throw new Error(`${prop.name} must be a number.`);
    }
    const payload = propertyUpdatePayload(prop);
    if (payload) {
      properties[prop.name] = payload;
    }
  }

  if (Object.keys(properties).length) {
    await notionRequest(
      `/pages/${pageId}`,
      { method: "PATCH", body: JSON.stringify({ properties }) },
      token
    );
  }

  for (const block of change?.blocks || []) {
    if (!block?.id || !block.type) {
      continue;
    }
    await notionRequest(
      `/blocks/${block.id}`,
      { method: "PATCH", body: JSON.stringify(blockUpdateBody(block)) },
      token
    );
  }

  for (const item of change?.append || []) {
    const text = String(item?.text || "").trim();
    if (!item?.parentId || !text) {
      continue;
    }
    await notionRequest(
      `/blocks/${item.parentId}/children`,
      {
        method: "PATCH",
        body: JSON.stringify({ children: [makeBlock("paragraph", text)] })
      },
      token
    );
  }

  return fetchPageView(token, pageId);
}

export async function createPageComment(token, pageId, text) {
  const content = String(text || "").trim();
  if (!pageId) {
    throw new Error("Page ID is required.");
  }
  if (!content) {
    throw new Error("Comment is empty.");
  }

  const payload = await notionRequest(
    "/comments",
    {
      method: "POST",
      body: JSON.stringify({
        parent: { page_id: pageId },
        rich_text: toRichText(content)
      })
    },
    token
  );

  return {
    id: payload.id,
    text: extractRichText(payload.rich_text) || content,
    createdTime: payload.created_time || "",
    author: payload.created_by?.name || ""
  };
}

export async function fetchDatabasePreview(token, databaseId) {
  if (!databaseId) {
    throw new Error("Database ID is required.");
  }

  const payload = await notionRequest(
    `/databases/${databaseId}/query`,
    {
      method: "POST",
      body: JSON.stringify({ page_size: 100 })
    },
    token
  );

  const rows = (payload.results || []).map((row) => {
    const properties = row.properties || {};
    const statusKey = findPropertyName(properties, "Status", /^status$/i);
    const dateKey = findPropertyName(properties, "Deadline", /deadline|termin|do on|date created|^date$/i);
    return {
      id: row.id,
      title: findTitleFromProperties(properties),
      ...iconFields(row.icon),
      status: pickTextProperty(properties, statusKey),
      date: pickDateLikeProperty(properties, dateKey),
      url: row.url || notionPageUrl(row.id)
    };
  });

  return {
    rows,
    hasMore: Boolean(payload.has_more)
  };
}

function blocksToEditableText(blocks) {
  const lines = [];

  const walk = (block) => {
    const type = block?.type;
    const text = block?.text || "";

    if (type === "table") {
      for (const row of block.children || []) {
        lines.push((row.cells || []).join(" | "));
      }
      return;
    }

    if (type === "code") {
      lines.push("```");
      if (text) {
        lines.push(text);
      }
      lines.push("```");
      return;
    }

    if (type === "divider") {
      lines.push("---");
    } else if (type === "heading_1") {
      lines.push(`# ${text}`);
    } else if (type === "heading_2") {
      lines.push(`## ${text}`);
    } else if (type === "heading_3") {
      lines.push(`### ${text}`);
    } else if (type === "bulleted_list_item") {
      lines.push(`- ${text}`);
    } else if (type === "numbered_list_item") {
      lines.push(`1. ${text}`);
    } else if (type === "to_do") {
      lines.push(block.checked ? `- [x] ${text}` : `- [ ] ${text}`);
    } else if (type === "quote" || type === "callout") {
      const quoteLines = text ? text.split("\n") : [""];
      quoteLines.forEach((line) => lines.push(`> ${line}`));
    } else if (text.includes("\n")) {
      text.split("\n").forEach((line) => lines.push(line));
    } else {
      lines.push(text);
    }

    for (const child of block.children || []) {
      walk(child);
    }
  };

  for (const block of blocks || []) {
    walk(block);
  }

  return lines.join("\n");
}

function toRichText(content) {
  const value = content ?? "";
  if (!value) {
    return [];
  }

  const parts = [];
  for (let index = 0; index < value.length; index += 2000) {
    parts.push({
      type: "text",
      text: { content: value.slice(index, index + 2000) }
    });
  }
  return parts;
}

function makeBlock(type, text = "", extra = {}) {
  if (type === "divider") {
    return { type: "divider", divider: {} };
  }

  if (type === "code") {
    return {
      type: "code",
      code: {
        rich_text: toRichText(text),
        language: "plain text"
      }
    };
  }

  const payload = { rich_text: toRichText(text), ...extra };
  return { type, [type]: payload };
}

function textToNotionBlocks(text) {
  const lines = String(text ?? "").replace(/\r\n/g, "\n").split("\n");
  const blocks = [];

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];

    if (line.trim().startsWith("```")) {
      const codeLines = [];
      index += 1;
      while (index < lines.length && !lines[index].trim().startsWith("```")) {
        codeLines.push(lines[index]);
        index += 1;
      }
      blocks.push(makeBlock("code", codeLines.join("\n")));
      continue;
    }

    if (line.trim() === "---") {
      blocks.push(makeBlock("divider"));
      continue;
    }

    if (line.startsWith("### ")) {
      blocks.push(makeBlock("heading_3", line.slice(4)));
      continue;
    }

    if (line.startsWith("## ")) {
      blocks.push(makeBlock("heading_2", line.slice(3)));
      continue;
    }

    if (line.startsWith("# ")) {
      blocks.push(makeBlock("heading_1", line.slice(2)));
      continue;
    }

    if (/^- \[[xX]\](?: |$)/.test(line)) {
      blocks.push(makeBlock("to_do", line.replace(/^- \[[xX]\]\s?/, ""), { checked: true }));
      continue;
    }

    if (/^- \[ \](?: |$)/.test(line)) {
      blocks.push(makeBlock("to_do", line.replace(/^- \[ \]\s?/, ""), { checked: false }));
      continue;
    }

    if (line.startsWith("- ")) {
      blocks.push(makeBlock("bulleted_list_item", line.slice(2)));
      continue;
    }

    if (/^\d+\. /.test(line)) {
      blocks.push(makeBlock("numbered_list_item", line.replace(/^\d+\. /, "")));
      continue;
    }

    if (line.startsWith("> ")) {
      blocks.push(makeBlock("quote", line.slice(2)));
      continue;
    }

    blocks.push(makeBlock("paragraph", line));
  }

  return blocks;
}

async function fetchTopLevelBlockIds(token, pageId) {
  const blocks = await listChildBlocks(token, pageId);
  return blocks.map((block) => block.id).filter(Boolean);
}

export async function replaceNoteContent(token, pageId, text) {
  if (!pageId) {
    throw new Error("Note ID is required.");
  }

  const children = textToNotionBlocks(text);
  const existingIds = await fetchTopLevelBlockIds(token, pageId);

  for (const blockId of existingIds) {
    await notionRequest(`/blocks/${blockId}`, { method: "DELETE" }, token);
  }

  for (let index = 0; index < children.length; index += 100) {
    const chunk = children.slice(index, index + 100);
    await notionRequest(
      `/blocks/${pageId}/children`,
      {
        method: "PATCH",
        body: JSON.stringify({ children: chunk })
      },
      token
    );
  }

  return fetchNoteContent(token, pageId);
}

export async function updateTaskFields(token, databaseId, pageId, task) {
  if (!databaseId) {
    throw new Error("Task database ID missing. Open Settings and save it.");
  }

  if (!pageId) {
    throw new Error("Task ID is required.");
  }

  const title = task?.title?.trim();
  if (!title) {
    throw new Error("Task title is required.");
  }

  const sectionDay = task?.sectionDay?.trim() || "";
  const paraRelationId = task?.paraRelationId?.trim() || "";
  const dueDate = task?.dueDate?.trim() || "";
  const statusName = task?.statusName?.trim() || "";

  const properties = {
    Name: {
      title: [{ text: { content: title } }]
    },
    "Sekcja dnia": {
      select: sectionDay ? { name: sectionDay } : null
    },
    PARA: {
      relation: paraRelationId ? [{ id: paraRelationId }] : []
    },
    "Do on": {
      date: dueDate ? { start: dueDate } : null
    }
  };

  if (statusName) {
    const statusConfig = await getStatusPropertyConfig(token, databaseId);
    assignStatusProperty(properties, statusConfig, statusName);
  }

  const payload = await notionRequest(
    `/pages/${pageId}`,
    {
      method: "PATCH",
      body: JSON.stringify({ properties })
    },
    token
  );

  return {
    ok: true,
    id: payload.id,
    url: payload.url || ""
  };
}

export async function postponeTask(token, databaseId, pageId, task) {
  requireTaskPage(databaseId, pageId);

  const { dueDate, counter } = nextPostponeState(task?.dueDate, task?.counter);
  const payload = await notionRequest(
    `/pages/${pageId}`,
    {
      method: "PATCH",
      body: JSON.stringify({
        properties: {
          "Do on": {
            date: { start: dueDate }
          },
          Counter: {
            number: counter
          }
        }
      })
    },
    token
  );

  return {
    ok: true,
    id: payload.id,
    dueDate,
    counter
  };
}

function requireTaskPage(databaseId, pageId) {
  if (!databaseId) {
    throw new Error("Task database ID missing. Open Settings and save it.");
  }

  if (!pageId) {
    throw new Error("Task ID is required.");
  }
}
