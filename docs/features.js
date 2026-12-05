const state = {
  q: '',
  noise: null,
  outlets: null,
  activity: null,
  amenities: new Set(),
};

const grid = document.getElementById('spot-grid');
const summary = document.getElementById('results-summary');
const clearBtn = document.getElementById('clear-filters');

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

function spotCardHTML(spot) {
  const tags = [
    `<span class="tag ${noiseTagClass(spot.noise_level)}">${spot.noise_level}</span>`,
    `<span class="tag">${seatingLabel(spot)}</span>`,
  ];
  const outlets = outletsLabel(spot);
  if (outlets) tags.push(`<span class="tag">${outlets}</span>`);

  const subParts = [spot.floor_desc, spot.access_type].filter(Boolean).join(' · ');

  return `
    <a class="spot-card" href="spot-detail.html?id=${spot.id}">
      ${spot.photo_reference
        ? `<img class="spot-photo" src="/api/place-photo?ref=${encodeURIComponent(spot.photo_reference)}&maxwidth=400" alt=""
            onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'spot-photo'}))">`
        : `<div class="spot-photo"></div>`}
      <div class="spot-body">
        <div class="spot-top">
          <div class="spot-name">${spot.building_name}</div>
        </div>
        <div class="spot-sub">${subParts}</div>
        <div class="spot-tags">${tags.join('')}</div>
      </div>
    </a>`;
}

async function loadSpots() {
  const scrollY = window.scrollY;
  try {
    const res = await fetch(`/api/locations?${buildQuery()}`);
    if (!res.ok) throw new Error(`API error ${res.status}`);
    const data = await res.json();

    if (!data.results.length) {
      grid.innerHTML = '';
      summary.innerHTML = '<span class="empty-state">No spots match your filters — try clearing a few.</span>';
      window.scrollTo(0, scrollY);
      return;
    }

    const seenBuildings = new Set();
    const uniqueSpots = data.results.filter((spot) => {
      if (seenBuildings.has(spot.building_name)) return false;
      seenBuildings.add(spot.building_name);
      return true;
    });

    summary.textContent = `Showing ${Math.min(4, uniqueSpots.length)} of ${data.count} spots`;
    grid.innerHTML = uniqueSpots.slice(0, 4).map(spotCardHTML).join('');
    window.scrollTo(0, scrollY);
  } catch (err) {
    summary.textContent = 'Could not load spots — is the server running?';
    grid.innerHTML = '';
    console.error(err);
  }
}

// Filtering

document.querySelectorAll('.chip-row[data-filter]').forEach((row) => {
  const isMulti = row.dataset.multi === 'true';

  row.querySelectorAll('.chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      if (isMulti) {
        chip.classList.toggle('active');
      } else {
        const alreadyActive = chip.classList.contains('active');
        row.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
        if (!alreadyActive) chip.classList.add('active');
      }
      // No loadSpots() call here on purpose — clicking a chip never
      // changes which spots are shown.
    });
  });
});

clearBtn.addEventListener('click', () => {
  document.querySelectorAll('.chip.active').forEach((c) => c.classList.remove('active'));
  // Nothing to reload
});

function buildQuery() {
  return '';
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

loadSpots();