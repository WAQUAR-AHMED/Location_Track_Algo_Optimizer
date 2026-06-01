let map;
let marker;
let circle;
let routeLine;
let waypointLayer;
let routePoints = [];
let trackModeEnabled = false;
let routeRequestId = 0;

const DEFAULT_CENTER = [20, 0];
const DEFAULT_ZOOM = 2;

const shareBtn = document.getElementById("shareBtn");
const recenterBtn = document.getElementById("recenterBtn");
const trackToggleBtn = document.getElementById("trackToggleBtn");
const startTrackBtn = document.getElementById("startTrackBtn");
const undoPointBtn = document.getElementById("undoPointBtn");
const clearTrackBtn = document.getElementById("clearTrackBtn");
const statusText = document.getElementById("statusText");
const statusDot = document.getElementById("statusDot");
const latValue = document.getElementById("latValue");
const lngValue = document.getElementById("lngValue");
const accuracyValue = document.getElementById("accuracyValue");
const extraInfo = document.getElementById("extraInfo");
const trackCount = document.getElementById("trackCount");
const trackLength = document.getElementById("trackLength");
const trackInfo = document.getElementById("trackInfo");

function setStatus(type, message) {
  statusText.textContent = message;
  statusDot.classList.remove("live", "error");

  if (type) {
    statusDot.classList.add(type);
  }
}

function formatMeters(value) {
  if (!Number.isFinite(value)) {
    return "--";
  }

  if (value < 1000) {
    return `${Math.round(value)} m`;
  }

  return `${(value / 1000).toFixed(2)} km`;
}

function updateTrackUi() {
  trackCount.textContent = String(routePoints.length);

  if (routePoints.length === 0) {
    trackInfo.textContent = trackModeEnabled
      ? "Track builder is active. Click on the map to add the first point."
      : "Turn on the track builder to start picking points on the map.";
  } else {
    trackInfo.textContent = `Tracking ${routePoints.length} point${routePoints.length === 1 ? "" : "s"} in order.`;
  }

  const hasPoints = routePoints.length > 0;
  undoPointBtn.disabled = !hasPoints;
  clearTrackBtn.disabled = !hasPoints;
  startTrackBtn.disabled = !marker;
}

function setTrackLengthLabel(distanceMeters, durationSeconds) {
  if (Number.isFinite(distanceMeters)) {
    const distanceLabel = formatMeters(distanceMeters);
    if (Number.isFinite(durationSeconds)) {
      const minutes = Math.max(1, Math.round(durationSeconds / 60));
      trackLength.textContent = `${distanceLabel} / ${minutes} min`;
      return;
    }

    trackLength.textContent = distanceLabel;
    return;
  }

  trackLength.textContent = routePoints.length > 1 ? "Routing..." : "0 m";
}

function setTrackMode(enabled) {
  trackModeEnabled = enabled;
  trackToggleBtn.textContent = enabled ? "Disable track builder" : "Enable track builder";
  trackToggleBtn.classList.toggle("primary", enabled);
  trackToggleBtn.classList.toggle("secondary", !enabled);

  trackInfo.textContent = enabled
    ? "Track builder enabled. Click on the map to add waypoints."
    : "Turn on the track builder to start picking points on the map.";
}

function ensureRouteLayers() {
  if (!waypointLayer) {
    waypointLayer = L.layerGroup().addTo(map);
  }

  if (!routeLine) {
    routeLine = L.polyline([], {
      color: "#1d4ed8",
      weight: 5,
      opacity: 0.92,
      lineJoin: "round",
      lineCap: "round",
    }).addTo(map);
  }
}

function initializeMap() {
  if (map) {
    return;
  }

  map = L.map("map", {
    zoomControl: true,
  }).setView(DEFAULT_CENTER, DEFAULT_ZOOM);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);

  map.on("click", (event) => {
    if (!trackModeEnabled) {
      return;
    }

    addRoutePoint(event.latlng, `Point ${routePoints.length + 1}`);
    setStatus("live", "Waypoint added to the track");
    extraInfo.textContent = `Added point ${routePoints.length} to the track.`;
  });

  ensureRouteLayers();
}

function redrawWaypoints() {
  ensureRouteLayers();
  waypointLayer.clearLayers();

  routePoints.forEach((point, index) => {
    const waypoint = L.circleMarker(point, {
      radius: 7,
      color: "#1d4ed8",
      weight: 2,
      fillColor: "#ffffff",
      fillOpacity: 1,
    });

    const label = point.label || `Point ${index + 1}`;
    waypoint.bindPopup(label);
    waypoint.bindTooltip(label, { direction: "top", offset: [0, -6] });
    waypointLayer.addLayer(waypoint);
  });
}

function renderRoadRoute(coordinates) {
  ensureRouteLayers();
  routeLine.setLatLngs(coordinates);

  if (coordinates.length > 1) {
    map.fitBounds(routeLine.getBounds().pad(0.18), { animate: true });
  }
}

async function updateRoadRoute() {
  redrawWaypoints();
  updateTrackUi();

  if (!map || routePoints.length < 2) {
    if (routeLine) {
      routeLine.setLatLngs([]);
    }
    setTrackLengthLabel(Number.NaN);

    if (map && routePoints.length === 1) {
      map.panTo(routePoints[0], { animate: true });
    }

    return;
  }

  const requestId = ++routeRequestId;
  setTrackLengthLabel(Number.NaN);
  trackInfo.textContent = "Finding a road route between the selected points...";

  const coords = routePoints.map((point) => `${point.lng},${point.lat}`).join(";");
  const url = new URL(`https://router.project-osrm.org/route/v1/driving/${coords}`);
  url.search = new URLSearchParams({
    overview: "full",
    geometries: "geojson",
    steps: "false",
    alternatives: "false",
    continue_straight: "true",
  }).toString();

  try {
    const response = await fetch(url.toString());
    if (!response.ok) {
      throw new Error(`Routing service returned ${response.status}`);
    }

    const data = await response.json();
    if (requestId !== routeRequestId) {
      return;
    }

    if (data.code !== "Ok" || !data.routes || !data.routes[0]) {
      throw new Error(data.message || "No road route was found for those points.");
    }

    const route = data.routes[0];
    const geometry = route.geometry.coordinates.map(([lng, lat]) => [lat, lng]);

    renderRoadRoute(geometry);
    setTrackLengthLabel(route.distance, route.duration);
    trackInfo.textContent = `Road route found across ${routePoints.length} points.`;
    setStatus("live", "Road route updated");
  } catch (error) {
    if (requestId !== routeRequestId) {
      return;
    }

    if (routeLine) {
      routeLine.setLatLngs([]);
    }

    setTrackLengthLabel(Number.NaN);
    trackInfo.textContent = "Could not calculate a road route for those points.";
    extraInfo.textContent = error.message || "The routing service could not return a path.";
  }
}

function addRoutePoint(latlng, label) {
  ensureRouteLayers();
  const point = L.latLng(latlng.lat, latlng.lng);
  point.label = label || `Point ${routePoints.length + 1}`;
  routePoints.push(point);
  updateRoadRoute();
}

function clearRoute() {
  routeRequestId += 1;
  routePoints = [];

  if (waypointLayer) {
    waypointLayer.clearLayers();
  }

  if (routeLine) {
    routeLine.setLatLngs([]);
  }

  updateTrackUi();
  setTrackLengthLabel(Number.NaN);
}

function undoRoutePoint() {
  routePoints.pop();
  updateRoadRoute();
}

function ensureMap(lat, lng) {
  initializeMap();

  const position = [lat, lng];
  map.setView(position, 16, { animate: true });

  if (!marker) {
    marker = L.marker(position).addTo(map);
  } else {
    marker.setLatLng(position);
  }

  if (circle) {
    circle.setLatLng(position);
  }
}

function updateLocation(position) {
  const { latitude, longitude, accuracy } = position.coords;
  const roundedLat = latitude.toFixed(6);
  const roundedLng = longitude.toFixed(6);

  latValue.textContent = roundedLat;
  lngValue.textContent = roundedLng;
  accuracyValue.textContent = formatMeters(accuracy);
  extraInfo.textContent = `Updated at ${new Date(position.timestamp).toLocaleTimeString()}.`;

  setStatus("live", "Location received successfully");
  recenterBtn.disabled = false;
  startTrackBtn.disabled = false;
  ensureMap(latitude, longitude);

  if (circle) {
    circle.remove();
  }

  circle = L.circle([latitude, longitude], {
    radius: accuracy,
    color: "#0f766e",
    fillColor: "#14b8a6",
    fillOpacity: 0.16,
    weight: 2,
  }).addTo(map);

  if (routePoints.length === 0) {
    trackInfo.textContent = "Your current location is ready to use as the start point.";
  }
}

function handleError(error) {
  const messages = {
    1: "Permission denied. Please allow location access.",
    2: "Location unavailable right now.",
    3: "Location request timed out.",
  };

  setStatus("error", messages[error.code] || "Could not get the current location.");
  extraInfo.textContent = error.message || "The browser could not return a location.";
}

function requestLocation() {
  if (!("geolocation" in navigator)) {
    setStatus("error", "Geolocation is not supported in this browser.");
    extraInfo.textContent = "Try a modern browser with location permissions enabled.";
    return;
  }

  setStatus(null, "Requesting location permission...");
  extraInfo.textContent = "Waiting for the browser to return coordinates.";

  navigator.geolocation.getCurrentPosition(updateLocation, handleError, {
    enableHighAccuracy: true,
    timeout: 12000,
    maximumAge: 0,
  });
}

shareBtn.addEventListener("click", requestLocation);

recenterBtn.addEventListener("click", () => {
  if (map && marker) {
    map.panTo(marker.getLatLng());
  }
});

trackToggleBtn.addEventListener("click", () => {
  setTrackMode(!trackModeEnabled);
  updateTrackUi();
});

startTrackBtn.addEventListener("click", () => {
  if (!marker) {
    setStatus("error", "Get your current location first.");
    extraInfo.textContent = "We need your current position before using it as the starting point.";
    return;
  }

  const startPoint = marker.getLatLng();

  if (routePoints.length === 0) {
    addRoutePoint(startPoint, "Start");
  } else {
    routePoints[0] = L.latLng(startPoint.lat, startPoint.lng);
    routePoints[0].label = "Start";
    updateRoadRoute();
  }

  setStatus("live", "Track started from your current location");
  extraInfo.textContent = "Your current location is the first point in the track.";
});

undoPointBtn.addEventListener("click", () => {
  if (routePoints.length > 0) {
    undoRoutePoint();
    setStatus("live", "Last point removed from the track");
    extraInfo.textContent = "Removed the last waypoint from the path.";
  }
});

clearTrackBtn.addEventListener("click", () => {
  clearRoute();
  setStatus(null, "Track cleared");
  extraInfo.textContent = "All selected waypoints were removed.";
});

setStatus(null, "Waiting for location permission");
setTrackMode(false);
updateTrackUi();
initializeMap();
