'use client';

import React, { useEffect, useMemo, useState } from "react";
import {
  Search,
  AlertTriangle,
  Boxes,
  Network,
  Database,
  FolderSearch,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { motion } from "framer-motion";
import dynamic from "next/dynamic";

const ForceGraph2D = dynamic(() => import("react-force-graph-2d"), {
  ssr: false,
});


type WarningCode =
  | "MISSING_ITEM_REFERENCE"
  | "DUPLICATE_ENTITY_ID"
  | "UNKNOWN_VARIANT_TYPE"
  | "UNPARSEABLE_LOOT_ENTRY"
  | "MISSING_REQUIRED_FIELD";

interface ParseWarning {
  code: WarningCode;
  message: string;
  sourceFile: string;
  rawPath?: string;
  relatedId?: string;
}

type VariantType = "damaged" | "broken" | "dismantled" | "loose" | "off" | "unknown";

type RelationshipType =
  | "variant_of"
  | "appears_in_loot"
  | "sold_by_store"
  | "dismantles_to"
  | "produced_by_dismantle"
  | "used_by_installable"
  | "unknown_reference";

interface ItemVariantRef {
  type: VariantType;
  targetItemId: string;
  source: string;
}

interface ItemAppearanceRef {
  kind: "loot" | "store";
  sourceId: string;
  sourceFile: string;
  chance?: number;
  quantity?: number;
}

interface ItemRelationshipRef {
  type: RelationshipType;
  targetId: string;
  sourceFile: string;
  rawPath?: string;
  inferred?: boolean;
}

interface Item {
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
  parsedConds: {
    name: string;
    chance?: number;
    valueRaw: string;
    valueNumber?: number;
    valueBoolean?: boolean;
  }[];
  stats: {
    key: string;
    value: number | boolean | string;
    raw: string;
  }[];
  lootLinks: {
    lootId: string;
    type?: string;
    sourceFile: string;
    aCOs: {
      target: string;
      chance?: number;
      quantityMin?: number;
      quantityMax?: number;
      raw: string;
    }[];
    aLoots: {
      target: string;
      chance?: number;
      quantityMin?: number;
      quantityMax?: number;
      raw: string;
    }[];
  }[];
}

interface GraphNode {
  id: string;
  kind: "item" | "store" | "lootTable" | "installable" | "conditionMap";
  label: string;
}

interface GraphEdge {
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

interface ForceGraphNode {
  id: string;
  name: string;
  kind: string;
}

interface ForceGraphLink {
  source: string;
  target: string;
  label: string;
}

interface RawDocument {
  filePath: string;
  relativePath: string;
  folder: string;
  content: unknown;
}

interface Dataset {
  items: Item[];
  lootTables: unknown[];
  stores: unknown[];
  installables: unknown[];
  conditionMaps: unknown[];
  warnings: ParseWarning[];
  graph: {
    nodes: GraphNode[];
    edges: GraphEdge[];
  };
  files: RawDocument[];
  summary: {
    rootDir: string;
    fileCount: number;
    byFolder: Array<{ folder: string; count: number }>;
  };
}

type SortMode = "name" | "id" | "relationships";

function StatCard({
  title,
  value,
  icon: Icon,
}: {
  title: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <Card className="rounded-2xl shadow-sm">
      <CardContent className="p-5 flex items-center justify-between">
        <div>
          <div className="text-sm text-muted-foreground">{title}</div>
          <div className="text-2xl font-semibold mt-1">{value}</div>
        </div>
        <Icon className="h-5 w-5 text-muted-foreground" />
      </CardContent>
    </Card>
  );
}

function RelationshipBadge({ type }: { type: string }) {
  return (
    <Badge variant="secondary" className="rounded-xl">
      {type}
    </Badge>
  );
}

function JsonBlock({ value }: { value: unknown }) {
  return (
    <pre className="text-xs bg-muted/50 rounded-2xl p-4 overflow-auto whitespace-pre-wrap break-all">
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}

function getItemCategories(item: Item): string[] {
  return item.tags
    .filter((tag) => tag.startsWith("Category:"))
    .map((tag) => tag.replace(/^Category:/, ""))
    .sort((a, b) => a.localeCompare(b));
}

function isHiddenVariantItemId(itemId: string): boolean {
  return /(?:Dmg|Off|Loose|OffLoose)$/i.test(itemId);
}

function isBrowseableItem(item: Item): boolean {
  return !isHiddenVariantItemId(item.id);
}

export default function OstranautsRelationshipViewer() {
  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [query, setQuery] = useState("ItmHeater01");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [sortMode, setSortMode] = useState<SortMode>("name");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadDataset() {
      try {
        setLoading(true);
        setError(null);

        const response = await fetch("/api/ostranauts", { cache: "no-store" });
        const data = (await response.json()) as Dataset | { error?: string };

        if (!response.ok) {
          throw new Error(
            "error" in data && typeof data.error === "string"
              ? data.error
              : "Failed to load Ostranauts data."
          );
        }

        setDataset(data as Dataset);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unknown error");
      } finally {
        setLoading(false);
      }
    }

    loadDataset();
  }, []);

  const allCategories = useMemo(() => {
    if (!dataset) return [];

    const categories = new Set<string>();
    for (const item of dataset.items) {
      for (const category of getItemCategories(item)) {
        categories.add(category);
      }
    }

    return Array.from(categories).sort((a, b) => a.localeCompare(b));
  }, [dataset]);


  const filteredItems = useMemo(() => {
  if (!dataset) return [];

  const q = query.trim().toLowerCase();

  let items = dataset.items.filter((item) => {
    if (!isBrowseableItem(item)) return false;

    const matchesQuery =
      !q ||
      item.id.toLowerCase().includes(q) ||
      (item.name ?? "").toLowerCase().includes(q) ||
      item.tags.some((tag) => tag.toLowerCase().includes(q));

    const categories = getItemCategories(item);
    const matchesCategory =
      selectedCategory === "all" || categories.includes(selectedCategory);

    return matchesQuery && matchesCategory;
  });

  items = [...items].sort((a, b) => {
    if (sortMode === "relationships") {
      return b.relationships.length - a.relationships.length || a.id.localeCompare(b.id);
    }
    if (sortMode === "id") {
      return a.id.localeCompare(b.id);
    }
    return (a.name ?? a.id).localeCompare(b.name ?? b.id);
  });

  return items;
}, [dataset, query, selectedCategory, sortMode]);

  const selectedItem = useMemo(() => {
    if (!filteredItems.length) return null;

    const exact = filteredItems.find(
      (item) => item.id.toLowerCase() === query.trim().toLowerCase()
    );

    return exact ?? filteredItems[0];
  }, [filteredItems, query]);

  const connectedEdges = useMemo(() => {
    if (!dataset || !selectedItem) return [];

    return dataset.graph.edges.filter(
      (edge) =>
        edge.to === `item:${selectedItem.id}` ||
        edge.from === `item:${selectedItem.id}`
    );
  }, [dataset, selectedItem]);

  const forceGraphData = useMemo(() => {
    if (!dataset || !selectedItem) {
      return { nodes: [], links: [] };
    }

    const rootId = `item:${selectedItem.id}`;
    const nodeMap = new Map<string, ForceGraphNode>();
    const links: ForceGraphLink[] = [];

    function inferKind(nodeId: string): string {
      if (nodeId.startsWith("item:")) return "item";
      if (nodeId.startsWith("condowner:")) return "condowner";
      if (nodeId.startsWith("lootTable:")) return "loot";
      if (nodeId.startsWith("store:")) return "store";
      if (nodeId.startsWith("installable:")) return "installable";
      return "other";
    }

    function inferName(nodeId: string): string {
      const found = dataset.graph.nodes.find((n) => n.id === nodeId);
      if (found?.label) return found.label;
      return nodeId.replace(/^[^:]+:/, "");
    }

    nodeMap.set(rootId, {
      id: rootId,
      name: inferName(rootId),
      kind: "item",
    });

    for (const edge of connectedEdges) {
      const sourceId = edge.from;
      const targetId = edge.to;

      if (!nodeMap.has(sourceId)) {
        nodeMap.set(sourceId, {
          id: sourceId,
          name: inferName(sourceId),
          kind: inferKind(sourceId),
        });
      }

      if (!nodeMap.has(targetId)) {
        nodeMap.set(targetId, {
          id: targetId,
          name: inferName(targetId),
          kind: inferKind(targetId),
        });
      }

      links.push({
        source: sourceId,
        target: targetId,
        label: edge.type,
      });
    }

    return {
      nodes: Array.from(nodeMap.values()),
      links,
    };
  }, [dataset, selectedItem, connectedEdges]);

  return (
    <div className="min-h-screen bg-background p-6 md:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="grid lg:grid-cols-[1.4fr_0.8fr] gap-6"
        >
          <Card className="rounded-[28px] shadow-sm border">
            <CardContent className="p-6 md:p-8">
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                    <Network className="h-4 w-4" />
                    Ostranauts local relationship viewer
                  </div>
                  <h1 className="text-3xl md:text-4xl font-semibold tracking-tight">
                    Parse local files and inspect relationships
                  </h1>
                  <p className="text-muted-foreground max-w-2xl">
                    The app reads Ostranauts JSON from your local directory configured in{" "}
                    <code className="px-1 py-0.5 rounded bg-muted">OSTRANAUTS_DATA_DIR</code>,
                    then shows items, variants, categories, warnings, and graph edges.
                  </p>
                </div>

                <div className="text-sm text-muted-foreground rounded-2xl border px-4 py-3 bg-muted/30 max-w-md">
                  <div className="font-medium text-foreground flex items-center gap-2">
                    <FolderSearch className="h-4 w-4" />
                    Data source
                  </div>
                  <div className="mt-1 break-all">
                    {dataset?.summary.rootDir ?? "Loading from OSTRANAUTS_DATA_DIR..."}
                  </div>
                </div>
              </div>

              {error ? (
                <div className="mt-4 rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
                  {error}
                </div>
              ) : null}
            </CardContent>
          </Card>

          <div className="grid grid-cols-2 gap-4">
            <StatCard title="Items" value={dataset?.items.length ?? 0} icon={Boxes} />
            <StatCard title="Warnings" value={dataset?.warnings.length ?? 0} icon={AlertTriangle} />
            <StatCard title="Nodes" value={dataset?.graph.nodes.length ?? 0} icon={Network} />
            <StatCard title="Files" value={dataset?.files.length ?? 0} icon={Database} />
          </div>
        </motion.div>

        {loading ? (
          <Card className="rounded-[28px] shadow-sm">
            <CardContent className="p-8 text-muted-foreground">
              Loading Ostranauts data from disk...
            </CardContent>
          </Card>
        ) : null}

        {!loading && !error ? (
          <div className="grid lg:grid-cols-[340px_minmax(0,1fr)] gap-6">
            <Card className="rounded-[28px] shadow-sm h-[78vh]">
              <CardHeader className="pb-3 space-y-4">
                <CardTitle className="text-lg">Browse items</CardTitle>

                <div className="space-y-3">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search by item id, name, or tag"
                      className="pl-9 rounded-2xl"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs text-muted-foreground">Category</label>
                      <select
                        value={selectedCategory}
                        onChange={(e) => setSelectedCategory(e.target.value)}
                        className="w-full rounded-2xl border bg-background px-3 py-2 text-sm"
                      >
                        <option value="all">All categories</option>
                        {allCategories.map((category) => (
                          <option key={category} value={category}>
                            {category}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs text-muted-foreground">Sort by</label>
                      <select
                        value={sortMode}
                        onChange={(e) => setSortMode(e.target.value as SortMode)}
                        className="w-full rounded-2xl border bg-background px-3 py-2 text-sm"
                      >
                        <option value="name">Name</option>
                        <option value="id">ID</option>
                        <option value="relationships">Relationships</option>
                      </select>
                    </div>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="pt-0 h-[calc(78vh-168px)]">
                <ScrollArea className="h-full pr-2">
                  <div className="space-y-2">
                    {filteredItems.map((item) => {
                      const active = selectedItem?.id === item.id;
                      const categories = getItemCategories(item);

                      return (
                        <button
                          key={item.id}
                          onClick={() => setQuery(item.id)}
                          className={`w-full text-left rounded-2xl border p-4 transition ${
                            active ? "bg-muted border-foreground/20" : "hover:bg-muted/50"
                          }`}
                        >
                          <div className="font-medium">{item.name ?? item.id}</div>
                          <div className="text-xs text-muted-foreground mt-1">{item.id}</div>

                          <div className="flex flex-wrap gap-2 mt-3">
                            {categories.slice(0, 2).map((category) => (
                              <Badge key={category} variant="outline" className="rounded-xl">
                                {category}
                              </Badge>
                            ))}
                            <Badge variant="secondary" className="rounded-xl">
                              {item.relationships.length} rel
                            </Badge>
                          </div>
                        </button>
                      );
                    })}

                    {!filteredItems.length ? (
                      <div className="text-sm text-muted-foreground p-4">
                        No matching items found.
                      </div>
                    ) : null}
                  </div>
                </ScrollArea>
              </CardContent>
            </Card>

            <div className="space-y-6 min-w-0">
              {selectedItem ? (
                <Card className="rounded-[28px] shadow-sm">
                  <CardHeader>
                    <div className="flex items-start justify-between gap-4 flex-wrap">
                      <div>
                        <CardTitle className="text-2xl">
                          {selectedItem.name ?? selectedItem.id}
                        </CardTitle>
                        <div className="text-sm text-muted-foreground mt-1">
                          {selectedItem.id}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {getItemCategories(selectedItem).map((category) => (
                          <Badge key={category} variant="outline" className="rounded-xl">
                            {category}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent>
                    <Tabs defaultValue="relationships" className="w-full">
                      <TabsList className="grid grid-cols-5 rounded-2xl">
                        <TabsTrigger value="relationships">Relationships</TabsTrigger>
                        <TabsTrigger value="variants">Variants</TabsTrigger>
			<TabsTrigger value="stats">Stats</TabsTrigger>
			<TabsTrigger value="loot">Loot</TabsTrigger>
                        <TabsTrigger value="appearances">Appearances</TabsTrigger>
                        <TabsTrigger value="graph">Graph</TabsTrigger>
                        <TabsTrigger value="raw">Raw</TabsTrigger>
                      </TabsList>

                      <TabsContent value="relationships" className="mt-4">
                        <Card className="rounded-2xl border-dashed">
                          <CardContent className="p-4 space-y-3">
                            {selectedItem.relationships.length ? (
                              selectedItem.relationships.map((rel, idx) => (
                                <div
                                  key={`${rel.type}-${rel.targetId}-${idx}`}
                                  className="rounded-2xl border p-4 flex items-start justify-between gap-4 flex-wrap"
                                >
                                  <div>
                                    <div className="font-medium">{rel.targetId}</div>
                                    <div className="text-sm text-muted-foreground mt-1">
                                      from {rel.sourceFile}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <RelationshipBadge type={rel.type} />
                                    {rel.inferred ? (
                                      <Badge className="rounded-xl" variant="secondary">
                                        inferred
                                      </Badge>
                                    ) : null}
                                  </div>
                                </div>
                              ))
                            ) : (
                              <div className="text-sm text-muted-foreground">
                                No relationships recorded.
                              </div>
                            )}
                          </CardContent>
                        </Card>
                      </TabsContent>

                      <TabsContent value="variants" className="mt-4">
                        <Card className="rounded-2xl border-dashed">
                          <CardContent className="p-4 space-y-3">
                            {selectedItem.variants.length ? (
                              selectedItem.variants.map((variant) => (
                                <div
                                  key={variant.targetItemId}
                                  className="rounded-2xl border p-4 flex items-center justify-between gap-4 flex-wrap"
                                >
                                  <div>
                                    <div className="font-medium">{variant.targetItemId}</div>
                                    <div className="text-sm text-muted-foreground mt-1">
                                      source: {variant.source}
                                    </div>
                                  </div>
                                  <RelationshipBadge type={variant.type} />
                                </div>
                              ))
                            ) : (
                              <div className="text-sm text-muted-foreground">
                                No variants found.
                              </div>
                            )}
                          </CardContent>
                        </Card>
                      </TabsContent>

<TabsContent value="stats" className="mt-4">
  <div className="grid xl:grid-cols-2 gap-4">
    <Card className="rounded-2xl border-dashed">
      <CardHeader>
        <CardTitle className="text-base">Parsed stats</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {selectedItem.stats.length ? (
          selectedItem.stats.map((stat) => (
            <div
              key={stat.key}
              className="rounded-2xl border p-4 flex items-center justify-between gap-4"
            >
              <div className="font-medium">{stat.key}</div>
              <div className="text-sm text-muted-foreground break-all">
                {String(stat.value)}
              </div>
            </div>
          ))
        ) : (
          <div className="text-sm text-muted-foreground">
            No parsed stats found.
          </div>
        )}
      </CardContent>
    </Card>

    <Card className="rounded-2xl border-dashed">
      <CardHeader>
        <CardTitle className="text-base">Parsed starting conditions</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {selectedItem.parsedConds.length ? (
          selectedItem.parsedConds.map((cond) => (
            <div
              key={`${cond.name}-${cond.valueRaw}`}
              className="rounded-2xl border p-4"
            >
              <div className="font-medium">{cond.name}</div>
              <div className="text-sm text-muted-foreground mt-1">
                value: {cond.valueRaw}
              </div>
              <div className="text-xs text-muted-foreground mt-2">
                chance: {cond.chance ?? "—"}
              </div>
            </div>
          ))
        ) : (
          <div className="text-sm text-muted-foreground">
            No parsed starting conditions found.
          </div>
        )}
      </CardContent>
    </Card>
  </div>
</TabsContent>


<TabsContent value="loot" className="mt-4">
  <div className="space-y-4">
    {selectedItem.lootLinks.length ? (
      selectedItem.lootLinks.map((loot) => (
        <Card key={loot.lootId} className="rounded-2xl border-dashed">
          <CardHeader>
            <CardTitle className="text-base">{loot.lootId}</CardTitle>
            <div className="text-sm text-muted-foreground">
              {loot.type ?? "unknown"} · {loot.sourceFile}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <div className="font-medium mb-2">Produces / contains (aCOs)</div>
              <div className="space-y-2">
                {loot.aCOs.length ? (
                  loot.aCOs.map((ref) => (
                    <div
                      key={ref.raw}
                      className="rounded-2xl border p-4 flex items-center justify-between gap-4 flex-wrap"
                    >
                      <div className="font-medium">{ref.target}</div>
                      <div className="text-sm text-muted-foreground">
                        chance: {ref.chance ?? "—"} · qty:{" "}
                        {ref.quantityMin === ref.quantityMax
                          ? ref.quantityMin ?? "—"
                          : `${ref.quantityMin ?? "—"}-${ref.quantityMax ?? "—"}`}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-sm text-muted-foreground">No aCOs entries.</div>
                )}
              </div>
            </div>

            <div>
              <div className="font-medium mb-2">Nested loot refs (aLoots)</div>
              <div className="space-y-2">
                {loot.aLoots.length ? (
                  loot.aLoots.map((ref) => (
                    <div
                      key={ref.raw}
                      className="rounded-2xl border p-4 flex items-center justify-between gap-4 flex-wrap"
                    >
                      <div className="font-medium">{ref.target}</div>
                      <div className="text-sm text-muted-foreground">
                        chance: {ref.chance ?? "—"} · qty:{" "}
                        {ref.quantityMin === ref.quantityMax
                          ? ref.quantityMin ?? "—"
                          : `${ref.quantityMin ?? "—"}-${ref.quantityMax ?? "—"}`}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-sm text-muted-foreground">No aLoots entries.</div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      ))
    ) : (
      <Card className="rounded-2xl border-dashed">
        <CardContent className="p-4 text-sm text-muted-foreground">
          No loot definition linked directly to this item.
        </CardContent>
      </Card>
    )}
  </div>
</TabsContent>
                      <TabsContent value="appearances" className="mt-4">
                        <Card className="rounded-2xl border-dashed">
                          <CardContent className="p-4 space-y-3">
                            {selectedItem.appearances.length ? (
                              selectedItem.appearances.map((appearance, idx) => (
                                <div
                                  key={`${appearance.kind}-${appearance.sourceId}-${idx}`}
                                  className="rounded-2xl border p-4 flex items-start justify-between gap-4 flex-wrap"
                                >
                                  <div>
                                    <div className="font-medium">{appearance.sourceId}</div>
                                    <div className="text-sm text-muted-foreground mt-1">
                                      {appearance.kind} · {appearance.sourceFile}
                                    </div>
                                  </div>
                                  <div className="flex gap-2 flex-wrap">
                                    <Badge variant="outline" className="rounded-xl">
                                      chance: {appearance.chance ?? "—"}
                                    </Badge>
                                    <Badge variant="outline" className="rounded-xl">
                                      qty: {appearance.quantity ?? "—"}
                                    </Badge>
                                  </div>
                                </div>
                              ))
                            ) : (
                              <div className="text-sm text-muted-foreground">
                                No loot/store appearances found.
                              </div>
                            )}
                          </CardContent>
                        </Card>
                      </TabsContent>

<TabsContent value="graph" className="mt-4">
  <div className="grid xl:grid-cols-[1.2fr_0.8fr] gap-4">
    <Card className="rounded-2xl border-dashed">
      <CardHeader>
        <CardTitle className="text-base">Relationship graph</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="h-[520px] w-full rounded-2xl overflow-hidden border bg-background">
          <ForceGraph2D
            graphData={forceGraphData}
            nodeLabel={(node) =>
              `${(node as ForceGraphNode).name} (${(node as ForceGraphNode).kind})`
            }
            linkLabel={(link) => (link as ForceGraphLink).label}
            nodeCanvasObject={(node, ctx, globalScale) => {
              const n = node as ForceGraphNode;
              const label = n.name;
              const fontSize = 12 / globalScale;
              ctx.font = `${fontSize}px Sans-Serif`;

              const textWidth = ctx.measureText(label).width;
              const bckgDimensions: [number, number] = [
                textWidth + 8 / globalScale,
                fontSize + 6 / globalScale,
              ];

              let fill = "#888";
              if (n.kind === "item") fill = "#222";
              if (n.kind === "condowner") fill = "#666";
              if (n.kind === "loot") fill = "#555";
              if (n.kind === "store") fill = "#555";
              if (n.kind === "installable") fill = "#555";

              const x = node.x ?? 0;
              const y = node.y ?? 0;

              ctx.fillStyle = "rgba(255,255,255,0.9)";
              ctx.fillRect(
                x - bckgDimensions[0] / 2,
                y - bckgDimensions[1] / 2,
                bckgDimensions[0],
                bckgDimensions[1]
              );

              ctx.strokeStyle = fill;
              ctx.strokeRect(
                x - bckgDimensions[0] / 2,
                y - bckgDimensions[1] / 2,
                bckgDimensions[0],
                bckgDimensions[1]
              );

              ctx.textAlign = "center";
              ctx.textBaseline = "middle";
              ctx.fillStyle = fill;
              ctx.fillText(label, x, y);
            }}
            linkCanvasObjectMode={() => "after"}
            linkCanvasObject={(link, ctx, globalScale) => {
              const l = link as unknown as {
                source: { x?: number; y?: number };
                target: { x?: number; y?: number };
                label: string;
              };

              if (
                l.source.x == null ||
                l.source.y == null ||
                l.target.x == null ||
                l.target.y == null
              ) {
                return;
              }

              const label = l.label;
              const fontSize = 10 / globalScale;
              ctx.font = `${fontSize}px Sans-Serif`;

              const midX = (l.source.x + l.target.x) / 2;
              const midY = (l.source.y + l.target.y) / 2;

              const textWidth = ctx.measureText(label).width;
              ctx.fillStyle = "rgba(255,255,255,0.85)";
              ctx.fillRect(
                midX - textWidth / 2 - 2,
                midY - fontSize / 2 - 2,
                textWidth + 4,
                fontSize + 4
              );

              ctx.textAlign = "center";
              ctx.textBaseline = "middle";
              ctx.fillStyle = "#444";
              ctx.fillText(label, midX, midY);
            }}
          />
        </div>
      </CardContent>
    </Card>

    <div className="space-y-4">
      <Card className="rounded-2xl border-dashed">
        <CardHeader>
          <CardTitle className="text-base">Connected edges</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {connectedEdges.length ? (
            connectedEdges.map((edge, idx) => (
              <div key={`${edge.type}-${idx}`} className="rounded-2xl border p-4">
                <div className="font-medium">{edge.type}</div>
                <div className="text-sm text-muted-foreground mt-1 break-all">
                  {edge.from} → {edge.to}
                </div>
                <div className="text-xs text-muted-foreground mt-2">
                  {edge.sourceFile}
                </div>
              </div>
            ))
          ) : (
            <div className="text-sm text-muted-foreground">
              No graph edges found.
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="rounded-2xl border-dashed">
        <CardHeader>
          <CardTitle className="text-base">Mini subgraph JSON</CardTitle>
        </CardHeader>
        <CardContent>
          <JsonBlock
            value={{
              item: selectedItem.id,
              categories: getItemCategories(selectedItem),
              nodes: forceGraphData.nodes,
              links: forceGraphData.links,
            }}
          />
        </CardContent>
      </Card>
    </div>
  </div>
</TabsContent>


                      <TabsContent value="raw" className="mt-4">
                        <JsonBlock value={selectedItem} />
                      </TabsContent>
                    </Tabs>
                  </CardContent>
                </Card>
              ) : (
                <Card className="rounded-[28px] shadow-sm">
                  <CardContent className="p-8 text-muted-foreground">
                    Select an item to inspect its relationships.
                  </CardContent>
                </Card>
              )}

              <div className="grid xl:grid-cols-2 gap-6">
                <Card className="rounded-[28px] shadow-sm">
                  <CardHeader>
                    <CardTitle className="text-lg flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4" />
                      Warnings
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ScrollArea className="h-72 pr-2">
                      <div className="space-y-3">
                        {dataset?.warnings.length ? (
                          dataset.warnings.map((warning, idx) => (
                            <div key={`${warning.code}-${idx}`} className="rounded-2xl border p-4">
                              <div className="font-medium">{warning.code}</div>
                              <div className="text-sm text-muted-foreground mt-1">
                                {warning.message}
                              </div>
                              <div className="text-xs text-muted-foreground mt-2">
                                {warning.sourceFile}
                                {warning.rawPath ? ` · ${warning.rawPath}` : ""}
                              </div>
                            </div>
                          ))
                        ) : (
                          <div className="text-sm text-muted-foreground">No warnings.</div>
                        )}
                      </div>
                    </ScrollArea>
                  </CardContent>
                </Card>

                <Card className="rounded-[28px] shadow-sm">
                  <CardHeader>
                    <CardTitle className="text-lg flex items-center gap-2">
                      <Database className="h-4 w-4" />
                      Loaded files
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ScrollArea className="h-72 pr-2">
                      <div className="space-y-3">
                        {dataset?.files.map((doc) => (
                          <div key={doc.relativePath} className="rounded-2xl border p-4">
                            <div className="font-medium break-all">{doc.relativePath}</div>
                            <div className="text-sm text-muted-foreground mt-1">
                              {Array.isArray(doc.content)
                                ? `${doc.content.length} top-level records`
                                : "object JSON"}
                            </div>
                            <div className="text-xs text-muted-foreground mt-2">
                              folder: {doc.folder}
                            </div>
                          </div>
                        )) ?? (
                          <div className="text-sm text-muted-foreground">No files loaded.</div>
                        )}
                      </div>
                    </ScrollArea>
                  </CardContent>
                </Card>
              </div>

              <Card className="rounded-[28px] shadow-sm">
                <CardHeader>
                  <CardTitle className="text-lg">Folder summary</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-wrap gap-2">
                    {dataset?.summary.byFolder.map((entry) => (
                      <Badge key={entry.folder} variant="outline" className="rounded-xl">
                        {entry.folder}: {entry.count}
                      </Badge>
                    )) ?? null}
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
