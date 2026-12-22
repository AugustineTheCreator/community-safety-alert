// Map of reports with grouped pins. Reports that are probably over are faded.
import { useEffect } from "react";
import { Circle, MapContainer, Marker, TileLayer, useMap } from "react-leaflet";
import MarkerClusterGroup from "react-leaflet-cluster";
import "react-leaflet-cluster/dist/assets/MarkerCluster.css";
import "react-leaflet-cluster/dist/assets/MarkerCluster.Default.css";
import "leaflet/dist/leaflet.css";
import { getSeverity, hasValidCoords } from "../constants/categories";
import { stillHeld } from "../lib/heldRule";
import { isOver } from "../lib/community";
import { LAGOS, clusterIcon, markerIconFor, myLocationIcon } from "../lib/mapIcons";
import { approxRadiusKm, circleStyle } from "../lib/news";

function Fit({ center, radiusKm, points, fitKey }) {
  const map = useMap();
  useEffect(() => {
    if (center && radiusKm) {
      const r = radiusKm / 111;
      map.fitBounds(
        [
          [center.lat - r, center.lng - r],
          [center.lat + r, center.lng + r],
        ],
        { padding: [20, 20] }
      );
    } else if (points.length === 1) map.setView(points[0], 14);
    else if (points.length > 1) map.fitBounds(points, { padding: [40, 40] });
    else map.setView(center ? [center.lat, center.lng] : LAGOS, center ? 12 : 6);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey, map]);
  return null;
}

// Leaflet needs a resize nudge when its box changes size after first paint.
function Resize() {
  const map = useMap();
  useEffect(() => {
    const t = setTimeout(() => map.invalidateSize(), 200);
    return () => clearTimeout(t);
  }, [map]);
  return null;
}

export default function ReportsMap({ reports, center, radiusKm, me, onSelect, className = "h-full w-full", zoomControl = true }) {
  const mapped = reports.filter((r) => hasValidCoords(r.coords));
  const points = mapped.map((r) => [r.coords.lat, r.coords.lng]);
  const fitKey = center && radiusKm ? `c${center.lat},${center.lng},${radiusKm}` : `p${mapped.length}`;
  return (
    <MapContainer center={center ? [center.lat, center.lng] : LAGOS} zoom={12} zoomControl={zoomControl} scrollWheelZoom className={className}>
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <Fit center={center} radiusKm={radiusKm} points={points} fitKey={fitKey} />
      <Resize />
      {center && radiusKm && (
        <Circle center={[center.lat, center.lng]} radius={radiusKm * 1000} pathOptions={{ color: "#2563eb", weight: 1, fillOpacity: 0.05 }} />
      )}
      {mapped
        .filter((r) => approxRadiusKm(r) > 0)
        .map((r) => (
          <Circle key={`area-${r.id}`} center={[r.coords.lat, r.coords.lng]} radius={approxRadiusKm(r) * 1000} pathOptions={circleStyle(r)} interactive={false} />
        ))}
      {me && <Marker position={[me.lat, me.lng]} icon={myLocationIcon} zIndexOffset={1000} />}
      <MarkerClusterGroup chunkedLoading iconCreateFunction={clusterIcon} showCoverageOnHover={false} maxClusterRadius={50}>
        {mapped.map((r) => {
          const over = isOver(r);
          return (
            <Marker
              key={r.id}
              position={[r.coords.lat, r.coords.lng]}
              icon={markerIconFor(r.typeValue, r.severity, { faded: over, calm: Boolean(stillHeld(r)) })}
              zIndexOffset={over ? 0 : getSeverity(r.severity).rank * 100}
              severity={over || stillHeld(r) ? "low" : getSeverity(r.severity).value}
              eventHandlers={{ click: () => onSelect?.(r) }}
              title={r.description}
            />
          );
        })}
      </MarkerClusterGroup>
    </MapContainer>
  );
}
