"use strict";

/* Apito — painel de jogos e classificações.
   Lê direto do Supabase (PostgREST) no navegador, com a chave anon/publishable
   definida em config.js. Sem frameworks. */

const CONFIG = window.APITO_CONFIG || {};
const SUPABASE_URL = String(CONFIG.SUPABASE_URL || "").replace(/\/+$/, "");
const ANON_KEY = String(CONFIG.SUPABASE_ANON_KEY || "").trim();
const PLACEHOLDER = "COLE_SUA_CHAVE_ANON_AQUI";
const TIME_ZONE = "Europe/Lisbon";
const AUTO_REFRESH_MS = 5 * 60 * 1000;

/* Competições gratuitas da football-data.org, pela ordem das abas.
   Só aparecem abas de competições com dados (jogos ou classificação),
   por isso Mundial/Euro surgem sozinhos quando houver época. */
function leagueZone({ top = 1, mid = 0, drop = 0 }) {
  return (position, total) => {
    if (position <= top) return "zone-top";
    if (mid && position <= mid) return "zone-mid";
    if (drop && position > total - drop) return "zone-drop";
    return "";
  };
}

const COMPETITIONS = [
  {
    code: "PPL",
    name: "Primeira Liga",
    legend: "Linha verde: 1.º lugar. Linha vermelha: lugares de despromoção.",
    zone: leagueZone({ top: 1, drop: 2 }),
  },
  {
    code: "CL",
    name: "Champions League",
    legend:
      "Linha verde: apuramento direto para os oitavos (1.º–8.º). Linha amarela: play-off (9.º–24.º).",
    zone: leagueZone({ top: 8, mid: 24 }),
  },
  {
    code: "PL",
    name: "Premier League",
    legend: "Linha verde: lugares europeus. Linha vermelha: lugares de despromoção.",
    zone: leagueZone({ top: 5, drop: 3 }),
  },
  {
    code: "PD",
    name: "La Liga",
    legend: "Linha verde: lugares europeus. Linha vermelha: lugares de despromoção.",
    zone: leagueZone({ top: 4, mid: 6, drop: 3 }),
  },
  {
    code: "BL1",
    name: "Bundesliga",
    legend: "Linha verde: lugares europeus. Linha vermelha: lugares de despromoção.",
    zone: leagueZone({ top: 4, mid: 6, drop: 2 }),
  },
  {
    code: "SA",
    name: "Serie A",
    legend: "Linha verde: lugares europeus. Linha vermelha: lugares de despromoção.",
    zone: leagueZone({ top: 4, mid: 6, drop: 3 }),
  },
  {
    code: "FL1",
    name: "Ligue 1",
    legend: "Linha verde: lugares europeus. Linha vermelha: lugares de despromoção.",
    zone: leagueZone({ top: 3, mid: 6, drop: 2 }),
  },
  {
    code: "DED",
    name: "Eredivisie",
    legend: "Linha verde: lugares europeus. Linha vermelha: lugares de despromoção.",
    zone: leagueZone({ top: 2, mid: 5, drop: 2 }),
  },
  {
    code: "ELC",
    name: "Championship",
    legend:
      "Linha verde: subida direta (1.º–2.º). Linha amarela: play-off de subida (3.º–6.º). Linha vermelha: despromoção.",
    zone: leagueZone({ top: 2, mid: 6, drop: 3 }),
  },
  {
    code: "BSA",
    name: "Brasileirão Série A",
    legend:
      "Linha verde: lugares de Libertadores. Linha amarela: lugares de Sul-Americana. Linha vermelha: despromoção.",
    zone: leagueZone({ top: 6, mid: 12, drop: 4 }),
  },
  {
    code: "WC",
    name: "Mundial",
    legend: "",
    zone: () => "",
  },
  {
    code: "EC",
    name: "Euro",
    legend: "",
    zone: () => "",
  },
];

const COMP_BY_CODE = Object.fromEntries(COMPETITIONS.map((c) => [c.code, c]));

const state = {
  competition: "PPL",
  matches: [],
  standings: [],
  loaded: false,
  dayOffset: 0,
};

const els = {
  status: document.getElementById("status"),
  content: document.getElementById("content"),
  hero: document.getElementById("hero"),
  upcoming: document.getElementById("upcoming"),
  results: document.getElementById("results"),
  standingsBody: document.getElementById("standingsBody"),
  standingsUpdated: document.getElementById("standingsUpdated"),
  standingsLegend: document.getElementById("standingsLegend"),
  lastLoaded: document.getElementById("lastLoaded"),
  refreshBtn: document.getElementById("refreshBtn"),
  tabsNav: document.getElementById("tabs"),
  standingsTitle: document.getElementById("standingsTitle"),
  dayTitle: document.getElementById("dayTitle"),
  dayLabel: document.getElementById("dayLabel"),
  dayMatches: document.getElementById("dayMatches"),
  dayPrev: document.getElementById("dayPrev"),
  dayToday: document.getElementById("dayToday"),
  dayNext: document.getElementById("dayNext"),
};

/* ---------------- utilidades ---------------- */

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function initials(name) {
  const words = String(name || "?")
    .replace(/^(FC|SC|SL|CD|GD|CF|AC|SK|FK|AS|SS|RC|Real|Club)\s+/i, "")
    .split(/\s+/)
    .filter(Boolean);
  return (words.slice(0, 2).map((w) => w[0]).join("") || "?").toUpperCase();
}

function crestHtml(name, crestUrl) {
  const img = crestUrl
    ? `<img src="${escapeHtml(crestUrl)}" alt="" loading="lazy" onerror="this.remove()" />`
    : "";
  return `<span class="crest" aria-hidden="true">${escapeHtml(initials(name))}${img}</span>`;
}

const dateFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: TIME_ZONE,
  weekday: "short",
  day: "numeric",
  month: "short",
});
const timeFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const fullFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: TIME_ZONE,
  weekday: "long",
  day: "numeric",
  month: "long",
});
const updatedFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: TIME_ZONE,
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function isTimeTbd(match) {
  if (match.status !== "SCHEDULED") return false;
  const d = new Date(match.utc_date);
  return d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0;
}

function whenLabel(match) {
  const d = new Date(match.utc_date);
  if (Number.isNaN(d.getTime())) return "";
  if (isTimeTbd(match)) return `${dateFmt.format(d)} · hora por definir`;
  return `${dateFmt.format(d)} · ${timeFmt.format(d)}`;
}

function roundLabel(match) {
  return match.matchday ? `Jornada ${match.matchday}` : "";
}

/* ---------------- dados ---------------- */

async function fetchTable(table, query) {
  const rows = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const url = `${SUPABASE_URL}/rest/v1/${table}?${query}&limit=${pageSize}&offset=${offset}`;
    const res = await fetch(url, {
      headers: {
        apikey: ANON_KEY,
        Authorization: `Bearer ${ANON_KEY}`,
        Accept: "application/json",
      },
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Supabase ${table} respondeu ${res.status}. ${body.slice(0, 160)}`);
    }
    const page = await res.json();
    if (!Array.isArray(page)) throw new Error(`Resposta inesperada da tabela ${table}.`);
    rows.push(...page);
    if (page.length < pageSize) break;
  }
  return rows;
}

async function loadData() {
  if (!SUPABASE_URL || !ANON_KEY || ANON_KEY === PLACEHOLDER) {
    throw new Error(
      "Chave do Supabase ainda não configurada. Abra o ficheiro config.js e cole a chave anon/publishable (Supabase → Settings → API Keys)."
    );
  }
  const [matches, standings] = await Promise.all([
    fetchTable("matches", "select=*&order=utc_date.asc"),
    fetchTable("standings", "select=*&order=competition_code.asc,position.asc"),
  ]);
  state.matches = matches;
  state.standings = standings;
  state.loaded = true;
}

/* ---------------- renderização ---------------- */

function matchesFor(code) {
  return state.matches.filter((m) => m.competition_code === code);
}

function standingsFor(code) {
  return state.standings
    .filter((s) => s.competition_code === code)
    .sort((a, b) => (a.position ?? 999) - (b.position ?? 999));
}

function availableCompetitions() {
  const withData = new Set([
    ...state.matches.map((m) => m.competition_code),
    ...state.standings.map((s) => s.competition_code),
  ]);
  return COMPETITIONS.filter((c) => withData.has(c.code));
}

function renderTabs() {
  const available = availableCompetitions();
  if (available.length && !available.some((c) => c.code === state.competition)) {
    state.competition = available[0].code;
  }
  els.tabsNav.innerHTML = available
    .map((c) => {
      const active = c.code === state.competition;
      return `<button id="tab-${c.code}" class="tab${active ? " is-active" : ""}" role="tab" aria-selected="${active}" data-competition="${c.code}" type="button">${escapeHtml(c.name)}</button>`;
    })
    .join("");
  els.tabsNav.hidden = available.length === 0;
}

function formFor(teamId, finished) {
  const mine = finished.filter(
    (m) => m.home_team_id === teamId || m.away_team_id === teamId
  );
  return mine.slice(-5).map((m) => {
    const isHome = m.home_team_id === teamId;
    const gf = isHome ? m.home_score : m.away_score;
    const ga = isHome ? m.away_score : m.home_score;
    if (gf == null || ga == null) return null;
    return gf > ga ? "V" : gf < ga ? "D" : "E";
  }).filter(Boolean);
}

function matchRow(match, { showScore, showCompetition = false }) {
  const tag = showCompetition
    ? `<div><span class="match-tag">${escapeHtml(COMP_BY_CODE[match.competition_code]?.name || match.competition_name || match.competition_code)}</span></div>`
    : "";
  const center = showScore
    ? `<div class="match-score">${match.home_score ?? "–"} – ${match.away_score ?? "–"}</div>
       <div class="match-when">${escapeHtml(whenLabel(match))}</div>${tag}`
    : `<div class="match-when">${escapeHtml(whenLabel(match))}</div>
       <div class="match-round">${escapeHtml(roundLabel(match))}</div>${tag}`;
  return `
    <article class="match">
      <div class="match-team home">
        ${crestHtml(match.home_team_name, match.home_team_crest)}
        <span title="${escapeHtml(match.home_team_name)}">${escapeHtml(match.home_team_name)}</span>
      </div>
      <div class="match-center">${center}</div>
      <div class="match-team away">
        ${crestHtml(match.away_team_name, match.away_team_crest)}
        <span title="${escapeHtml(match.away_team_name)}">${escapeHtml(match.away_team_name)}</span>
      </div>
    </article>`;
}

function renderHero(next, code) {
  if (!next) {
    els.hero.innerHTML = `
      <p class="hero-kicker">Próximo jogo</p>
      <p class="empty">Sem jogos agendados na ${escapeHtml(COMP_BY_CODE[code].name)} de momento.</p>`;
    return;
  }
  const d = new Date(next.utc_date);
  const when = isTimeTbd(next)
    ? `${fullFmt.format(d)} · hora por definir`
    : `${fullFmt.format(d)} · <strong>${timeFmt.format(d)}</strong>`;
  els.hero.innerHTML = `
    <p class="hero-kicker">Próximo jogo · ${escapeHtml(COMP_BY_CODE[code].name)}${next.matchday ? ` · Jornada ${next.matchday}` : ""}</p>
    <div class="hero-teams">
      <div class="hero-team">
        ${crestHtml(next.home_team_name, next.home_team_crest)}
        <div class="hero-team-name">${escapeHtml(next.home_team_name)}</div>
      </div>
      <div class="hero-vs">VS</div>
      <div class="hero-team">
        ${crestHtml(next.away_team_name, next.away_team_crest)}
        <div class="hero-team-name">${escapeHtml(next.away_team_name)}</div>
      </div>
    </div>
    <p class="hero-meta">${when}</p>`;
}

function renderStandings(code, finished) {
  const rows = standingsFor(code);
  const comp = COMP_BY_CODE[code];
  if (!rows.length) {
    els.standingsBody.innerHTML = `<tr><td colspan="11" class="empty">Classificação ainda não disponível.</td></tr>`;
    els.standingsUpdated.textContent = "";
    els.standingsLegend.textContent = "";
    return;
  }
  els.standingsBody.innerHTML = rows
    .map((s) => {
      const form = formFor(s.team_id, finished)
        .map((r) => `<i class="f-${r.toLowerCase()}" title="${r === "V" ? "Vitória" : r === "E" ? "Empate" : "Derrota"}">${r}</i>`)
        .join("");
      const dg = s.goal_difference == null ? "–" : s.goal_difference > 0 ? `+${s.goal_difference}` : String(s.goal_difference);
      return `
      <tr class="${comp.zone(s.position, rows.length)}">
        <td class="pos">${s.position ?? "–"}</td>
        <td class="team-cell">
          <div class="team-cell-inner">
            ${crestHtml(s.team_name, s.team_crest)}
            <span title="${escapeHtml(s.team_name)}">${escapeHtml(s.team_name)}</span>
          </div>
        </td>
        <td class="points">${s.points ?? "–"}</td>
        <td>${s.played ?? "–"}</td>
        <td>${s.won ?? "–"}</td>
        <td>${s.draw ?? "–"}</td>
        <td>${s.lost ?? "–"}</td>
        <td class="goals">${s.goals_for ?? "–"}</td>
        <td class="goals">${s.goals_against ?? "–"}</td>
        <td>${dg}</td>
        <td class="form-cell"><span class="form">${form || "–"}</span></td>
      </tr>`;
    })
    .join("");

  const latest = rows
    .map((s) => s.updated_at)
    .filter(Boolean)
    .sort()
    .at(-1);
  els.standingsUpdated.textContent = latest
    ? `Atualizada ${updatedFmt.format(new Date(latest))}`
    : "";
  els.standingsLegend.textContent = comp.legend;
}

const dayKeyFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function lisbonDayKey(date) {
  return dayKeyFmt.format(date); // YYYY-MM-DD em Lisboa
}

function renderDay() {
  const target = new Date(Date.now() + state.dayOffset * 24 * 60 * 60 * 1000);
  const key = lisbonDayKey(target);
  const titles = { "-1": "Jogos de ontem", "0": "Jogos de hoje", "1": "Jogos de amanhã" };
  els.dayTitle.textContent = titles[String(state.dayOffset)] || "Jogos do dia";
  els.dayLabel.textContent = fullFmt.format(target);

  const compOrder = new Map(COMPETITIONS.map((c, i) => [c.code, i]));
  const dayMatches = state.matches
    .filter((m) => lisbonDayKey(new Date(m.utc_date)) === key)
    .sort(
      (a, b) =>
        new Date(a.utc_date) - new Date(b.utc_date) ||
        (compOrder.get(a.competition_code) ?? 99) - (compOrder.get(b.competition_code) ?? 99)
    );

  els.dayMatches.innerHTML = dayMatches.length
    ? dayMatches
        .map((m) =>
          matchRow(m, { showScore: m.status === "FINISHED", showCompetition: true })
        )
        .join("")
    : `<p class="empty">Sem jogos neste dia nas competições acompanhadas.</p>`;
}

function render() {
  renderTabs();
  const code = state.competition;
  if (!COMP_BY_CODE[code]) return;
  els.standingsTitle.textContent = `Classificação · ${COMP_BY_CODE[code].name}`;
  const all = matchesFor(code);
  const now = Date.now();
  const finished = all
    .filter((m) => m.status === "FINISHED")
    .sort((a, b) => new Date(a.utc_date) - new Date(b.utc_date));
  const upcoming = all
    .filter((m) => m.status !== "FINISHED" && new Date(m.utc_date).getTime() >= now - 3 * 60 * 60 * 1000)
    .sort((a, b) => new Date(a.utc_date) - new Date(b.utc_date));

  renderHero(upcoming[0] || null, code);

  const restUpcoming = upcoming.slice(1, 13);
  els.upcoming.innerHTML = restUpcoming.length
    ? restUpcoming.map((m) => matchRow(m, { showScore: false })).join("")
    : `<p class="empty">Sem mais jogos agendados.</p>`;

  const recent = finished.slice(-12).reverse();
  els.results.innerHTML = recent.length
    ? recent.map((m) => matchRow(m, { showScore: true })).join("")
    : `<p class="empty">Ainda sem resultados registados.</p>`;

  renderStandings(code, finished);
  renderDay();
}

function showStatus(message, { error = false, loading = false } = {}) {
  els.status.hidden = false;
  els.status.classList.toggle("is-error", error);
  els.status.innerHTML = `${loading ? '<div class="spinner" aria-hidden="true"></div>' : ""}<p>${escapeHtml(message)}</p>`;
  els.content.hidden = true;
}

function showContent() {
  els.status.hidden = true;
  els.content.hidden = false;
}

async function refresh({ first = false } = {}) {
  els.refreshBtn.disabled = true;
  if (first) showStatus("A carregar jogos e classificação…", { loading: true });
  try {
    await loadData();
    if (!state.matches.length && !state.standings.length) {
      showStatus("Ainda não há dados nas tabelas matches e standings. Verifique se a sincronização já correu.");
      return;
    }
    render();
    showContent();
    els.lastLoaded.textContent = `Dados carregados às ${timeFmt.format(new Date())} (Lisboa).`;
  } catch (err) {
    console.error(err);
    if (!state.loaded) {
      showStatus(`Não foi possível carregar os dados. ${err.message || err}`, { error: true });
    } else {
      els.lastLoaded.textContent = "Falha ao atualizar; a mostrar os últimos dados carregados.";
    }
  } finally {
    els.refreshBtn.disabled = false;
  }
}

/* ---------------- eventos ---------------- */

els.tabsNav.addEventListener("click", (event) => {
  const tab = event.target.closest?.(".tab");
  if (!tab || !COMP_BY_CODE[tab.dataset.competition]) return;
  state.competition = tab.dataset.competition;
  if (state.loaded) render();
});

els.refreshBtn.addEventListener("click", () => refresh());

els.dayPrev.addEventListener("click", () => {
  state.dayOffset -= 1;
  if (state.loaded) renderDay();
});
els.dayNext.addEventListener("click", () => {
  state.dayOffset += 1;
  if (state.loaded) renderDay();
});
els.dayToday.addEventListener("click", () => {
  state.dayOffset = 0;
  if (state.loaded) renderDay();
});

refresh({ first: true });
setInterval(() => refresh(), AUTO_REFRESH_MS);
