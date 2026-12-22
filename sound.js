// Sounds and speech, with one on/off setting for both. Uses store from app.js.
// The app keeps working if a phone has no sound or no voice.
const sound = {
  on: store.get('sound') !== 'off',
  audio: null,

  // Phones only allow sound after a tap, so call this from a tap before playing anything later.
  unlock() {
    if (!this.on) return;
    try {
      this.audio ??= new AudioContext();
      this.audio.resume();
    } catch {}
    try { speechSynthesis.speak(new SpeechSynthesisUtterance('')); } catch {}
  },

  set(on) {
    this.on = on;
    store.set('sound', on ? 'on' : 'off');
    if (on) return this.unlock();
    try { this.audio?.suspend(); } catch {}
    try { speechSynthesis.cancel(); } catch {}
  },

  // A coin ringing: a few high notes that don't quite match, fading at different speeds.
  ting(loudness = 1, pitch = 1) {
    if (!this.on || !this.audio) return;
    const now = this.audio.currentTime;
    for (const [note, volume, length] of [[2350, .16, .9], [3720, .1, .7], [5480, .06, .45], [7900, .035, .2]]) {
      const tone = this.audio.createOscillator();
      const fade = this.audio.createGain();
      tone.frequency.value = note * pitch;
      fade.gain.setValueAtTime(0, now);
      fade.gain.linearRampToValueAtTime(volume * loudness, now + .003);
      fade.gain.exponentialRampToValueAtTime(.0001, now + length);
      tone.connect(fade).connect(this.audio.destination);
      tone.start(now);
      tone.stop(now + length);
    }
  },

  say(text) {
    if (!this.on) return;
    try {
      const speech = new SpeechSynthesisUtterance(text);
      speech.lang = 'en-IN';
      speechSynthesis.cancel();
      speechSynthesis.speak(speech);
    } catch {}
  },
};
