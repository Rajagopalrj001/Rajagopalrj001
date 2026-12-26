import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const config = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'profile.config.json'), 'utf8').replace(/^\uFEFF/, '')
);
const avatarGrid = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'avatar-grid.json'), 'utf8').replace(/^\uFEFF/, '')
);

const THEMES = {
  dark: {
    bg: '#0D1117',
    card: '#10120E',
    cardInner: '#161A13',
    border: '#262C22',
    ink: '#F4F6F0',
    muted: '#8D9587',
    dim: '#4D5549',
    sq0: '#1A1F17',
    sq1: '#2C3D12',
    sq2: '#4F7012',
    sq3: '#84B80E',
    sq4: '#BAEE0E',
    accent: '#BAEE0E',
    accentInk: '#0F110D',
    langPalette: ['#BAEE0E', '#7BE01C', '#38BDF8', '#A78BFA', '#FB923C', '#FACC15'],
  },
  light: {
    bg: '#FFFFFF',
    card: '#F6F7F3',
    cardInner: '#FFFFFF',
    border: '#DDE1D7',
    ink: '#0F110D',
    muted: '#565C52',
    dim: '#9BA296',
    sq0: '#EAECE5',
    sq1: '#D5EFA6',
    sq2: '#A5DE4A',
    sq3: '#74B816',
    sq4: '#4D7C0F',
    accent: '#5E8000',
    accentInk: '#FFFFFF',
    langPalette: ['#5E8000', '#79C418', '#0284C7', '#7C3AED', '#EA580C', '#CA8A04'],
  },
};

// Crisp 5x7 bitmap font for the contribution-square header name
const PIXEL_FONT = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  ' ': ['000', '000', '000', '000', '000', '000', '000'],
};

function esc(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

async function fetchLiveGitHubStats(username) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) return null;

  const query = `
    query($login: String!) {
      user(login: $login) {
        repositories(first: 100, ownerAffiliations: OWNER, isFork: false, orderBy: { field: STARGAZERS, direction: DESC }) {
          totalCount
          nodes {
            stargazerCount
            languages(first: 6, orderBy: { field: SIZE, direction: DESC }) {
              edges {
                size
                node { name }
              }
            }
          }
        }
        pullRequests(states: [OPEN, MERGED, CLOSED]) { totalCount }
        issues { totalCount }
        contributionsCollection {
          totalCommitContributions
          restrictedContributionsCount
          contributionCalendar {
            totalContributions
            weeks {
              contributionDays {
                contributionCount
                date
              }
            }
          }
        }
      }
    }
  `;

  try {
    const res = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'User-Agent': 'profile-cards-generator',
      },
      body: JSON.stringify({ query, variables: { login: username } }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const user = json?.data?.user;
    if (!user) return null;

    const repos = user.repositories.nodes || [];
    const stars = repos.reduce((sum, r) => sum + (r.stargazerCount || 0), 0);
    const langBytes = new Map();
    for (const r of repos) {
      for (const edge of r.languages?.edges || []) {
        const name = edge.node?.name;
        if (name) langBytes.set(name, (langBytes.get(name) || 0) + (edge.size || 0));
      }
    }
    const totalBytes = [...langBytes.values()].reduce((a, b) => a + b, 0) || 1;
    const topLangs = [...langBytes.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, size]) => ({ name, pct: Math.max(1, Math.round((size / totalBytes) * 100)) }));
    const pctSum = topLangs.reduce((a, l) => a + l.pct, 0);
    if (topLangs.length > 0 && pctSum !== 100) {
      topLangs[0].pct = Math.max(1, topLangs[0].pct + (100 - pctSum));
    }

    const weeks = user.contributionsCollection?.contributionCalendar?.weeks || [];
    const days = weeks.flatMap((w) => w.contributionDays || []);
    let longest = 0;
    let longestEnd = 0;
    let cur = 0;
    days.forEach((d, idx) => {
      if (d.contributionCount > 0) {
        cur += 1;
        if (cur > longest) {
          longest = cur;
          longestEnd = idx;
        }
      } else {
        cur = 0;
      }
    });
    let currentStreak = 0;
    for (let i = days.length - 1; i >= 0; i -= 1) {
      if (days[i].contributionCount > 0) currentStreak += 1;
      else if (i < days.length - 1) break;
    }

    return {
      isLive: true,
      commits:
        (user.contributionsCollection?.totalCommitContributions || 0) +
        (user.contributionsCollection?.restrictedContributionsCount || 0),
      prs: user.pullRequests?.totalCount || 0,
      issues: user.issues?.totalCount || 0,
      stars,
      repos: user.repositories?.totalCount || 0,
      totalContributions: user.contributionsCollection?.contributionCalendar?.totalContributions || 0,
      longestStreak: longest,
      longestStart: Math.max(0, longestEnd - longest + 1),
      longestEnd,
      currentStreak,
      days,
      languages: topLangs.length > 0 ? topLangs : config.sampleStats.languages,
    };
  } catch {
    return null;
  }
}

function buildSampleCalendar(longestStreak) {
  const rand = seededRand(20260106);
  const totalDays = 52 * 7;
  const days = [];
  const streakStart = 210;
  const streakEnd = streakStart + longestStreak - 1;
  for (let i = 0; i < totalDays; i += 1) {
    if (i >= streakStart && i <= streakEnd) {
      days.push({ contributionCount: 4 + Math.floor(rand() * 6) });
    } else {
      const r = rand();
      days.push({ contributionCount: r < 0.42 ? 0 : r < 0.72 ? 1 : r < 0.9 ? 3 : 6 });
    }
  }
  return {
    isLive: false,
    ...config.sampleStats,
    totalContributions: days.reduce((s, d) => s + d.contributionCount, 0),
    longestStart: streakStart,
    longestEnd: streakEnd,
    days,
  };
}

function svgWrap(w, h, theme, styles, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none">
  <style>
    .mono { font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace; }
    .sans { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; }
    ${styles}
  </style>
  <rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="16" fill="${theme.card}" stroke="${theme.border}" />
  ${body}
</svg>`;
}

// 1. HEADER CARD: 40x40 portrait of squares + contribution graph morphing into name
function renderHeader(t) {
  const w = 850;
  const h = 232;
  const px = 4.4;
  const ox = 24;
  const oy = 26;
  const sqColors = [t.sq0, t.sq1, t.sq2, t.sq3, t.sq4];

  let faceRects = '';
  for (let y = 0; y < 40; y += 1) {
    const row = avatarGrid[y] || '';
    for (let x = 0; x < 40; x += 1) {
      const lvl = Number(row[x] || '0');
      if (lvl === 0) continue;
      const delay = ((x + y) * 0.025).toFixed(2);
      faceRects += `<rect class="fp" x="${(ox + x * px).toFixed(1)}" y="${(oy + y * px).toFixed(1)}" width="3.5" height="3.5" rx="0.9" fill="${sqColors[lvl]}" style="animation-delay:${delay}s" />`;
    }
  }

  // Name pixel matrix (53 cols x 7 rows)
  const chars = config.displayName.toUpperCase().split('');
  const letterCols = [];
  chars.forEach((ch, idx) => {
    const glyph = PIXEL_FONT[ch] || PIXEL_FONT[' '];
    for (let c = 0; c < glyph[0].length; c += 1) {
      letterCols.push(glyph.map((row) => row[c] === '1'));
    }
    if (idx < chars.length - 1) letterCols.push([false, false, false, false, false, false, false]);
  });

  const cols = Math.max(53, letterCols.length);
  const cell = 10.6;
  const nx = 234;
  const ny = 60;
  const rand = seededRand(90210);
  let nameRects = '';

  for (let c = 0; c < cols; c += 1) {
    for (let r = 0; r < 7; r += 1) {
      const isLetter = Boolean(letterCols[c]?.[r]);
      const bgLvl = rand() < 0.55 ? 0 : rand() < 0.85 ? 1 : 2;
      const rx = (nx + c * cell).toFixed(1);
      const ry = (ny + r * cell).toFixed(1);
      if (isLetter) {
        const delay = (0.35 + c * 0.032 + r * 0.02).toFixed(2);
        nameRects += `<rect x="${rx}" y="${ry}" width="8.2" height="8.2" rx="2" fill="${sqColors[bgLvl]}" />`;
        nameRects += `<rect class="np" x="${rx}" y="${ry}" width="8.2" height="8.2" rx="2" fill="${t.sq4}" style="animation-delay:${delay}s" />`;
      } else {
        const flickerDelay = (rand() * 2.4).toFixed(2);
        nameRects += `<rect class="bg-sq" x="${rx}" y="${ry}" width="8.2" height="8.2" rx="2" fill="${sqColors[bgLvl]}" style="animation-delay:${flickerDelay}s" />`;
      }
    }
  }

  const styles = `
    @keyframes faceBuild {
      0%, 6% { opacity: 0; transform: scale(0.4); }
      18%, 78% { opacity: 1; transform: scale(1); }
      90%, 100% { opacity: 0.12; transform: scale(0.75); }
    }
    @keyframes nameLight {
      0%, 10% { opacity: 0; }
      24%, 78% { opacity: 1; }
      92%, 100% { opacity: 0; }
    }
    @keyframes bgPulse {
      0%, 100% { opacity: 0.35; }
      50% { opacity: 0.7; }
    }
    .fp { transform-box: fill-box; transform-origin: center; animation: faceBuild 8s ease-in-out infinite; }
    .np { animation: nameLight 8s ease-in-out infinite; }
    .bg-sq { animation: bgPulse 4s ease-in-out infinite; }
  `;

  const body = `
    <rect x="${ox - 6}" y="${oy - 6}" width="${(40 * px + 12).toFixed(1)}" height="${(40 * px + 12).toFixed(1)}" rx="12" fill="${t.cardInner}" stroke="${t.border}" />
    ${faceRects}
    <rect x="${nx}" y="28" width="9" height="9" rx="2" fill="${t.accent}" />
    <text x="${nx + 16}" y="36" class="mono" font-size="11.5" font-weight="700" fill="${t.muted}" letter-spacing="1.2">01 / PROFILE · BUILT OUT OF SQUARES</text>
    ${nameRects}
    <text x="${nx}" y="164" class="sans" font-size="16" font-weight="700" fill="${t.ink}">${esc(config.role)}</text>
    <text x="${nx}" y="188" class="mono" font-size="12" fill="${t.muted}">${esc(config.coreStack)}  ·  ${esc(config.location)}</text>
    <rect x="${nx}" y="200" width="96" height="4" rx="2" fill="${t.accent}" />
    <rect x="${nx + 102}" y="200" width="24" height="4" rx="2" fill="${t.sq2}" />
    <rect x="${nx + 132}" y="200" width="12" height="4" rx="2" fill="${t.sq1}" />
  `;

  return svgWrap(w, h, t, styles, body);
}

// 2. ABOUT CARD: git log --graph drawing down commit by commit
function renderAbout(t) {
  const w = 850;
  const h = 248;
  const commits = config.aboutCommits;
  const startY = 76;
  const rowH = 33;

  const commitEls = commits
    .map((c, idx) => {
      const y = startY + idx * rowH;
      const delay = (0.35 + idx * 0.45).toFixed(2);
      return `
        <g class="cm" style="animation-delay:${delay}s">
          <circle cx="42" cy="${y - 4}" r="5.5" fill="${t.card}" stroke="${t.accent}" stroke-width="2.5" />
          <text x="64" y="${y}" class="mono" font-size="12" fill="${t.dim}">${esc(c.hash)}</text>
          <text x="132" y="${y}" class="mono" font-size="12.5" font-weight="700" fill="${t.accent}">${esc(c.tag)}</text>
          <text x="208" y="${y}" class="sans" font-size="13.5" fill="${t.ink}">${esc(c.text)}</text>
        </g>`;
    })
    .join('');

  const lineLen = (commits.length - 1) * rowH;
  const styles = `
    @keyframes drawBranch {
      0%, 4% { stroke-dashoffset: ${lineLen}; }
      45%, 80% { stroke-dashoffset: 0; }
      92%, 100% { stroke-dashoffset: ${lineLen}; }
    }
    @keyframes commitIn {
      0%, 6% { opacity: 0; transform: translateX(-10px); }
      18%, 78% { opacity: 1; transform: translateX(0); }
      92%, 100% { opacity: 0; transform: translateX(-6px); }
    }
    .branch { stroke-dasharray: ${lineLen}; animation: drawBranch 8.5s cubic-bezier(0.22,1,0.36,1) infinite; }
    .cm { animation: commitIn 8.5s ease-in-out infinite; }
  `;

  const body = `
    <rect x="24" y="22" width="9" height="9" rx="2" fill="${t.accent}" />
    <text x="40" y="30" class="mono" font-size="11.5" font-weight="700" fill="${t.muted}" letter-spacing="1.2">02 / ABOUT · $ git log --graph --oneline</text>
    <line x1="24" y1="46" x2="${w - 24}" y2="46" stroke="${t.border}" />
    <line class="branch" x1="42" y1="${startY - 4}" x2="42" y2="${startY - 4 + lineLen}" stroke="${t.accent}" stroke-width="2.2" stroke-linecap="round" />
    ${commitEls}
  `;

  return svgWrap(w, h, t, styles, body);
}

// 3. STACK CARD: 12 tool blocks flipping in one by one
function renderStack(t) {
  const w = 850;
  const h = 224;
  const cols = 6;
  const cardW = 124;
  const cardH = 66;
  const gapX = 11;
  const gapY = 12;
  const startX = 24;
  const startY = 64;

  const blocks = config.stack
    .slice(0, 12)
    .map((item, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = startX + col * (cardW + gapX);
      const y = startY + row * (cardH + gapY);
      const delay = (0.15 + idx * 0.22).toFixed(2);
      return `
        <g class="tile" style="animation-delay:${delay}s">
          <rect x="${x}" y="${y}" width="${cardW}" height="${cardH}" rx="10" fill="${t.cardInner}" stroke="${t.border}" />
          <rect x="${x + 10}" y="${y + 12}" width="26" height="24" rx="5" fill="${t.accent}" />
          <text x="${x + 23}" y="${y + 28}" text-anchor="middle" class="mono" font-size="10.5" font-weight="700" fill="${t.accentInk}">${esc(item.badge)}</text>
          <rect x="${x + cardW - 18}" y="${y + 12}" width="6" height="6" rx="1.5" fill="${t.sq2}" />
          <rect x="${x + cardW - 18}" y="${y + 22}" width="6" height="6" rx="1.5" fill="${t.sq4}" />
          <text x="${x + 10}" y="${y + 52}" class="sans" font-size="12.5" font-weight="700" fill="${t.ink}">${esc(item.name)}</text>
          <text x="${x + cardW - 10}" y="${y + 52}" text-anchor="end" class="mono" font-size="9" fill="${t.dim}">${esc(item.category)}</text>
        </g>`;
    })
    .join('');

  const styles = `
    @keyframes tileFlip {
      0%, 6% { opacity: 0; transform: scaleX(0.15); }
      18%, 78% { opacity: 1; transform: scaleX(1); }
      90%, 100% { opacity: 0; transform: scaleX(0.15); }
    }
    .tile { transform-box: fill-box; transform-origin: center; animation: tileFlip 8.5s cubic-bezier(0.22,1,0.36,1) infinite; }
  `;

  const body = `
    <rect x="24" y="22" width="9" height="9" rx="2" fill="${t.accent}" />
    <text x="40" y="30" class="mono" font-size="11.5" font-weight="700" fill="${t.muted}" letter-spacing="1.2">03 / TECH STACK · CORE ENGINEERING TOOLS</text>
    <line x1="24" y1="46" x2="${w - 24}" y2="46" stroke="${t.border}" />
    ${blocks}
  `;

  return svgWrap(w, h, t, styles, body);
}

// 4. STATS CARD: Commits, PRs, Issues, Stars, Repos as towers of dropping squares
function renderStats(t, stats) {
  const w = 850;
  const h = 224;
  const metrics = [
    { label: 'COMMITS', value: stats.commits, max: 500 },
    { label: 'PULL REQUESTS', value: stats.prs, max: 60 },
    { label: 'ISSUES', value: stats.issues, max: 50 },
    { label: 'STARS', value: stats.stars, max: 40 },
    { label: 'PUBLIC REPOS', value: stats.repos, max: 40 },
  ];

  const colW = 152;
  const gap = 10;
  const startX = 24;
  const baseBottom = 186;
  const sqSize = 11;
  const sqGap = 3;
  const maxBlocks = 6;
  const sqColors = [t.sq1, t.sq2, t.sq2, t.sq3, t.sq3, t.sq4];

  let towers = '';
  metrics.forEach((m, i) => {
    const x = startX + i * (colW + gap);
    const filled = Math.max(1, Math.min(maxBlocks, Math.round((m.value / m.max) * maxBlocks)));
    let blocks = '';
    for (let b = 0; b < maxBlocks; b += 1) {
      const by = baseBottom - (b + 1) * (sqSize + sqGap);
      for (let c = 0; c < 4; c += 1) {
        const bx = x + 46 + c * (sqSize + sqGap);
        if (b < filled) {
          const delay = (0.2 + i * 0.28 + b * 0.12 + c * 0.03).toFixed(2);
          blocks += `<rect class="drop" x="${bx}" y="${by}" width="${sqSize}" height="${sqSize}" rx="2.5" fill="${sqColors[b]}" style="animation-delay:${delay}s" />`;
        } else {
          blocks += `<rect x="${bx}" y="${by}" width="${sqSize}" height="${sqSize}" rx="2.5" fill="${t.sq0}" />`;
        }
      }
    }

    towers += `
      <rect x="${x}" y="62" width="${colW}" height="142" rx="10" fill="${t.cardInner}" stroke="${t.border}" />
      <text x="${x + colW / 2}" y="86" text-anchor="middle" class="sans" font-size="20" font-weight="800" fill="${t.ink}">${esc(m.value)}</text>
      ${blocks}
      <text x="${x + colW / 2}" y="198" text-anchor="middle" class="mono" font-size="9.5" font-weight="700" fill="${t.muted}" letter-spacing="0.8">${esc(m.label)}</text>
    `;
  });

  const styles = `
    @keyframes dropSq {
      0%, 8% { opacity: 0; transform: translateY(-22px); }
      20%, 78% { opacity: 1; transform: translateY(0); }
      90%, 100% { opacity: 0; transform: translateY(-10px); }
    }
    .drop { animation: dropSq 8s cubic-bezier(0.22,1,0.36,1) infinite; }
  `;

  const badgeText = stats.isLive ? 'LIVE GITHUB API' : 'SAMPLE DATA';
  const body = `
    <rect x="24" y="22" width="9" height="9" rx="2" fill="${t.accent}" />
    <text x="40" y="30" class="mono" font-size="11.5" font-weight="700" fill="${t.muted}" letter-spacing="1.2">04 / GITHUB STATS · BLOCK TOWERS</text>
    <rect x="${w - 134}" y="16" width="110" height="20" rx="10" fill="${t.cardInner}" stroke="${t.border}" />
    <text x="${w - 79}" y="29" text-anchor="middle" class="mono" font-size="9" font-weight="700" fill="${t.accent}">${badgeText}</text>
    <line x1="24" y1="46" x2="${w - 24}" y2="46" stroke="${t.border}" />
    ${towers}
  `;

  return svgWrap(w, h, t, styles, body);
}

// 5. LANGUAGES CARD: 100 squares (20x5), each square = 1% of your code
function renderLanguages(t, stats) {
  const w = 850;
  const h = 212;
  const langs = stats.languages.slice(0, 6);
  const cells = [];
  langs.forEach((l, li) => {
    const color = t.langPalette[li % t.langPalette.length];
    for (let k = 0; k < l.pct && cells.length < 100; k += 1) {
      cells.push(color);
    }
  });
  while (cells.length < 100) cells.push(t.sq1);

  const cols = 25;
  const startX = 24;
  const startY = 64;
  const size = 25;
  const gap = 7.3;

  let grid = '';
  for (let i = 0; i < 100; i += 1) {
    const c = i % cols;
    const r = Math.floor(i / cols);
    const x = (startX + c * (size + gap)).toFixed(1);
    const y = (startY + r * (size + 4)).toFixed(1);
    const delay = (0.1 + i * 0.032).toFixed(2);
    grid += `<rect x="${x}" y="${y}" width="${size}" height="21" rx="4" fill="${t.sq0}" />`;
    grid += `<rect class="lp" x="${x}" y="${y}" width="${size}" height="21" rx="4" fill="${cells[i]}" style="animation-delay:${delay}s" />`;
  }

  let legend = '';
  let lx = 24;
  langs.forEach((l, li) => {
    const color = t.langPalette[li % t.langPalette.length];
    legend += `<rect x="${lx}" y="182" width="10" height="10" rx="2.5" fill="${color}" />`;
    legend += `<text x="${lx + 16}" y="191" class="mono" font-size="11.5" fill="${t.ink}">${esc(l.name)} <tspan fill="${t.muted}">${l.pct}%</tspan></text>`;
    lx += 135;
  });

  const styles = `
    @keyframes fillLang {
      0%, 5% { opacity: 0; transform: scale(0.5); }
      14%, 80% { opacity: 1; transform: scale(1); }
      92%, 100% { opacity: 0; transform: scale(0.5); }
    }
    .lp { transform-box: fill-box; transform-origin: center; animation: fillLang 8.5s ease-in-out infinite; }
  `;

  const body = `
    <rect x="24" y="22" width="9" height="9" rx="2" fill="${t.accent}" />
    <text x="40" y="30" class="mono" font-size="11.5" font-weight="700" fill="${t.muted}" letter-spacing="1.2">05 / LANGUAGES · 100 SQUARES (1 SQUARE = 1%)</text>
    <line x1="24" y1="46" x2="${w - 24}" y2="46" stroke="${t.border}" />
    ${grid}
    ${legend}
  `;

  return svgWrap(w, h, t, styles, body);
}

// 6. STREAK CARD: Full 52-week contribution graph with longest streak lighting up day by day
function renderStreak(t, stats) {
  const w = 850;
  const h = 216;
  const days = stats.days.slice(-364);
  const startX = 26;
  const startY = 74;
  const step = 15.3;
  const size = 11.5;

  let squares = '';
  days.forEach((d, idx) => {
    const week = Math.floor(idx / 7);
    const dow = idx % 7;
    const x = (startX + week * step).toFixed(1);
    const y = (startY + dow * 15.5).toFixed(1);
    const c = d.contributionCount || 0;
    const isStreak = idx >= stats.longestStart && idx <= stats.longestEnd && stats.longestStreak > 0;
    const baseFill = c === 0 ? t.sq0 : c < 2 ? t.sq1 : c < 5 ? t.sq2 : t.sq3;

    squares += `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="2.5" fill="${baseFill}" />`;
    if (isStreak) {
      const order = idx - stats.longestStart;
      const delay = (0.3 + order * 0.14).toFixed(2);
      squares += `<rect class="st" x="${x}" y="${y}" width="${size}" height="${size}" rx="2.5" fill="${t.sq4}" style="animation-delay:${delay}s" />`;
    }
  });

  const styles = `
    @keyframes streakLit {
      0%, 8% { opacity: 0; transform: scale(0.5); }
      18%, 78% { opacity: 1; transform: scale(1.08); }
      92%, 100% { opacity: 0; transform: scale(0.6); }
    }
    .st { transform-box: fill-box; transform-origin: center; animation: streakLit 8.5s ease-in-out infinite; }
  `;

  const body = `
    <rect x="24" y="22" width="9" height="9" rx="2" fill="${t.accent}" />
    <text x="40" y="30" class="mono" font-size="11.5" font-weight="700" fill="${t.muted}" letter-spacing="1.2">06 / CONTRIBUTION STREAK · 52 WEEKS</text>
    <text x="${w - 24}" y="30" text-anchor="end" class="mono" font-size="11.5" fill="${t.ink}">
      TOTAL <tspan fill="${t.accent}" font-weight="700">${stats.totalContributions}</tspan>
      · LONGEST <tspan fill="${t.accent}" font-weight="700">${stats.longestStreak}d</tspan>
      · CURRENT <tspan fill="${t.accent}" font-weight="700">${stats.currentStreak}d</tspan>
    </text>
    <line x1="24" y1="46" x2="${w - 24}" y2="46" stroke="${t.border}" />
    ${squares}
    <text x="26" y="198" class="mono" font-size="10" fill="${t.dim}">Less</text>
    <rect x="58" y="189" width="10" height="10" rx="2" fill="${t.sq0}" />
    <rect x="72" y="189" width="10" height="10" rx="2" fill="${t.sq1}" />
    <rect x="86" y="189" width="10" height="10" rx="2" fill="${t.sq2}" />
    <rect x="100" y="189" width="10" height="10" rx="2" fill="${t.sq3}" />
    <rect x="114" y="189" width="10" height="10" rx="2" fill="${t.sq4}" />
    <text x="130" y="198" class="mono" font-size="10" fill="${t.dim}">Longest Streak</text>
  `;

  return svgWrap(w, h, t, styles, body);
}

// 7. PROJECT CARD (415x138 each, clickable in README 2x2 grid)
function renderProject(t, proj, index) {
  const w = 415;
  const h = 138;
  const rand = seededRand(100 + index * 37);
  let miniGrid = '';
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 4; c += 1) {
      const lit = rand() > 0.35;
      const delay = (0.2 + (r * 4 + c) * 0.14).toFixed(2);
      miniGrid += `<rect class="${lit ? 'mp' : ''}" x="${w - 66 + c * 11}" y="${20 + r * 11}" width="8" height="8" rx="2" fill="${lit ? t.sq4 : t.sq0}" style="animation-delay:${delay}s" />`;
    }
  }

  const styles = `
    @keyframes miniPop {
      0%, 10% { opacity: 0.18; }
      25%, 78% { opacity: 1; }
      92%, 100% { opacity: 0.18; }
    }
    .mp { animation: miniPop 6.5s ease-in-out infinite; }
  `;

  const body = `
    <rect x="20" y="20" width="28" height="20" rx="5" fill="${t.accent}" />
    <text x="34" y="34" text-anchor="middle" class="mono" font-size="11" font-weight="700" fill="${t.accentInk}">${esc(proj.num)}</text>
    <text x="58" y="35" class="sans" font-size="16" font-weight="700" fill="${t.ink}">${esc(proj.name)}</text>
    ${miniGrid}
    <text x="20" y="72" class="sans" font-size="12.5" fill="${t.muted}">${esc(proj.desc)}</text>
    <line x1="20" y1="94" x2="${w - 20}" y2="94" stroke="${t.border}" />
    <text x="20" y="116" class="mono" font-size="10.5" fill="${t.accent}">${esc(proj.tech)}</text>
    <text x="${w - 20}" y="116" text-anchor="end" class="mono" font-size="11" font-weight="700" fill="${t.ink}">OPEN ↗</text>
  `;

  return svgWrap(w, h, t, styles, body);
}

// 8. LINK BUTTON CARD (202x52 each)
function renderLink(t, link, idx) {
  const w = 202;
  const h = 52;
  const delay = (idx * 0.45).toFixed(2);
  const styles = `
    @keyframes dotBlink {
      0%, 100% { opacity: 0.4; }
      50% { opacity: 1; }
    }
    .ld { animation: dotBlink 2.6s ease-in-out infinite; }
  `;
  const body = `
    <rect class="ld" x="16" y="20" width="10" height="10" rx="2.5" fill="${t.accent}" style="animation-delay:${delay}s" />
    <text x="36" y="24" class="sans" font-size="13" font-weight="700" fill="${t.ink}">${esc(link.label)}</text>
    <text x="36" y="39" class="mono" font-size="10" fill="${t.muted}">${esc(link.handle)}</text>
    <text x="${w - 16}" y="31" text-anchor="end" class="mono" font-size="13" font-weight="700" fill="${t.accent}">↗</text>
  `;
  return svgWrap(w, h, t, styles, body);
}

// 9. FOOTER CARD: git push + square progress bar + "Everything up-to-date"
function renderFooter(t) {
  const w = 850;
  const h = 84;
  const totalSquares = 30;
  let bar = '';
  for (let i = 0; i < totalSquares; i += 1) {
    const x = 236 + i * 13;
    const delay = (0.3 + i * 0.1).toFixed(2);
    bar += `<rect x="${x}" y="35" width="9.5" height="14" rx="2.5" fill="${t.sq0}" />`;
    bar += `<rect class="pb" x="${x}" y="35" width="9.5" height="14" rx="2.5" fill="${t.sq4}" style="animation-delay:${delay}s" />`;
  }

  const styles = `
    @keyframes barFill {
      0%, 5% { opacity: 0; }
      12%, 78% { opacity: 1; }
      90%, 100% { opacity: 0; }
    }
    @keyframes doneFade {
      0%, 42% { opacity: 0; }
      52%, 80% { opacity: 1; }
      92%, 100% { opacity: 0; }
    }
    .pb { animation: barFill 8s ease-in-out infinite; }
    .done { animation: doneFade 8s ease-in-out infinite; }
  `;

  const body = `
    <text x="24" y="46" class="mono" font-size="13" font-weight="700" fill="${t.accent}">$</text>
    <text x="40" y="46" class="mono" font-size="13" fill="${t.ink}">git push origin main</text>
    ${bar}
    <text class="done mono" x="${w - 24}" y="46" text-anchor="end" font-size="12.5" font-weight="700" fill="${t.accent}">✓ Everything up-to-date</text>
  `;

  return svgWrap(w, h, t, styles, body);
}

async function main() {
  const live = await fetchLiveGitHubStats(config.username);
  const stats = live || buildSampleCalendar(config.sampleStats.longestStreak);

  for (const [mode, theme] of Object.entries(THEMES)) {
    const outDir = path.join(ROOT, 'cards', mode);
    fs.mkdirSync(outDir, { recursive: true });

    fs.writeFileSync(path.join(outDir, 'header.svg'), renderHeader(theme));
    fs.writeFileSync(path.join(outDir, 'about.svg'), renderAbout(theme));
    fs.writeFileSync(path.join(outDir, 'stack.svg'), renderStack(theme));
    fs.writeFileSync(path.join(outDir, 'stats.svg'), renderStats(theme, stats));
    fs.writeFileSync(path.join(outDir, 'languages.svg'), renderLanguages(theme, stats));
    fs.writeFileSync(path.join(outDir, 'streak.svg'), renderStreak(theme, stats));
    fs.writeFileSync(path.join(outDir, 'footer.svg'), renderFooter(theme));

    config.projects.slice(0, 4).forEach((proj, idx) => {
      fs.writeFileSync(path.join(outDir, `project-${idx + 1}.svg`), renderProject(theme, proj, idx));
    });

    config.links.forEach((link, idx) => {
      fs.writeFileSync(path.join(outDir, `link-${link.id}.svg`), renderLink(theme, link, idx));
    });
  }

  console.log(
    `Generated dark + light SVG profile cards (${stats.isLive ? 'live GitHub stats' : 'sample data'})`
  );
}

main();
