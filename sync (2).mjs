const clean = (v) => (v || '').trim().replace(/^["']|["']$/g, '').trim();
const TOKEN = clean(process.env.FOOTBALL_DATA_TOKEN);
const SB_URL = clean(process.env.SUPABASE_URL).replace(/\/+$/, '');
const SB_KEY = clean(process.env.SUPABASE_SECRET_KEY);
// EC (Euro) fora da lista por agora: entre torneios a API não devolve
// classificação e o workflow ficava vermelho. Voltar a adicionar 'EC'
// quando o próximo Euro estiver perto.
const COMPETICOES = ['PPL', 'CL', 'PL', 'PD', 'BL1', 'SA', 'FL1', 'DED', 'ELC', 'BSA', 'WC'];

if (!TOKEN || !SB_URL || !SB_KEY) {
  console.error('Faltam segredos: FOOTBALL_DATA_TOKEN, SUPABASE_URL ou SUPABASE_SECRET_KEY.');
  process.exit(1);
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const dia = (offset) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};

async function api(caminho) {
  const res = await fetch('https://api.football-data.org/v4' + caminho, {
    headers: { 'X-Auth-Token': TOKEN }
  });
  if (!res.ok) throw new Error(`football-data.org ${caminho} -> ${res.status} ${await res.text()}`);
  return res.json();
}

async function guardar(tabela, linhas, conflito) {
  if (!linhas.length) return;
  const res = await fetch(`${SB_URL}/rest/v1/${tabela}?on_conflict=${conflito}`, {
    method: 'POST',
    headers: {
      apikey: SB_KEY,
      Authorization: `Bearer ${SB_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=minimal'
    },
    body: JSON.stringify(linhas)
  });
  if (!res.ok) throw new Error(`Supabase ${tabela} -> ${res.status} ${await res.text()}`);
}

let falhou = false;

for (const codigo of COMPETICOES) {
  try {
    const jogos = await api(`/competitions/${codigo}/matches?dateFrom=${dia(-2)}&dateTo=${dia(90)}`);
    const linhas = jogos.matches.map((m) => ({
      external_id: m.id,
      competition_code: m.competition.code,
      competition_name: m.competition.name,
      matchday: m.matchday,
      utc_date: m.utcDate,
      status: m.status,
      home_team_id: m.homeTeam.id,
      home_team_name: m.homeTeam.name,
      home_team_crest: m.homeTeam.crest,
      away_team_id: m.awayTeam.id,
      away_team_name: m.awayTeam.name,
      away_team_crest: m.awayTeam.crest,
      home_score: m.score?.fullTime?.home ?? null,
      away_score: m.score?.fullTime?.away ?? null
    }));
    await guardar('matches', linhas, 'external_id');
    console.log(`${codigo}: ${linhas.length} jogos guardados`);
  } catch (e) {
    // 403/404: competição fora de época ou sem dados no plano (ex.: Euro).
    // Não é falha do sync — apenas ainda não há nada para guardar.
    if (/-> (403|404)\b/.test(e.message)) {
      console.warn(`Aviso: sem jogos de ${codigo} de momento (${e.message.split('->')[1]?.trim().split(' ')[0]}). A ignorar.`);
    } else {
      falhou = true;
      console.error(`Erro nos jogos de ${codigo}:`, e.message);
    }
  }
  await esperar(7000);

  try {
    const dados = await api(`/competitions/${codigo}/standings`);
    const tabelas = dados.standings.filter((s) => s.type === 'TOTAL');
    const linhas = tabelas.flatMap((s) =>
      s.table.map((r) => ({
        competition_code: codigo,
        team_id: r.team.id,
        position: r.position,
        team_name: r.team.name,
        team_crest: r.team.crest,
        played: r.playedGames,
        won: r.won,
        draw: r.draw,
        lost: r.lost,
        goals_for: r.goalsFor,
        goals_against: r.goalsAgainst,
        goal_difference: r.goalDifference,
        points: r.points,
        updated_at: new Date().toISOString()
      }))
    );
    await guardar('standings', linhas, 'competition_code,team_id');
    console.log(`${codigo}: ${linhas.length} equipas na classificação`);
  } catch (e) {
    // 403/404: competição fora de época ou sem classificação no plano
    // (ex.: Euro entre torneios). Não é falha do sync.
    if (/-> (403|404)\b/.test(e.message)) {
      console.warn(`Aviso: sem classificação de ${codigo} de momento (${e.message.split('->')[1]?.trim().split(' ')[0]}). A ignorar.`);
    } else {
      falhou = true;
      console.error(`Erro na classificação de ${codigo}:`, e.message);
    }
  }
  await esperar(7000);
}

if (falhou) process.exit(1);
