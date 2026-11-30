// Ambient sounds are generated in the browser. The session chime uses the
// supplied Notify.wav file, which is bundled with the other assets.
(() => {
  const app = window.ComfyTimer;
  const button = document.querySelector('#ambient-toggle');
  const message = document.querySelector('#ambient-message');
  const chime = document.querySelector('#session-chime');
  const sliders = [...document.querySelectorAll('.sound-volume')];
  const sounds = {};
  let context = null;
  let playing = false;

  function getContext() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    if (!context) {
      try { context = new AudioContextClass(); } catch { return null; }
    }
    return context;
  }
  app.unlockAudio = () => {
    const audio = getContext();
    if (audio && audio.state !== 'running') audio.resume().catch(() => {});
  };
  app.playChime = () => {
    // Replay the supplied recording at each focus or break boundary.
    // Browsers can block playback if the page is suspended or hasn't been used.
    try {
      chime.currentTime = 0;
      const playback = chime.play();
      if (playback && typeof playback.catch === 'function') playback.catch(() => {});
    } catch { /* The timer still works if the browser cannot play audio. */ }
  };

  function noiseBuffer(audio, brown) {
    const buffer = audio.createBuffer(1, audio.sampleRate * 4, audio.sampleRate);
    const samples = buffer.getChannelData(0);
    let previous = 0;
    for (let i = 0; i < samples.length; i += 1) {
      const white = Math.random() * 2 - 1;
      previous = (previous + 0.02 * white) / 1.02;
      samples[i] = brown ? previous * 3.5 : white;
    }
    return buffer;
  }

  function createSound(audio, name) {
    const source = audio.createBufferSource();
    source.buffer = noiseBuffer(audio, name === 'brown');
    source.loop = true;
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = name === 'rain' ? 1900 : (name === 'ocean' ? 650 : 500);
    const volume = audio.createGain();
    volume.gain.value = 0;
    source.connect(filter);
    if (name === 'ocean') {
      // A slow oscillator makes the ocean sound rise and fall like waves.
      const wave = audio.createGain();
      wave.gain.value = 0.6;
      const oscillator = audio.createOscillator();
      const depth = audio.createGain();
      oscillator.frequency.value = 0.08;
      depth.gain.value = 0.38;
      oscillator.connect(depth).connect(wave.gain);
      filter.connect(wave).connect(volume);
      oscillator.start();
    } else {
      filter.connect(volume);
    }
    volume.connect(audio.destination);
    source.start();
    sounds[name] = volume;
  }

  function updateVolume(slider) {
    const name = slider.dataset.sound;
    const value = Number(slider.value);
    document.querySelector(`#${name}-value`).textContent = `${value}%`;
    app.storage.set(`comfygrade.volume.${name}`, value);
    if (sounds[name]) {
      const strength = name === 'brown' ? 0.8 : 0.4;
      sounds[name].gain.setTargetAtTime(playing ? value / 100 * strength : 0, context.currentTime, 0.05);
    }
  }
  sliders.forEach((slider) => {
    const saved = app.storage.get(`comfygrade.volume.${slider.dataset.sound}`);
    if (saved !== null && Number.isFinite(Number(saved)) && Number(saved) >= 0 && Number(saved) <= 100) slider.value = saved;
    updateVolume(slider);
    slider.addEventListener('input', () => updateVolume(slider));
  });

  button.addEventListener('click', async () => {
    button.disabled = true;
    try {
      if (playing) {
        playing = false;
        sliders.forEach(updateVolume);
        button.setAttribute('aria-pressed', 'false');
        button.textContent = 'Play ambient sounds ↗';
        message.textContent = 'Ambient sounds paused. Your mix is saved.';
        return;
      }
      const audio = getContext();
      if (!audio) throw new Error('Audio is not supported by this browser.');
      if (audio.state !== 'running') await audio.resume();
      if (audio.state !== 'running') throw new Error('Press play again to allow sound.');
      sliders.forEach((slider) => {
        if (!sounds[slider.dataset.sound]) createSound(audio, slider.dataset.sound);
      });
      playing = true;
      sliders.forEach(updateVolume);
      button.setAttribute('aria-pressed', 'true');
      button.textContent = 'Pause ambient sounds Ⅱ';
      message.textContent = 'Mix the sounds with the sliders above.';
    } catch (error) {
      message.textContent = error.message || 'Unable to start audio in this browser.';
      app.showError(message.textContent, button);
    } finally {
      button.disabled = false;
    }
  });
})();
