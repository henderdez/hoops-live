import { useEffect, useMemo, useState } from 'react';
import { remote } from '../lib/remote.js';
import { aggregateSeason, per, pct, derive, periodLabel, recordBy, fmtRecord } from '../lib/stats.js';
import BoxScore from './BoxScore.jsx';

const KEY = 'hb_season_include';
const loadOverrides = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };

const f1 = (n) => (n == null ? '-' : n.toFixed(1));
const fp = (n) => (n == null ? '-' : `${n.toFixed(1)}`);

function TotalsTable({ season }) {
  const T = season.team.totals;
  const gp = season.team.gp;
  return (
    <div className="table-scroll">
      <table className="box">
        <thead>
          <tr>
            <th className="pl">Player</th><th>GP</th><th>PTS</th><th>FG</th><th>3P</th><th>FT</th>
            <th>REB</th><th>AST</th><th>STL</th><th>BLK</th><th>TO</th><th>PF</th>
          </tr>
        </thead>
        <tbody>
          {season.players.map((p) => (
            <tr key={p.number}>
              <td className="pl">#{p.number}<span className="muted"> {p.name}</span></td>
              <td>{p.gp}</td><td className="b">{p.pts}</td>
              <td>{p.fgm}-{p.fga}</td><td>{p.tpm}-{p.tpa}</td><td>{p.ftm}-{p.fta}</td>
              <td>{p.oreb + p.dreb}</td><td>{p.ast}</td><td>{p.stl}</td><td>{p.blk}</td><td>{p.to}</td><td>{p.pf}</td>
            </tr>
          ))}
          <tr className="totalrow">
            <td className="pl">Team</td><td>{gp}</td><td>{T.pts}</td>
            <td>{T.fgm}-{T.fga}</td><td>{T.tpm}-{T.tpa}</td><td>{T.ftm}-{T.fta}</td>
            <td>{T.oreb + T.dreb}</td><td>{T.ast}</td><td>{T.stl}</td><td>{T.blk}</td><td>{T.to}</td><td>{T.pf}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function AveragesTable({ season }) {
  const T = season.team.totals;
  const gp = season.team.gp;
  const row = (L, g) => (
    <>
      <td>{g}</td>
      <td className="b">{f1(per(L.pts, g))}</td>
      <td>{f1(per(L.oreb + L.dreb, g))}</td>
      <td>{f1(per(L.ast, g))}</td>
      <td>{f1(per(L.stl, g))}</td>
      <td>{f1(per(L.blk, g))}</td>
      <td>{f1(per(L.to, g))}</td>
      <td>{f1(per(L.pf, g))}</td>
      <td>{fp(pct(L.fgm, L.fga))}</td>
      <td>{fp(pct(L.tpm, L.tpa))}</td>
      <td>{fp(pct(L.ftm, L.fta))}</td>
    </>
  );
  return (
    <div className="table-scroll">
      <table className="box">
        <thead>
          <tr>
            <th className="pl">Player</th><th>GP</th><th>PPG</th><th>RPG</th><th>APG</th><th>SPG</th>
            <th>BPG</th><th>TOPG</th><th>PF</th><th>FG%</th><th>3P%</th><th>FT%</th>
          </tr>
        </thead>
        <tbody>
          {season.players.map((p) => (
            <tr key={p.number}>
              <td className="pl">#{p.number}<span className="muted"> {p.name}</span></td>
              {row(p, p.gp)}
            </tr>
          ))}
          <tr className="totalrow"><td className="pl">Team</td>{row(T, gp)}</tr>
        </tbody>
      </table>
    </div>
  );
}

export default function Stats() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [overrides, setOverrides] = useState(loadOverrides);
  const [tab, setTab] = useState('players');
  const [mode, setMode] = useState('avg');
  const [open, setOpen] = useState(null);
  const [loc, setLoc] = useState('all'); // all | home | away

  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        const games = await remote.listGamesFull();
        const all = await Promise.all(games.map(async (g) => ({ game: g, events: await remote.getEvents(g.id) })));
        if (!dead) setData(all);
      } catch (e) {
        if (!dead) setErr(e.message || 'Could not load games');
      }
    })();
    return () => { dead = true; };
  }, []);

  // Finished games count by default. Tick a game to include or leave out any other one.
  const included = (g) => overrides[g.id] ?? g.status === 'final';
  const setIncluded = (g, v) => {
    const next = { ...overrides, [g.id]: v };
    setOverrides(next);
    localStorage.setItem(KEY, JSON.stringify(next));
  };

  const entries = useMemo(() => (data || []).filter((x) => included(x.game)), [data, overrides]); // eslint-disable-line react-hooks/exhaustive-deps
  const seasonAll = useMemo(() => aggregateSeason(entries), [entries]);
  const season = useMemo(
    () => (loc === 'all' ? seasonAll : aggregateSeason(entries.filter((x) => x.game.location === loc))),
    [entries, seasonAll, loc]
  );
  const homeRec = recordBy(seasonAll.games, 'home');
  const awayRec = recordBy(seasonAll.games, 'away');
  const untagged = seasonAll.games.filter((g) => !g.game.location).length;
  const allGames = useMemo(
    () => (data || []).map((x) => ({ ...x, d: derive(x.game, x.events) })).sort((a, b) => (b.game.created_at || '').localeCompare(a.game.created_at || '')),
    [data]
  );

  if (err) return <div className="page stack center"><h1>Season stats</h1><p className="error">{err}</p><a className="btn" href="#/">Home</a></div>;
  if (!data) return <div className="page center muted">Loading season…</div>;

  const t = season.team;
  const record = `${t.wins}-${t.losses}${t.ties ? `-${t.ties}` : ''}`;

  return (
    <div className="page stack" style={{ maxWidth: 980 }}>
      <div className="row between">
        <a className="small-text muted" href="#/">← Hoops Live</a>
        <h1>Season stats</h1>
        <span />
      </div>

      <div className="scoreboard" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
        <div className="sb-team"><div className="sb-name">Record</div><div className="sb-score">{record}</div></div>
        <div className="sb-team"><div className="sb-name">Games</div><div className="sb-score">{t.gp}</div></div>
        <div className="sb-team"><div className="sb-name">Points / game</div><div className="sb-score">{f1(per(t.pf, t.gp))}</div></div>
        <div className="sb-team"><div className="sb-name">Allowed / game</div><div className="sb-score">{f1(per(t.pa, t.gp))}</div></div>
      </div>

      <div className="tabs">
        {[['all', 'All games'], ['home', 'Home'], ['away', 'Away']].map(([k, label]) => (
          <button key={k} className={loc === k ? 'on' : ''} onClick={() => setLoc(k)}>{label}</button>
        ))}
      </div>
      <p className="small-text muted center">
        Home {fmtRecord(homeRec)}{homeRec.gp ? ` (${f1(per(homeRec.pf, homeRec.gp))} pts/game)` : ''} · Away {fmtRecord(awayRec)}{awayRec.gp ? ` (${f1(per(awayRec.pf, awayRec.gp))} pts/game)` : ''}
        {untagged ? ` · ${untagged} game${untagged > 1 ? 's' : ''} not marked home or away` : ''}
      </p>

      {t.gp === 0 && <p className="muted">No games counted yet. Finished games count automatically. In the Games tab you can tick any other game to include it.</p>}

      <div className="tabs">
        <button className={tab === 'players' ? 'on' : ''} onClick={() => setTab('players')}>Players</button>
        <button className={tab === 'games' ? 'on' : ''} onClick={() => setTab('games')}>Games ({allGames.length})</button>
      </div>

      {tab === 'players' && (
        <>
          <div className="tabs">
            <button className={mode === 'avg' ? 'on' : ''} onClick={() => setMode('avg')}>Per game</button>
            <button className={mode === 'tot' ? 'on' : ''} onClick={() => setMode('tot')}>Season totals</button>
          </div>
          {t.gp > 0 && (mode === 'avg' ? <AveragesTable season={season} /> : <TotalsTable season={season} />)}
          <p className="small-text muted">GP counts games a player started, subbed into, or recorded a stat in. Players are matched by jersey number.</p>
        </>
      )}

      {tab === 'games' && (
        <ul className="list">
          {allGames.map(({ game, d }) => {
            const final = game.status === 'final';
            const res = !final ? 'In progress' : d.score.us > d.score.opp ? 'W' : d.score.us < d.score.opp ? 'L' : 'T';
            return (
              <li key={game.id} className="stack">
                <div className="row between">
                  <label className="check">
                    <input type="checkbox" checked={included(game)} onChange={(e) => setIncluded(game, e.target.checked)} />
                    <span>
                      <strong>{game.our_name} {game.location === 'away' ? 'at' : 'vs'} {game.opp_name}</strong>
                      <div className="muted small-text">{new Date(game.created_at).toLocaleDateString()}{game.location ? ` · ${game.location === 'home' ? 'Home' : 'Away'}` : ''} · {res} {d.score.us}-{d.score.opp}{!final ? ` · ${periodLabel(game.period)}` : ''}</div>
                    </span>
                  </label>
                  <div className="row">
                    <a className="btn small" href={`#/g/${game.code}`}>Play by play</a>
                    <button className="btn small" onClick={() => setOpen(open === game.id ? null : game.id)}>{open === game.id ? 'Hide box' : 'Box score'}</button>
                  </div>
                </div>
                {open === game.id && (
                  <>
                    <BoxScore game={game} d={d} team="us" />
                    <BoxScore game={game} d={d} team="opp" />
                  </>
                )}
              </li>
            );
          })}
          {!allGames.length && <li className="muted">No games yet.</li>}
        </ul>
      )}
    </div>
  );
}
