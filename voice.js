// Voice calls: speaks each ball in the match's language. Uses match and saveMatches from
// scorer.js, and the words from calls.js. match.voice is 'en', 'hi', 'pa', or null for off.
const LANGUAGES = { en: 'English', hi: 'Hindi', pa: 'Punjabi' };
const HELLO = { en: 'Voice calls are on', hi: 'आवाज़ चालू है', pa: 'ਆਵਾਜ਼ ਚਾਲੂ ਹੈ', paHindi: 'आवाज़ चालू है' };

const voices = () => { try { return speechSynthesis.getVoices(); } catch { return []; } };
voices(); // Phones load the list after the first request.

// The phone's best voice for a language, preferring the Indian accent.
function findVoice(language) {
  const code = (voice) => voice.lang.replace('_', '-').toLowerCase();
  const list = voices().filter((voice) => code(voice).split('-')[0] === language);
  return list.find((voice) => code(voice) === `${language}-in`) || list[0] || null;
}

// How a language will be spoken here: which words, and which voice.
function speaker(language) {
  const voice = findVoice(language);
  if (!voice && language === 'pa' && findVoice('hi')) return { words: 'paHindi', lang: 'hi-IN', voice: findVoice('hi') };
  return { words: language, lang: `${language}-IN`, voice };
}

function speak(text, { lang, voice }) {
  if (!text) return;
  try {
    const speech = new SpeechSynthesisUtterance(text);
    speech.lang = lang;
    if (voice) speech.voice = voice;
    speechSynthesis.cancel(); // The newest ball matters most, so never fall behind.
    speechSynthesis.speak(speech);
  } catch {}
}
function hush() { try { speechSynthesis.cancel(); } catch {} }

function callBall() {
  if (!match.voice) return;
  const how = speaker(match.voice);
  speak(callText(match, scoreMatch(match), CALLS[how.words]), how);
}

// The same question is used before a match and during one.
let onVoice = null;
function askVoice(current, answer) {
  onVoice = answer;
  for (const button of $('voice-choices').children) {
    button.setAttribute('aria-pressed', String((button.value || null) === current));
  }
  const missing = Object.keys(LANGUAGES).filter((language) => voices().length && !findVoice(language));
  const notes = missing.map((language) => (language === 'pa' && findVoice('hi')
    ? 'This phone has no Punjabi voice, so its Hindi voice will speak the Punjabi words.'
    : `This phone has no ${LANGUAGES[language]} voice. You may be able to add one in its text-to-speech settings.`));
  $('voice-note').textContent = notes.join(' ');
  $('voice-note').hidden = !notes.length;
  $('voice').showModal();
}
$('voice-choices').addEventListener('click', ({ target }) => {
  const button = target.closest('button');
  if (!button) return;
  const language = button.value || null;
  $('voice').close();
  hush();
  // Speaking right after a tap also gives the app permission to speak later.
  if (language) {
    const how = speaker(language);
    speak(HELLO[how.words], how);
  }
  onVoice(language);
});
$('voice-close').addEventListener('click', () => $('voice').close());

$('open-voice').addEventListener('click', () => askVoice(match.voice || null, (language) => {
  match.voice = language;
  saveMatches();
  showScore();
}));
