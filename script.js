const ORS_API_KEY = "eyJvcmciOiI1YjNjZTM1OTc4NTExMTAwMDFjZjYyNDgiLCJpZCI6IjIyMDU0MmQ5NDU1ZTRmY2ZiYTcyMGI5ZGEyNmI2ODQ0IiwiaCI6Im11cm11cjY0In0=";

const map = L.map("map").setView([26.85, 80.95], 6);
L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution: '&copy; OpenStreetMap contributors',
}).addTo(map);

const routeInfo = document.getElementById("route-info");

const useLiveLocationCheckbox = document.getElementById("use-live-location");
const startInput = document.getElementById("start-search");
const middleInput = document.getElementById("middle-search");
const endInput = document.getElementById("end-search");

const startResults = document.getElementById("start-results");
const middleResults = document.getElementById("middle-results");
const endResults = document.getElementById("end-results");

let liveStartPoint = null;

let startPoint = null;
let middlePoint = null;
let endPoint = null;

let startMarker = null;
let middleMarker = null;
let endMarker = null;

let routeLine = null;

// Reverse geocode function (Nominatim)
async function reverseGeocode(latlng) {
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latlng.lat}&lon=${latlng.lng}`;
  try {
    const resp = await fetch(url);
    if (!resp.ok) return "";
    const data = await resp.json();
    return data.display_name || "";
  } catch {
    return "";
  }
}

// Location search function (Nominatim)
async function searchLocations(query) {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(query)}`;
  const res = await fetch(url);
  if (!res.ok) return [];
  return res.json();
}

function renderResults(results, container, markerSetter) {
  container.innerHTML = "";
  results.forEach((place) => {
    const li = document.createElement("li");
    li.textContent = place.display_name;
    li.addEventListener("click", () => {
      markerSetter(place);
      container.innerHTML = "";
    });
    container.appendChild(li);
  });
}

function setStartLocation(place) {
  if (useLiveLocationCheckbox.checked) {
    // Ignore manual start if live location used
    return;
  }
  const latlng = L.latLng(place.lat, place.lon);
  startPoint = latlng;

  if (startMarker) map.removeLayer(startMarker);
  startMarker = L.marker(latlng).addTo(map).bindPopup("Start:<br>" + place.display_name).openPopup();

  map.panTo(latlng);
  startInput.value = place.display_name;
  tryDrawRoute();
}

function setMiddleLocation(place) {
  const latlng = L.latLng(place.lat, place.lon);
  middlePoint = latlng;

  if (middleMarker) map.removeLayer(middleMarker);
  middleMarker = L.marker(latlng, { icon: L.icon({ iconUrl: 'https://maps.google.com/mapfiles/ms/icons/green-dot.png' }) })
    .addTo(map)
    .bindPopup("Middle:<br>" + place.display_name)
    .openPopup();

  map.panTo(latlng);
  middleInput.value = place.display_name;
  tryDrawRoute();
}

function setEndLocation(place) {
  const latlng = L.latLng(place.lat, place.lon);
  endPoint = latlng;

  if (endMarker) map.removeLayer(endMarker);
  endMarker = L.marker(latlng).addTo(map).bindPopup("End:<br>" + place.display_name).openPopup();

  map.panTo(latlng);
  endInput.value = place.display_name;
  tryDrawRoute();
}

async function tryDrawRoute() {
  const start = useLiveLocationCheckbox.checked ? liveStartPoint : startPoint;
  if (!start || !endPoint) {
    routeInfo.textContent = "Please select both start and end points.";
    return;
  }

  routeInfo.textContent = "Fetching route...";

  if (routeLine) {
    map.removeLayer(routeLine);
    routeLine = null;
  }

  const coords = middlePoint
    ? [
        [start.lng, start.lat],
        [middlePoint.lng, middlePoint.lat],
        [endPoint.lng, endPoint.lat],
      ]
    : [
        [start.lng, start.lat],
        [endPoint.lng, endPoint.lat],
      ];

  const url = "https://api.openrouteservice.org/v2/directions/driving-car/geojson";
  const body = {
    coordinates: coords,
  };

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Accept: "application/json, application/geo+json",
        "Content-Type": "application/json",
        Authorization: ORS_API_KEY,
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorText = await response.text();
      routeInfo.textContent = "Routing API error: " + errorText;
      alert("Routing API error:\n" + errorText);
      return;
    }

    const data = await response.json();

    routeLine = L.geoJSON(data, { style: { color: "blue", weight: 8 } }).addTo(map);
    map.fitBounds(routeLine.getBounds());

    const distKm = (data.features[0].properties.summary.distance / 1000).toFixed(2);
    const durMin = Math.round(data.features[0].properties.summary.duration / 60);
    routeInfo.textContent = `Route distance: ${distKm} km, Estimated time: ${durMin} min`;

  } catch (e) {
    routeInfo.textContent = "Network or API error.";
    alert("Error: " + e.message);
  }
}

// On load, optionally get user's live location if checkbox checked
useLiveLocationCheckbox.addEventListener("change", () => {
  if (useLiveLocationCheckbox.checked) {
    startInput.disabled = true;
    startInput.value = "Detecting current location...";
    getLiveLocation();
  } else {
    startInput.disabled = false;
    startInput.value = "";
    liveStartPoint = null;
    if (startMarker) {
      map.removeLayer(startMarker);
      startMarker = null;
    }
    startPoint = null;
    tryDrawRoute();
  }
});

async function getLiveLocation() {
  if (!navigator.geolocation) {
    alert("Geolocation not supported by your browser.");
    startInput.value = "";
    startInput.disabled = false;
    useLiveLocationCheckbox.checked = false;
    return;
  }

  navigator.geolocation.getCurrentPosition(async (position) => {
    liveStartPoint = L.latLng(position.coords.latitude, position.coords.longitude);
    const name = await reverseGeocode(liveStartPoint);
    setStartLocation({ lat: liveStartPoint.lat, lon: liveStartPoint.lng, display_name: name || "Current Location" });
  }, () => {
    alert("Could not get your location.");
    startInput.value = "";
    startInput.disabled = false;
    useLiveLocationCheckbox.checked = false;
  });
}

// Initial load behavior — detect live location if checkbox is checked
window.onload = () => {
  if (useLiveLocationCheckbox.checked) {
    startInput.disabled = true;
    getLiveLocation();
  }
};

startInput.addEventListener("input", async () => {
  if (useLiveLocationCheckbox.checked) return; // Don't search manually if live location in use
  const query = startInput.value.trim();
  if (query.length < 3) {
    startResults.innerHTML = "";
    return;
  }
  const results = await searchLocations(query);
  renderResults(results, startResults, setStartLocation);
});

middleInput.addEventListener("input", async () => {
  const query = middleInput.value.trim();
  if (query.length < 3) {
    middleResults.innerHTML = "";
    return;
  }
  const results = await searchLocations(query);
  renderResults(results, middleResults, setMiddleLocation);
});

endInput.addEventListener("input", async () => {
  const query = endInput.value.trim();
  if (query.length < 3) {
    endResults.innerHTML = "";
    return;
  }
  const results = await searchLocations(query);
  renderResults(results, endResults, setEndLocation);
});
