/* ===== SHARED MATCH CONNECTION =====
   Devices in one room pass small messages to each other through Supabase Realtime (no database tables are used).
   With no Supabase settings, rooms still work between tabs of the same browser, for testing. */
(() => {
  // Supabase's copy button adds a label such as NEXT_PUBLIC_SUPABASE_URL= so take it (and any quotes) off
  const bare = v => String(v || '').trim().replace(/^[A-Z][A-Z0-9_]*\s*=\s*/, '').replace(/^["'`]+|["'`;,]+$/g, '').trim();
  const raw = window.RUBIX_CONFIG || {}, cfg = { supabaseUrl: bare(raw.supabaseUrl), supabaseKey: bare(raw.supabaseKey) }, ready = /^https:\/\/.+/.test(cfg.supabaseUrl || '') && !!cfg.supabaseKey;
  const unsafe = /^sb_secret_/.test(cfg.supabaseKey || '') || (() => { try { return JSON.parse(atob(cfg.supabaseKey.split('.')[1])).role === 'service_role'; } catch (e) { return false; } })();
  const LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/dist/umd/supabase.js';
  const load = (src, ok) => ok() ? Promise.resolve() : new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load the connection library. Check the internet connection.')); document.head.append(s); });
  const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const rand = n => Array.from(crypto.getRandomValues(new Uint32Array(n)), v => ABC[v % ABC.length]).join('');
  let uid; try { uid = sessionStorage.getItem('rrUid'); if (!uid) sessionStorage.setItem('rrUid', uid = rand(10)); } catch (e) { uid = rand(10); }
  let link = null, client = null;
  const NET = window.NET = {
    uid, mode: ready ? 'online' : 'test', unsafe, load, code: '', on: {}, host: null, rtt: 0,
    newCode: () => rand(5), clean: c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5),
    async open(code, on) {
      await this.close(); if (unsafe) throw new Error('config.js holds a secret key. Remove it and use the publishable key.');
      this.code = code; this.on = on; this.host = null; this.rtt = 0; const sp = (location.search.match(/sport=(padel|pickle)/) || [])[1], topic = 'rubix-rally-' + (sp ? sp + '-' : '') + code, get = m => { if (m && m.f && m.f !== uid && (!m.to || m.to === uid)) { if (m.k === 'ping') return NET.send('pong', m.d, m.f); if (m.k === 'pong') { const r = performance.now() - m.d; if (r >= 0 && r < 5000) NET.rtt = NET.rtt ? Math.min(NET.rtt * 1.08, r) : r; return; } NET.on.msg && NET.on.msg(m); } };
      if (!ready) { const c = new BroadcastChannel(topic); c.onmessage = e => get(e.data); link = { send: m => c.postMessage(m), close: () => c.close() }; }
      else {
        await load(LIB, () => window.supabase);
        client = client || window.supabase.createClient(cfg.supabaseUrl.trim().replace(/\/(rest\/v1\/?)?$/, ''), cfg.supabaseKey.trim(), { auth: { persistSession: false }, realtime: { params: { eventsPerSecond: 40 } } });
        const ch = client.channel(topic, { config: { broadcast: { self: false, ack: false } } });
        ch.on('broadcast', { event: 'm' }, e => get(e.payload));
        await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('Supabase did not answer. Check the project URL and that the project is not paused.')), 12000);
          ch.subscribe((s, err) => { if (s === 'SUBSCRIBED') { clearTimeout(t); res(); NET.on.state && NET.on.state('ok'); } else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') { clearTimeout(t); rej(new Error('Supabase refused the connection. Check the key, and that public access is on in Realtime settings.')); NET.on.state && NET.on.state('lost'); } }); });
        link = { send: m => ch.send({ type: 'broadcast', event: 'm', payload: m }), close: () => client.removeChannel(ch) };
      }
    },
    send(k, d, to = this.host || undefined, n) { if (link) try { link.send({ f: uid, to, k, d, n }); } catch (e) {} },
    cast(k, d, n) { if (link) try { link.send({ f: uid, k, d, n }); } catch (e) {} },
    async close() { if (link) { this.cast('bye'); const l = link; link = null; await new Promise(r => setTimeout(r, 30)); try { await l.close(); } catch (e) {} } this.host = null; }
  };
  setInterval(() => { if (link && NET.host) NET.send('ping', performance.now()); }, 2000);
  addEventListener('pagehide', () => { if (link) NET.cast('bye'); });
})();
