import { fromLonLat, toLonLat } from "ol/proj";
import type { WalkwayProperties, WalkwaysGeoJSON } from "../types";
import { getWalkwayCondition } from "./walkwayAccess";

type LonLat = [number, number];

export interface WalkwayPoint {
  key: string;
  coordinate: LonLat;
  walkwayIndex: number;
  position: number;
  lengthFraction: number;
}

export interface GraphEdge {
  to: string;
  coords: LonLat[];
  properties: WalkwayProperties;
}

export type WalkGraph = Record<string, GraphEdge[]>;

export interface RouteResult {
  found: boolean;
  totalDistance: number;
  coordinates: LonLat[];
  segments: WalkwayProperties[];
}

type RouteStep = { from: string; edge: GraphEdge };
type RouteEndpoint = Pick<WalkwayPoint, "key" | "coordinate">;

const coordToKey = ([lon, lat]: LonLat): string =>
  `${lon.toFixed(6)},${lat.toFixed(6)}`;

function walkwayEnds(coords: LonLat[]) {
  const lastPosition = coords.length - 1;
  return [
    { key: coordToKey(coords[0]), coordinate: coords[0], position: 0, lengthFraction: 0 },
    { key: coordToKey(coords[lastPosition]), coordinate: coords[lastPosition], position: lastPosition, lengthFraction: 1 },
  ];
}

export function buildWalkGraph(
  geojson: WalkwaysGeoJSON,
  selectedPoints: readonly WalkwayPoint[] = [],
): WalkGraph {
  const graph: WalkGraph = {};

  for (const [walkwayIndex, feature] of geojson.features.entries()) {
    const coords = feature.geometry.coordinates;
    if (coords.length < 2) continue;

    const lastPosition = coords.length - 1;
    const innerPoints = selectedPoints
      .filter((point) => point.walkwayIndex === walkwayIndex && point.position > 0 && point.position < lastPosition)
      .sort((first, second) => first.position - second.position);
    const [first, last] = walkwayEnds(coords);
    const stops = [first, ...innerPoints, last];

    for (let index = 1; index < stops.length; index++) {
      const from = stops[index - 1];
      const to = stops[index];
      if (from.position === to.position) continue;

      const edgeCoords = [
        from.coordinate,
        ...coords.slice(Math.floor(from.position) + 1, Math.ceil(to.position)),
        to.coordinate,
      ];
      const properties = {
        ...feature.properties,
        length_m: feature.properties.length_m * (to.lengthFraction - from.lengthFraction),
      };
      (graph[from.key] ??= []).push({ to: to.key, coords: edgeCoords, properties });
      (graph[to.key] ??= []).push({ to: from.key, coords: [...edgeCoords].reverse(), properties });
    }
  }

  return graph;
}

export function findNearestWalkwayPoint(
  [clickX, clickY]: number[],
  geojson: WalkwaysGeoJSON,
  maxDistance: number,
  junctionDistance = 0,
): WalkwayPoint | null {
  let nearest: WalkwayPoint | null = null;
  let nearestDistanceSquared = maxDistance * maxDistance;

  for (const [walkwayIndex, { geometry }] of geojson.features.entries()) {
    const projected = geometry.coordinates.map((point) => fromLonLat(point));
    let length = 0;
    let closest: { coordinate: number[]; position: number; distanceAlong: number } | null = null;

    for (let index = 1; index < projected.length; index++) {
      const [startX, startY] = projected[index - 1];
      const [endX, endY] = projected[index];
      const dx = endX - startX;
      const dy = endY - startY;
      const segmentLengthSquared = dx * dx + dy * dy;
      if (segmentLengthSquared === 0) continue;

      const segmentLength = Math.sqrt(segmentLengthSquared);
      const along = ((clickX - startX) * dx + (clickY - startY) * dy) / segmentLengthSquared;
      const fraction = Math.max(0, Math.min(1, along));
      const x = startX + dx * fraction;
      const y = startY + dy * fraction;
      const distanceSquared = (clickX - x) ** 2 + (clickY - y) ** 2;
      if (distanceSquared < nearestDistanceSquared) {
        nearestDistanceSquared = distanceSquared;
        closest = {
          coordinate: [x, y],
          position: index - 1 + fraction,
          distanceAlong: length + segmentLength * fraction,
        };
      }
      length += segmentLength;
    }

    if (!closest) continue;
    const { position, distanceAlong } = closest;
    const [lon, lat] = toLonLat(closest.coordinate);
    const coordinate: LonLat = Number.isInteger(position) ? geometry.coordinates[position] : [lon, lat];
    const atEndpoint = position === 0 || position === projected.length - 1;
    nearest = {
      key: atEndpoint ? coordToKey(coordinate) : `walkway:${walkwayIndex}:${position}`,
      coordinate,
      walkwayIndex,
      position,
      lengthFraction: distanceAlong / length,
    };
  }

  if (!nearest || junctionDistance <= 0) return nearest;

  const { walkwayIndex } = nearest;
  const { geometry, properties } = geojson.features[walkwayIndex];
  if (getWalkwayCondition(properties) === "accessible") return nearest;

  let junctionDistanceSquared = junctionDistance * junctionDistance;
  for (const endpoint of walkwayEnds(geometry.coordinates)) {
    const [x, y] = fromLonLat(endpoint.coordinate);
    const distanceSquared = (clickX - x) ** 2 + (clickY - y) ** 2;
    if (distanceSquared < junctionDistanceSquared) {
      nearest = { ...endpoint, walkwayIndex };
      junctionDistanceSquared = distanceSquared;
    }
  }
  return nearest;
}

export function runDijkstra(
  graph: WalkGraph,
  startKey: string,
  endKey: string,
  accessibleOnly: boolean,
): RouteResult {
  const distances: Record<string, number> = {};
  const previous: Record<string, RouteStep | null> = {};
  const unvisited = new Set<string>(Object.keys(graph));

  for (const node of unvisited) {
    distances[node] = Infinity;
    previous[node] = null;
  }
  distances[startKey] = 0;

  while (unvisited.size > 0) {
    let current: string | null = null;
    let smallestDist = Infinity;

    for (const node of unvisited) {
      if (distances[node] < smallestDist) {
        smallestDist = distances[node];
        current = node;
      }
    }

    if (current === null || current === endKey) break;
    unvisited.delete(current);

    for (const edge of graph[current] || []) {
      if (!unvisited.has(edge.to)) continue;

      if (accessibleOnly && getWalkwayCondition(edge.properties) !== "accessible") {
        continue;
      }

      const candidateDist = distances[current] + edge.properties.length_m;
      if (candidateDist < distances[edge.to]) {
        distances[edge.to] = candidateDist;
        previous[edge.to] = { from: current, edge };
      }
    }
  }

  if (!Number.isFinite(distances[endKey])) {
    return { found: false, totalDistance: 0, coordinates: [], segments: [] };
  }

  const segments: WalkwayProperties[] = [];
  const coordinates: LonLat[] = [];
  let step: string | null = endKey;

  while (step !== null) {
    const prevRecord: RouteStep | null = previous[step];
    if (!prevRecord) break;
    segments.unshift(prevRecord.edge.properties);
    coordinates.unshift(...prevRecord.edge.coords);
    step = prevRecord.from;
  }

  return {
    found: true,
    totalDistance: distances[endKey],
    coordinates,
    segments,
  };
}

type AccessibleRoute = {
  result: RouteResult;
  start: RouteEndpoint;
  end: RouteEndpoint;
};

function accessibleEndpointOptions(
  graph: WalkGraph,
  walkways: WalkwaysGeoJSON,
  point: WalkwayPoint,
) {
  function hasAccessibleEdge({ key }: RouteEndpoint) {
    return graph[key]?.some((edge) => getWalkwayCondition(edge.properties) === "accessible");
  }

  if (hasAccessibleEdge(point)) return [{ point, offset: 0 }];

  const { geometry, properties } = walkways.features[point.walkwayIndex];
  return walkwayEnds(geometry.coordinates)
    .filter(hasAccessibleEdge)
    .map((endpoint) => ({
      point: endpoint,
      offset: Math.abs(endpoint.lengthFraction - point.lengthFraction) * properties.length_m,
    }));
}

export function findAccessibleRoute(
  graph: WalkGraph,
  walkways: WalkwaysGeoJSON,
  start: WalkwayPoint,
  end: WalkwayPoint,
): AccessibleRoute {
  const exact = runDijkstra(graph, start.key, end.key, true);
  if (exact.found) return { result: exact, start, end };

  const fromOptions = accessibleEndpointOptions(graph, walkways, start);
  const toOptions = accessibleEndpointOptions(graph, walkways, end);
  let best: AccessibleRoute | null = null;
  let bestOffset = Infinity;

  for (const from of fromOptions) {
    for (const to of toOptions) {
      const offset = from.offset + to.offset;
      if (offset > bestOffset || from.point.key === to.point.key) continue;
      if (from.point.key === start.key && to.point.key === end.key) continue;

      const result = runDijkstra(graph, from.point.key, to.point.key, true);
      if (result.found && (!best || offset < bestOffset || result.totalDistance < best.result.totalDistance)) {
        best = { result, start: from.point, end: to.point };
        bestOffset = offset;
      }
    }
  }

  return best ?? { result: exact, start, end };
}
