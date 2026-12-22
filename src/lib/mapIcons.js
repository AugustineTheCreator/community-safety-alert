// Leaflet map pins for incidents. Shared by the dashboard map and the report page.
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import L from "leaflet";
import { CATEGORIES, getCategory, getSeverity } from "../constants/categories";

export const LAGOS = [6.5244, 3.3792];

// Leaflet pins need plain HTML, so each category icon is rendered to an SVG string once,
// when this file loads (outside any React render), using the React DOM already in the bundle.
const svgCache = {};
function iconSvg(category, size) {
  const key = `${category.value}-${size}`;
  if (!svgCache[key]) {
    const el = document.createElement("div");
    const root = createRoot(el);
    flushSync(() => root.render(createElement(category.icon, { size, color: "white", strokeWidth: 2.25 })));
    svgCache[key] = el.innerHTML;
    root.unmount();
  }
  return svgCache[key];
}
CATEGORIES.forEach((c) => {
  iconSvg(c, 20);
  iconSvg(c, 23);
});

// Map pin with the category's icon, created once per category + severity.
// Critical reports get a bigger pin with a red pulsing ring; High gets an orange ring.
const iconCache = {};
export function markerIconFor(typeValue, severity, { faded = false, calm = false } = {}) {
  const meta = getCategory(typeValue);
  const sev = faded || calm ? getSeverity("low") : getSeverity(severity);
  const key = `${meta.value}-${sev.value}-${faded}-${calm}`;
  if (!iconCache[key]) {
    const size = sev.value === "critical" ? 46 : 40;
    // calm: a long-running case (people still held): no red pulse, a quiet ring instead.
    const ring =
      calm ? "box-shadow:0 0 0 3px #a78bfa,0 6px 18px rgba(0,0,0,.2);" :
      sev.value === "critical" ? "box-shadow:0 0 0 4px #dc2626,0 6px 18px rgba(0,0,0,.3);" :
      sev.value === "high" ? "box-shadow:0 0 0 3px #f97316,0 6px 18px rgba(0,0,0,.25);" :
      "box-shadow:0 6px 18px rgba(0,0,0,.25);";
    const svg = iconSvg(meta, sev.value === "critical" ? 23 : 20);
    iconCache[key] = new L.DivIcon({
      className: `custom-marker${sev.value === "critical" ? " marker-critical" : ""}`,
      html: `<div style="opacity:${faded ? 0.45 : 1};background:${meta.colorHex};border-radius:50%;border:3px solid white;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;${ring}">${svg}</div>`,
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
      popupAnchor: [0, -size / 2],
    });
  }
  return iconCache[key];
}

// "You are here" dot.
export const myLocationIcon = new L.DivIcon({
  className: "my-location-marker",
  html: '<div style="width:18px;height:18px;border-radius:50%;background:#2563eb;border:3px solid white;box-shadow:0 0 0 6px rgba(37,99,235,.25)"></div>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

// Cluster bubble showing how many reports are grouped; red if any is critical.
export function clusterIcon(cluster) {
  const markers = cluster.getAllChildMarkers();
  const count = markers.length;
  const critical = markers.some((m) => m.options.severity === "critical");
  const size = count < 10 ? 40 : count < 50 ? 48 : 56;
  const bg = critical ? "#dc2626" : "#1e3a8a";
  return new L.DivIcon({
    className: "cluster-marker",
    html: `<div style="width:${size}px;height:${size}px;border-radius:50%;background:${bg};color:white;font-weight:700;font-size:14px;display:flex;align-items:center;justify-content:center;border:3px solid white;box-shadow:0 0 0 4px ${bg}40,0 6px 18px rgba(0,0,0,.3)">${count}</div>`,
    iconSize: [size, size],
  });
}

// Draggable "this is the spot" pin for choosing a report's location.
export const pickPinIcon = new L.DivIcon({
  className: "pick-pin",
  html: '<svg width="40" height="48" viewBox="0 0 40 48" aria-hidden="true"><path d="M20 47s16-15.2 16-27A16 16 0 0 0 4 20c0 11.8 16 27 16 27z" fill="#DC2626" stroke="white" stroke-width="3"/><circle cx="20" cy="20" r="6" fill="white"/></svg>',
  iconSize: [40, 48],
  iconAnchor: [20, 46],
});
