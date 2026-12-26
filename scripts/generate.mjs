import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const config = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'profile.config.json'), 'utf8').replace(/^\uFEFF/, '')
);

const THEMES = {
  dark: {
    card: '#10120E',
    surface: '#161A13',
    border: '#242A20',
    ink: '#F4F6F0',
    muted: '#949C8E',
    accent: '#BAEE0E',
    accentSoft: 'rgba(186, 238, 14, 0.14)',
    accentInk: '#0F110D',
    rings: ['#181D15', '#1E251A', '#29351B', '#3E5218'],
    langs: ['#BAEE0E', '#7BE01C', '#38BDF8', '#A78BFA', '#FB923C'],
  },
  light: {
    card: '#F6F7F3',
    surface: '#FFFFFF',
    border: '#E0E3DA',
    ink: '#0F110D',
    muted: '#565C52',
    accent: '#BAEE0E',
    accentSoft: 'rgba(186, 238, 14, 0.28)',
    accentInk: '#0F110D',
    rings: ['#EFF1EA', '#EAECE4', '#E3E8D8', '#D8EB9C'],
    langs: ['#5E8000', '#79C418', '#0284C7', '#7C3AED', '#EA580C'],
  },
};

function esc(s) {
  return String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

async function fetchLiveStats(username) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) return null;
  const query = `
    query($login: String!) {
      user(login: $login) {
        repositories(first: 100, ownerAffiliations: OWNER, isFork: false) {
          totalCount
          nodes {
            stargazerCount
            languages(first: 5, orderBy: { field: SIZE, direction: DESC }) {
              edges { size node { name } }
            }
          }
        }
        contributionsCollection {
          totalCommitContributions
          restrictedContributionsCount
          contributionCalendar {
            weeks { contributionDays { contributionCount } }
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
        'User-Agent': 'editorial-profile-cards',
      },
      body: JSON.stringify({ query, variables: { login: username } }),
    });
    if (!res.ok) return null;
    const user = (await res.json())?.data?.user;
    if (!user) return null;

    const repos = user.repositories.nodes || [];
    const stars = repos.reduce((s, r) => s + (r.stargazerCount || 0), 0);
    const langMap = new Map();
    for (const r of repos) {
      for (const e of r.languages?.edges || []) {
        if (e.node?.name) langMap.set(e.node.name, (langMap.get(e.node.name) || 0) + (e.size || 0));
      }
    }
    const totalBytes = [...langMap.values()].reduce((a, b) => a + b, 0) || 1;
    const topLangs = [...langMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, size]) => ({ name, pct: Math.max(1, Math.round((size / totalBytes) * 100)) }));
    const sum = topLangs.reduce((a, l) => a + l.pct, 0);
    if (topLangs.length && sum !== 100) topLangs[0].pct = Math.max(1, topLangs[0].pct + (100 - sum));

    const days = (user.contributionsCollection?.contributionCalendar?.weeks || []).flatMap(
      (w) => w.contributionDays || []
    );
    let longest = 0;
    let cur = 0;
    for (const d of days) {
      if (d.contributionCount > 0) {
        cur += 1;
        if (cur > longest) longest = cur;
      } else {
        cur = 0;
      }
    }

    return {
      isLive: true,
      commits:
        (user.contributionsCollection?.totalCommitContributions || 0) +
        (user.contributionsCollection?.restrictedContributionsCount || 0),
      repos: user.repositories?.totalCount || 0,
      stars,
      longestStreak: longest,
      languages: topLangs.length ? topLangs : config.sampleStats.languages,
    };
  } catch {
    return null;
  }
}

function wrap(w, h, t, styles, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none">
  <style>
    .sans { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; }
    .mono { font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace; }
    ${styles}
  </style>
  <rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="18" fill="${t.card}" stroke="${t.border}" />
  ${body}
</svg>`;
}

// 1. Minimal Editorial Hero (mirrors portfolio hero: lime highlight + concentric circles)
function renderHero(t) {
  const w = 850;
  const h = 216;
  const pills = config.pills
    .map((p, i) => {
      const px = 32 + i * 168;
      return `
        <rect x="${px}" y="164" width="158" height="28" rx="14" fill="${t.surface}" stroke="${t.border}" />
        <text x="${px + 79}" y="182" text-anchor="middle" class="mono" font-size="10.5" font-weight="600" fill="${t.ink}">${esc(p)}</text>`;
    })
    .join('');

  const styles = `
    @keyframes ringPulse {
      0%, 100% { transform: scale(1); opacity: 0.92; }
      50% { transform: scale(1.035); opacity: 1; }
    }
    @keyframes dotPulse {
      0%, 100% { opacity: 0.45; }
      50% { opacity: 1; }
    }
    .r1 { transform-box: fill-box; transform-origin: center; animation: ringPulse 5.5s ease-in-out infinite; }
    .r2 { transform-box: fill-box; transform-origin: center; animation: ringPulse 5.5s ease-in-out 0.4s infinite; }
    .r3 { transform-box: fill-box; transform-origin: center; animation: ringPulse 5.5s ease-in-out 0.8s infinite; }
    .dot { animation: dotPulse 2.4s ease-in-out infinite; }
  `;

  const body = `
    <!-- Right Editorial Concentric Rings + Monogram -->
    <circle class="r3" cx="720" cy="108" r="88" fill="${t.rings[0]}" />
    <circle class="r2" cx="720" cy="108" r="68" fill="${t.rings[1]}" />
    <circle class="r1" cx="720" cy="108" r="50" fill="${t.rings[3]}" />
    <circle cx="720" cy="108" r="34" fill="#10120E" stroke="${t.accent}" stroke-width="2" />
    <text x="720" y="116" text-anchor="middle" class="sans" font-size="22" font-weight="800" fill="${t.accent}" letter-spacing="1">${esc(config.monogram)}</text>

    <!-- Left Editorial Copy -->
    <rect class="dot" x="32" y="28" width="8" height="8" rx="2" fill="${t.accent}" />
    <text x="48" y="36" class="mono" font-size="10.5" font-weight="700" fill="${t.muted}" letter-spacing="1.1">${esc(config.eyebrow)}</text>

    <text x="32" y="76" class="sans" font-size="30" font-weight="800" fill="${t.ink}" letter-spacing="-0.6">Building fast,</text>
    <rect x="30" y="86" width="132" height="36" rx="8" fill="${t.accent}" />
    <text x="96" y="113" text-anchor="middle" class="sans" font-size="29" font-weight="800" fill="${t.accentInk}" letter-spacing="-0.6">reliable</text>
    <text x="174" y="113" class="sans" font-size="30" font-weight="800" fill="${t.ink}" letter-spacing="-0.6">web software.</text>

    <text x="32" y="146" class="sans" font-size="13.5" fill="${t.muted}">${esc(config.handle)}  ·  ${esc(config.role)}</text>
    ${pills}
  `;

  return wrap(w, h, t, styles, body);
}

// 2. Compact Editorial Metrics Strip + Slim Language Bar (1 sleek card)
function renderMetrics(t, stats) {
  const w = 850;
  const h = 138;
  const cols = [
    { label: 'COMMITS (1Y)', val: stats.commits },
    { label: 'PUBLIC REPOS', val: stats.repos },
    { label: 'STARS EARNED', val: stats.stars },
    { label: 'LONGEST STREAK', val: `${stats.longestStreak}d` },
  ];

  const colW = (w - 64) / 4;
  const metricCells = cols
    .map((c, i) => {
      const x = 32 + i * colW;
      const divider =
        i < cols.length - 1
          ? `<line x1="${x + colW - 12}" y1="22" x2="${x + colW - 12}" y2="66" stroke="${t.border}" />`
          : '';
      return `
        <text x="${x}" y="34" class="mono" font-size="10" font-weight="700" fill="${t.muted}" letter-spacing="1">${esc(c.label)}</text>
        <text x="${x}" y="62" class="sans" font-size="24" font-weight="800" fill="${t.ink}">${esc(c.val)}</text>
        ${divider}`;
    })
    .join('');

  const barW = w - 64;
  let bx = 32;
  let segments = '';
  let legend = '';
  let lx = 32;
  const langs = stats.languages.slice(0, 5);

  langs.forEach((l, i) => {
    const segW = Math.max(8, (l.pct / 100) * barW - 3);
    const color = t.langs[i % t.langs.length];
    segments += `<rect x="${bx.toFixed(1)}" y="84" width="${segW.toFixed(1)}" height="8" rx="4" fill="${color}" />`;
    bx += segW + 3;

    legend += `<circle cx="${lx + 4}" cy="112" r="4" fill="${color}" />`;
    legend += `<text x="${lx + 14}" y="116" class="mono" font-size="11" fill="${t.ink}">${esc(l.name)} <tspan fill="${t.muted}">${l.pct}%</tspan></text>`;
    lx += 156;
  });

  const body = `
    ${metricCells}
    ${segments}
    ${legend}
  `;

  return wrap(w, h, t, '', body);
}

// 3. Minimal Editorial Project Card (2 side-by-side)
function renderProject(t, proj) {
  const w = 418;
  const h = 132;
  const body = `
    <rect x="22" y="20" width="26" height="20" rx="5" fill="${t.accent}" />
    <text x="35" y="34" text-anchor="middle" class="mono" font-size="10.5" font-weight="700" fill="${t.accentInk}">${esc(proj.num)}</text>
    <text x="58" y="35" class="sans" font-size="16" font-weight="700" fill="${t.ink}">${esc(proj.name)}</text>
    <text x="${w - 22}" y="34" text-anchor="end" class="mono" font-size="10.5" font-weight="700" fill="${t.muted}">${esc(proj.cta)}</text>
    <text x="22" y="68" class="sans" font-size="12.5" fill="${t.muted}">${esc(proj.desc)}</text>
    <line x1="22" y1="88" x2="${w - 22}" y2="88" stroke="${t.border}" />
    <text x="22" y="111" class="mono" font-size="10.5" fill="${t.ink}">${esc(proj.tech)}</text>
  `;
  return wrap(w, h, t, '', body);
}

async function main() {
  const live = await fetchLiveStats(config.username);
  const stats = live || { isLive: false, ...config.sampleStats };

  // Clean old cards directory so unused SVGs are removed
  const cardsRoot = path.join(ROOT, 'cards');
  if (fs.existsSync(cardsRoot)) fs.rmSync(cardsRoot, { recursive: true, force: true });

  for (const [mode, theme] of Object.entries(THEMES)) {
    const outDir = path.join(cardsRoot, mode);
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, 'hero.svg'), renderHero(theme));
    fs.writeFileSync(path.join(outDir, 'metrics.svg'), renderMetrics(theme, stats));
    config.projects.slice(0, 2).forEach((proj, idx) => {
      fs.writeFileSync(path.join(outDir, `project-${idx + 1}.svg`), renderProject(theme, proj));
    });
  }

  console.log(`Generated minimal editorial profile cards (${stats.isLive ? 'live' : 'sample'})`);
}

main();
