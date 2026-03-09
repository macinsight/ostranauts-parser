import type { RawDocument } from "./load-data";

export interface ParseWarning {
  code:
    | "MISSING_ITEM_REFERENCE"
    | "DUPLICATE_ENTITY_ID"
    | "UNKNOWN_VARIANT_TYPE"
    | "UNPARSEABLE_LOOT_ENTRY"
    | "MISSING_REQUIRED_FIELD";
  message: string;
  sourceFile: string;
  rawPath?: string;
  relatedId?: string;
}

export type VariantType =
  | "damaged"
  | "broken"
  | "dismantled"
  | "loose"
  | "off"
  | "unknown";

export interface ItemVariantRef {
  type: VariantType;
  targetItemId: string;
  source: string;
}

export interface ItemAppearanceRef {
  kind: "loot" | "store";
  sourceId: string;
  sourceFile: string;
  chance?: number;
  quantity?: number;
}

export interface ItemRelationshipRef {
  type:
    | "variant_of"
    | "appears_in_loot"
    | "sold_by_store"
    | "dismantles_to"
    | "produced_by_dismantle"
    | "used_by_installable"
    | "unknown_reference";
  targetId: string;
  sourceFile: string;
  rawPath?: string;
  inferred?: boolean;
}

export interface ParsedCond {
  name: string;
  chance?: number;
  valueRaw: string;
  valueNumber?: number;
  valueBoolean?: boolean;
}

export interface ItemStat {
  key: string;
  value: number | boolean | string;
  raw: string;
}

export interface LootRef {
  target: string;
  chance?: number;
  quantityMin?: number;
  quantityMax?: number;
  raw: string;
}

export interface LootDefinition {
  id: string;
  type?: string;
  aCOs: LootRef[];
  aLoots: LootRef[];
  sourceFile: string;
  raw?: Record<string, unknown>;
}

export interface ItemLootLink {
  group: "damage" | "destroy" | "dismantle" | "repair" | "other";
  lootId: string;
  type?: string;
  sourceFile: string;
  aCOs: LootRef[];
  aLoots: LootRef[];
  chain: string[];
  finalItems: LootRef[];
}
export interface Item {
  id: string;
  name?: string;
  description?: string;
  icon?: string;
  sprite?: string;
  model?: string;
  mass?: number;
  tags: string[];
  sourceFiles: string[];
  variants: ItemVariantRef[];
  appearances: ItemAppearanceRef[];
  relationships: ItemRelationshipRef[];
  parsedConds: ParsedCond[];
  stats: ItemStat[];
  lootLinks: ItemLootLink[];
  raw?: Record<string, unknown>;
}

export interface CondOwner {
  id: string;
  name: string;
  shortName?: string;
  friendlyName?: string;
  itemDef?: string;
  type?: string;
  portraitImg?: string;
  loot?: string | null;
  interactions: string[];
  startingConds: string[];
  updateCommands: string[];
  guiPropMaps: string[];
  points: string[];
  tickers: string[];
  categories: string[];
  parsedStartingConds: ParsedCond[];
  raw?: Record<string, unknown>;
  sourceFile: string;
}

export interface GraphNode {
  id: string;
  kind: "item" | "store" | "lootTable" | "installable" | "conditionMap";
  label: string;
}

export interface GraphEdge {
  from: string;
  to: string;
  type:
    | "HAS_VARIANT"
    | "VARIANT_OF"
    | "APPEARS_IN"
    | "SOLD_BY"
    | "DISMANTLES_TO"
    | "PRODUCED_BY_DISMANTLE"
    | "USED_BY_INSTALLABLE";
  sourceFile: string;
  metadata?: Record<string, unknown>;
}

export interface Dataset {
  items: Item[];
  lootTables: LootDefinition[];
  stores: unknown[];
  installables: unknown[];
  conditionMaps: CondOwner[];
  warnings: ParseWarning[];
  graph: {
    nodes: GraphNode[];
    edges: GraphEdge[];
  };
  files: RawDocument[];
  summary: {
    rootDir: string;
    fileCount: number;
    byFolder: { folder: string; count: number }[];
  };
}

function asObjectArray(content: unknown): Record<string, unknown>[] {
  if (Array.isArray(content)) {
    return content.filter(
      (value): value is Record<string, unknown> =>
        !!value && typeof value === "object"
    );
  }

  if (content && typeof content === "object") {
    return [content as Record<string, unknown>];
  }

  return [];
}

function getString(
  obj: Record<string, unknown>,
  ...keys: string[]
): string | undefined {
  for (const key of keys) {
    const value = obj[key];
    if (typeof value === "string" && value.length > 0) {
      return value;
    }
  }
  return undefined;
}

function getNullableString(
  obj: Record<string, unknown>,
  ...keys: string[]
): string | null | undefined {
  for (const key of keys) {
    if (!(key in obj)) continue;
    const value = obj[key];
    if (value === null) return null;
    if (typeof value === "string") return value;
  }
  return undefined;
}

function getNumber(
  obj: Record<string, unknown>,
  ...keys: string[]
): number | undefined {
  for (const key of keys) {
    const value = obj[key];
    if (typeof value === "number") {
      return value;
    }
  }
  return undefined;
}

function getStringArray(
  obj: Record<string, unknown>,
  ...keys: string[]
): string[] {
  const result: string[] = [];

  for (const key of keys) {
    const value = obj[key];
    if (Array.isArray(value)) {
      result.push(...value.filter((v): v is string => typeof v === "string"));
    }
  }

  return result;
}

function inferVariantTypeFromId(itemId: string): VariantType {
  if (itemId.endsWith("Dmg") || itemId.toLowerCase().includes("damaged")) {
    return "damaged";
  }
  if (itemId.endsWith("Off")) {
    return "off";
  }
  if (itemId.toLowerCase().includes("broken")) {
    return "broken";
  }
  if (itemId.toLowerCase().includes("dismantle")) {
    return "dismantled";
  }
  if (itemId.toLowerCase().includes("loose")) {
    return "loose";
  }
  return "unknown";
}

function inferBaseItemId(itemId: string): string | null {
  if (itemId.endsWith("Dmg")) return itemId.slice(0, -3);
  if (itemId.endsWith("Off")) return itemId.slice(0, -3);
  if (itemId.toLowerCase().includes("dismantle")) {
    return itemId.replace(/Dismantle/i, "");
  }
  return null;
}


function classifyLootGroup(id: string): "damage" | "destroy" | "dismantle" | "repair" | "other" {
  const lower = id.toLowerCase();

  if (lower.includes("repair")) return "repair";
  if (lower.includes("dismantle")) return "dismantle";
  if (lower.includes("destroy")) return "destroy";
  if (lower.includes("damage") || lower.includes("dmg")) return "damage";

  return "other";
}

function extractActionIds(updateCommands: string[]): string[] {
  const result = new Set<string>();

  for (const command of updateCommands) {
    for (const part of command.split(",")) {
      const trimmed = part.trim();
      if (/^ACT[A-Za-z0-9_]+$/.test(trimmed)) {
        result.add(trimmed);
      }
    }
  }

  return Array.from(result);
}

function chooseBestLootDefinition(defs: LootDefinition[]): LootDefinition | undefined {
  if (!defs.length) return undefined;

  const nonSelfRef = defs.filter(
    (def) => !def.sourceFile.includes("loot_self_reference.json")
  );

  const candidates = nonSelfRef.length ? nonSelfRef : defs;

  return [...candidates].sort((a, b) => {
    const aScore =
      (a.sourceFile.includes("loot_components.json") ? 4 : 0) +
      (a.sourceFile.includes("loot/loot.json") ? 3 : 0) +
      (a.sourceFile.includes("loot_") ? 0 : 1);

    const bScore =
      (b.sourceFile.includes("loot_components.json") ? 4 : 0) +
      (b.sourceFile.includes("loot/loot.json") ? 3 : 0) +
      (b.sourceFile.includes("loot_") ? 0 : 1);

    if (aScore !== bScore) return bScore - aScore;
    return a.sourceFile.localeCompare(b.sourceFile);
  })[0];
}

function collectLootChainDetailed(
  startId: string,
  lootById: Map<string, LootDefinition[]>,
  visited = new Set<string>()
): { defs: LootDefinition[]; finalItems: LootRef[] } {
  if (visited.has(startId)) {
    return { defs: [], finalItems: [] };
  }

  visited.add(startId);

  const current = chooseBestLootDefinition(lootById.get(startId) ?? []);
  if (!current) {
    return { defs: [], finalItems: [] };
  }

  const defs: LootDefinition[] = [current];
  const finalItems: LootRef[] = [...current.aCOs];

  for (const nested of current.aLoots) {
    const nestedResult = collectLootChainDetailed(nested.target, lootById, visited);
    defs.push(...nestedResult.defs);
    finalItems.push(...nestedResult.finalItems);
  }

  return { defs, finalItems };
}

function extractCategoriesFromStartingConds(startingConds: string[]): string[] {
  const categories = new Set<string>();

  for (const cond of startingConds) {
    const match = /^IsCategory([A-Za-z0-9_]+)=/i.exec(cond);
    if (match?.[1]) categories.add(match[1]);
  }

  return Array.from(categories).sort((a, b) => a.localeCompare(b));
}

function parseStartingCond(input: string): ParsedCond | null {
  const match = /^(?<name>[^=]+)=(?<chance>[^x]+)x(?<value>.+)$/.exec(input);
  if (!match?.groups) return null;

  const chance = Number(match.groups.chance);
  const valueRaw = match.groups.value;
  const valueNumber = Number(valueRaw);

  let valueBoolean: boolean | undefined;
  if (valueRaw === "1" || valueRaw === "1.0") valueBoolean = true;
  if (valueRaw === "0" || valueRaw === "0.0") valueBoolean = false;

  return {
    name: match.groups.name,
    chance: Number.isFinite(chance) ? chance : undefined,
    valueRaw,
    valueNumber: Number.isFinite(valueNumber) ? valueNumber : undefined,
    valueBoolean,
  };
}

function condToStat(cond: ParsedCond): ItemStat | null {
  if (cond.name.startsWith("Stat")) {
    return {
      key: cond.name,
      value: cond.valueNumber !== undefined ? cond.valueNumber : cond.valueRaw,
      raw: cond.valueRaw,
    };
  }

  if (cond.name.startsWith("Is")) {
    return {
      key: cond.name,
      value: cond.valueBoolean !== undefined ? cond.valueBoolean : cond.valueRaw,
      raw: cond.valueRaw,
    };
  }

  return null;
}

function parseWeightedLootRef(input: string): LootRef | null {
  const match =
    /^(?<target>[^=]+)=(?<chance>[0-9]*\.?[0-9]+)x(?<qty>[0-9]+(?:-[0-9]+)?)$/.exec(
      input
    );

  if (!match?.groups) return null;

  const chance = Number(match.groups.chance);
  const qtyRaw = match.groups.qty;

  let quantityMin: number | undefined;
  let quantityMax: number | undefined;

  if (qtyRaw.includes("-")) {
    const [minRaw, maxRaw] = qtyRaw.split("-");
    const min = Number(minRaw);
    const max = Number(maxRaw);
    if (Number.isFinite(min)) quantityMin = min;
    if (Number.isFinite(max)) quantityMax = max;
  } else {
    const qty = Number(qtyRaw);
    if (Number.isFinite(qty)) {
      quantityMin = qty;
      quantityMax = qty;
    }
  }

  return {
    target: match.groups.target,
    chance: Number.isFinite(chance) ? chance : undefined,
    quantityMin,
    quantityMax,
    raw: input,
  };
}

function parseWeightedLootRefs(values: string[]): LootRef[] {
  return values
    .map(parseWeightedLootRef)
    .filter((v): v is LootRef => v !== null);
}

function chooseBestLootDefinition(defs: LootDefinition[]): LootDefinition | undefined {
  if (!defs.length) return undefined;

  const filtered = defs.filter(
    (def) => !def.sourceFile.endsWith("loot/loot_elf_reference.json")
  );

  const candidates = filtered.length ? filtered : defs;

  return [...candidates].sort((a, b) => {
    const aIsPrimary = a.sourceFile.endsWith("loot/loot.json") ? 1 : 0;
    const bIsPrimary = b.sourceFile.endsWith("loot/loot.json") ? 1 : 0;

    if (aIsPrimary !== bIsPrimary) {
      return bIsPrimary - aIsPrimary;
    }

    return a.sourceFile.localeCompare(b.sourceFile);
  })[0];
}

export function normalizeDocuments(
  files: RawDocument[],
  rootDir: string
): Dataset {
  const warnings: ParseWarning[] = [];
  const itemsById = new Map<string, Item>();
  const condOwners: CondOwner[] = [];
  const lootDefinitions: LootDefinition[] = [];

  for (const file of files) {
    if (file.folder !== "items") continue;

    const rows = asObjectArray(file.content);

    for (const [index, obj] of rows.entries()) {
      const itemId = getString(obj, "strName", "id", "strID");

      if (!itemId) {
        warnings.push({
          code: "MISSING_REQUIRED_FIELD",
          message: "Item entry missing strName/id/strID.",
          sourceFile: file.relativePath,
          rawPath: `[${index}]`,
        });
        continue;
      }

      const existing = itemsById.get(itemId);
      const tags = Array.from(
        new Set([
          ...getStringArray(obj, "tags", "aTags", "aSocketAdds", "aLights"),
        ])
      );

      itemsById.set(itemId, {
        id: itemId,
        name: getString(obj, "strNameFriendly", "strLabel", "strName") ?? itemId,
        description: getString(obj, "strDesc", "description"),
        icon: getString(obj, "strImg", "icon"),
        sprite: getString(obj, "strImgNorm", "strImgDamaged", "sprite"),
        model: getString(obj, "strModel", "model"),
        mass: getNumber(obj, "fMass", "mass"),
        tags: existing ? Array.from(new Set([...existing.tags, ...tags])) : tags,
        sourceFiles: existing
          ? Array.from(new Set([...existing.sourceFiles, file.relativePath]))
          : [file.relativePath],
        variants: existing?.variants ?? [],
        appearances: existing?.appearances ?? [],
        relationships: existing?.relationships ?? [],
        parsedConds: existing?.parsedConds ?? [],
        stats: existing?.stats ?? [],
        lootLinks: existing?.lootLinks ?? [],
        raw: obj,
      });
    }
  }

  const items = Array.from(itemsById.values()).sort((a, b) =>
    a.id.localeCompare(b.id)
  );

  const graphNodes: GraphNode[] = items.map((item) => ({
    id: `item:${item.id}`,
    kind: "item",
    label: item.name ?? item.id,
  }));

  const graphEdges: GraphEdge[] = [];

  for (const item of items) {
    const baseId = inferBaseItemId(item.id);
    if (!baseId) continue;

    const baseItem = itemsById.get(baseId);
    if (!baseItem) continue;

    const variantType = inferVariantTypeFromId(item.id);

    if (!baseItem.variants.some((v) => v.targetItemId === item.id)) {
      baseItem.variants.push({
        type: variantType,
        targetItemId: item.id,
        source: "inferred-from-item-name",
      });
    }

    baseItem.relationships.push({
      type: "variant_of",
      targetId: item.id,
      sourceFile: "inferred-from-item-name",
      inferred: true,
    });

    item.relationships.push({
      type: "variant_of",
      targetId: baseItem.id,
      sourceFile: "inferred-from-item-name",
      inferred: true,
    });

    graphEdges.push({
      from: `item:${baseItem.id}`,
      to: `item:${item.id}`,
      type: "HAS_VARIANT",
      sourceFile: "inferred-from-item-name",
    });

    graphEdges.push({
      from: `item:${item.id}`,
      to: `item:${baseItem.id}`,
      type: "VARIANT_OF",
      sourceFile: "inferred-from-item-name",
    });
  }

  for (const file of files) {
    if (file.folder !== "condowners") continue;

    const rows = asObjectArray(file.content);

    for (const [index, obj] of rows.entries()) {
      const ownerName = getString(obj, "strName");
      if (!ownerName) {
        warnings.push({
          code: "MISSING_REQUIRED_FIELD",
          message: "CondOwner entry missing strName.",
          sourceFile: file.relativePath,
          rawPath: `[${index}]`,
        });
        continue;
      }

      const startingConds = getStringArray(obj, "aStartingConds");
      const parsedStartingConds = startingConds
        .map(parseStartingCond)
        .filter((v): v is ParsedCond => v !== null);

      const condOwner: CondOwner = {
        id: ownerName,
        name: ownerName,
        shortName: getString(obj, "strNameShort"),
        friendlyName: getString(obj, "strNameFriendly"),
        itemDef: getString(obj, "strItemDef"),
        type: getString(obj, "strType"),
        portraitImg: getString(obj, "strPortraitImg"),
        loot: getNullableString(obj, "strLoot"),
        interactions: getStringArray(obj, "aInteractions"),
        startingConds,
        updateCommands: getStringArray(obj, "aUpdateCommands"),
        guiPropMaps: getStringArray(obj, "mapGUIPropMaps"),
        points: getStringArray(obj, "mapPoints"),
        tickers: getStringArray(obj, "aTickers"),
        categories: extractCategoriesFromStartingConds(startingConds),
        parsedStartingConds,
        raw: obj,
        sourceFile: file.relativePath,
      };

      condOwners.push(condOwner);

      graphNodes.push({
        id: `condowner:${condOwner.id}`,
        kind: "conditionMap",
        label: condOwner.friendlyName ?? condOwner.shortName ?? condOwner.name,
      });

      if (!condOwner.itemDef) continue;

      const item = itemsById.get(condOwner.itemDef);
      if (!item) {
        warnings.push({
          code: "MISSING_ITEM_REFERENCE",
          message: `CondOwner '${condOwner.name}' references missing item '${condOwner.itemDef}'.`,
          sourceFile: file.relativePath,
          relatedId: condOwner.itemDef,
        });
        continue;
      }

      if (!item.name || item.name === item.id) {
        item.name =
          condOwner.friendlyName ??
          condOwner.shortName ??
          item.name ??
          item.id;
      }

      if (condOwner.categories.length) {
        item.tags = Array.from(
          new Set([
            ...item.tags,
            ...condOwner.categories.map((category) => `Category:${category}`),
          ])
        ).sort((a, b) => a.localeCompare(b));
      }

      item.parsedConds = condOwner.parsedStartingConds;
      item.stats = condOwner.parsedStartingConds
        .map(condToStat)
        .filter((v): v is ItemStat => v !== null)
        .sort((a, b) => a.key.localeCompare(b.key));

      item.relationships.push({
        type: "used_by_installable",
        targetId: condOwner.name,
        sourceFile: file.relativePath,
      });

      graphEdges.push({
        from: `item:${item.id}`,
        to: `condowner:${condOwner.id}`,
        type: "USED_BY_INSTALLABLE",
        sourceFile: file.relativePath,
        metadata: {
          condOwnerType: condOwner.type,
          portraitImg: condOwner.portraitImg,
          categories: condOwner.categories,
        },
      });
    }
  }

  for (const file of files) {
    if (file.folder !== "loot") continue;
    if (file.relativePath.includes("loot_self_reference.json")) continue;
    const rows = asObjectArray(file.content);

    for (const [index, obj] of rows.entries()) {
      const lootId = getString(obj, "strName");
      if (!lootId) {
        warnings.push({
          code: "MISSING_REQUIRED_FIELD",
          message: "Loot entry missing strName.",
          sourceFile: file.relativePath,
          rawPath: `[${index}]`,
        });
        continue;
      }

      lootDefinitions.push({
        id: lootId,
        type: getString(obj, "strType"),
        aCOs: parseWeightedLootRefs(getStringArray(obj, "aCOs")),
        aLoots: parseWeightedLootRefs(getStringArray(obj, "aLoots")),
        sourceFile: file.relativePath,
        raw: obj,
      });

      graphNodes.push({
        id: `loot:${lootId}`,
        kind: "lootTable",
        label: lootId,
      });
    }
  }




const lootById = new Map<string, LootDefinition[]>();

for (const loot of lootDefinitions) {
  const existing = lootById.get(loot.id) ?? [];
  existing.push(loot);
  lootById.set(loot.id, existing);
}

function classifyLootGroup(id: string): "damage" | "destroy" | "dismantle" | "repair" | "other" {
  const lower = id.toLowerCase();

  if (lower.includes("repair")) return "repair";
  if (lower.includes("dismantle")) return "dismantle";
  if (lower.includes("destroy")) return "destroy";
  if (lower.includes("damage") || lower.includes("dmg")) return "damage";

  return "other";
}

function extractActionIds(updateCommands: string[]): string[] {
  const result = new Set<string>();

  for (const command of updateCommands) {
    for (const part of command.split(",")) {
      const trimmed = part.trim();
      if (/^ACT[A-Za-z0-9_]+$/.test(trimmed)) {
        result.add(trimmed);
      }
    }
  }

  return Array.from(result);
}

function chooseBestLootDefinition(defs: LootDefinition[]): LootDefinition | undefined {
  if (!defs.length) return undefined;

  const nonSelfRef = defs.filter(
    (def) => !def.sourceFile.includes("loot_self_reference.json")
  );

  const candidates = nonSelfRef.length ? nonSelfRef : defs;

  return [...candidates].sort((a, b) => {
    const aScore =
      (a.sourceFile.includes("loot_components.json") ? 4 : 0) +
      (a.sourceFile.includes("loot/loot.json") ? 3 : 0) +
      (a.sourceFile.includes("loot_") ? 0 : 1);

    const bScore =
      (b.sourceFile.includes("loot_components.json") ? 4 : 0) +
      (b.sourceFile.includes("loot/loot.json") ? 3 : 0) +
      (b.sourceFile.includes("loot_") ? 0 : 1);

    if (aScore !== bScore) return bScore - aScore;
    return a.sourceFile.localeCompare(b.sourceFile);
  })[0];
}

function collectLootChainDetailed(
  startId: string,
  lootById: Map<string, LootDefinition[]>,
  visited = new Set<string>()
): { defs: LootDefinition[]; finalItems: LootRef[] } {
  if (visited.has(startId)) {
    return { defs: [], finalItems: [] };
  }

  visited.add(startId);

  const current = chooseBestLootDefinition(lootById.get(startId) ?? []);
  if (!current) {
    return { defs: [], finalItems: [] };
  }

  const defs: LootDefinition[] = [current];
  const finalItems: LootRef[] = [...current.aCOs];

  for (const nested of current.aLoots) {
    const nestedResult = collectLootChainDetailed(nested.target, lootById, visited);
    defs.push(...nestedResult.defs);
    finalItems.push(...nestedResult.finalItems);
  }

  return { defs, finalItems };
}
function collectLootChain(startId: string, visited = new Set<string>()): LootDefinition[] {
  if (visited.has(startId)) return [];
  visited.add(startId);

  const current = chooseBestLootDefinition(lootById.get(startId) ?? []);
  if (!current) return [];

  const results: LootDefinition[] = [current];

  for (const nested of current.aLoots) {
    results.push(...collectLootChain(nested.target, visited));
  }

  return results;
}

const condOwnerByItemDef = new Map<string, CondOwner[]>();
for (const condOwner of condOwners) {
  if (!condOwner.itemDef) continue;
  const existing = condOwnerByItemDef.get(condOwner.itemDef) ?? [];
  existing.push(condOwner);
  condOwnerByItemDef.set(condOwner.itemDef, existing);
}

for (const item of items) {
  const linkedLootIds = new Set<string>();

  // Direct match, e.g. ItmHeaterDismantle
  linkedLootIds.add(item.id);

  // Indirect via condowner update commands, e.g. ACTHeater01Damage
  const relatedCondOwners = condOwnerByItemDef.get(item.id) ?? [];
  for (const condOwner of relatedCondOwners) {
    const actionIds = extractActionIds(condOwner.updateCommands);
    for (const actionId of actionIds) {
      linkedLootIds.add(actionId);
    }
  }

  const resolvedLoots = new Map<string, LootDefinition>();

  for (const lootId of linkedLootIds) {
    for (const def of collectLootChain(lootId)) {
      resolvedLoots.set(def.id, def);
    }
  }

  item.lootLinks = Array.from(resolvedLoots.values()).map((lootDef) => ({
    lootId: lootDef.id,
    type: lootDef.type,
    sourceFile: lootDef.sourceFile,
    aCOs: lootDef.aCOs,
    aLoots: lootDef.aLoots,
  }));

  for (const lootDef of resolvedLoots.values()) {
    item.relationships.push({
      type: "appears_in_loot",
      targetId: lootDef.id,
      sourceFile: lootDef.sourceFile,
    });

    graphEdges.push({
      from: `item:${item.id}`,
      to: `loot:${lootDef.id}`,
      type: "APPEARS_IN",
      sourceFile: lootDef.sourceFile,
    });

    for (const ref of lootDef.aCOs) {
      if (itemsById.has(ref.target)) {
        graphEdges.push({
          from: `loot:${lootDef.id}`,
          to: `item:${ref.target}`,
          type: "PRODUCED_BY_DISMANTLE",
          sourceFile: lootDef.sourceFile,
          metadata: {
            chance: ref.chance,
            quantityMin: ref.quantityMin,
            quantityMax: ref.quantityMax,
          },
        });
      }
    }
  }
}

  const folderCounts: Record<string, number> = {};
  for (const file of files) {
    folderCounts[file.folder] = (folderCounts[file.folder] ?? 0) + 1;
  }

  const byFolder = Object.entries(folderCounts)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([folder, count]) => ({ folder, count }));

  return {
    items,
    lootTables: lootDefinitions,
    stores: [],
    installables: [],
    conditionMaps: condOwners,
    warnings,
    graph: {
      nodes: graphNodes,
      edges: graphEdges,
    },
    files,
    summary: {
      rootDir,
      fileCount: files.length,
      byFolder,
    },
  };
}
