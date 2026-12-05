// ComfyGrade Student Profile page: connected to the backend (app.js + MySQL).
//
// API used (all need the student to be logged in):
//   GET  /api/profile            -> name, major, university, preferences, photo, saved buildings, reviews
//   PUT  /api/profile            -> save name / major / university / preferences
//   PUT  /api/profile/photo      -> save or remove the profile picture
//   DELETE /api/buildings/:id/save   -> remove a saved building
//   PUT / DELETE /api/reviews/:id    -> edit or delete one of your reviews
//   POST /api/auth/logout        -> sign out

const byId = id => document.getElementById(id);

async function api(path, options = {}) {
    const res = await fetch(`/api${path}`, {
        method: options.method || 'GET',
        credentials: 'include',
        headers: options.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        const error = new Error(data.error || `Something went wrong (${res.status}).`);
        error.status = res.status;
        throw error;
    }
    return data;
}

function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}
function icon(className) {
    const node = element('i', className);
    node.setAttribute('aria-hidden', 'true');
    return node;
}
function action(className, label, iconClass, handler) {
    const button = element('button', className);
    button.type = 'button';
    button.append(icon(iconClass), document.createTextNode(label));
    button.addEventListener('click', handler);
    return button;
}

// Everything from GET /api/profile
let me = null;

// ---------- Tabs and View All buttons ----------
const tabs = [...document.querySelectorAll('.tab')];
function openTab(name, focus = false) {
    tabs.forEach(tab => {
        const active = tab.dataset.tab === name;
        tab.classList.toggle('active', active);
        tab.setAttribute('aria-selected', String(active));
        tab.tabIndex = active ? 0 : -1;
        const panel = byId(tab.dataset.tab);
        panel.hidden = !active;
        panel.classList.toggle('active', active);
        if (active && focus) tab.focus();
    });
}
tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => openTab(tab.dataset.tab));
    tab.addEventListener('keydown', event => {
        let next;
        if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
        else if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = tabs.length - 1;
        else return;
        event.preventDefault();
        openTab(tabs[next].dataset.tab, true);
    });
});
document.querySelectorAll('.view-all').forEach(button =>
    button.addEventListener('click', () => openTab(button.dataset.open, true)));

// ---------- Profile header ----------
function displayProfile() {
    byId('student-name').textContent = me.user.name || 'Student Profile';
    const details = [me.profile.major, me.profile.university].filter(Boolean).join(' | ');
    byId('student-details').textContent = details || 'Add your major and university with Edit Profile';
}

const profileModal = byId('profile-modal');
byId('edit-profile').addEventListener('click', () => {
    byId('edit-name').value = me.user.name || '';
    byId('edit-major').value = me.profile.major || '';
    byId('edit-university').value = me.profile.university || '';
    profileModal.showModal();
    byId('edit-name').focus();
});
byId('close-modal').addEventListener('click', () => profileModal.close());
byId('cancel-edit').addEventListener('click', () => profileModal.close());
byId('edit-profile-form').addEventListener('submit', async event => {
    event.preventDefault();
    const name = byId('edit-name').value.trim();
    const major = byId('edit-major').value.trim();
    const university = byId('edit-university').value.trim();
    if (!name || !major || !university) return alert('Please complete all fields.');
    try {
        await api('/profile', { method: 'PUT', body: { name, major, university } });
        me.user.name = name;
        me.profile.major = major;
        me.profile.university = university;
        displayProfile();
        profileModal.close();
    } catch (err) {
        alert(err.message);
    }
});

// ---------- Study preferences (changes are a draft until saved) ----------
const preferenceButtons = [...document.querySelectorAll('.preference-item')];
let temporaryPreferences = [];
let editingPreferences = false;
function displayPreferences() {
    const saved = me.profile.preferences;
    const current = editingPreferences ? temporaryPreferences : saved;
    preferenceButtons.forEach(button => {
        const selected = current.includes(button.dataset.preference);
        button.setAttribute('aria-pressed', String(selected));
        button.hidden = !editingPreferences && !selected;
        button.disabled = !editingPreferences;
    });
    byId('no-preferences').hidden = editingPreferences || saved.length > 0;
    byId('preferences-actions').hidden = !editingPreferences;
    byId('preferences-description').hidden = !editingPreferences;
    byId('edit-preferences').hidden = editingPreferences;
    document.querySelector('.preferences').classList.toggle('editing', editingPreferences);
}
byId('edit-preferences').addEventListener('click', () => {
    editingPreferences = true;
    temporaryPreferences = [...me.profile.preferences];
    displayPreferences();
    preferenceButtons[0].focus();
});
preferenceButtons.forEach(button => button.addEventListener('click', () => {
    if (!editingPreferences) return;
    const item = button.dataset.preference;
    temporaryPreferences = temporaryPreferences.includes(item)
        ? temporaryPreferences.filter(value => value !== item)
        : [...temporaryPreferences, item];
    displayPreferences();
}));
function closePreferencesEditor() {
    editingPreferences = false;
    displayPreferences();
    byId('edit-preferences').focus();
}
byId('save-preferences').addEventListener('click', async () => {
    try {
        await api('/profile', { method: 'PUT', body: { preferences: temporaryPreferences } });
        me.profile.preferences = [...temporaryPreferences];
        closePreferencesEditor();
    } catch (err) {
        alert(err.message);
    }
});
byId('cancel-preferences').addEventListener('click', closePreferencesEditor);

// ---------- Saved buildings ----------
const buildingLink = id => `building-details.html?id=${encodeURIComponent(id)}`;

function createSpotCard(building, showRemoveButton) {
    const card = element('article', 'spot-card');
    const info = element('div', 'spot-info');
    const heading = element('div', 'spot-heading');
    const link = element('a', '', building.name);
    link.href = buildingLink(building.id);
    const title = element('h3');
    title.append(link);
    heading.append(title);
    const amenities = element('div', 'amenities');
    (building.amenities || []).forEach(item => amenities.append(element('span', '', item)));
    info.append(heading, amenities);
    if (showRemoveButton) {
        info.append(action('remove-spot-btn', 'Remove Saved Spot', 'fa-solid fa-bookmark', () => removeSavedSpot(building.id)));
    }
    card.append(info);
    return card;
}
function displaySavedSpots() {
    const saved = me.saved;
    byId('overview-spots').replaceChildren(...saved.slice(0, 2).map(b => createSpotCard(b, false)));
    byId('all-saved-spots').replaceChildren(...saved.map(b => createSpotCard(b, true)));
    byId('saved-count').textContent = saved.length;
    byId('saved-spots-total').textContent = `${saved.length} saved location${saved.length === 1 ? '' : 's'}`;
    byId('overview-empty').hidden = saved.length !== 0;
    byId('saved-spots-empty').hidden = saved.length !== 0;
}
async function removeSavedSpot(buildingId) {
    if (!confirm('Remove this building from your saved study spots?')) return;
    try {
        await api(`/buildings/${encodeURIComponent(buildingId)}/save`, { method: 'DELETE' });
        me.saved = me.saved.filter(b => b.id !== buildingId);
        displaySavedSpots();
        byId('tab-saved-spots').focus();
    } catch (err) {
        alert(err.message);
    }
}

// ---------- Reviews ----------
function formatReviewDate(date) {
    return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}
function createReviewCard(review, showActions) {
    const card = element('article', 'review-card');
    const header = element('div', 'review-header');
    const title = element('div', 'review-title');
    const rating = Math.max(1, Math.min(5, Math.round(Number(review.rating) || 1)));
    const stars = element('span', 'stars', '★'.repeat(rating) + '☆'.repeat(5 - rating));
    stars.setAttribute('aria-label', `${rating} out of 5 stars`);
    const titleLink = element('a', 'review-building-link', `${review.buildingName} · ${review.floorName}`);
    titleLink.href = buildingLink(review.buildingId);
    const heading = element('h3');
    heading.append(titleLink);
    title.append(heading, stars);
    header.append(title, element('span', 'review-date', formatReviewDate(review.time)));
    card.append(header, element('p', '', review.text));
    if (showActions) {
        const actions = element('div', 'review-actions');
        actions.append(
            action('edit-review-btn', 'Edit Review', 'fa-regular fa-pen-to-square', () => openReviewEditor(review.id)),
            action('delete-review-btn', 'Delete Review', 'fa-regular fa-trash-can', () => deleteReview(review.id)));
        card.append(actions);
    }
    return card;
}
function displayReviews() {
    const reviews = me.reviews; // newest first from the server
    byId('overview-reviews').replaceChildren(...reviews.slice(0, 1).map(r => createReviewCard(r, false)));
    byId('all-reviews').replaceChildren(...reviews.map(r => createReviewCard(r, true)));
    byId('review-count').textContent = reviews.length;
    byId('reviews-total').textContent = `${reviews.length} review${reviews.length === 1 ? '' : 's'}`;
    byId('overview-reviews-empty').hidden = reviews.length !== 0;
    byId('reviews-empty').hidden = reviews.length !== 0;
}

const reviewModal = byId('review-modal');
const starButtons = [...document.querySelectorAll('.star-btn')];
let currentReviewId = null;
let selectedRating = 5;
function updateStarRating() {
    starButtons.forEach(button => {
        const rating = Number(button.dataset.rating);
        button.classList.toggle('selected', rating <= selectedRating);
        button.setAttribute('aria-pressed', String(rating === selectedRating));
    });
}
starButtons.forEach(button => button.addEventListener('click', () => {
    selectedRating = Number(button.dataset.rating);
    updateStarRating();
}));
function openReviewEditor(reviewId) {
    const review = me.reviews.find(r => r.id === reviewId);
    if (!review) return;
    currentReviewId = review.id;
    selectedRating = review.rating;
    byId('review-building-name').textContent = `${review.buildingName} · ${review.floorName}`;
    byId('edit-review-comment').value = review.text;
    updateStarRating();
    reviewModal.showModal();
    byId('edit-review-comment').focus();
}
byId('close-review-modal').addEventListener('click', () => reviewModal.close());
byId('cancel-review-edit').addEventListener('click', () => reviewModal.close());
reviewModal.addEventListener('close', () => { currentReviewId = null; byId('tab-my-reviews').focus(); });
byId('edit-review-form').addEventListener('submit', async event => {
    event.preventDefault();
    const text = byId('edit-review-comment').value.trim();
    if (!text) return alert('Please enter your review.');
    const review = me.reviews.find(r => r.id === currentReviewId);
    if (!review) return;
    try {
        await api(`/reviews/${review.id}`, { method: 'PUT', body: { rating: selectedRating, text } });
        review.rating = selectedRating;
        review.text = text;
        displayReviews();
        reviewModal.close();
    } catch (err) {
        alert(err.message);
    }
});
async function deleteReview(reviewId) {
    if (!confirm('Are you sure you want to delete this review?')) return;
    try {
        await api(`/reviews/${reviewId}`, { method: 'DELETE' });
        me.reviews = me.reviews.filter(r => r.id !== reviewId);
        displayReviews();
        byId('tab-my-reviews').focus();
    } catch (err) {
        alert(err.message);
    }
}

// ---------- Profile picture ----------
const photoModal = byId('photo-modal');
const photoInput = byId('photo-input');
let temporaryPhoto = null;
let photoRequest = 0;

function displayProfilePhoto() {
    const picture = byId('profile-picture');
    const defaultAvatar = byId('default-avatar');
    if (me.profile.photo) {
        picture.src = me.profile.photo;
        picture.hidden = false;
        defaultAvatar.hidden = true;
    } else {
        picture.removeAttribute('src');
        picture.hidden = true;
        defaultAvatar.hidden = false;
    }
}
function displayPhotoPreview() {
    const preview = byId('photo-preview-image');
    const previewIcon = byId('preview-icon');
    if (temporaryPhoto) {
        preview.src = temporaryPhoto;
        preview.hidden = false;
        previewIcon.hidden = true;
    } else {
        preview.removeAttribute('src');
        preview.hidden = true;
        previewIcon.hidden = false;
    }
}
byId('change-photo').addEventListener('click', () => {
    temporaryPhoto = me.profile.photo;
    photoInput.value = '';
    displayPhotoPreview();
    photoModal.showModal();
});

// Crop to a square and shrink to 400x400 before uploading
photoInput.addEventListener('change', () => {
    const file = photoInput.files[0];
    if (!file) return;
    const request = ++photoRequest;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        photoInput.value = '';
        alert('Please select a JPG, PNG or WEBP image.');
        return;
    }
    if (file.size > 5 * 1024 * 1024) {
        photoInput.value = '';
        alert('Please select an image smaller than 5 MB.');
        return;
    }

    const reader = new FileReader();
    byId('save-photo').disabled = true;
    reader.onload = event => {
        const image = new Image();
        image.onload = () => {
            if (request !== photoRequest) return;
            const size = 400;
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size;
            const context = canvas.getContext('2d');
            const crop = Math.min(image.width, image.height);
            context.fillStyle = '#FFFFFF';
            context.fillRect(0, 0, size, size);
            context.drawImage(image, (image.width - crop) / 2, (image.height - crop) / 2, crop, crop, 0, 0, size, size);
            temporaryPhoto = canvas.toDataURL('image/jpeg', 0.85);
            displayPhotoPreview();
            byId('save-photo').disabled = false;
        };
        image.onerror = () => {
            if (request !== photoRequest) return;
            alert('Unable to open this image.');
            byId('save-photo').disabled = false;
        };
        image.src = event.target.result;
    };
    reader.onerror = () => {
        if (request !== photoRequest) return;
        alert('Unable to read this file.');
        byId('save-photo').disabled = false;
    };
    reader.readAsDataURL(file);
});
byId('remove-photo').addEventListener('click', () => {
    photoRequest++;
    temporaryPhoto = null;
    photoInput.value = '';
    byId('save-photo').disabled = false;
    displayPhotoPreview();
});
byId('save-photo').addEventListener('click', async () => {
    byId('save-photo').disabled = true;
    try {
        await api('/profile/photo', { method: 'PUT', body: { photo: temporaryPhoto || null } });
        me.profile.photo = temporaryPhoto || null;
        displayProfilePhoto();
        photoModal.close();
    } catch (err) {
        alert(err.message);
    } finally {
        byId('save-photo').disabled = false;
    }
});
byId('close-photo-modal').addEventListener('click', () => photoModal.close());
byId('cancel-photo').addEventListener('click', () => photoModal.close());
photoModal.addEventListener('close', () => {
    photoRequest++;
    temporaryPhoto = me.profile.photo;
    photoInput.value = '';
    byId('save-photo').disabled = false;
    byId('change-photo').focus();
});

// Close pop-ups when clicking the dark background
[profileModal, reviewModal, photoModal].forEach(dialog => dialog.addEventListener('click', event => {
    const rect = dialog.getBoundingClientRect();
    if (event.target === dialog && (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom)) dialog.close();
}));

// ---------- Sign out ----------
byId('sign-out').addEventListener('click', async event => {
    event.preventDefault();
    try { await api('/auth/logout', { method: 'POST' }); } catch (e) { /* signed out anyway */ }
    localStorage.removeItem('comfygrade-user');
    window.location.href = 'login.html';
});

// ---------- Load everything ----------
function showMessage(title, text, linkText, href) {
    const box = element('section', 'panel profile-message');
    box.append(element('h2', '', title), element('p', '', text));
    if (linkText) {
        const link = element('a', 'explore-btn', linkText);
        link.href = href;
        box.append(link);
    }
    document.querySelector('.profile-container').replaceChildren(box);
}

async function loadProfile() {
    try {
        me = await api('/profile');
    } catch (err) {
        if (err.status === 401) {
            showMessage('Please log in', 'Log in to see your saved spots, reviews and study preferences.', 'Log in', 'login.html');
            byId('sign-out').textContent = 'Log in';
            byId('sign-out').onclick = null;
        } else {
            showMessage('Couldn’t load your profile', `${err.message} Make sure the server is running (node app.js).`);
        }
        return;
    }
    displayProfile();
    displayPreferences();
    displaySavedSpots();
    displayReviews();
    displayProfilePhoto();
    openTab(['saved-spots', 'my-reviews'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'overview');
}

// Coming back from a building page (Back button) shows fresh saved spots and reviews
window.addEventListener('pageshow', event => { if (event.persisted) loadProfile(); });

loadProfile();
