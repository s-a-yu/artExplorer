/* Leaflet.js map management for the Museum Location tab */

let _leafletMap = null;

function showMap(artwork) {
  document.getElementById('mapMuseumName').textContent = artwork.museum || '';
  document.getElementById('mapAddress').textContent    = artwork.museumAddress || '';

  destroyMap();

  const lat = artwork.museumLat;
  const lng = artwork.museumLng;
  if (!lat || !lng) return;

  _leafletMap = L.map('museumMap').setView([lat, lng], 15);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
  }).addTo(_leafletMap);

  const popup = `<strong>${artwork.museum}</strong><br>${artwork.museumAddress || ''}`;
  L.marker([lat, lng]).addTo(_leafletMap).bindPopup(popup).openPopup();
}

function destroyMap() {
  if (_leafletMap) {
    _leafletMap.remove();
    _leafletMap = null;
  }
}
