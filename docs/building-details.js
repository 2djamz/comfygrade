// ComfyGrade Building Details page: connected to the backend (app.js + MySQL).
//
// Building info (floors, seating, tags) comes from buildings-data.js.
// Student data comes from the API:
//   GET    /api/buildings/:id             -> reviews, latest floor conditions, saved or not
//   POST   /api/buildings/:id/save        -> save (shows on the profile)   DELETE -> unsave
//   POST   /api/buildings/:id/conditions  -> floor condition update
//   POST   /api/buildings/:id/reviews     -> new review
//   GET    /api/auth/me                   -> who is logged in (for the header button)

const $ = id => document.getElementById(id);
const requested = new URLSearchParams(location.search).get('id');
const building = requested && Object.hasOwn(buildings, requested) ? buildings[requested] : null;
const floors = building ? building.floors : [];
const hasSpaces = !!building && hasStudySpaces(building);

const questions = [
  { label: 'How busy is it?', metric: 'Crowd level', icon: 'users', options: ['Not busy', 'Moderate', 'Crowded'] },
  { label: 'Noise level', metric: 'Noise level', icon: 'volume-high', options: ['Quiet', 'Moderate', 'Loud'] },
  { label: 'Charging outlets', metric: 'Charging outlets', icon: 'plug', options: ['None', 'Some', 'Plenty'] },
  { label: 'Available seating', metric: 'Seating', icon: 'chair', options: ['None', 'Some', 'Plenty'] },
];
const reviewTags = ['Quiet space', 'Good outlets', 'Comfortable seating', 'Great for groups', 'Too crowded'];

// Data from the server
let data = { loggedIn: false, saved: false, conditions: {}, reviews: [] };
// What the student is filling in right now
let floor = Math.max(0, floors.findIndex(f => f.studySpace !== false));
let answers = [null, null, null, null];
let rating = 0;
const tags = new Set();

async function api(path, options = {}) {
  const res = await fetch(`/api${path}`, {
    method: options.method || 'GET',
    credentials: 'include',
    headers: options.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(body.error || `Something went wrong (${res.status}).`);
    error.status = res.status;
    throw error;
  }
  return body;
}

function button(text, className, handler) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = className;
  b.textContent = text;
  b.addEventListener('click', handler);
  return b;
}

const loginMessage = 'Please <a href="login.html">log in</a> first.';

// ---------- Save ----------
function renderSave() {
  $('save').innerHTML = data.saved
    ? '<i class="fa-solid fa-heart" aria-hidden="true"></i> Saved'
    : '<i class="fa-regular fa-heart" aria-hidden="true"></i> Save';
  $('save').setAttribute('aria-pressed', String(data.saved));
  $('save').classList.toggle('is-saved', data.saved);
}
$('save').addEventListener('click', async () => {
  if (!data.loggedIn) {
    location.href = 'login.html';
    return;
  }
  $('save').disabled = true;
  try {
    await api(`/buildings/${encodeURIComponent(requested)}/save`, { method: data.saved ? 'DELETE' : 'POST' });
    data.saved = !data.saved;
    renderSave();
  } catch (err) {
    alert(err.message);
  } finally {
    $('save').disabled = false;
  }
});

// ---------- Floors ----------
function selectFloor(i) {
  floor = i;
  answers = [null, null, null, null];
  rating = 0;
  tags.clear();
  $('review-text').value = '';
  $('review-message').textContent = '';
  $('status-message').textContent = '';
  renderFloor();
}

function renderFloor() {
  const f = floors[floor];
  $('floors').replaceChildren();
  floors.forEach((item, i) => {
    const b = button('', `floor ${i === floor ? 'active' : ''}`, () => selectFloor(i));
    b.setAttribute('aria-pressed', String(i === floor));
    const glyph = document.createElement('i');
    glyph.className = item.studySpace === false ? 'fa-solid fa-ban' : 'fa-solid fa-chair';
    glyph.setAttribute('aria-hidden', 'true');
    const title = document.createElement('strong');
    title.textContent = item.name;
    const desc = document.createElement('small');
    desc.textContent = item.description;
    if (item.studySpace === false) b.classList.add('no-seating');
    b.append(glyph, title, desc);
    $('floors').append(b);
  });

  $('floor-title').textContent = `${f.name} Overview`;
  $('seat-count').textContent = f.seats;
  $('update-title').textContent = `Update ${f.name} Conditions`;
  $('reviewing').textContent = `Reviewing ${f.name}`;
  $('amenities').replaceChildren(...f.amenities.map(a => {
    const li = document.createElement('li');
    li.textContent = a;
    return li;
  }));

  // A floor with no open seating (e.g. labs): say so instead of conditions
  const open = f.studySpace !== false;
  document.querySelector('.update').hidden = !open;
  document.querySelector('.environment-heading').hidden = !open;
  $('metrics').hidden = !open;
  $('timestamp').hidden = !open;
  $('no-space').hidden = open;
  if (!open) $('no-space').textContent = `${f.name} has no open study seating (${f.amenities.join(', ')}). Try another floor.`;

  if (open) renderMetrics();
  renderQuestions();
  renderRating();
  renderTags();
  renderReviews();
}

// ---------- Current study environment ----------
function renderMetrics() {
  const report = data.conditions[floor];
  $('metrics').replaceChildren(...questions.map((q, i) => {
    const card = document.createElement('div');
    card.className = 'metric';
    const label = document.createElement('small');
    const symbol = document.createElement('span');
    symbol.className = 'symbol';
    symbol.innerHTML = `<i class="fa-solid fa-${q.icon}" aria-hidden="true"></i>`;
    label.append(symbol, document.createTextNode(q.metric));
    const value = document.createElement('strong');
    value.textContent = report ? q.options[report.answers[i]] : '—';
    const bars = document.createElement('div');
    bars.className = 'bars';
    bars.setAttribute('aria-hidden', 'true');
    for (let j = 0; j < 3; j++) {
      const bar = document.createElement('span');
      if (report && j <= report.answers[i]) bar.className = 'on';
      bars.append(bar);
    }
    card.append(label, value, bars);
    return card;
  }));
  $('timestamp').textContent = report
    ? `Last updated: ${new Date(report.time).toLocaleString()}`
    : 'No student updates yet.';
}

function renderQuestions() {
  $('questions').replaceChildren(...questions.map((q, i) => {
    const field = document.createElement('fieldset');
    const legend = document.createElement('legend');
    legend.textContent = q.label;
    const opts = document.createElement('div');
    opts.className = 'options';
    q.options.forEach((o, j) => {
      const b = button(o, 'option', () => {
        answers[i] = j;
        opts.querySelectorAll('button').forEach((el, k) => el.setAttribute('aria-pressed', String(k === j)));
      });
      b.setAttribute('aria-pressed', String(answers[i] === j));
      opts.append(b);
    });
    field.append(legend, opts);
    return field;
  }));
}

$('status-form').addEventListener('submit', async e => {
  e.preventDefault();
  if (!data.loggedIn) { $('status-message').innerHTML = loginMessage; return; }
  if (answers.includes(null)) {
    $('status-message').textContent = 'Please select an option for all four conditions.';
    return;
  }
  try {
    await api(`/buildings/${encodeURIComponent(requested)}/conditions`, {
      method: 'POST', body: { floor, answers },
    });
    await loadData();
    renderMetrics();
    $('status-message').textContent = 'Thank you! The floor conditions have been updated.';
  } catch (err) {
    $('status-message').textContent = err.message;
  }
});

// ---------- Reviews ----------
function renderRating() {
  $('stars').replaceChildren();
  for (let i = 1; i <= 5; i++) {
    const b = button(i <= rating ? '★' : '☆', `star ${i <= rating ? 'selected' : ''}`, () => {
      rating = i;
      renderRating();
      $('stars').children[i - 1].focus();
    });
    b.setAttribute('aria-label', `${i} out of 5 stars`);
    b.setAttribute('aria-pressed', String(i === rating));
    $('stars').append(b);
  }
}

function renderTags() {
  $('tags').replaceChildren(...reviewTags.map(t => {
    const b = button(t, 'tag', () => {
      if (tags.has(t)) tags.delete(t); else tags.add(t);
      b.setAttribute('aria-pressed', String(tags.has(t)));
    });
    b.setAttribute('aria-pressed', String(tags.has(t)));
    return b;
  }));
}

function renderReviews() {
  const all = data.reviews;
  $('review-summary').textContent = all.length
    ? `${(all.reduce((sum, r) => sum + r.rating, 0) / all.length).toFixed(1)} / 5 · ${all.length} review${all.length === 1 ? '' : 's'}`
    : 'No ratings yet';

  const shown = all.filter(r => $('filter').value === 'all' || r.floor === floor);
  if (!shown.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = 'No reviews yet. Be the first to share your experience!';
    $('review-list').replaceChildren(empty);
    return;
  }
  $('review-list').replaceChildren(...shown.map(r => {
    const card = document.createElement('article');
    card.className = 'review-item';
    const heading = document.createElement('strong');
    heading.textContent = `${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)} · ${floors[r.floor] ? floors[r.floor].name : 'Study area'}`;
    const meta = document.createElement('p');
    meta.className = 'muted';
    meta.textContent = `${r.mine ? 'You' : r.author} · ${new Date(r.time).toLocaleDateString()}`;
    const body = document.createElement('p');
    body.textContent = r.text;
    const chips = document.createElement('div');
    chips.className = 'chips';
    r.tags.forEach(t => {
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.textContent = t;
      chips.append(chip);
    });
    card.append(heading, meta, body, chips);
    return card;
  }));
}
$('filter').addEventListener('change', renderReviews);

$('review-form').addEventListener('submit', async e => {
  e.preventDefault();
  if (!data.loggedIn) { $('review-message').innerHTML = loginMessage; return; }
  const text = $('review-text').value.trim();
  if (!rating || !text) {
    $('review-message').textContent = 'Please select a rating and write a review.';
    return;
  }
  try {
    await api(`/buildings/${encodeURIComponent(requested)}/reviews`, {
      method: 'POST', body: { floor, rating, text, tags: [...tags] },
    });
    await loadData();
    rating = 0;
    tags.clear();
    $('review-text').value = '';
    renderRating();
    renderTags();
    renderReviews();
    $('review-message').textContent = 'Your review has been posted. Thank you!';
  } catch (err) {
    $('review-message').textContent = err.message;
  }
});

// "Write a Review" opens and closes the form
$('write-review').addEventListener('click', () => {
  if (!data.loggedIn) { location.href = 'login.html'; return; }
  const form = $('review-form');
  form.hidden = !form.hidden;
  $('write-review').textContent = form.hidden ? 'Write a Review' : 'Close';
  if (!form.hidden) $('stars').querySelector('button').focus();
});

// ---------- Header: Sign in / Profile ----------
async function updateAccountLink() {
  try {
    const { user } = await api('/auth/me');
    $('account-label').textContent = (user.name || 'Profile').split(' ')[0];
    $('account-link').href = 'profile.html';
  } catch {
    $('account-label').textContent = 'Sign in';
    $('account-link').href = 'login.html';
  }
}

// ---------- Load ----------
async function loadData() {
  data = await api(`/buildings/${encodeURIComponent(requested)}`);
}

async function start() {
  updateAccountLink();

  if (building) {
    document.title = `${building.name} | ComfyGrade`;
    $('building-name').textContent = building.name;
    const openCount = floors.filter(f => f.studySpace !== false).length;
    $('building-meta').textContent = `${building.type} · ${openCount} study ${openCount === 1 ? 'area' : 'areas'}`;
    building.amenities.forEach(a => {
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.textContent = a;
      $('building-chips').append(chip);
    });
  }

  // No building, unknown building, or no study spaces
  if (!building || !hasSpaces) {
    document.querySelector('.layout').hidden = true;
    document.querySelector('.reviews').hidden = true;
    $('save').hidden = true;
    const box = $('missing-data');
    box.hidden = false;
    const message = document.createElement('p');
    if (!building) {
      document.title = 'Building not found | ComfyGrade';
      $('building-name').textContent = 'Building not found';
      message.textContent = 'We couldn’t find that building. Go back to the study spots and pick another one.';
    } else {
      $('building-meta').textContent = `${building.type} · no study spaces`;
      message.innerHTML = '<strong>This building doesn’t have any study spaces listed.</strong> ' +
        'Our team hasn’t recorded open seating here yet.';
    }
    const back = document.createElement('a');
    back.className = 'primary';
    back.href = 'index.html#spots';
    back.textContent = 'Browse study spots';
    box.append(message, back);
    return;
  }

  try {
    await loadData();
  } catch (err) {
    $('missing-data').hidden = false;
    $('missing-data').textContent = `Couldn’t load reviews and saved status: ${err.message} Is the server running (node app.js)?`;
  }
  renderSave();
  renderFloor();
}

start();
