export interface KnownGameEntry {
  name: string;
  aliases: string[];
}

export const KNOWN_GAMES_CATALOG: KnownGameEntry[] = [
  { name: 'Counter-Strike 2', aliases: ['cs2', 'cs 2', 'csgo', 'cs go', 'counter strike', 'counter strike 2', 'cs:go', 'cs3', 'cs 3', 'counter strike 3'] },
  { name: 'Counter-Strike 1.6', aliases: ['cs 1.6', 'cs16', 'cs 16'] },
  { name: 'Counter-Strike: Source', aliases: ['cs source', 'css', 'counter strike source'] },
  { name: 'Valorant', aliases: ['val', 'vava', 'valorant 2', 'vava 2'] },
  { name: 'Minecraft', aliases: ['mine', 'mc', 'minecraft java', 'minecraft bedrock', 'minecraft 2', 'mine 2', 'tlauncher'] },
  { name: 'Fortnite', aliases: ['fort', 'fortnite battle royale', 'fortnite 2', 'fort 2'] },
  { name: 'Roblox', aliases: ['roblox studio', 'roblox 2'] },
  { name: 'League of Legends', aliases: ['lol', 'league', 'lol 2', 'league of legends 2'] },
  { name: 'Teamfight Tactics', aliases: ['tft'] },
  { name: 'Grand Theft Auto V', aliases: ['gta', 'gta v', 'gta 5', 'gtav', 'gta5', 'gta online', 'gta 6', 'gta vi'] },
  { name: 'Grand Theft Auto: San Andreas', aliases: ['gta san andreas', 'gta sa', 'gtasa', 'san andreas'] },
  { name: 'Grand Theft Auto IV', aliases: ['gta iv', 'gta 4', 'gta4'] },
  { name: 'Grand Theft Auto: Vice City', aliases: ['gta vice city', 'gta vc', 'vice city'] },
  { name: 'Grand Theft Auto III', aliases: ['gta iii', 'gta 3', 'gta3'] },
  { name: 'Grand Theft Auto: The Trilogy', aliases: ['gta trilogy', 'gta definitive edition'] },
  { name: 'FiveM', aliases: ['fivem', 'gta rp', 'rp', 'five m'] },
  { name: 'Multi Theft Auto', aliases: ['mta', 'mta sa'] },
  { name: 'SA-MP', aliases: ['samp', 'sa mp', 'san andreas multiplayer'] },
  { name: 'Max Payne 3', aliases: ['max payne'] },
  { name: 'Bully: Scholarship Edition', aliases: ['bully'] },
  { name: 'L.A. Noire', aliases: ['la noire'] },
  { name: 'Red Dead Redemption 2', aliases: ['rdr2', 'rdr 2', 'red dead 2', 'red dead', 'red dead online', 'rdr3', 'rdr 3'] },
  { name: 'Red Dead Redemption', aliases: ['rdr', 'rdr 1', 'red dead 1'] },
  { name: 'Call of Duty: Warzone', aliases: ['warzone', 'cod warzone', 'wz', 'call of duty', 'cod'] },
  { name: 'Call of Duty: Black Ops 6', aliases: ['bo6', 'black ops 6', 'cod bo6'] },
  { name: 'Call of Duty: Modern Warfare III', aliases: ['mw3', 'mwiii', 'modern warfare 3'] },
  { name: 'Apex Legends', aliases: ['apex', 'apex 2'] },
  { name: 'Overwatch 2', aliases: ['ow2', 'overwatch', 'ow', 'overwatch 3'] },
  { name: 'Tom Clancy\'s Rainbow Six Siege', aliases: ['r6', 'rainbow six', 'r6 siege', 'rainbow six siege', 'r6 2'] },
  { name: 'Rocket League', aliases: ['rl', 'rocket', 'rocket league 2'] },
  { name: 'EA Sports FC 25', aliases: ['fc 25', 'fc25', 'eafc', 'fifa', 'fifa 25', 'fifa 24', 'fc 24'] },
  { name: 'eFootball', aliases: ['pes', 'efootball 2025'] },
  { name: 'Dota 2', aliases: ['dota', 'dota 3'] },
  { name: 'PUBG: Battlegrounds', aliases: ['pubg', 'playerunknowns battlegrounds'] },
  { name: 'Free Fire', aliases: ['ff', 'garena free fire', 'free fire max', 'free fire 2'] },
  { name: 'Brawl Stars', aliases: ['brawl'] },
  { name: 'Clash Royale', aliases: ['clash', 'cr'] },
  { name: 'Marvel Rivals', aliases: ['rivals', 'marvel'] },
  { name: 'Deadlock', aliases: ['valve deadlock'] },
  { name: 'Terraria', aliases: ['tmodloader', 'terraria 2'] },
  { name: 'Stardew Valley', aliases: ['stardew', 'stardew valley 2'] },
  { name: 'Hollow Knight', aliases: ['hollow', 'hk', 'silksong'] },
  { name: 'Dead by Daylight', aliases: ['dbd'] },
  { name: 'Among Us', aliases: ['amongus', 'among us 2'] },
  { name: 'Lethal Company', aliases: ['lethal'] },
  { name: 'Phasmophobia', aliases: ['phasmo'] },
  { name: 'R.E.P.O.', aliases: ['repo'] },
  { name: 'Content Warning', aliases: ['content warning'] },
  { name: 'Euro Truck Simulator 2', aliases: ['ets2', 'ets 2', 'euro truck', 'euro truck 3'] },
  { name: 'American Truck Simulator', aliases: ['ats', 'american truck'] },
  { name: 'Assetto Corsa', aliases: ['ac', 'assetto', 'content manager'] },
  { name: 'Forza Horizon 5', aliases: ['fh5', 'forza', 'forza horizon', 'forza 5'] },
  { name: 'BeamNG.drive', aliases: ['beamng'] },
  { name: 'Elden Ring', aliases: ['elden', 'elden ring nightreign', 'elden ring 2'] },
  { name: 'Dark Souls III', aliases: ['ds3', 'dark souls 3', 'dark souls'] },
  { name: 'Sekiro: Shadows Die Twice', aliases: ['sekiro'] },
  { name: 'Cyberpunk 2077', aliases: ['cyberpunk', 'cp2077'] },
  { name: 'The Witcher 3: Wild Hunt', aliases: ['witcher 3', 'the witcher 3'] },
  { name: 'Left 4 Dead 2', aliases: ['l4d2', 'left 4 dead', 'l4d', 'left 4 dead 3'] },
  { name: 'Garry\'s Mod', aliases: ['gmod', 'garrys mod'] },
  { name: 'Team Fortress 2', aliases: ['tf2', 'tf 2', 'team fortress', 'tf3'] },
  { name: 'Half-Life 2', aliases: ['hl2', 'half life 2', 'half life', 'half life 3'] },
  { name: 'Portal 2', aliases: ['portal', 'portal 3'] },
  { name: 'Rust', aliases: ['rust 2'] },
  { name: 'ARK: Survival Ascended', aliases: ['ark', 'ark survival', 'ark survival evolved'] },
  { name: 'DayZ', aliases: ['dayz standalone'] },
  { name: 'Sea of Thieves', aliases: ['sot', 'sea of thieves'] },
  { name: 'World of Warcraft', aliases: ['wow', 'wow classic'] },
  { name: 'Genshin Impact', aliases: ['genshin'] },
  { name: 'Honkai: Star Rail', aliases: ['hsr', 'honkai', 'star rail'] },
  { name: 'Zenless Zone Zero', aliases: ['zzz', 'zenless'] },
  { name: 'Wuthering Waves', aliases: ['wuwa'] },
  { name: 'osu!', aliases: ['osu', 'osugame'] },
  { name: 'Geometry Dash', aliases: ['gd', 'geometry'] },
  { name: 'Friday Night Funkin\'', aliases: ['fnf', 'friday night funkin'] },
  { name: 'Baldur\'s Gate 3', aliases: ['bg3', 'baldurs gate 3'] },
  { name: 'Diablo IV', aliases: ['diablo 4', 'd4', 'diablo'] },
  { name: 'Path of Exile 2', aliases: ['poe2', 'poe 2', 'path of exile'] },
  { name: 'Palworld', aliases: ['pal world'] },
  { name: 'Sons of the Forest', aliases: ['sotf', 'the forest'] },
  { name: 'Fall Guys', aliases: ['fallguys'] },
  { name: 'Stumble Guys', aliases: ['stumble'] },
  { name: 'Brawlhalla', aliases: ['brawlhala'] },
  { name: 'Street Fighter 6', aliases: ['sf6', 'street fighter'] },
  { name: 'Tekken 8', aliases: ['tekken', 't8'] },
  { name: 'Mortal Kombat 1', aliases: ['mk1', 'mk11', 'mortal kombat'] },
  { name: 'Dragon Ball: Sparking! ZERO', aliases: ['sparking zero', 'dbz', 'dragon ball'] },
  { name: 'Hades II', aliases: ['hades 2', 'hades'] },
  { name: 'Cuphead', aliases: ['cup head'] },
  { name: 'Undertale', aliases: ['deltarune'] },
  { name: 'God of War Ragnarök', aliases: ['god of war', 'gow', 'gow ragnarok'] },
  { name: 'The Last of Us Part I', aliases: ['tlou', 'the last of us', 'tlou 2'] },
  { name: 'Marvel\'s Spider-Man 2', aliases: ['spider-man', 'spider man', 'homem aranha'] },
  { name: 'Helldivers 2', aliases: ['helldivers'] },
  { name: 'Destiny 2', aliases: ['destiny'] },
  { name: 'Warframe', aliases: ['war frame'] },
  { name: 'Escape from Tarkov', aliases: ['tarkov', 'eft'] },
  { name: 'Arena Breakout: Infinite', aliases: ['arena breakout'] },
  { name: 'Delta Force', aliases: ['delta force hawk ops'] },
  { name: 'Black Myth: Wukong', aliases: ['wukong', 'black myth'] },
  { name: 'Monster Hunter Wilds', aliases: ['mh wilds', 'monster hunter', 'mhw'] },
  { name: 'The Sims 4', aliases: ['sims 4', 'the sims'] },
  { name: 'NBA 2K25', aliases: ['nba 2k', '2k25', 'nba'] },
  { name: 'VRChat', aliases: ['vr chat', 'vrc'] },
  { name: 'Gartic Phone', aliases: ['gartic'] },
  { name: 'Tibia', aliases: ['tibia'] },
  { name: 'Ragnarok Online', aliases: ['ragnarok'] },
  { name: 'Mu Online', aliases: ['mu'] },
  { name: 'Grand Chase', aliases: ['gc', 'grandchase'] },
  { name: 'Habbo', aliases: ['habbo hotel'] },
  { name: 'Blood Strike', aliases: ['bloodstrike'] },
  { name: 'Standoff 2', aliases: ['standoff'] },
  { name: 'Krunker', aliases: ['krunker.io'] },
  { name: 'SMITE 2', aliases: ['smite'] },
  { name: 'Paladins', aliases: ['paladins'] },
  { name: 'Subnautica', aliases: ['subnautica below zero'] },
  { name: 'Don\'t Starve Together', aliases: ['dst', 'dont starve'] },
  { name: 'Project Zomboid', aliases: ['zomboid', 'pz'] },
  { name: '7 Days to Die', aliases: ['7dtd'] },
  { name: 'Valheim', aliases: ['valheim'] },
  { name: 'V Rising', aliases: ['vrising'] },
  { name: 'Dead Cells', aliases: ['dead cells'] },
  { name: 'Celeste', aliases: ['celeste'] },
  { name: 'Peak', aliases: ['peak game'] },
  { name: 'Schedule I', aliases: ['schedule 1', 'schedule i'] },
  { name: 'Ready or Not', aliases: ['ron', 'ready or not'] },
  { name: 'The Finals', aliases: ['finals'] },
  { name: 'Bodycam', aliases: ['bodycam'] },
  { name: 'Payday 2', aliases: ['pd2'] },
  { name: 'Payday 3', aliases: ['pd3'] },
  { name: 'Deep Rock Galactic', aliases: ['drg', 'deep rock'] },
  { name: 'Risk of Rain 2', aliases: ['ror2', 'risk of rain'] },
  { name: 'It Takes Two', aliases: ['it takes two'] },
  { name: 'Split Fiction', aliases: ['split fiction'] },
  { name: 'Party Animals', aliases: ['party animals'] },
  { name: 'Gang Beasts', aliases: ['gang beasts'] },
  { name: 'Pummel Party', aliases: ['pummel party'] },
  { name: 'Hell Let Loose', aliases: ['hll'] },
  { name: 'Squad', aliases: ['squad'] },
  { name: 'War Thunder', aliases: ['war thunder', 'wt'] },
  { name: 'Need for Speed Heat', aliases: ['nfs heat', 'need for speed'] },
  { name: 'Need for Speed Unbound', aliases: ['nfs unbound'] },
  { name: 'F1 24', aliases: ['f1', 'f1 2024'] },
  { name: 'The Outlast Trials', aliases: ['outlast', 'outlast trials'] },
  { name: 'Raft', aliases: ['raft'] },
  { name: 'Grounded', aliases: ['grounded'] },
  { name: 'Green Hell', aliases: ['green hell'] },
  { name: 'Overcooked! 2', aliases: ['overcooked', 'overcooked 2'] },
  { name: 'Minecraft Dungeons', aliases: ['mine dungeons'] },
  { name: 'No Man\'s Sky', aliases: ['nms', 'no mans sky'] },
  { name: 'SCP: Secret Laboratory', aliases: ['scp', 'scp sl'] },
  { name: 'Unturned', aliases: ['unturned'] },
  { name: 'Euro Truck Simulator', aliases: ['ets', 'ets 1'] },
];

function normalizeText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9.\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) dp[j] = j;
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = tmp;
    }
  }
  return dp[n];
}

const CANONICAL_BY_NORMALIZED = new Map<string, string>();
for (const entry of KNOWN_GAMES_CATALOG) {
  CANONICAL_BY_NORMALIZED.set(normalizeText(entry.name), entry.name);
}

export function findCanonicalKnownGame(rawInput: string): string | null {
  const norm = normalizeText(rawInput);
  if (!norm) return null;
  const exact = CANONICAL_BY_NORMALIZED.get(norm);
  if (exact) return exact;

  // Check exact aliases ONLY when the user didn't add a bogus sequel number not listed
  for (const entry of KNOWN_GAMES_CATALOG) {
    for (const alias of entry.aliases) {
      if (normalizeText(alias) === norm) {
        return entry.name;
      }
    }
  }
  return null;
}

export interface GameSuggestionMatch {
  exactCanonical: string | null;
  isExactRealGame: boolean;
  isLikelyFakeSequel: boolean;
  suggestions: string[];
}

export function matchKnownGames(rawInput: string, limit = 6): GameSuggestionMatch {
  const trimmed = rawInput.trim();
  const norm = normalizeText(trimmed);
  if (!norm) {
    return {
      exactCanonical: null,
      isExactRealGame: false,
      isLikelyFakeSequel: false,
      suggestions: KNOWN_GAMES_CATALOG.slice(0, limit).map((g) => g.name),
    };
  }

  const exactByName = CANONICAL_BY_NORMALIZED.get(norm) ?? null;
  if (exactByName) {
    return {
      exactCanonical: exactByName,
      isExactRealGame: true,
      isLikelyFakeSequel: false,
      suggestions: [exactByName],
    };
  }

  // Strip trailing numbers like "2", "3", "4" to catch fake sequels such as "minecraft 2", "cs3", "valorant 2"
  const strippedSequel = norm.replace(/(?:\s+|(?<=[a-z]))([2-9]|10|ii|iii|iv|vi)$/, '').trim();
  const hasSequelSuffix = strippedSequel.length >= 2 && strippedSequel !== norm;

  const scored: Array<{ name: string; score: number }> = [];
  const seenNames = new Set<string>();

  for (const entry of KNOWN_GAMES_CATALOG) {
    if (seenNames.has(entry.name)) continue;
    seenNames.add(entry.name);

    const entryNorm = normalizeText(entry.name);
    let bestScore = 0;

    const candidates = [entryNorm, ...entry.aliases.map(normalizeText)];
    for (const cand of candidates) {
      if (!cand) continue;
      if (cand === norm) {
        bestScore = Math.max(bestScore, 100);
      } else if (cand.startsWith(norm) || norm.startsWith(cand)) {
        bestScore = Math.max(bestScore, 88 - Math.abs(cand.length - norm.length) * 0.4);
      } else if (cand.includes(norm) || norm.includes(cand)) {
        bestScore = Math.max(bestScore, 76 - Math.abs(cand.length - norm.length) * 0.3);
      } else if (hasSequelSuffix && (cand === strippedSequel || cand.startsWith(strippedSequel))) {
        bestScore = Math.max(bestScore, 92);
      } else {
        const maxLen = Math.max(cand.length, norm.length);
        const dist = levenshtein(norm, cand);
        const sim = maxLen > 0 ? (1 - dist / maxLen) * 100 : 0;
        if (sim >= 45) {
          bestScore = Math.max(bestScore, sim * 0.82);
        }
        if (hasSequelSuffix) {
          const maxLen2 = Math.max(cand.length, strippedSequel.length);
          const dist2 = levenshtein(strippedSequel, cand);
          const sim2 = maxLen2 > 0 ? (1 - dist2 / maxLen2) * 100 : 0;
          if (sim2 >= 60) {
            bestScore = Math.max(bestScore, sim2 * 0.86);
          }
        }
      }
    }

    if (bestScore >= 36) {
      scored.push({ name: entry.name, score: bestScore });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));

  // If user typed a known short alias like "cs2" or "lol" or "r6" or "ets2", detect whether it's real vs fake sequel
  const isFakeSequelAlias =
    /^(cs\s*3|counter\s*strike\s*3|minecraft\s*2|mine\s*2|valorant\s*2|vava\s*2|lol\s*2|league\s*of\s*legends\s*2|fortnite\s*2|fort\s*2|roblox\s*2|gta\s*(6|vi)|rdr\s*3|apex\s*2|overwatch\s*3|r6\s*2|rocket\s*league\s*2|dota\s*3|free\s*fire\s*2|terraria\s*2|stardew\s*valley\s*2|among\s*us\s*2|euro\s*truck\s*3|elden\s*ring\s*2|left\s*4\s*dead\s*3|tf\s*3|half\s*life\s*3|portal\s*3|rust\s*2|tlou\s*2)$/i.test(
      norm
    );

  const exactAliasMatch = !isFakeSequelAlias ? findCanonicalKnownGame(trimmed) : null;

  return {
    exactCanonical: exactAliasMatch,
    isExactRealGame: Boolean(exactAliasMatch),
    isLikelyFakeSequel: isFakeSequelAlias || (hasSequelSuffix && !exactAliasMatch && scored.length > 0),
    suggestions: scored.slice(0, limit).map((s) => s.name),
  };
}

export function matchDetectedWindowToKnownGame(windowTitle: string): string | null {
  const norm = normalizeText(windowTitle);
  if (!norm || norm.length < 2) return null;

  for (const entry of KNOWN_GAMES_CATALOG) {
    const entryNorm = normalizeText(entry.name);
    if (norm === entryNorm || norm.includes(entryNorm)) {
      return entry.name;
    }
    for (const alias of entry.aliases) {
      const aNorm = normalizeText(alias);
      // Skip fake-sequel aliases when matching real windows
      if (aNorm.length >= 3 && !/(3|2)$/.test(aNorm) && (norm === aNorm || norm.includes(` ${aNorm} `) || norm.startsWith(`${aNorm} `))) {
        return entry.name;
      }
    }
  }
  return null;
}
