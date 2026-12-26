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
    ink: '#F0F6FC',
    muted: '#8B949E',
    dim: '#6E7681',
    line: '#262C36',
    accent: '#8CE619',
    accentText: '#86C825',
    accentInk: '#0D1117',
    langs: ['#8CE619', '#97C678', '#E05D44', '#4B74B9', '#A78BFA'],
  },
  light: {
    ink: '#0F110D',
    muted: '#57606A',
    dim: '#6E7781',
    line: '#D8DEE4',
    accent: '#92E819',
    accentText: '#4D7C0F',
    accentInk: '#0F110D',
    langs: ['#5E8000', '#7AB33C', '#D94F36', '#2563EB', '#7C3AED'],
  },
};

const SHORT_LANG = {
  JavaScript: 'JS',
  TypeScript: 'TS',
  Python: 'Py',
  Batchfile: 'Bat',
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
      .slice(0, 4)
      .map(([name, size]) => ({ name, pct: Math.max(1, Math.round((size / totalBytes) * 100)) }));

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

function wrapTransparent(w, h, styles, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none">
  <style>
    .sans { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; }
    .mono { font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace; }
    ${styles}
  </style>
  ${body}
</svg>`;
}

// 1. Transparent Editorial Top Canvas (Hero + Hairline Focus / Repos Split)
function renderTop(t, stats) {
  const w = 860;
  const h = 322;
  const langs = (stats.languages || config.sampleStats.languages).slice(0, 4);
  const totalPct = langs.reduce((a, l) => a + l.pct, 0) || 100;

  const barX = 454;
  const barW = 398;
  let bx = barX;
  const barSegments = langs
    .map((l, i) => {
      const segW = Math.max(8, (l.pct / totalPct) * barW - 2);
      const rx = i === 0 || i === langs.length - 1 ? 3 : 1;
      const rect = `<rect x="${bx.toFixed(1)}" y="276" width="${segW.toFixed(1)}" height="6.5" rx="${rx}" fill="${t.langs[i % t.langs.length]}" />`;
      bx += segW + 2;
      return rect;
    })
    .join('');

  const langText = langs
    .map((l) => `${SHORT_LANG[l.name] || l.name} ${l.pct}%`)
    .join('  ·  ');

  const styles = `
    @keyframes dotPulse {
      0%, 100% { opacity: 0.5; }
      50% { opacity: 1; }
    }
    .dot { animation: dotPulse 2.6s ease-in-out infinite; }
  `;

  const body = `
    <!-- Eyebrow -->
    <rect class="dot" x="2" y="11" width="7" height="7" rx="1.5" fill="${t.accent}" />
    <text x="17" y="18.5" class="mono" font-size="11" font-weight="600" fill="${t.accentText}" letter-spacing="0.9">${esc(config.eyebrow)}</text>

    <!-- Display Headline -->
    <text x="0" y="74" class="sans" font-size="44" font-weight="800" fill="${t.ink}" letter-spacing="-1.2">Building fast,</text>
    <rect x="284" y="34" width="174" height="49" rx="2" fill="${t.accent}" />
    <text x="371" y="73" text-anchor="middle" class="sans" font-size="43" font-weight="800" fill="${t.accentInk}" letter-spacing="-1.2">reliable</text>
    <text x="0" y="122" class="sans" font-size="44" font-weight="800" fill="${t.ink}" letter-spacing="-1.2">web software.</text>

    <!-- Subtitle & Inline Mono Stack -->
    <text x="0" y="158" class="sans" font-size="14.5" fill="${t.muted}">${esc(config.handle)}  ·  ${esc(config.role)}</text>
    <text x="0" y="191" class="mono" font-size="12" fill="${t.accentText}" letter-spacing="0.2">${esc(config.stackLine)}</text>

    <!-- Hairline Split: Focus | Repos & Languages -->
    <line x1="0" y1="216" x2="${w}" y2="216" stroke="${t.line}" stroke-width="1" />
    <line x1="430" y1="216" x2="430" y2="${h}" stroke="${t.line}" stroke-width="1" />

    <!-- Left: Focus -->
    <text x="0" y="242" class="mono" font-size="10.5" font-weight="600" fill="${t.dim}" letter-spacing="0.9">FOCUS</text>
    <text x="0" y="268" class="sans" font-size="16" font-weight="700" fill="${t.ink}">${esc(config.focusTitle)}</text>

    <!-- Right: Repos & Languages -->
    <text x="454" y="242" class="mono" font-size="10.5" font-weight="600" fill="${t.dim}" letter-spacing="0.9">REPOS &amp; LANGUAGES</text>
    <text x="454" y="266" class="sans" font-size="16" font-weight="700" fill="${t.ink}">${esc(stats.repos)} Public Repos</text>
    ${barSegments}
    <text x="454" y="302" class="mono" font-size="11" fill="${t.muted}">${esc(langText)}</text>

    <!-- Bottom Hairline -->
    <line x1="0" y1="${h - 0.5}" x2="${w}" y2="${h - 0.5}" stroke="${t.line}" stroke-width="1" />
  `;

  return wrapTransparent(w, h, styles, body);
}

// 2. Transparent Hairline Project Cell (430 x 128 each, flush side-by-side)
function renderProject(t, proj, isLeft) {
  const w = 430;
  const h = 128;
  const px = isLeft ? 0 : 24;
  const rightX = isLeft ? w - 24 : w;

  const desc = (proj.descLines || [])
    .map((line, i) => `<text x="${px}" y="${58 + i * 19}" class="sans" font-size="12.5" fill="${t.muted}">${esc(line)}</text>`)
    .join('');

  const divider = isLeft
    ? `<line x1="${w - 0.5}" y1="0" x2="${w - 0.5}" y2="${h}" stroke="${t.line}" stroke-width="1" />`
    : '';

  const body = `
    <text x="${px}" y="30" class="mono" font-size="12" font-weight="700" fill="${t.accentText}">${esc(proj.num)}</text>
    <text x="${px + 26}" y="30" class="sans" font-size="16" font-weight="700" fill="${t.ink}">${esc(proj.name)}</text>
    <text x="${rightX}" y="29" text-anchor="end" class="mono" font-size="10.5" font-weight="600" fill="${t.dim}" letter-spacing="0.6">${esc(proj.cta)}</text>
    ${desc}
    <text x="${px}" y="106" class="mono" font-size="11" fill="${t.dim}">${esc(proj.tech)}</text>
    ${divider}
    <line x1="0" y1="${h - 0.5}" x2="${w}" y2="${h - 0.5}" stroke="${t.line}" stroke-width="1" />
  `;

  return wrapTransparent(w, h, '', body);
}

async function main() {
  const live = await fetchLiveStats(config.username);
  const stats = live || { isLive: false, ...config.sampleStats };

  const cardsRoot = path.join(ROOT, 'cards');
  if (fs.existsSync(cardsRoot)) fs.rmSync(cardsRoot, { recursive: true, force: true });

  for (const [mode, theme] of Object.entries(THEMES)) {
    const outDir = path.join(cardsRoot, mode);
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, 'top.svg'), renderTop(theme, stats));
    config.projects.slice(0, 2).forEach((proj, idx) => {
      fs.writeFileSync(
        path.join(outDir, `project-${idx + 1}.svg`),
        renderProject(theme, proj, idx === 0)
      );
    });
  }

  console.log(`Generated transparent hairline profile SVGs (${stats.isLive ? 'live' : 'sample'})`);
}

main();
