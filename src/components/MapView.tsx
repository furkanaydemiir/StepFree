import { useEffect, useMemo, useRef, useState } from "react";
import Map from "ol/Map";
import "ol/ol.css";
import VectorSource from "ol/source/Vector";
import { OSM } from "ol/source";
import TileLayer from "ol/layer/Tile";
import { Overlay, View } from "ol";
import { fromLonLat } from "ol/proj";
import VectorLayer from "ol/layer/Vector";
import GeoJSON from "ol/format/GeoJSON";
import { Style, Stroke, Fill, Circle as CircleStyle, RegularShape, Text } from "ol/style";
import type { FeatureLike } from "ol/Feature";
import { Box, Button, Paper, Typography, useMediaQuery } from "@mui/material";
import type { SelectedFeatureProps, WalkwayProperties, WalkwaysGeoJSON } from "../types";
import { useAppSelector } from "../redux/hooks";
import Feature from "ol/Feature";
import { LineString, Point } from "ol/geom";
import {
  buildWalkGraph,
  findAccessibleRoute,
  findNearestWalkwayPoint,
  runDijkstra,
  type WalkwayPoint,
} from "../utils/pathfinding";
import { getWalkwayCondition, maxSlopePct, minWidthCm } from "../utils/walkwayAccess";
import RouteComparison from "./RouteComparison";

const format = new GeoJSON();
const routeSnapTolerancePx = 18;
const junctionSnapTolerancePx = 5;
const walkwayColors = { accessible: "#10b981", steep: "#f59e0b", blocked: "#ef4444" };
const obstacleColors = { 1: "#eab308", 2: "#f97316", 3: "#7c3aed" };
const routeColors = { shortest: "#ef4444", accessible: "#0ea5e9" };

const walkwayOutline = new Style({ zIndex: 0, stroke: new Stroke({ color: "#ffffff", width: 7 }) });
const walkwayStyles = {
  accessible: new Style({ zIndex: 1, stroke: new Stroke({ color: walkwayColors.accessible, width: 4 }) }),
  steep: new Style({ zIndex: 1, stroke: new Stroke({ color: walkwayColors.steep, width: 4 }) }),
  blocked: new Style({ zIndex: 1, stroke: new Stroke({ color: walkwayColors.blocked, width: 4 }) }),
};
const routeStyles = {
  shortest: new Style({
    zIndex: 1,
    stroke: new Stroke({ color: routeColors.shortest, width: 4, lineDash: [10, 8] }),
  }),
  accessible: new Style({
    zIndex: 0,
    stroke: new Stroke({ color: routeColors.accessible, width: 6 }),
  }),
};

const obstacleOutline = new Stroke({ color: "#ffffff", width: 2 });
const obstacleStyles = {
  1: new Style({
    image: new CircleStyle({ radius: 7, fill: new Fill({ color: obstacleColors[1] }), stroke: obstacleOutline }),
  }),
  2: new Style({
    image: new CircleStyle({ radius: 7, fill: new Fill({ color: obstacleColors[2] }), stroke: obstacleOutline }),
  }),
  3: new Style({
    image: new RegularShape({
      points: 3,
      radius: 10,
      fill: new Fill({ color: obstacleColors[3] }),
      stroke: obstacleOutline,
    }),
  }),
};

type LegendItem = { label: string; color: string; symbol?: "point" | "triangle" | "dashed" };

function MapLegend() {
  const wideScreen = useMediaQuery("(min-width: 600px)");
  const groups: { label: string; items: LegendItem[] }[] = [
    {
      label: "Yaya yolları",
      items: [
        { label: "Engelsiz rota ölçütlerine uygun", color: walkwayColors.accessible },
        { label: `Eğim %${maxSlopePct} üzerinde`, color: walkwayColors.steep },
        { label: `Basamak veya ${minWidthCm} cm altı`, color: walkwayColors.blocked },
      ],
    },
    {
      label: "Engel şiddeti",
      items: [
        { label: "1 · Düşük", color: obstacleColors[1], symbol: "point" },
        { label: "2 · Orta", color: obstacleColors[2], symbol: "point" },
        { label: "3 · Yüksek", color: obstacleColors[3], symbol: "triangle" },
      ],
    },
    {
      label: "Rotalar",
      items: [
        { label: "En kısa rota", color: routeColors.shortest, symbol: "dashed" },
        { label: "Engelsiz rota", color: routeColors.accessible },
      ],
    },
  ];

  return (
    <Paper component="details" open={wideScreen} elevation={3} sx={{ p: 1.5 }}>
      <Typography component="summary" variant="subtitle2" sx={{ cursor: "pointer" }}>
        Harita lejantı
      </Typography>
      <Box sx={{ display: "grid", gap: 0.75, mt: 0.75 }}>
        {groups.map(({ label, items }) => (
          <Box key={label}>
            <Typography component="h3" variant="caption" sx={{ fontWeight: 700 }}>
              {label}
            </Typography>
            <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0 }}>
              {items.map(({ label, color, symbol }) => (
                <Box key={label} component="li" sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                  <Box aria-hidden="true" sx={{ display: "grid", placeItems: "center", width: 24, flexShrink: 0 }}>
                    <Box
                      sx={symbol === "point"
                        ? { width: 10, height: 10, borderRadius: "50%", bgcolor: color }
                        : symbol === "triangle"
                          ? { width: 14, height: 12, bgcolor: color, clipPath: "polygon(50% 0, 100% 100%, 0 100%)" }
                          : { width: "100%", borderTop: `3px ${symbol === "dashed" ? "dashed" : "solid"} ${color}` }}
                    />
                  </Box>
                  <Typography variant="caption">{label}</Typography>
                </Box>
              ))}
            </Box>
          </Box>
        ))}
      </Box>
    </Paper>
  );
}

function MapView() {
  const [walkways, setWalkways] = useState<WalkwaysGeoJSON | null>(null);
  const [missedWalkway, setMissedWalkway] = useState(false);
  const routeSourceRef = useRef<VectorSource | null>(null);
  const markerSourceRef = useRef<VectorSource | null>(null);
  const [selectedPoints, setSelectedPoints] = useState<{
    start: WalkwayPoint | null;
    end: WalkwayPoint | null;
  }>({
    start: null,
    end: null,
  });

  const isInspect = useAppSelector((state) => state.inspect.isInspect);
  const isInspectRef = useRef<boolean>(isInspect);
  const mapRef = useRef<HTMLDivElement | null>(null);
  const overLayRef = useRef<Overlay | null>(null);
  const popupRef = useRef<HTMLDivElement | null>(null);
  const [selected, setSelected] = useState<SelectedFeatureProps | null>(null);

  const { start, end } = selectedPoints;
  const { shortest, accessibleRoute } = useMemo(() => {
    if (!walkways || !start || !end) return { shortest: null, accessibleRoute: null };

    const graph = buildWalkGraph(walkways, [start, end]);
    return {
      shortest: runDijkstra(graph, start.key, end.key, false),
      accessibleRoute: findAccessibleRoute(graph, walkways, start, end),
    };
  }, [walkways, start, end]);
  const accessible = accessibleRoute?.result ?? null;
  const alternateStart = accessibleRoute?.result.found && accessibleRoute.start.key !== start?.key
    ? accessibleRoute.start
    : null;
  const alternateEnd = accessibleRoute?.result.found && accessibleRoute.end.key !== end?.key
    ? accessibleRoute.end
    : null;
  const accessibleEndpointNote = alternateStart || alternateEnd
    ? `Engelsiz rota ${alternateStart ? "A′" : "A"} ile ${alternateEnd ? "B′" : "B"} arasındadır.`
    : null;

  useEffect(() => {
    isInspectRef.current = isInspect;
    if (mapRef.current) {
      mapRef.current.style.cursor = isInspect ? "" : "crosshair";
    }
  }, [isInspect]);

  useEffect(() => {
    if (!mapRef.current || !popupRef.current) return;
    const target = mapRef.current;
    let loadedWalkways: WalkwaysGeoJSON | null = null;

    const boundarySource = new VectorSource({
      url: "/study_boundary.geojson",
      format: format,
    });

    const dummyWalkwaysSource = new VectorSource({
      url: "/dummy_walkways.geojson",
      format: format,
    });

    const dummyObstaclesSource = new VectorSource({
      url: "/dummy_obstacles.geojson",
      format: format,
    });

    const osmLayer = new TileLayer({
      source: new OSM(),
      className: "ol-layer stepfree-basemap",
    });
    const routeSource = new VectorSource();
    const markerSource = new VectorSource();

    const routeLayer = new VectorLayer({
      source: routeSource,
      zIndex: 3,
      style: (feature) => feature.get("routeType") === "shortest" ? routeStyles.shortest : routeStyles.accessible,
    });

    const markerLayer = new VectorLayer({
      source: markerSource,
      zIndex: 5,
      style: (feature) => {
        const label = feature.get("label");
        const isAlternate = label === "A′" || label === "B′";
        const fillColor = isAlternate ? "#0369a1" : label === "A" ? "#16a34a" : "#dc2626";
        return new Style({
          zIndex: isAlternate ? 1 : 0,
          image: new CircleStyle({
            radius: 11,
            fill: new Fill({ color: fillColor }),
            stroke: new Stroke({ color: "#ffffff", width: 2.5 }),
          }),
          text: new Text({
            text: label,
            fill: new Fill({ color: "#ffffff" }),
            font: "bold 12px sans-serif",
          }),
        });
      },
    });

    const loadWalkways = () => {
      loadedWalkways = format.writeFeaturesObject(
        dummyWalkwaysSource.getFeatures(),
        { featureProjection: "EPSG:3857", dataProjection: "EPSG:4326" },
      ) as unknown as WalkwaysGeoJSON;

      setWalkways(loadedWalkways);
    };
    dummyWalkwaysSource.once("featuresloadend", loadWalkways);

    routeSourceRef.current = routeSource;
    markerSourceRef.current = markerSource;
    const boundaryLayer = new VectorLayer({
      source: boundarySource,
      zIndex: 1,
      style: new Style({
        stroke: new Stroke({
          color: "#1b365d",
          width: 2.5,
          lineDash: [8, 6],
        }),
        fill: new Fill({
          color: "rgba(27, 54, 93, 0.025)",
        }),
      }),
    });

    const overlay = new Overlay({
      element: popupRef.current,
      positioning: "bottom-center",
      offset: [0, -12],
      autoPan: true,
    });

    const dummyWalkwaysLayer = new VectorLayer({
      source: dummyWalkwaysSource,
      zIndex: 2,
      style: (feature) => {
        const properties = feature.getProperties() as WalkwayProperties;
        return [walkwayOutline, walkwayStyles[getWalkwayCondition(properties)]];
      },
    });

    const dummyObstaclesLayer = new VectorLayer({
      source: dummyObstaclesSource,
      zIndex: 4,
      style: (feature: FeatureLike) => {
        const severity: number = feature.get("severity");
        return severity === 3 || severity === 2 ? obstacleStyles[severity] : obstacleStyles[1];
      },
    });

    const map = new Map({
      target,
      layers: [
        osmLayer,
        boundaryLayer,
        dummyWalkwaysLayer,
        routeLayer,
        dummyObstaclesLayer,
        markerLayer,
      ],
      overlays: [overlay],
      view: new View({
        center: fromLonLat([32.8476, 39.9261]),
        zoom: 16.5,
      }),
    });

    map.on("pointermove", (evt) => {
      if (!isInspectRef.current || evt.dragging) return;
      const hit = map.hasFeatureAtPixel(evt.pixel, {
        layerFilter: (layer) =>
          layer === dummyWalkwaysLayer || layer === dummyObstaclesLayer,
      });
      target.style.cursor = hit ? "pointer" : "";
    });

    map.on("singleclick", (e) => {
      if (isInspectRef.current) {
        // 1. İNCELEME MODU: Popup aç
        let foundfeature: FeatureLike | null = null;
        map.forEachFeatureAtPixel(
          e.pixel,
          (f) => {
            foundfeature = f;
            return true;
          },
          {
            layerFilter: (layer) =>
              layer === dummyWalkwaysLayer || layer === dummyObstaclesLayer,
          },
        );

        if (foundfeature) {
          const props = (foundfeature as FeatureLike).getProperties();
          setSelected(props as SelectedFeatureProps);
          overlay.setPosition(e.coordinate);
        } else {
          setSelected(null);
          overlay.setPosition(undefined);
        }
      } else {
        setSelected(null);
        overlay.setPosition(undefined);

        const resolution = map.getView().getResolution();
        if (!loadedWalkways || resolution === undefined) return;

        const point = findNearestWalkwayPoint(
          e.coordinate,
          loadedWalkways,
          routeSnapTolerancePx * resolution,
          junctionSnapTolerancePx * resolution,
        );
        setMissedWalkway(point === null);
        if (!point) return;

        setSelectedPoints(({ start, end }) => start && !end
          ? { start, end: point }
          : { start: point, end: null });
      }
    });

    overLayRef.current = overlay;
    return () => {
      dummyWalkwaysSource.un("featuresloadend", loadWalkways);
      map.dispose();
    };
  }, []);

  useEffect(() => {
    const source = markerSourceRef.current;
    if (!source) return;

    source.clear();
    const points = [
      { point: start, label: "A" },
      { point: end, label: "B" },
      { point: alternateStart, label: "A′" },
      { point: alternateEnd, label: "B′" },
    ];
    for (const { point, label } of points) {
      if (point) {
        source.addFeature(new Feature({
          geometry: new Point(fromLonLat(point.coordinate)),
          label,
        }));
      }
    }
  }, [start, end, alternateStart, alternateEnd]);

  useEffect(() => {
    const source = routeSourceRef.current;
    if (!source) return;

    source.clear();
    for (const [routeType, result] of Object.entries({ shortest, accessible })) {
      if (result?.found && result.coordinates.length > 1) {
        source.addFeature(new Feature({
          geometry: new LineString(result.coordinates.map((point) => fromLonLat(point))),
          routeType,
        }));
      }
    }
  }, [shortest, accessible]);

  const closePopup = () => {
    setSelected(null);
    overLayRef.current?.setPosition(undefined);
  };

  const clearRoute = () => {
    setSelectedPoints({ start: null, end: null });
    setMissedWalkway(false);
  };

  let routeStatus = isInspect ? "Başlamak için Rota Oluştur moduna geçin." : "Haritadan A noktasını seçin.";
  if (end) {
    routeStatus = "A ve B seçildi.";
  } else if (start) {
    routeStatus = isInspect ? "A seçildi. B için Rota Oluştur moduna geçin." : "A seçildi, B bekleniyor.";
  }
  if (!isInspect && missedWalkway) routeStatus += " Bir yaya yoluna daha yakın tıklayın.";

  return (
    <Box
      sx={{
        position: "relative",
        width: "100%",
        height: "100%",
        overflow: "hidden",
      }}
    >
      <Box
        sx={{
          position: "absolute",
          inset: 0,
          overflow: "hidden",
          bgcolor: "#f3f4f2",
          "& .stepfree-basemap": { filter: "saturate(0.45) contrast(1.08)" },
        }}
        ref={mapRef}
      />

      <Box sx={{
        position: "absolute",
        zIndex: 1,
        top: { xs: "auto", sm: 12 },
        bottom: { xs: 30, sm: "auto" },
        right: { xs: 8, sm: 12 },
        width: 278,
        maxWidth: "calc(100% - 56px)",
        maxHeight: { xs: "42%", sm: "calc(100% - 48px)" },
        overflowY: "auto",
        display: "grid",
        gap: 1,
      }}>
        <RouteComparison
          status={routeStatus}
          shortest={shortest}
          accessible={accessible}
          accessibleEndpointNote={accessibleEndpointNote}
          canClear={start !== null}
          onClear={clearRoute}
        />
        <MapLegend />
      </Box>

      <Box
        ref={popupRef}
        sx={{
          backgroundColor: "#1e293b",
          color: "#f8fafc",
          border: "1px solid #475569",
          borderRadius: "10px",
          padding: "14px",
          minWidth: "260px",
          maxWidth: "310px",
          boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.5)",
          display: selected ? "block" : "none",
          position: "relative",
        }}
      >
        <Button
          onClick={closePopup}
          sx={{
            position: "absolute",
            right: 6,
            top: 6,
            minWidth: "26px",
            height: "26px",
            padding: 0,
            color: "#94a3b8",
            "&:hover": { color: "#f8fafc", backgroundColor: "#334155" },
          }}
        >
          ✕
        </Button>

        {selected && (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
            {"road_name" in selected ? (
              <>
                <Box sx={{ borderBottom: "1px solid #334155", pb: 1, pr: 3 }}>
                  <Typography
                    variant="caption"
                    sx={{ color: "#38bdf8", fontWeight: 600, display: "block" }}
                  >
                    Yaya Yolu Segmenti #{selected.id}
                  </Typography>
                  <Typography
                    variant="subtitle2"
                    sx={{ fontWeight: 700, lineHeight: 1.3 }}
                  >
                    {selected.road_name}
                  </Typography>
                </Box>

                <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                  <Typography variant="body2" sx={{ color: "#94a3b8" }}>
                    Uzunluk:
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {selected.length_m} m
                  </Typography>
                </Box>

                <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                  <Typography variant="body2" sx={{ color: "#94a3b8" }}>
                    Min. Genişlik:
                  </Typography>
                  <Typography
                    variant="body2"
                    sx={{
                      fontWeight: 600,
                      color: selected.min_width_cm < minWidthCm ? "#f87171" : "#34d399",
                    }}
                  >
                    {selected.min_width_cm} cm
                  </Typography>
                </Box>

                <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                  <Typography variant="body2" sx={{ color: "#94a3b8" }}>
                    Maks. Eğim:
                  </Typography>
                  <Typography
                    variant="body2"
                    sx={{
                      fontWeight: 600,
                      color: selected.max_slope_pct > maxSlopePct ? "#fbbf24" : "#34d399",
                    }}
                  >
                    %{selected.max_slope_pct}
                  </Typography>
                </Box>

                <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                  <Typography variant="body2" sx={{ color: "#94a3b8" }}>
                    Basamak:
                  </Typography>
                  <Typography
                    variant="body2"
                    sx={{
                      fontWeight: 600,
                      color: selected.has_steps ? "#f87171" : "#34d399",
                    }}
                  >
                    {selected.has_steps ? "Var (Engelli)" : "Yok"}
                  </Typography>
                </Box>

                <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                  <Typography variant="body2" sx={{ color: "#94a3b8" }}>
                    Zemin Kalitesi:
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {selected.surface_quality} / 5
                  </Typography>
                </Box>

                <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                  <Typography variant="body2" sx={{ color: "#94a3b8" }}>
                    Hissedilebilir Yüzey:
                  </Typography>
                  <Typography
                    variant="body2"
                    sx={{
                      fontWeight: 600,
                      color: selected.has_tactile ? "#34d399" : "#94a3b8",
                    }}
                  >
                    {selected.has_tactile ? "Mevcut" : "Yok"}
                  </Typography>
                </Box>
              </>
            ) : (
              <>
                <Box sx={{ borderBottom: "1px solid #334155", pb: 1, pr: 3 }}>
                  <Typography
                    variant="caption"
                    sx={{ color: "#f87171", fontWeight: 600, display: "block" }}
                  >
                    Fiziksel Engel #{selected.id}
                  </Typography>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                    {selected.obstacle_type}
                  </Typography>
                </Box>

                <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                  <Typography variant="body2" sx={{ color: "#94a3b8" }}>
                    Ölçüm Değeri:
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {selected.measurement_val} cm
                  </Typography>
                </Box>

                <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                  <Typography variant="body2" sx={{ color: "#94a3b8" }}>
                    Şiddet Seviyesi:
                  </Typography>
                  <Typography
                    variant="body2"
                    sx={{
                      fontWeight: 700,
                      color:
                        selected.severity === 3
                          ? "#c4b5fd"
                          : selected.severity === 2
                            ? "#f97316"
                            : "#eab308",
                    }}
                  >
                    {selected.severity} / 3
                  </Typography>
                </Box>

                <Box sx={{ pt: 0.5, borderTop: "1px dashed #334155" }}>
                  <Typography
                    variant="caption"
                    sx={{ color: "#94a3b8", display: "block" }}
                  >
                    Açıklama:
                  </Typography>
                  <Typography
                    variant="body2"
                    sx={{ color: "#e2e8f0", mt: 0.25 }}
                  >
                    {selected.description}
                  </Typography>
                </Box>
              </>
            )}
          </Box>
        )}
      </Box>
    </Box>
  );
}

export default MapView;
