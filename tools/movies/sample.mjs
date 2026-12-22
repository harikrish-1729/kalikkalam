globalThis.localStorage = { getItem: () => null, setItem: () => {} };
const G = await import('../../js/games/movies/index.js');
const { default: films } = await import('../../js/games/movies/ml.js');
const KIND = { riddle: '🧩 Riddle', fun: '😄 Just for fun', setting: '📍 Setting', year: '📅 Release', story: '📖 Story', hit: '💰 Box office',
  music: '🎵 Music', climax: '🎬 Climax', dialogue: '💬 Famous line', character: '🧑 Characters', cast: '🎭 Cast & crew', trivia: '💡 Trivia', award: '🏆 Awards' };
const TIER = { 1: 'Easy', 2: 'Medium', 3: 'Hard' };
const in5 = new Set([0, 2, 4, 7, 9]), in7 = new Set([0, 2, 4, 5, 6, 7, 9]);
let out = `# Guess the Movie: sample of the new clue style (Malayalam films from 2000)\n\n`;
out += `Each film now has 10 clues, trickiest first. The tags after each clue number show which games include it: **5** = 5-clue game, **7** = 7-clue game. The 10-clue game shows every clue.\n\n`;
out += `- Clues 1–6 never name anyone in the film.\n- Easy and medium films name the director and stars in clues 9–10.\n- Hard films never name the lead pair; they end with character names, a song, the director or a supporting actor.\n\n`;
const fresh = films.filter((m) => m.clues.length === 10).sort((a, b) => a.tier - b.tier);
for (const m of fresh) {
  out += `## ${m.title} · ${m.mlTitle} (${m.year}) · ${TIER[m.tier]}\n\n`;
  m.clues.forEach(([k, en, mal], i) => {
    const tags = [in5.has(i) ? '5' : '', in7.has(i) ? '7' : ''].filter(Boolean).join(', ');
    out += `${i + 1}. ${KIND[k] || k}${tags ? ` · *in ${tags}*` : ''}\n   ${en}\n   ${mal}\n`;
  });
  out += '\n';
}
process.stdout.write(out);
