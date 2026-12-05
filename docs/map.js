const SJSU_CAMPUS={lat: 37.3352, lng: -121.8811};
const state = {
  q: '',
  noise: null,
  outletsBucket: null,
  seatingBucket: null,
  accessType: null,
  maxDistance: null,
  amenities: new Set(),
};

const list = document.getElementById('spot-list');
const summary = document.getElementById('results-summary');
const searchInput = document.getElementById('search-input');
const clearBtn = document.getElementById('clear-filters');

function buildQuery() {
  const params = new URLSearchParams();
  if (state.q) params.set('q', state.q);
  if (state.noise) params.set('noise', state.noise);
  if (state.outletsBucket) params.set('outletsBucket', state.outletsBucket);
  if (state.seatingBucket) params.set('seatingBucket', state.seatingBucket);
  if (state.accessType) params.set('accessType', state.accessType);
  if (state.amenities.size) params.set('amenities', [...state.amenities].join(','));
  if (state.maxDistance!=null && state.maxDistance<2) params.set('maxDistance', state.maxDistance);
  if (state.userLocation) {
    params.set('lat', state.userLocation.lat);
    params.set('lng', state.userLocation.lng);
  }
  return params.toString();
}

function noiseTagClass(noise) {
  if (noise === 'quiet') return 'tag-quiet';
  if (noise === 'moderate') return 'tag-moderate';
  return 'tag-lively';
}

function seatingLabel(spot) {
  if (spot.seating_min == null && spot.seating_max == null) return 'Seating: unknown';
  if (spot.seating_min === spot.seating_max) return `${spot.seating_min} seats`;
  return `${spot.seating_min}–${spot.seating_max} seats`;
}

function outletsLabel(spot) {
  if (spot.outlets_desc) return `Outlets: ${spot.outlets_desc}`;
  if (spot.outlets_min == null && spot.outlets_max == null) return null;
  if (spot.outlets_min === spot.outlets_max) return `${spot.outlets_min} outlets`;
  return `${spot.outlets_min}–${spot.outlets_max} outlets`;
}

function spotRowHTML(spot) {
  if (spot.source === 'google') {
    const tags = [`<span class="tag">Nearby food</span>`];
    if (spot.rating != null) tags.push(`<span class="tag">★ ${spot.rating}</span>`);
    if (spot.open_now === true) tags.push(`<span class="tag tag-quiet">Open now</span>`);
    if (spot.open_now === false) tags.push(`<span class="tag tag-lively">Closed</span>`);
    if (spot.distanceMiles != null) tags.push(`<span class="tag">${spot.distanceMiles} mi</span>`);

    return `
      <a class="spot-row" href="https://www.google.com/maps/place/?q=place_id:${spot.place_id}" target="_blank" rel="noopener">
        ${spot.photo_reference
          ? `<img class="spot-row-photo" src="/api/place-photo?ref=${encodeURIComponent(spot.photo_reference)}&maxwidth=200" alt=""
            onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'spot-row-photo'}))">`
          : `<div class="spot-row-photo"></div>`}
        <div class="spot-row-body">
          <div class="spot-name">${spot.building_name}</div>
          <div class="spot-sub">${spot.floor_desc || ''}</div>
          <div class="spot-tags">${tags.join('')}</div>
        </div>
      </a>`;
  }

  const tags = [
    `<span class="tag ${noiseTagClass(spot.noise_level)}">${spot.noise_level}</span>`,
    `<span class="tag">${seatingLabel(spot)}</span>`,
  ];
  const outlets = outletsLabel(spot);
  if (outlets) tags.push(`<span class="tag">${outlets}</span>`);
  if (spot.distanceMiles != null) tags.push(`<span class="tag">${spot.distanceMiles} mi</span>`);

  const subParts = [spot.floor_desc, spot.access_type, spot.notes].filter(Boolean).join(' · ');

  return `
    <a class="spot-row" href="spot-detail.html?id=${spot.id}">
      ${spot.photo_reference
        ? `<img class="spot-row-photo" src="/api/place-photo?ref=${encodeURIComponent(spot.photo_reference)}&maxwidth=300" alt=""
          onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'spot-row-photo'}))">`
        : `<div class="spot-row-photo"></div>`}
      <div class="spot-row-body">
        <div class="spot-name">${spot.building_name}${spot.floor_desc ? `, ${spot.floor_desc}` : ''}</div>
        <div class="spot-sub">${subParts}</div>
        <div class="spot-tags">${tags.join('')}</div>
      </div>
    </a>`;
}

async function loadSpots() {
  summary.textContent = 'Loading spots…';
  try {
    const loc = state.userLocation || SJSU_CAMPUS;
    const skipFood = Boolean(state.q) || state.accessType === 'Students' || state.noise || state.outletsBucket || state.seatingBucket;
    const [locRes, foodRes] = await Promise.all([
      fetch(`/api/locations?${buildQuery()}`),
      skipFood
        ? Promise.resolve({ ok: true, json: async () => ({ results: [] }) })
        : fetch(`/api/nearby-food?lat=${loc.lat}&lng=${loc.lng}&radius=${state.maxDistance || 1}`),
    ]);
    if (!locRes.ok) throw new Error(`API error ${locRes.status}`);
    const locData = await locRes.json();
    const foodData = foodRes.ok ? await foodRes.json() : { results: [] };

    const combined = [...locData.results, ...(foodData.results || [])];
    combined.sort((a, b) => {
      if (a.distanceMiles == null && b.distanceMiles == null) return 0;
      if (a.distanceMiles == null) return 1;
      if (b.distanceMiles == null) return -1;
      return a.distanceMiles - b.distanceMiles;
    });

    if (!combined.length) {
      list.innerHTML = '';
      summary.innerHTML = '<span class="empty-state">No spots match your filters — try clearing a few.</span>';
      renderMapMarkers([]);
      return;
    }

    summary.textContent = `${combined.length} spot${combined.length === 1 ? '' : 's'} nearby`;
    list.innerHTML = combined.map(spotRowHTML).join('');
    renderMapMarkers(combined);
  } catch (err) {
    summary.textContent = 'Could not load spots — is the server running?';
    list.innerHTML = '';
    console.error(err);
  }
}

/*noise, outletsBucket, seatingBucket, accessType*/
document.querySelectorAll('.chip-row[data-filter]:not([data-multi])').forEach((row) => {
  const filterKey = row.dataset.filter;
  row.querySelectorAll('.chip:not([disabled])').forEach((chip) => {
    chip.addEventListener('click', () => {
      const value = chip.dataset.value;
      const alreadyActive = chip.classList.contains('active');
      row.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));

      if (alreadyActive) {
        state[filterKey] = null;
      } else {
        chip.classList.add('active');
        state[filterKey] = value;
      }
      loadSpots();
    });
  });
});

//Amenities section
document.querySelectorAll('.chip-row[data-multi="true"]').forEach((row) => {
  row.querySelectorAll('.chip:not([disabled])').forEach((chip) => {
    chip.addEventListener('click', () => {
      const value = chip.dataset.value;
      if (state.amenities.has(value)) {
        state.amenities.delete(value);
        chip.classList.remove('active');
      } else {
        state.amenities.add(value);
        chip.classList.add('active');
      }
      loadSpots();
    });
  });
});

clearBtn.addEventListener('click', () => {
  state.q = '';
  state.noise = null;
  state.outletsBucket = null;
  state.seatingBucket = null;
  state.accessType = null;
  state.maxDistance = null;
  state.amenities.clear();
  searchInput.value = '';
  distanceSlider.value = distanceSlider.min;
  document.querySelectorAll('.chip.active').forEach((c) => c.classList.remove('active'));
  loadSpots();
});

let searchTimer;
searchInput.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    state.q = searchInput.value.trim();
    loadSpots();
  }, 250);
});

const distanceSlider = document.getElementById('distance-slider');
distanceSlider.addEventListener('input', () => {
  const value = Number(distanceSlider.value);
  state.maxDistance = value;
  loadSpots();
});

loadSpots();

//rendering of google maps

let map;
let markers = [];
let infoWindow;

state.userLocation = null;

function requestUserLocation() {
  const fallback = SJSU_CAMPUS; 
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(fallback);
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => resolve(fallback),
      { timeout: 5000 }
    );
  });
}

window.initComfyGradeMap = function () {
  document.getElementById('map-placeholder').style.display = 'none';
  const canvas = document.getElementById('map-canvas');
  canvas.style.display = 'block';

  map = new google.maps.Map(canvas, {
    center: SJSU_CAMPUS,
    zoom: 16,
  });

  renderMapMarkers();
};

function renderMapMarkers(spots) {
  if (!map) return;
  markers.forEach((m) => m.setMap(null));
  markers = [];

  if (!infoWindow) {
    infoWindow = new google.maps.InfoWindow();
  }

  (spots || []).forEach((spot) => {
    if (spot.lat == null || spot.lng == null) return;

    const marker = new google.maps.Marker({
      position: { lat: spot.lat, lng: spot.lng },
      map,
      title: spot.building_name,
    });

    marker.addListener('click', () => {
      infoWindow.setContent(infoWindowHTML(spot));
      infoWindow.open(map, marker);
    });

    markers.push(marker);
  });
}

function infoWindowHTML(spot) {
  if (spot.source === 'google') {
    const rating = spot.rating != null ? `★ ${spot.rating}` : '';
    const open = spot.open_now === true ? 'Open now' : spot.open_now === false ? 'Closed' : '';
    const dist = spot.distanceMiles != null ? `${spot.distanceMiles} mi away` : '';
    return `
      <div style="font-family: 'Work Sans', sans-serif; max-width: 200px;">
        <strong>${spot.building_name}</strong><br>
        ${spot.floor_desc || ''}<br>
        ${[rating, open, dist].filter(Boolean).join(' · ')}
      </div>`;
  }

  const seating = seatingLabel(spot);
  const outlets = outletsLabel(spot);
  const dist = spot.distanceMiles != null ? `${spot.distanceMiles} mi away` : '';
  return `
    <div style="font-family: 'Work Sans', sans-serif; max-width: 220px;">
      <strong>${spot.building_name}${spot.floor_desc ? `, ${spot.floor_desc}` : ''}</strong><br>
      ${spot.noise_level} noise · ${seating}${outlets ? ' · ' + outlets : ''}<br>
      ${dist ? dist + '<br>' : ''}
      <a href="spot-detail.html?id=${spot.id}">View details</a>
    </div>`;
}

const darkModeToggle = document.getElementById('dark-mode-toggle');
function applyDarkModePref() {
  const isDark = localStorage.getItem('comfygrade-dark-mode') === 'true';
  document.body.classList.toggle('dark-mode', isDark);
}
if (darkModeToggle) {
  darkModeToggle.addEventListener('click', (e) => {
    e.preventDefault();
    const isDark = document.body.classList.toggle('dark-mode');
    localStorage.setItem('comfygrade-dark-mode', isDark);
  });
}
applyDarkModePref();



(async () => {
  state.userLocation = await requestUserLocation();
  loadSpots();
})();