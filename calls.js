// What the voice says for each ball, with no screen or sound code.
// Many phones have no Punjabi voice, so Punjabi is also written in Hindi letters ("paHindi")
// for a Hindi voice to read.
const CALLS = {
  en: {
    runs: ['Dot ball', 'Single', 'Two runs', 'Three runs', 'Four!', null, 'Six!'],
    more: ['', 'one run', 'two runs', 'three runs', 'four runs'],
    wide: 'Wide', noball: 'No ball', bye: 'Byes', legbye: 'Leg byes',
    out: { bowled: 'Out! Bowled', caught: 'Out! Caught', onetip: 'Out! One tip, one hand', lbw: 'Out! L B W', runout: 'Run out!', stumped: 'Out! Stumped', hitwicket: 'Out! Hit wicket' },
    over: 'End of the over', innings: 'End of the innings',
    score: (runs, wickets) => `${runs} for ${wickets}`,
    won: (team) => `${team} won the match`, tie: 'The match is tied', draw: 'The match is drawn',
  },
  hi: {
    runs: ['डॉट बॉल', 'एक रन', 'दो रन', 'तीन रन', 'चौका!', null, 'छक्का!'],
    more: ['', 'एक रन', 'दो रन', 'तीन रन', 'चार रन'],
    wide: 'वाइड बॉल', noball: 'नो बॉल', bye: 'बाई', legbye: 'लेग बाई',
    out: { bowled: 'आउट! बोल्ड', caught: 'आउट! कैच आउट', onetip: 'आउट! वन टिप वन हैंड', lbw: 'आउट! एल बी डब्ल्यू', runout: 'रन आउट!', stumped: 'आउट! स्टंप आउट', hitwicket: 'आउट! हिट विकेट' },
    over: 'ओवर समाप्त', innings: 'पारी समाप्त',
    score: (runs, wickets) => `स्कोर ${runs} रन, ${wickets} विकेट`,
    won: (team) => `${team} ने मैच जीत लिया`, tie: 'मैच टाई हो गया', draw: 'मैच ड्रॉ हो गया',
  },
  pa: {
    runs: ['ਡਾਟ ਬਾਲ', 'ਇੱਕ ਰਨ', 'ਦੋ ਰਨ', 'ਤਿੰਨ ਰਨ', 'ਚੌਕਾ!', null, 'ਛੱਕਾ!'],
    more: ['', 'ਇੱਕ ਰਨ', 'ਦੋ ਰਨ', 'ਤਿੰਨ ਰਨ', 'ਚਾਰ ਰਨ'],
    wide: 'ਵਾਈਡ ਬਾਲ', noball: 'ਨੋ ਬਾਲ', bye: 'ਬਾਈ', legbye: 'ਲੈੱਗ ਬਾਈ',
    out: { bowled: 'ਆਊਟ! ਬੋਲਡ', caught: 'ਆਊਟ! ਕੈਚ ਆਊਟ', onetip: 'ਆਊਟ! ਵਨ ਟਿੱਪ ਵਨ ਹੈਂਡ', lbw: 'ਆਊਟ! ਐੱਲ ਬੀ ਡਬਲਯੂ', runout: 'ਰਨ ਆਊਟ!', stumped: 'ਆਊਟ! ਸਟੰਪ ਆਊਟ', hitwicket: 'ਆਊਟ! ਹਿੱਟ ਵਿਕਟ' },
    over: 'ਓਵਰ ਖ਼ਤਮ', innings: 'ਪਾਰੀ ਖ਼ਤਮ',
    score: (runs, wickets) => `ਸਕੋਰ ${runs} ਰਨ, ${wickets} ਵਿਕਟਾਂ`,
    won: (team) => `${team} ਨੇ ਮੈਚ ਜਿੱਤ ਲਿਆ`, tie: 'ਮੈਚ ਟਾਈ ਹੋ ਗਿਆ', draw: 'ਮੈਚ ਡਰਾਅ ਹੋ ਗਿਆ',
  },
  paHindi: {
    runs: ['डॉट बॉल', 'इक्क रन', 'दो रन', 'तिन्न रन', 'चौका!', null, 'छक्का!'],
    more: ['', 'इक्क रन', 'दो रन', 'तिन्न रन', 'चार रन'],
    wide: 'वाइड बॉल', noball: 'नो बॉल', bye: 'बाई', legbye: 'लेग बाई',
    out: { bowled: 'आउट! बोल्ड', caught: 'आउट! कैच आउट', onetip: 'आउट! वन टिप वन हैंड', lbw: 'आउट! एल बी डब्ल्यू', runout: 'रन आउट!', stumped: 'आउट! स्टंप आउट', hitwicket: 'आउट! हिट विकेट' },
    over: 'ओवर खतम', innings: 'पारी खतम',
    score: (runs, wickets) => `स्कोर ${runs} रन, ${wickets} विकटां`,
    won: (team) => `${team} ने मैच जित्त लिया`, tie: 'मैच टाई हो गया', draw: 'मैच ड्रॉ हो गया',
  },
};

// The words for the latest event, or '' when there's nothing to say.
// score is the result of scoreMatch for the same match.
function callText(match, score, words) {
  const event = match.events.at(-1);
  const { current: s, result } = score;
  const said = [];
  if (event?.type === 'ball') said.push(ballCall(event, words));
  else if (!s.done || !['declare', 'draw', 'retire', 'close'].includes(event?.type)) return '';
  if (result) {
    said.push(result.winner !== null ? words.won(match.teams[result.winner].name) : words[result.by]);
  } else if (s.done) {
    said.push(words.innings, words.score(s.runs, s.wickets));
  } else if (s.overDone) {
    said.push(words.over, words.score(s.runs, s.wickets));
  }
  return said.join('. ').replace(/!\. /g, '! ');
}

function ballCall({ runs, extras, wicket }, words) {
  const said = [];
  if (extras) said.push(words[extras.type]);
  const ran = extras?.ran || 0;
  if (ran) said.push(words.more[ran]);
  else if (runs && wicket) said.push(words.more[runs]);
  else if (runs || (!extras && !wicket)) said.push(words.runs[runs]);
  if (wicket) said.push(words.out[wicket.how]);
  return said.join(', ');
}

if (typeof module !== 'undefined') module.exports = { CALLS, callText };
