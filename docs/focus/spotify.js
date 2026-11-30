// Spotify supplies its own player and playback controls; no API key is needed.
(() => {
  const app = window.ComfyTimer;
  const form = document.querySelector('#spotify-form');
  const input = document.querySelector('#spotify-url');
  const player = document.querySelector('#spotify-player');
  const message = document.querySelector('#spotify-message');
  const defaultId = '32nCTHyDdztkanmT2b4QIi';

  function playlistId(value) {
    const text = value.trim();
    const uri = text.match(/^spotify:playlist:([a-zA-Z0-9]{22})$/);
    if (uri) return uri[1];
    try {
      const url = new URL(/^open\.spotify\.com\//i.test(text) ? `https://${text}` : text);
      if (url.protocol !== 'https:' || url.hostname !== 'open.spotify.com') return null;
      const match = url.pathname.match(/^\/(?:intl-[a-z]{2}(?:-[a-z]{2})?\/)?(?:embed\/)?playlist\/([a-zA-Z0-9]{22})\/?$/i);
      return match ? match[1] : null;
    } catch {
      return null;
    }
  }
  function showPlaylist(id) {
    input.value = `https://open.spotify.com/playlist/${id}`;
    const embedUrl = `https://open.spotify.com/embed/playlist/${id}?utm_source=generator&theme=0`;
    if (player.src !== embedUrl) player.src = embedUrl;
  }
  const saved = app.storage.get('comfygrade.spotifyPlaylist');
  const initialId = saved && /^[a-zA-Z0-9]{22}$/.test(saved) ? saved : defaultId;
  showPlaylist(initialId);

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const id = playlistId(input.value);
    if (!id) {
      input.setAttribute('aria-invalid', 'true');
      message.classList.add('error');
      message.textContent = 'Enter a valid Spotify playlist link.';
      app.showError(message.textContent, input);
      return;
    }
    input.setAttribute('aria-invalid', 'false');
    message.classList.remove('error');
    showPlaylist(id);
    app.storage.set('comfygrade.spotifyPlaylist', id);
    message.textContent = 'playlist saved. use the player below to listen.';
  });
})();
