  // Helper: Is there a race in the next 4 days?
  function isRaceSoon() {
    const now = Date.now();
    const soon = now + 4*24*3600*1000;
    return getRaces().some(r => r.start > now && r.start < soon);
  }
/* DRS Dashboard Script - Plain JS */
(function(){
  'use strict';

  const OPENF1 = 'https://api.openf1.org/v1';
  const DEFAULT_SEASON = new Date().getUTCFullYear();
  const state = {
    season: DEFAULT_SEASON,
    cache: new Map(),
    settings: {
      interval: 30,          // seconds between auto refreshes
      cache: true,           // enable in-memory cache for GETs
      compact: false,        // compact table styling
      theme: localStorage.getItem('drs_theme') || 'dark'
    },
    timers: { auto: null, clock: null },
    drivers: [],
    openf1: { sessionKey: null, sessionsCache: [], livePositions: [] }
  };

  // (Session order constant removed - not required in OpenF1-only version)

  // Utility Helpers --------------------------------------------------
  const qs = sel => document.querySelector(sel);
  const qsa = sel => [...document.querySelectorAll(sel)];
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt!==undefined) e.textContent = txt; return e; };
  // Removed unused formatting / helper utilities from earlier version

  async function fetchJSON(url, { useCache = false, cacheKey } = {}) {
    const key = cacheKey || url;
    if (useCache && state.settings.cache && state.cache.has(key)) return state.cache.get(key);
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error(res.status + ' ' + res.statusText);
    const json = await res.json();
    if (useCache && state.settings.cache) state.cache.set(key, json);
    return json;
  }

  function toast(msg, { timeout = 3500 } = {}) {
    const t = qs('#toast');
    t.textContent = msg;
    t.classList.remove('hidden');
    requestAnimationFrame(()=> t.classList.add('show'));
    setTimeout(()=> { t.classList.remove('show'); setTimeout(()=> t.classList.add('hidden'), 300); }, timeout);
  }

  function setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('drs_theme', theme);
    state.settings.theme = theme;
  }

  function toggleTheme() { setTheme(state.settings.theme === 'dark' ? 'light' : 'dark'); }

  // Layout / Tabs ----------------------------------------------------
  function initTabs() {
    qsa('.tab').forEach(btn => btn.addEventListener('click', () => {
      qsa('.tab').forEach(b=> { b.classList.remove('active'); b.setAttribute('aria-selected','false'); });
      btn.classList.add('active'); btn.setAttribute('aria-selected','true');
      const tab = btn.dataset.tab;
      qsa('.panel').forEach(p => p.classList.remove('active'));
      qs(`#panel-${tab}`).classList.add('active');
    }));
  }

  async function ensureSessions() {
    if (state.openf1.sessionsCache.length) return;
    const url = `${OPENF1}/sessions?year=${state.season}`;
    const sessions = await fetchJSON(url, { useCache:true });
    state.openf1.sessionsCache = sessions.map(s => ({
      key: s.session_key,
      name: s.session_name,
      type: s.session_type,
      circuit: s.circuit_short_name || s.circuit_name,
      country: s.country,
      start: Date.parse(s.date_start || s.date || 0),
      end: Date.parse(s.date_end || 0)
    })).filter(s=>s.key && s.start).sort((a,b)=> a.start - b.start);
  }

  function getRaces() { return state.openf1.sessionsCache.filter(s=> s.type==='Race'); }
  function getUpcomingRace() { const now=Date.now(); const r=getRaces(); return r.find(x=>x.start>now)||r[r.length-1]; }
  function getLastRace() { const now=Date.now(); const r=getRaces(); return [...r].reverse().find(x=>x.start<now)||r[r.length-1]; }

  async function loadOverview() {
    try {
      await ensureSessions();
      renderNextRaceCard();
      renderSeasonList();
      await ensureOpenF1SessionKey();
      await refreshLiveTiming();
      await loadLastClassification();
  // Precompute season data for Season tab (await so first render is consistent)
  await computeSeasonStandings();
  renderSeasonStandings();
  renderSeasonRaceSummary();
    } catch(e){ console.error(e); toast('Overview failed'); }
  }

  function renderNextRaceCard() {
    const wrap = qs('#nextRaceContent'); wrap.innerHTML='';
    const next = getUpcomingRace();
    if (!next) { wrap.textContent='No race'; return; }
    const diff = next.start - Date.now();
    let rel;
    if (diff>0) { const d=Math.floor(diff/86400000), h=Math.floor((diff%86400000)/3600000); rel=`Starts in ${d}d ${h}h`; }
    else if (Date.now()<next.end) rel='Live'; else rel='Finished';
    const label = next.country ? `${next.circuit} (${next.country})` : next.circuit;
    wrap.appendChild(el('div','', label));
    wrap.appendChild(el('div','small muted', new Date(next.start).toUTCString().slice(0,22)));
    wrap.appendChild(el('div','small', rel));
  // Session list removed for compact view
  }

  function renderSeasonList() {
    const wrap = qs('#seasonProgressContent'); if (!wrap) return; wrap.innerHTML='';
    const races = getRaces();
  const now = Date.now();
  const completed = races.filter(r => r.end && r.end < now).length;
  const total = races.length;
  const pct = total ? Math.round((completed/total)*100) : 0;
  const bar = el('div','progress-bar');
  const span = el('span'); span.style.width = pct+'%'; bar.appendChild(span);
  wrap.appendChild(bar);
  wrap.appendChild(el('div','small muted', `${completed}/${total} races (${pct}%) completed`));
  // Optionally: next race info inline
  const next = races.find(r => r.start > now);
  if (next) wrap.appendChild(el('div','small', `Next: ${next.circuit} (${next.country||''}) ${new Date(next.start).toUTCString().slice(5,16)}`));
  }

  function renderRaceSessions(baseRace) {
    const wrap = qs('#raceSessions'); if(!wrap||!baseRace) return; wrap.innerHTML='';
    const related = state.openf1.sessionsCache.filter(s=>s.circuit===baseRace.circuit).sort((a,b)=>a.start-b.start);
    const ul = el('ul','small'); ul.style.listStyle='none'; ul.style.padding=0; ul.style.margin=0; ul.style.display='grid'; ul.style.gap='6px';
    related.forEach(s=>{
      const li=el('li'); const status=Date.now()<s.start?'upcoming':(Date.now()>s.end?'done':'live');
      li.textContent = `${s.name}: ${new Date(s.start).toUTCString().slice(0,22)} (${status})`;
      if(status==='live') li.style.color='var(--brand-accent)';
      ul.appendChild(li);
    });
    wrap.appendChild(ul);
  }

  async function loadLastClassification() {
    const last = getLastRace(); if (!last) return;
    try {
      const data = await fetchJSON(`${OPENF1}/position?session_key=${last.key}`, { useCache:false });
      renderClassification(data, '#constructorStandingsWrap');
      renderSessionTimeline(last);
    } catch(e){ console.error(e); }
  }

  function renderClassification(data, selector) {
    const wrap = qs(selector); if (!wrap) return; wrap.innerHTML='';
    const table = el('table','table');
    table.innerHTML='<thead><tr><th>P</th><th>#</th><th>Driver</th><th>Gap</th></tr></thead>';
    const tbody = el('tbody');
    const latest={}; data.forEach(r=>{ latest[r.driver_number]=r; });
    Object.values(latest)
      .filter(r=>r.position)
      .sort((a,b)=>a.position-b.position)
      .slice(0,3)
      .forEach(r=>{
        const tr=el('tr');
        tr.innerHTML=`<td>${r.position}</td><td>${r.driver_number}</td><td>${driverName(r.driver_number, r.broadcast_name||'')}</td><td>${r.gap_to_leader||''}</td>`;
        tbody.appendChild(tr);
      });
    if(!tbody.children.length) tbody.innerHTML='<tr><td colspan="4">No data</td></tr>';
    table.appendChild(tbody); wrap.appendChild(table);
  }

  function renderSessionTimeline(race) {
    const wrap = qs('#recentResultContent'); if(!wrap) return; wrap.innerHTML='';
  // Minimized: just show current session status or nothing
  // Optionally: remove this card entirely for less clutter
  }

  // Season Tab Logic -----------------------------------------------
  const POINTS_TABLE = [25,18,15,12,10,8,6,4,2,1];
  async function computeSeasonStandings() {
    await ensureSessions();
    const finishedRaces = getRaces().filter(r=> r.end && r.end < Date.now());
    state.seasonPoints = {};
    state.raceWinners = {};
    if (!finishedRaces.length) return;
    const results = await Promise.all(finishedRaces.map(r => fetchJSON(`${OPENF1}/position?session_key=${r.key}`, { useCache:true }).catch(()=>[])));
    results.forEach((data, idx) => {
      const race = finishedRaces[idx];
      const latest = {}; data.forEach(p => latest[p.driver_number] = p);
      Object.values(latest).forEach(p => {
        if (!p.position) return;
        if (p.position <= 10) {
          const points = POINTS_TABLE[p.position-1] || 0;
          const key = p.driver_number;
          const entry = state.seasonPoints[key] || { driver_number: p.driver_number, points:0, wins:0, name: p.broadcast_name || String(p.driver_number) };
            entry.points += points;
            if (p.position === 1) entry.wins += 1;
            state.seasonPoints[key] = entry;
        }
        if (p.position === 1 && !state.raceWinners[race.key]) {
          state.raceWinners[race.key] = p; // store winner entry
        }
      });
    });
  }

  function driverName(driver_number, fallback) {
    const d = state.drivers.find(x => String(x.number) === String(driver_number));
    if (d) return `${d.given} ${d.family}`.trim();
    return fallback || driver_number;
  }

  function renderSeasonStandings() {
    const wrap = qs('#seasonStandings'); if(!wrap) return;
    const legendWrap = qs('#seasonDriverLegend');
    if (!state.seasonPoints || !Object.keys(state.seasonPoints).length) {
      wrap.textContent = 'No completed races yet.';
      if (legendWrap) legendWrap.textContent = '';
      return;
    }
    const rows = Object.values(state.seasonPoints).sort((a,b)=> b.points - a.points || b.wins - a.wins);
    const table = el('table','table');
    table.innerHTML = '<thead><tr><th>P</th><th>#</th><th>Driver</th><th>Pts</th><th>Wins</th></tr></thead>';
    const tbody = el('tbody');
    rows.forEach((r,i)=>{
      const tr = el('tr');
      tr.innerHTML = `<td>${i+1}</td><td>${r.driver_number||''}</td><td>${driverName(r.driver_number, r.name)}</td><td>${r.points}</td><td>${r.wins}</td>`;
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    wrap.innerHTML=''; wrap.appendChild(table);

    // Driver legend: number = name, sorted by number
    if (legendWrap) {
      const drivers = state.drivers.slice().sort((a,b)=>parseInt(a.number)-parseInt(b.number));
      legendWrap.innerHTML = drivers.map(d => `<span style="display:inline-block;min-width:3em;">#${d.number} = ${d.given} ${d.family}</span>`).join(' &nbsp; ');
    }
  }

  function renderSeasonRaceSummary() {
    const nextWrap = qs('#seasonNextRace'); const winnersWrap = qs('#seasonRaceWinners');
    if (nextWrap) {
      nextWrap.innerHTML='';
      const next = getUpcomingRace();
      if (next) {
        const diff = next.start - Date.now();
        let rel = diff>0 ? `Starts in ${Math.floor(diff/86400000)}d ${Math.floor((diff%86400000)/3600000)}h` : (Date.now()<next.end ? 'Live now' : 'Finished');
        const label = next.country ? `${next.circuit} (${next.country})` : next.circuit;
        nextWrap.appendChild(el('div','', label));
        nextWrap.appendChild(el('div','small muted', new Date(next.start).toUTCString().slice(0,22)));
        nextWrap.appendChild(el('div','small', rel));
      } else nextWrap.textContent='Season complete.';
    }
    if (winnersWrap) {
      winnersWrap.innerHTML='';
      if (!state.raceWinners || !Object.keys(state.raceWinners).length) {
        winnersWrap.textContent = 'No races completed yet.'; return;
      }
      // Sort winners by race start descending
      const finished = getRaces().filter(r=> state.raceWinners[r.key]).sort((a,b)=> b.start - a.start).slice(0,12);
      finished.forEach(r => {
        const w = state.raceWinners[r.key];
        const div = el('div','');
        div.textContent = `${new Date(r.start).toUTCString().slice(5,16)} – ${r.circuit}: ${driverName(w.driver_number, w.broadcast_name)}`;
        winnersWrap.appendChild(div);
      });
    }
  }

  // (Removed old Ergast session renderer)

  // Live Timing Snapshot (re-use recent result for now) ---------------
  async function refreshLiveTiming() {
    try {
      showLiveLoading();
      await ensureSessions();
      await ensureOpenF1SessionKey();
      if (!state.openf1.sessionKey) { toast('No session key'); return; }
      const data = await fetchJSON(`${OPENF1}/position?session_key=${state.openf1.sessionKey}`, { useCache:false });
      state.openf1.livePositions = data;
      renderLiveTiming(data);
      // Also update overview live classification
      renderClassification(data, '#driverStandingsWrap');
      const label = qs('#nextRefreshLabel');
      if (label) label.textContent = `Updated ${new Date().toLocaleTimeString()} • next in ${state.settings.interval}s`;
    } catch(e){ console.error(e); toast('Live refresh failed'); }
    scheduleAuto();
  }

  function renderLiveTiming(data) {
    const wrap = qs('#liveTiming');
    const actions = qs('.actions-row');
    if (!wrap) return;
    // Hide live timing and controls if no race in next 4 days
    if (!isRaceSoon()) {
      wrap.innerHTML = '<div class="small muted">No race in the next 4 days. Live timing will return for the next event.</div>';
      if (actions) actions.style.display = 'none';
      return;
    } else {
      if (actions) actions.style.display = '';
    }
    wrap.innerHTML = '';
    const table = el('table','table');
    table.innerHTML = '<thead><tr><th>P</th><th>#</th><th>Driver</th><th>Gap</th><th>Tyre</th><th>Last</th><th>Best</th><th>S1</th><th>S2</th><th>S3</th></tr></thead>';
    const tbody = el('tbody');
    if (!Array.isArray(data) || !data.length) {
      const tr = el('tr'); tr.innerHTML = '<td colspan="10">No live data (session inactive)</td>'; tbody.appendChild(tr);
    } else {
      // reduce to latest per driver number
      const latest={}; data.forEach(d=> latest[d.driver_number]=d);
      Object.values(latest).filter(r=>r.position).sort((a,b)=>a.position-b.position).forEach(r=>{
        const tr = el('tr');
        tr.innerHTML = `<td>${r.position}</td><td>${r.driver_number||''}</td><td>${driverName(r.driver_number, r.broadcast_name||'')}</td><td>${r.gap_to_leader||''}</td><td>${r.tyre_compound||''}</td><td>${r.last_lap_time||''}</td><td>${r.best_lap_time||''}</td><td>${r.sector1_time||''}</td><td>${r.sector2_time||''}</td><td>${r.sector3_time||''}</td>`;
        tbody.appendChild(tr);
      });
    }
    table.appendChild(tbody); wrap.appendChild(table);
  }

  function showLiveLoading() {
    const wrap = qs('#liveTiming');
    const actions = qs('.actions-row');
    if (!isRaceSoon()) {
      if (wrap) wrap.innerHTML = '<div class="small muted">No race in the next 4 days. Live timing will return for the next event.</div>';
      if (actions) actions.style.display = 'none';
      return;
    }
    if (wrap) wrap.innerHTML = '<div class="small muted">Loading live data...</div>';
    if (actions) actions.style.display = '';
  }

  async function ensureOpenF1SessionKey() {
    await ensureSessions();
    const now = Date.now();
    const races = getRaces();
    const live = races.find(r => now >= r.start && now <= (r.end || r.start + 3*3600000));
    const past = [...races].reverse().find(r => r.start < now);
    state.openf1.sessionKey = (live || past || races[0] || {}).key || null;
  }

  // (Weather feature removed in OpenF1-only version)

  function scheduleAuto() {
    clearTimeout(state.timers.auto);
    const toggle = qs('#autoRefreshToggle');
    if (!toggle || !toggle.checked) return;
    state.timers.auto = setTimeout(refreshLiveTiming, state.settings.interval * 1000);
  }

  // Drivers Directory ------------------------------------------------
  async function loadDrivers() {
    try {
      const drivers = await fetchJSON(`${OPENF1}/drivers?year=${state.season}`, { useCache:true });
      state.drivers = drivers.map(d => ({
        code: d.driver_number || (d.last_name||'').slice(0,3).toUpperCase(),
        given: d.first_name || (d.full_name||'').split(' ')[0] || '',
        family: d.last_name || (d.full_name||'').split(' ').slice(-1)[0] || '',
        number: d.driver_number || '',
        dob: d.dob || '',
        nationality: d.nationality || '',
        url: d.url || d.headshot_url || '#'
      }));
      populateNationalityFilter();
      renderDrivers();
    } catch(e) { console.error(e); toast('Failed to load drivers'); }
  }

  function populateNationalityFilter() {
  const select = qs('#nationalityFilter');
  select.innerHTML = '<option value="">All Nationalities</option>';
  const nats = [...new Set(state.drivers.map(d=>d.nationality))].sort();
  nats.forEach(n => { const o = el('option'); o.value = n; o.textContent = n; select.appendChild(o); });
  }

  function renderDrivers() {
    const q = qs('#driverSearch').value.trim().toLowerCase();
    const nat = qs('#nationalityFilter').value;
    const list = state.drivers.filter(d => (!q || [d.given,d.family,d.code,d.number].some(v=>v.toLowerCase().includes(q))) && (!nat || d.nationality===nat));
    const grid = qs('#driversList'); grid.innerHTML='';
    const tpl = qs('#tmpl-driver-card');
    list.forEach(d => {
      const card = tpl.content.firstElementChild.cloneNode(true);
      card.dataset.code = d.code;
      card.querySelector('.name').textContent = `${d.given} ${d.family}`;
      card.querySelector('.meta').textContent = `${d.code || ''} • #${d.number || '?'} • ${d.nationality}`;
      card.querySelector('.stats').innerHTML = `<span>DOB ${d.dob}</span>`;
      card.addEventListener('click', () => window.open(d.url,'_blank','noopener'));
      grid.appendChild(card);
    });
  }

  // Settings ---------------------------------------------------------
  function initSettings() {
    qs('#settingInterval').value = state.settings.interval;
    qs('#settingCache').checked = state.settings.cache;
    qs('#settingCompact').checked = state.settings.compact;
    document.documentElement.dataset.theme = state.settings.theme;
    qs('#settingsForm').addEventListener('submit', e => {
      e.preventDefault();
      state.settings.interval = Math.max(5, parseInt(qs('#settingInterval').value, 10));
      state.settings.cache = qs('#settingCache').checked;
      state.settings.compact = qs('#settingCompact').checked;
      document.body.classList.toggle('compact', state.settings.compact);
      refreshLiveTiming();
      toast('Settings saved');
      qs('#settingsStatus').textContent = 'Saved';
      setTimeout(()=> qs('#settingsStatus').textContent='', 2000);
    });
    qs('#themeToggle').addEventListener('click', toggleTheme);
  }

  // Clock ------------------------------------------------------------
  function startClock() {
    function tick(){ qs('#utcClock').textContent = new Date().toUTCString().split(' ').slice(4,5).join(''); }
    tick();
    state.timers.clock = setInterval(tick, 1000);
  }

  // Event Listeners --------------------------------------------------
  function initEvents() {
    qs('#refreshLive').addEventListener('click', refreshLiveTiming);
    qs('#autoRefreshToggle').addEventListener('change', scheduleAuto);
    qs('#driverSearch').addEventListener('input', renderDrivers);
    qs('#nationalityFilter').addEventListener('change', renderDrivers);
  }

  // Boot -------------------------------------------------------------
  async function boot() {
    qs('#seasonYear').textContent = state.season;
    qs('#yearCopy').textContent = new Date().getFullYear();
    qs('#aboutSeason').textContent = state.season;
    qs('#localOffset').textContent = `UTC${(new Date().getTimezoneOffset()/ -60).toString().padStart(2,'0')}`;
    initTabs();
    initSettings();
    initEvents();
    startClock();
  await Promise.all([ loadOverview(), loadDrivers(), refreshLiveTiming() ]);
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
