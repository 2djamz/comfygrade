# Group-7-Software-Engineering-Project

Link: https://2djamz.github.io/comfygrade/index.html

# Google API Keys Access

Needed for the map, spot photos, and nearby food. Each person creates their own. Without keys, the site still runs (login,signup, filters, and spot listings all work).

### 1. Create a project
1. Go to https://console.cloud.google.com and sign in.
2. Click the project dropdown at the top → **New Project** → name it → **Create**.
3. Go to **Billing** and link a billing account. Google requires one, but includes a free monthly allowance, but be aware that after a certain threshold you will be charged. It also provides 300 dollars worth of free credit for first time users

### 2. Turn on the APIs
Go to **APIs & Services → Library**, search for each of these, and click **Enable**:
- Maps JavaScript API
- Places API (nearby food and spot photos)
- Geocoding API

### 3. Create two keys
Go to **APIs & Services → Credentials → Create credentials → API key**.

**Map key (used in the browser):**
1. Click the new key to edit it and rename it `ComfyGrade map`.
2. **API restrictions:** Select only **Maps JavaScript API**.
3. Save, then copy the key into `backend/.env` as `GOOGLE_MAPS_JS_KEY=`.

**Server key (used by the backend):**
1. Create a second key and rename it `ComfyGrade server`.
2. **API restrictions:** Select **Places API** and **Geocoding API**.
3. Save, then copy the key into `backend/.env` as `GOOGLE_GEOCODING_API_KEY=`.

### 5. Restart the server
Run `node app.js` so it picks up the new keys.
