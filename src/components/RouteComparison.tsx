import {
  Alert,
  Box,
  Button,
  Card,
  CardActions,
  CardContent,
  Typography,
} from "@mui/material";
import type { RouteResult } from "../utils/pathfinding";

const metersPerSecond = 4_000 / 3_600;
const distanceFormat = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 });

function formatDuration(distance: number) {
  const seconds = Math.round(distance / metersPerSecond);
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  if (minutes === 0) return `${remainingSeconds} sn`;
  return remainingSeconds ? `${minutes} dk ${remainingSeconds} sn` : `${minutes} dk`;
}

type RouteComparisonProps = {
  status: string;
  shortest: RouteResult | null;
  accessible: RouteResult | null;
  accessibleEndpointNote: string | null;
  canClear: boolean;
  onClear: () => void;
};

export default function RouteComparison({
  status,
  shortest,
  accessible,
  accessibleEndpointNote,
  canClear,
  onClear,
}: RouteComparisonProps) {
  const routeOptions = [
    { label: "En kısa rota", result: shortest, emptyText: shortest?.found === false ? "Rota bulunamadı" : "—" },
    { label: "Engelsiz rota", result: accessible, emptyText: "—" },
  ];
  const extraDistance = shortest?.found && accessible?.found && !accessibleEndpointNote
    ? accessible.totalDistance - shortest.totalDistance
    : null;

  return (
    <Card component="section" aria-labelledby="route-comparison-title" elevation={3}>
      <CardContent sx={{ p: 1.75, "&:last-child": { pb: 1.75 } }}>
        <Typography component="h2" variant="subtitle2" id="route-comparison-title" sx={{ mb: 1.5 }}>
          Rota karşılaştırması
        </Typography>
        <Box aria-live="polite">
          <Typography component="p" variant="body2" sx={{ my: 1.25, fontWeight: 600 }}>
            {status}
          </Typography>
          <Box component="dl" sx={{ m: 0, display: "grid", gap: 0.75 }}>
            {routeOptions.map(({ label, result, emptyText }) => (
              <Box key={label} sx={{ display: "flex", gap: 1, justifyContent: "space-between" }}>
                <Typography component="dt" variant="body2">{label}</Typography>
                <Typography component="dd" variant="body2" sx={{ m: 0, textAlign: "right" }}>
                  {result?.found
                    ? `${distanceFormat.format(result.totalDistance)} m · ${formatDuration(result.totalDistance)}`
                    : emptyText}
                </Typography>
              </Box>
            ))}
            <Box sx={{ display: "flex", gap: 1, justifyContent: "space-between", pt: 0.75, borderTop: 1, borderColor: "divider" }}>
              <Typography component="dt" variant="body2">Ek mesafe</Typography>
              <Typography component="dd" variant="body2" sx={{ m: 0, fontWeight: 600 }}>
                {extraDistance === null
                  ? "—"
                  : `${extraDistance > 0 ? "+" : ""}${distanceFormat.format(extraDistance)} m`}
              </Typography>
            </Box>
          </Box>
          {accessibleEndpointNote && (
            <Typography component="p" variant="caption" color="text.secondary" sx={{ mt: 0.75 }}>
              {accessibleEndpointNote}
            </Typography>
          )}
        </Box>
        {accessible?.found === false && (
          <Alert severity="warning" role="status" sx={{ mt: 1, py: 0, px: 1, alignItems: "center" }}>
            Bu nokta için engelsiz rota bulunamadı
          </Alert>
        )}
        <Typography component="p" variant="caption" color="text.secondary" sx={{ mt: 0.75 }}>
          Tahmini süre, 4 km/sa hızla hesaplanır.
        </Typography>
      </CardContent>
      <CardActions sx={{ justifyContent: "flex-end", px: 1.75, pt: 0 }}>
        <Button size="small" disabled={!canClear} onClick={onClear}>
          Rotayı Temizle
        </Button>
      </CardActions>
    </Card>
  );
}
