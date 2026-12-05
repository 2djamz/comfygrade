// ComfyGrade profile: local frontend prototype.
const byId = id => document.getElementById(id);
function load(key, fallback) {
    try { const value = localStorage.getItem(key); return value === null ? fallback : JSON.parse(value); }
    catch { return fallback; }
}
function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); }
    catch { alert('Browser storage is unavailable. Changes may not survive a refresh.'); }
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

// Tabs and View All buttons.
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
document.querySelectorAll('.view-all').forEach(button => button.addEventListener('click', () => openTab(button.dataset.open, true)));

// Profile editing.
const defaultProfile = {name:'Student Profile', major:'Public Health', university:'San Jose State University'};
let studentProfile = {...defaultProfile, ...load('comfygradeProfile', defaultProfile)};
const profileModal = byId('profile-modal');
function displayProfile() {
    byId('student-name').textContent = studentProfile.name;
    byId('student-details').textContent = `${studentProfile.major} | ${studentProfile.university}`;
}
byId('edit-profile').addEventListener('click', () => {
    byId('edit-name').value = studentProfile.name;
    byId('edit-major').value = studentProfile.major;
    byId('edit-university').value = studentProfile.university;
    profileModal.showModal();
    byId('edit-name').focus();
});
byId('close-modal').addEventListener('click', () => profileModal.close());
byId('cancel-edit').addEventListener('click', () => profileModal.close());
byId('edit-profile-form').addEventListener('submit', event => {
    event.preventDefault();
    const name = byId('edit-name').value.trim();
    const major = byId('edit-major').value.trim();
    const university = byId('edit-university').value.trim();
    if (!name || !major || !university) return alert('Please complete all fields.');
    studentProfile = {name, major, university};
    save('comfygradeProfile', studentProfile);
    displayProfile();
    profileModal.close();
});
displayProfile();

// Study preferences. Draft changes are separate until saved.
const preferenceButtons = [...document.querySelectorAll('.preference-item')];
const defaultPreferences = [];
let studentPreferences = load('comfygradePreferences', defaultPreferences);
if (!Array.isArray(studentPreferences)) studentPreferences = defaultPreferences;
let temporaryPreferences = [];
let editingPreferences = false;
function displayPreferences() {
    const current = editingPreferences ? temporaryPreferences : studentPreferences;
    preferenceButtons.forEach(button => {
        const selected = current.includes(button.dataset.preference);
        button.setAttribute('aria-pressed', String(selected));
        button.hidden = !editingPreferences && !selected;
        button.disabled = !editingPreferences;
    });
    byId('no-preferences').hidden = editingPreferences || studentPreferences.length > 0;
    byId('preferences-actions').hidden = !editingPreferences;
    byId('preferences-description').hidden = !editingPreferences;
    byId('edit-preferences').hidden = editingPreferences;
    document.querySelector('.preferences').classList.toggle('editing', editingPreferences);
}
byId('edit-preferences').addEventListener('click', () => {
    editingPreferences = true;
    temporaryPreferences = [...studentPreferences];
    displayPreferences();
    preferenceButtons[0].focus();
});
preferenceButtons.forEach(button => button.addEventListener('click', () => {
    if (!editingPreferences) return;
    const item = button.dataset.preference;
    temporaryPreferences = temporaryPreferences.includes(item) ? temporaryPreferences.filter(value => value !== item) : [...temporaryPreferences, item];
    displayPreferences();
}));
function closePreferencesEditor() {
    editingPreferences = false;
    displayPreferences();
    byId('edit-preferences').focus();
}
byId('save-preferences').addEventListener('click', () => {
    studentPreferences = [...temporaryPreferences];
    save('comfygradePreferences', studentPreferences);
    closePreferencesEditor();
});
byId('cancel-preferences').addEventListener('click', closePreferencesEditor);
displayPreferences();

// Building data is shared with building-details.js.
const allBuildings = Object.entries(buildings).map(([id, building]) => ({id, ...building}));
function buildingState(id) {
    return load(`comfygrade-${id}-v1`, {saved:false, conditions:{}, reviews:[]});
}
function writeBuildingState(id, state) { save(`comfygrade-${id}-v1`, state); }
function buildingLink(id) { return `building-details.html?id=${encodeURIComponent(id)}`; }
function getSavedSpotIds() { return allBuildings.filter(b => buildingState(b.id).saved).map(b => b.id); }
let savedSpotIds = getSavedSpotIds();
function createSpotCard(building, showRemoveButton) {
    const card = element('article','spot-card');
    const info = element('div','spot-info');
    const heading = element('div','spot-heading');
    const link = element('a','',building.name);
    link.href = buildingLink(building.id);
    const title = element('h3');
    title.append(link);
    heading.append(title);
    const amenities = element('div','amenities');
    building.amenities.forEach(item => amenities.append(element('span','',item)));
    info.append(heading,amenities);
    if (showRemoveButton) info.append(action('remove-spot-btn','Remove Saved Spot','fa-solid fa-bookmark',() => removeSavedSpot(building.id)));
    card.append(info);
    return card;
}
function displaySavedSpots() {
    const buildings = allBuildings.filter(building => savedSpotIds.includes(building.id));
    byId('overview-spots').replaceChildren(...buildings.slice(0,2).map(building => createSpotCard(building,false)));
    byId('all-saved-spots').replaceChildren(...buildings.map(building => createSpotCard(building,true)));
    byId('saved-count').textContent = buildings.length;
    byId('saved-spots-total').textContent = `${buildings.length} saved location${buildings.length === 1 ? '' : 's'}`;
    byId('overview-empty').hidden = buildings.length !== 0;
    byId('saved-spots-empty').hidden = buildings.length !== 0;
}
function removeSavedSpot(buildingId) {
    if (!confirm('Remove this building from your saved study spots?')) return;
    const state = buildingState(buildingId);
    state.saved = false;
    writeBuildingState(buildingId, state);
    savedSpotIds = getSavedSpotIds();
    displaySavedSpots();
    byId('tab-saved-spots').focus();
}
displaySavedSpots();

// This frontend prototype has one local browser profile, not real user accounts.
function getStudentReviews() {
    return allBuildings.flatMap(building => {
        const state = buildingState(building.id);
        return (state.reviews || []).map((review, index) => ({
            ...review,
            id: review.id || `${building.id}-${review.time}-${index}`,
            buildingId: building.id,
            buildingName: building.name,
            floorName: building.floors[review.floor]?.name || 'Study area',
            comment: review.text,
            date: new Date(review.time).toISOString()
        }));
    });
}
let studentReviews = getStudentReviews();
function updateBuildingReview(reviewId, change) {
    const review = studentReviews.find(r => r.id === reviewId);
    if (!review) return;
    const state = buildingState(review.buildingId);
    state.reviews = state.reviews.flatMap((r,index) => {
        const id = r.id || `${review.buildingId}-${r.time}-${index}`;
        if (id !== reviewId) return [r];
        return change ? [{...r, id, text: change.comment, rating: change.rating}] : [];
    });
    writeBuildingState(review.buildingId, state);
    studentReviews = getStudentReviews();
    displayReviews();
}
function formatReviewDate(date) {
    return new Date(date).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
}
function createReviewCard(review, showActions) {
    const card = element('article','review-card');
    const header = element('div','review-header');
    const title = element('div','review-title');
    const rating = Math.max(1, Math.min(5, Math.round(Number(review.rating) || 1)));
    const stars = element('span','stars','★'.repeat(rating)+'☆'.repeat(5-rating));
    stars.setAttribute('aria-label',`${rating} out of 5 stars`);
    const titleLink = element('a','review-building-link',`${review.buildingName} · ${review.floorName}`);
    titleLink.href = buildingLink(review.buildingId);
    const heading = element('h3');
    heading.append(titleLink);
    title.append(heading,stars);
    header.append(title,element('span','review-date',formatReviewDate(review.date)));
    card.append(header,element('p','',review.comment));
    if (showActions) {
        const actions = element('div','review-actions');
        actions.append(action('edit-review-btn','Edit Review','fa-regular fa-pen-to-square',() => openReviewEditor(review.id)),action('delete-review-btn','Delete Review','fa-regular fa-trash-can',() => deleteReview(review.id)));
        card.append(actions);
    }
    return card;
}
function displayReviews() {
    const sorted = [...studentReviews].sort((a,b) => b.date.localeCompare(a.date));
    byId('overview-reviews').replaceChildren(...sorted.slice(0,1).map(review => createReviewCard(review,false)));
    byId('all-reviews').replaceChildren(...sorted.map(review => createReviewCard(review,true)));
    byId('review-count').textContent = sorted.length;
    byId('reviews-total').textContent = `${sorted.length} review${sorted.length === 1 ? '' : 's'}`;
    byId('overview-reviews-empty').hidden = sorted.length !== 0;
    byId('reviews-empty').hidden = sorted.length !== 0;
}
const reviewModal = byId('review-modal');
const starButtons = [...document.querySelectorAll('.star-btn')];
let currentReviewId = null;
let selectedRating = 5;
function updateStarRating() {
    starButtons.forEach(button => {
        const rating = Number(button.dataset.rating);
        button.classList.toggle('selected', rating <= selectedRating);
        button.setAttribute('aria-pressed',String(rating === selectedRating));
    });
}
starButtons.forEach(button => button.addEventListener('click', () => {
    selectedRating = Number(button.dataset.rating);
    updateStarRating();
}));
function openReviewEditor(reviewId) {
    const review = studentReviews.find(item => item.id === reviewId);
    if (!review) return;
    currentReviewId = review.id;
    selectedRating = review.rating;
    byId('review-building-name').textContent = review.buildingName;
    byId('edit-review-comment').value = review.comment;
    updateStarRating();
    reviewModal.showModal();
    byId('edit-review-comment').focus();
}
byId('close-review-modal').addEventListener('click', () => reviewModal.close());
byId('cancel-review-edit').addEventListener('click', () => reviewModal.close());
reviewModal.addEventListener('close', () => { currentReviewId = null; byId('tab-my-reviews').focus(); });
byId('edit-review-form').addEventListener('submit', event => {
    event.preventDefault();
    const comment = byId('edit-review-comment').value.trim();
    if (!comment) return alert('Please enter your review.');
    const review = studentReviews.find(item => item.id === currentReviewId);
    if (!review) return;
    updateBuildingReview(currentReviewId, {comment, rating:selectedRating});
    reviewModal.close();
});
function deleteReview(reviewId) {
    if (!confirm('Are you sure you want to delete this review?')) return;
    updateBuildingReview(reviewId, null);
    byId('tab-my-reviews').focus();
}
// Native dialogs support Escape and focus trapping. Close on backdrop click too.
[profileModal, reviewModal].forEach(dialog => dialog.addEventListener('click', event => {
    const rect = dialog.getBoundingClientRect();
    if (event.target === dialog && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) dialog.close();
}));
displayReviews();

// Ensure the initial tab and all panel visibility agree.
openTab('overview');


// ===================================
// PROFILE PICTURE
// ===================================

const photoModal = byId('photo-modal');
const photoInput = byId('photo-input');

let savedPhoto = load('comfygradeProfilePhoto', null);
let temporaryPhoto = savedPhoto;
let photoRequest = 0;

// Display the saved profile picture

function displayProfilePhoto() {
    const picture = byId('profile-picture');
    const defaultAvatar = byId('default-avatar');

    if (savedPhoto) {
        picture.src = savedPhoto;
        picture.hidden = false;
        defaultAvatar.hidden = true;
    } else {
        picture.removeAttribute('src');
        picture.hidden = true;
        defaultAvatar.hidden = false;
    }
}

// Display the preview inside the modal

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

// Open the profile picture modal

byId('change-photo').addEventListener('click', () => {
    temporaryPhoto = savedPhoto;
    photoInput.value = '';

    displayPhotoPreview();
    photoModal.showModal();
});

// Upload and resize a picture

photoInput.addEventListener('change', () => {
    const file = photoInput.files[0];

    if (!file) return;

    const request = ++photoRequest;

    const allowedTypes = [
        'image/jpeg',
        'image/png',
        'image/webp'
    ];

    if (!allowedTypes.includes(file.type)) {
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

            const canvas = document.createElement('canvas');
            const size = 400;

            canvas.width = size;
            canvas.height = size;

            const context = canvas.getContext('2d');

            const cropSize = Math.min(
                image.width,
                image.height
            );

            const x = (image.width - cropSize) / 2;
            const y = (image.height - cropSize) / 2;

            context.fillStyle = '#FFFFFF';
            context.fillRect(0, 0, size, size);

            context.drawImage(
                image,
                x,
                y,
                cropSize,
                cropSize,
                0,
                0,
                size,
                size
            );

            temporaryPhoto = canvas.toDataURL(
                'image/jpeg',
                0.85
            );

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

// Remove the profile picture

byId('remove-photo').addEventListener('click', () => {
    photoRequest++;
    temporaryPhoto = null;
    photoInput.value = '';

    byId('save-photo').disabled = false;
    displayPhotoPreview();
});

// Save the profile picture

byId('save-photo').addEventListener('click', () => {
    try {
        if (temporaryPhoto) {
            localStorage.setItem(
                'comfygradeProfilePhoto',
                JSON.stringify(temporaryPhoto)
            );
        } else {
            localStorage.removeItem(
                'comfygradeProfilePhoto'
            );
        }
    } catch {
        alert('Unable to save your profile picture.');
        return;
    }

    savedPhoto = temporaryPhoto;

    displayProfilePhoto();
    photoModal.close();
});

// Close or cancel the modal

byId('close-photo-modal').addEventListener('click', () => {
    photoModal.close();
});

byId('cancel-photo').addEventListener('click', () => {
    photoModal.close();
});

photoModal.addEventListener('close', () => {
    photoRequest++;
    temporaryPhoto = savedPhoto;
    photoInput.value = '';

    byId('save-photo').disabled = false;
    byId('change-photo').focus();
});

// Load the saved picture when the page opens

displayProfilePhoto();

// Refresh the profile when a building page changes in another tab or is revisited.
function refreshBuildingData() {
    savedSpotIds = getSavedSpotIds();
    studentReviews = getStudentReviews();
    displaySavedSpots();
    displayReviews();
}
window.addEventListener('pageshow', refreshBuildingData);
window.addEventListener('storage', event => {
    if (!event.key || event.key.startsWith('comfygrade-')) refreshBuildingData();
});
byId('sign-out').addEventListener('click', () => sessionStorage.removeItem('comfygradeSignedIn'));
