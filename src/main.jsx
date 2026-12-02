import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createClient } from '@supabase/supabase-js';
import { Trophy, Zap, LogIn, LogOut, Shield, Vote, UserRound, CheckCircle2, LockKeyhole, Plus, X, Menu, Sparkles, Crown } from 'lucide-react';
import './style.css';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

const DEFAULT_NOMINATIONS = [
  'Player King','Мем Года','Новость Года','Игра Года','Лучший Defuse Division player',
  'Лучший Dota 2 player','Next Gen','Завоз Года','Лучшая Озвучка Года',
  'Лучший Кружочек Сережки','Позор Года','Лучший Лагерь Момент',
  'Лучший Проект Года','Трек Года','Лучший Момент Года','Лучший озвучкер года','Лучшее открытие года','Лучший Sigame Player года','Лучший move года'
];

function App() {
  const [opened, setOpened] = useState(null);
  const [authNotice, setAuthNotice] = useState('');
  const [adminNotice, setAdminNotice] = useState('');
  const [uploading, setUploading] = useState(false);
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [nominations, setNominations] = useState([]);
  const [nominees, setNominees] = useState({});
  const [myVotes, setMyVotes] = useState({});
  const [results, setResults] = useState({});
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authMode, setAuthMode] = useState('login');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [adminOpen, setAdminOpen] = useState(false);
  const [newNomination, setNewNomination] = useState('');
  const [newNominee, setNewNominee] = useState({});
  const [mobileMenu, setMobileMenu] = useState(false);

  const configured = Boolean(supabase);
  const isAdmin = Boolean(session && profile?.id === session.user.id && profile?.is_admin);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session || !supabase) { setProfile(null); setMyVotes({}); setAdminOpen(false); return; }
    loadProfile();
    loadVotes();
  }, [session]);

  useEffect(() => { if (!configured) return; loadPublicData(); const timer = setInterval(loadPublicData, 10000); return () => clearInterval(timer); }, [configured]);
  useEffect(() => { if (!opened) return; const close = e => { if(e.key === 'Escape') setOpened(null); }; window.addEventListener('keydown', close); return () => window.removeEventListener('keydown', close); }, [opened]);

  async function loadPublicData() {
    const { data: noms, error } = await supabase.from('nominations').select('*').order('sort_order');
    if (error) { setNotice(error.message); return; }
    setNominations(noms || []);
    const { data: people } = await supabase.from('nominees').select('*').eq('active', true).order('name');
    const grouped = {};
    (people || []).forEach(p => { (grouped[p.nomination_id] ||= []).push(p); });
    setNominees(grouped);
    const { data: votes } = await supabase.from('vote_totals').select('*');
    const totals = {};
    (votes || []).forEach(v => { (totals[v.nominee_id] = v.total_votes); });
    setResults(totals);
  }

  async function loadProfile() {
    const { data } = await supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
    setProfile(data);
  }
  async function loadVotes() {
    const { data } = await supabase.from('votes').select('nomination_id, nominee_id').eq('user_id', session.user.id);
    const mapped = {};
    (data || []).forEach(v => { mapped[v.nomination_id] = v.nominee_id; });
    setMyVotes(mapped);
  }

  async function authenticate(e) {
    e.preventDefault(); setBusy(true); setNotice('');
    if (!configured) { setNotice('Сначала подключи Supabase: смотри README.'); setBusy(false); return; }
    setAuthNotice('');
    let timer;
    try {
      const request = authMode === 'signup' ? supabase.auth.signUp({email: email.trim(), password, options: {emailRedirectTo: window.location.origin}}) : supabase.auth.signInWithPassword({email: email.trim(), password});
      const action = await Promise.race([request, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Сервер не ответил. Проверь интернет и настройки Supabase. Перед повторной регистрацией проверь почту.')), 20000); })]);
      if (action.error) throw action.error;
      setAuthNotice(action.data.session ? 'Ты вошёл в аккаунт.' : 'Проверь почту и папку Спам. Подтверди email, затем войди.');
    } catch (err) { setAuthNotice(err.message || 'Ошибка подключения'); } finally { clearTimeout(timer); setBusy(false); }
  }

  async function signOut() { await supabase.auth.signOut(); setAdminOpen(false); }

  async function castVote(nominationId, nomineeId) {
    if (!session) { setNotice('Чтобы голосовать, сначала войди или зарегистрируйся.'); document.getElementById('auth')?.scrollIntoView({behavior:'smooth'}); return; }
    setBusy(true); setNotice('');
    let error; try { ({error} = await supabase.rpc('cast_vote', { p_nomination_id: nominationId, p_nominee_id: nomineeId })); } catch(err) { error=err; } finally { setBusy(false); }
    if (error) setNotice(error.message.includes('duplicate') ? 'В этой номинации ты уже голосовал.' : error.message);
    else { setNotice('Голос принят! Изменить его нельзя.'); await Promise.all([loadVotes(), loadPublicData()]); }
  }

  async function addNomination(e) {
    e.preventDefault();
    const { error } = await supabase.from('nominations').insert({ title: newNomination.trim(), sort_order: nominations.length + 1 });
    if (error) setNotice(error.message); else { setNewNomination(''); await loadPublicData(); setNotice('Номинация добавлена.'); }
  }
  async function addNominee(e, nominationId) {
    e.preventDefault();
    const name = (newNominee[nominationId] || '').trim();
    if (!name) return;
    if (!isAdmin || uploading) return;
    const form = e.currentTarget;
    const file = form.elements.photo.files[0];
    let path = null;
    setUploading(true); setAdminNotice('Загрузка...');
    try {
      if (file) {
        const ext = {'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[file.type];
        if (!ext || file.size > 5*1024*1024) throw new Error('Выбери JPG, PNG или WebP до 5 МБ.');
        path = `${crypto.randomUUID()}.${ext}`;
        const {error} = await supabase.storage.from('nominee-photos').upload(path,file);
        if(error) {path=null; throw error;}
      }
      const {error} = await supabase.from('nominees').insert({nomination_id:nominationId,name,photo_path:path});
      if(error) throw error;
      setNewNominee(s=>({...s,[nominationId]:''})); form.reset(); await loadPublicData(); setAdminNotice('Номинант опубликован!');
    } catch(err) { if(path) await supabase.storage.from('nominee-photos').remove([path]); setAdminNotice(err.message); } finally {setUploading(false);}
  }

  const totalVotes = useMemo(() => Object.values(results).reduce((a,b) => a + Number(b || 0), 0), [results]);

  return <div className="app-shell">
    <div className="ambient ambient-one"/><div className="ambient ambient-two"/>
    <header className="topbar">
      <a className="brand" href="#"><span className="brand-mark"><Crown size={20}/></span><span>PLAYER ZA <b>IGRACHKI</b></span></a>
      <nav className={mobileMenu ? 'nav open' : 'nav'}>
        <a href="#nominations" onClick={()=>setMobileMenu(false)}>Номинации</a>
        {isAdmin && <a href="#admin" onClick={()=>{setAdminOpen(true);setMobileMenu(false);}}>Админ-панель</a>}<a href="#about" onClick={()=>setMobileMenu(false)}>О премии</a>
        {session ? <button className="nav-login" onClick={signOut}><LogOut size={16}/> Выйти</button> : <a className="nav-login" href="#auth" onClick={()=>setMobileMenu(false)}><LogIn size={16}/> Войти</a>}
      </nav>
      <button className="mobile-toggle" onClick={()=>setMobileMenu(!mobileMenu)} aria-label="Меню">{mobileMenu ? <X/> : <Menu/>}</button>
    </header>

    <main>
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><span className="pulse"/> OFFICIAL COMMUNITY AWARDS <span className="year">2026</span></div>
          <h1>PLAYER ZA<br/><span>IGRACHKI</span><em>AWARD</em></h1>
          <p className="hero-sub">Твоя премия. Твои номинации. Твой выбор.</p>
          <p className="hero-desc">Год запомнился моментами — теперь выберем, кто забрал этот год.</p>
          <div className="hero-actions">
            <a className="btn btn-primary" href="#nominations"><Vote size={18}/> Перейти к голосованию <span>↗</span></a>
            <a className="btn btn-ghost" href="#about">О премии</a>
          </div>
          <div className="hero-meta"><span><Zap size={15}/> {nominations.length || 19} номинаций</span><span><LockKeyhole size={15}/> 1 голос на номинацию</span></div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="orbit orbit-a"/><div className="orbit orbit-b"/>
          <div className="hero-glow"/>
          <div className="trophy-card"><div className="trophy-top"><span>THE COMMUNITY CHOICE</span><Sparkles size={17}/></div><div className="trophy-icon"><Trophy size={92} strokeWidth={1.2}/></div><div className="trophy-caption">YOUR VOTE<br/><b>MATTERS.</b></div><div className="trophy-bottom"><span>PLAYER ZA IGRACHKI</span><span>★ 2026 ★</span></div></div>
          <div className="float-tag tag-left">#VOTE</div><div className="float-tag tag-right">NO REPLAY</div>
        </div>
      </section>

      <section className="stats-strip">
        <div><strong>{nominations.length || 19}</strong><span>НОМИНАЦИЙ</span></div><div><strong>{totalVotes}</strong><span>ГОЛОСОВ</span></div><div><strong>{session ? 'ONLINE' : 'OPEN'}</strong><span>{session ? 'ТЫ В СИСТЕМЕ' : 'РЕГИСТРАЦИЯ ОТКРЫТА'}</span></div>
      </section>

      {notice && <div className="notice"><span>{notice}</span><button onClick={()=>setNotice('')}><X size={16}/></button></div>}

      <section className="section" id="nominations">
        <div className="section-heading"><div><div className="eyebrow">THE CATEGORIES</div><h2>Выбирай <span>своих.</span></h2><p>В каждой номинации можно оставить один голос. Передумать после отправки уже не получится.</p></div><div className="section-counter">01 <i>/</i> {nominations.length || 19}</div></div>
        <div className="nomination-grid">
          {(nominations.length ? nominations : DEFAULT_NOMINATIONS.map((title,i)=>({id:`demo-${i}`,title, demo:true}))).map((nom, index) => {
            const people = nominees[nom.id] || [];
            const votedFor = myVotes[nom.id];
            return <article className={`nom-card ${nom.title.toLowerCase() === "player king" ? "king-card" : ""}`} key={nom.id}>
              <div className="nom-card-top"><span className="nom-number">CATEGORY {String(index+1).padStart(2,'0')}</span><span className="nom-icon"><Trophy size={17}/></span></div>
              <h3>{nom.title}</h3>
              <div className="nom-rule"/>
              <button className="btn btn-ghost full" onClick={()=>setOpened(nom)}>{nom.title.toLowerCase() === 'player king' ? 'Главная номинация · ' : ''}Открыть номинацию ↗</button>
              <div className="nom-card-footer"><span>{people.length} NOMINEES</span><span>{votedFor ? 'VOTE LOCKED' : 'AWAITING VOTES'}</span></div>
            </article>;
          })}
        </div>
      </section>

      {opened && <div className="modal-backdrop" onClick={()=>setOpened(null)}><section className="vote-modal" role="dialog" aria-modal="true" aria-label={opened.title} onClick={e=>e.stopPropagation()}><button className="modal-close" aria-label="Закрыть" onClick={()=>setOpened(null)}><X/></button><div className="eyebrow">VOTE / 2026</div><h2>{opened.title}</h2>{notice && <p role="status">{notice}</p>}{!session && <button className="btn btn-ghost" onClick={()=>{setOpened(null);document.getElementById('auth').scrollIntoView();}}>Войти для голосования</button>}<div className="photo-grid">{(nominees[opened.id]||[]).map(person=><article className="photo-card" key={person.id}>{person.photo_path ? <img src={supabase.storage.from('nominee-photos').getPublicUrl(person.photo_path).data.publicUrl} alt={person.name}/> : <div className="photo-placeholder"><UserRound size={48}/></div>}<h3>{person.name}</h3><button className="btn btn-primary full" disabled={!session || busy || !!myVotes[opened.id]} onClick={()=>castVote(opened.id,person.id)}>{myVotes[opened.id]===person.id?'Твой выбор':'Голосовать'}</button></article>)}</div>{!(nominees[opened.id]||[]).length && <p>Номинанты скоро появятся.</p>}</section></div>}
      <section className="auth-section" id="auth">
        <div className="auth-info"><div className="eyebrow">JOIN THE AWARDS</div><h2>Твой голос<br/><span>имеет вес.</span></h2><p>Создай аккаунт, чтобы голосовать. В каждой категории — один выбор, который сохранится в системе.</p><div className="auth-perk"><CheckCircle2/> Голоса привязаны к аккаунту</div><div className="auth-perk"><CheckCircle2/> Повторное голосование заблокировано</div><div className="auth-perk"><CheckCircle2/> Результаты сохраняются</div></div>
        <div className="auth-card">{authNotice && <p className="local-notice" role="status">{authNotice}</p>}
          <div className="auth-card-head"><div className="auth-icon"><UserRound/></div><div><h3>{session ? 'Ты в системе' : authMode === 'login' ? 'С возвращением' : 'Создать аккаунт'}</h3><p>{session ? (session.user.email || 'Аккаунт активен') : 'Войди или зарегистрируйся для голосования'}</p></div></div>
          {!configured ? <div className="setup-warning"><LockKeyhole size={19}/><div><b>Нужно подключить базу данных</b><span>Сайт уже собран. Для регистрации и сохранения голосов добавь ключи Supabase — инструкция в README.</span></div></div> : session ? <div className="logged-in"><CheckCircle2 size={30}/><b>Аккаунт активен</b><span>Теперь можешь голосовать в каждой номинации.</span><button className="btn btn-ghost full" onClick={signOut}>Выйти из аккаунта</button></div> : <form onSubmit={authenticate} className="auth-form">
            <label>Email<input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></label>
            <label>Пароль<input type="password" minLength="6" required value={password} onChange={e=>setPassword(e.target.value)} placeholder="Минимум 6 символов"/></label>
            <button className="btn btn-primary full" disabled={busy}>{busy ? 'Подожди...' : authMode === 'login' ? 'Войти в аккаунт' : 'Зарегистрироваться'} <span>↗</span></button>
            <button type="button" className="switch-auth" onClick={()=>setAuthMode(authMode === 'login' ? 'signup' : 'login')}>{authMode === 'login' ? 'Нет аккаунта? Зарегистрироваться' : 'Уже есть аккаунт? Войти'}</button>
          </form>}
        </div>
      </section>

      {isAdmin && <section className="admin-section" id="admin">
        <button className="admin-toggle" onClick={()=>setAdminOpen(!adminOpen)}><Shield size={18}/> Панель администратора <span>{adminOpen ? '−' : '+'}</span></button>
        {adminOpen && <div className="admin-panel">
          <h3>Управление премией</h3>{adminNotice && <p role="status">{adminNotice}</p>}
          <form className="admin-add" onSubmit={addNomination}><input value={newNomination} onChange={e=>setNewNomination(e.target.value)} placeholder="Название новой номинации" required/><button className="btn btn-primary"><Plus size={16}/> Добавить</button></form>
          {nominations.map(n => <div className="admin-row" key={n.id}><b>{n.title}</b><form onSubmit={e=>addNominee(e,n.id)}><input value={newNominee[n.id] || ''} onChange={e=>setNewNominee(s=>({...s,[n.id]:e.target.value}))} placeholder="Имя номинанта" required/><input name="photo" type="file" accept="image/jpeg,image/png,image/webp"/><button className="btn btn-ghost" disabled={uploading}>Добавить</button></form></div>)}
          <p className="admin-hint">Подробный список голосов с именами пользователей доступен в таблице votes в панели Supabase.</p>
        </div>}
      </section>}

      <section className="about-section" id="about"><div className="about-badge"><Trophy size={20}/> ABOUT THE AWARD</div><h2>Не просто итоги.<br/><span>История года.</span></h2><p>Player za igrachki award — место, где комьюнити выбирает главные моменты, людей и события года. Решают голоса участников.</p></section>
    </main>
    <footer><a className="brand" href="#"><span className="brand-mark"><Crown size={17}/></span><span>PLAYER ZA <b>IGRACHKI</b></span></a><span>COMMUNITY AWARDS · 2026</span><a href="#top" onClick={e=>{e.preventDefault();window.scrollTo({top:0,behavior:'smooth'})}}>НАВЕРХ ↑</a></footer>
  </div>;
}

createRoot(document.getElementById('root')).render(<App/>);
