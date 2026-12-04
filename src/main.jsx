import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createClient } from '@supabase/supabase-js';
import { Trophy, Zap, LogIn, LogOut, Shield, Vote, UserRound, CheckCircle2, LockKeyhole, Plus, X, Menu, Sparkles, Crown, Lightbulb, Gamepad2, Music, Newspaper, Laugh, Rocket, Search, Mic, Film, Star } from 'lucide-react';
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
  const [intro,setIntro]=useState(()=>!window.location.hash);
  useEffect(()=>{if(!intro)return;document.documentElement.classList.add('intro-active');return()=>document.documentElement.classList.remove('intro-active');},[intro]);
  const [leaving,setLeaving]=useState(false);
  useEffect(()=>{if(!leaving)return;const timer=setTimeout(()=>{setIntro(false);setLeaving(false);},850);return()=>clearTimeout(timer);},[leaving]);
  function enterAwards(){if(leaving)return;window.scrollTo(0,0);if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){setIntro(false);return;}setLeaving(true);}
  const [removing,setRemoving]=useState(null);
  async function removeNomination(n){
    if(!isAdmin||removing||uploading)return;
    if(!window.confirm(`Удалить номинацию «${n.title}»? Все её номинанты, голоса и связанные предложения будут удалены без возможности восстановления.`))return;
    setRemoving(n.id);
    try{
      const {error}=await supabase.rpc('remove_award_nomination',{p_nomination_id:n.id});if(error)throw error;
      setNominations(old=>old.filter(x=>x.id!==n.id));
      setAdminVotes(old=>old.filter(v=>v.nomination_id!==n.id));
      setIdeas(old=>old.filter(i=>i.nomination_id!==n.id));
      setResults(old=>{const next={...old};(nominees[n.id]||[]).forEach(p=>delete next[p.id]);return next;});
      setOpened(old=>old?.id===n.id?null:old);setIdeaNom(old=>old===n.id?'':old);
      await Promise.all([loadPublicData(),loadVotes()]);setAdminNotice('Номинация удалена.');
    }catch(e){setAdminNotice(e.message);}finally{setRemoving(null);}
  }
  async function removeNominee(person){if(!isAdmin||removing)return;if(!window.confirm(`Удалить «${person.name}» и все голоса за этого номинанта? Действие необратимо.`))return;setRemoving(person.id);try{const {error}=await supabase.rpc('remove_award_nominee',{p_nominee_id:person.id});if(error)throw error;setAdminVotes(old=>old.filter(v=>v.nominee_id!==person.id));setResults(old=>{const next={...old};delete next[person.id];return next;});await Promise.all([loadPublicData(),loadVotes()]);setAdminNotice('Номинант удалён.');}catch(e){setAdminNotice(e.message);}finally{setRemoving(null);}}


  const [ideas,setIdeas]=useState([]);
  const [adminVotes,setAdminVotes]=useState([]);
  const [adminError,setAdminError]=useState('');
  const [ideaKind,setIdeaKind]=useState('nomination');
  const [ideaNom,setIdeaNom]=useState('');
  const [ideaTitle,setIdeaTitle]=useState('');
  const [ideaReason,setIdeaReason]=useState('');
  const [ideaMsg,setIdeaMsg]=useState('');
  const [ideaBusy,setIdeaBusy]=useState(false);
  const [search,setSearch]=useState('');
  const [filter,setFilter]=useState('all');
  const [opened, setOpened] = useState(null);
  const [authNotice, setAuthNotice] = useState('');
  const [adminNotice, setAdminNotice] = useState('');
  const [uploading, setUploading] = useState(false);
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [nominations, setNominations] = useState([]);
  const [publicLoaded,setPublicLoaded]=useState(false);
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
  useEffect(()=>{if(!session||!configured)return;const timer=setInterval(loadVotes,10000);return()=>clearInterval(timer);},[session,configured]);
  useEffect(() => { if (!opened) return; const close = e => { if(e.key === 'Escape') setOpened(null); }; window.addEventListener('keydown', close); return () => window.removeEventListener('keydown', close); }, [opened]);

  async function loadPublicData() {
    const { data: noms, error } = await supabase.from('nominations').select('*').order('sort_order');
    if (error) { setNotice(error.message); return; }
    setNominations(noms || []);setPublicLoaded(true);
    const { data: people } = await supabase.from('nominees').select('*').eq('active', true).order('name');
    const grouped = {};
    (people || []).forEach(p => { (grouped[p.nomination_id] ||= []).push(p); });
    setNominees(grouped);

  }

  useEffect(()=>{ if(!isAdmin){setAdminVotes([]);setIdeas([]);setResults({});return;} let live=true; async function refresh(){try {const rows=[]; for(let start=0;;start+=500){const {data,error}=await supabase.from('votes').select('id,user_id,nomination_id,nominee_id,created_at,profiles(email),nominees(name),nominations(title)').order('created_at',{ascending:false}).order('id').range(start,start+499);if(error)throw error;rows.push(...data);if(data.length<500)break;} const {data,error}=await supabase.from('award_ideas').select('*,profiles(email)').order('created_at',{ascending:false});if(error)throw error;if(!live)return;setAdminVotes(rows);setIdeas(data||[]);const counts={};rows.forEach(v=>counts[v.nominee_id]=(counts[v.nominee_id]||0)+1);setResults(counts);setAdminError('');}catch(e){if(live)setAdminError(e.message);}} refresh();const t=setInterval(refresh,5000);return()=>{live=false;clearInterval(t);};},[isAdmin,session?.user.id]);
  async function submitIdea(e){e.preventDefault();if(!session||ideaBusy)return;setIdeaBusy(true);setIdeaMsg('');try{const {error}=await supabase.from('award_ideas').insert({kind:ideaKind,nomination_id:ideaKind==='nominee'?ideaNom:null,title:ideaTitle.trim(),reason:ideaReason.trim()});if(error)throw error;setIdeaTitle('');setIdeaReason('');setIdeaMsg('Предложение отправлено организатору.');}catch(e){setIdeaMsg(e.message);}finally{setIdeaBusy(false);}}
  async function moderate(id,status){const {error}=await supabase.from('award_ideas').update({status}).eq('id',id);if(error)setAdminError(error.message);else setIdeas(old=>old.map(i=>i.id===id?{...i,status}:i));}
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
    else { setMyVotes(old=>({...old,[nominationId]:nomineeId})); setNotice('Голос сохранён! Ты можешь изменить выбор.'); await Promise.all([loadVotes(), loadPublicData()]); }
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
      const {error} = await supabase.from('nominees').insert({nomination_id:nominationId,name,photo_path:path,description:form.elements.description.value.trim()});
      if(error) throw error;
      setNewNominee(s=>({...s,[nominationId]:''})); form.reset(); await loadPublicData(); setAdminNotice('Номинант опубликован!');
    } catch(err) { if(path) await supabase.storage.from('nominee-photos').remove([path]); setAdminNotice(err.message); } finally {setUploading(false);}
  }

  const totalVotes = useMemo(() => Object.values(results).reduce((a,b) => a + Number(b || 0), 0), [results]);

  return <div className="app-shell">
    {intro && <section className={`award-intro${leaving?" intro-leaving":""}`} aria-label="Вступление премии">
      <div className="cinema-stage" aria-hidden="true"><div className="cinema-light light-left"/><div className="cinema-light light-right"/><div className="cinema-disc"/><div className="cinema-grain"/></div>
      <div className="intro-top"><span className="cinema-brand">PZI<span> / </span>AWARDS</span><span>2026 EDITION</span></div>
      <div className="intro-center"><div className="intro-kicker"><span/> COMMUNITY AWARDS <span/></div><h1><span className="cinema-line">PLAYER ZA</span><span className="cinema-line cinema-metal">IGRACHKI</span><small>AWARD</small></h1><p>Лучшие моменты. Люди. Истории.</p><button className="intro-start" disabled={leaving} onClick={enterAwards}>Голосовать <span aria-hidden="true">↗</span></button></div>
      <div className="intro-bottom"><span>THE COMMUNITY CHOICE</span><span>{(configured ? nominations.length : 19)} НОМИНАЦИЙ <b> / </b> 2026</span></div>
    </section>}
    <div inert={intro?'':undefined} aria-hidden={intro?true:undefined}>

    <div className="ambient ambient-one"/><div className="ambient ambient-two"/>
    <header className="topbar">
      <a className="brand" href="#"><span className="brand-mark"><Crown size={20}/></span><span>PLAYER ZA <b>IGRACHKI</b></span></a>
      <nav className={mobileMenu ? 'nav open' : 'nav'}>
        <a href="#nominations" onClick={()=>setMobileMenu(false)}>Номинации</a><a href="#ideas" onClick={()=>setMobileMenu(false)}>Предложить идею</a>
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
          <div className="hero-meta"><span><Zap size={15}/> {(configured ? nominations.length : 19)} номинаций</span><span><LockKeyhole size={15}/> 1 голос на номинацию</span></div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="orbit orbit-a"/><div className="orbit orbit-b"/>
          <div className="hero-glow"/>
          <div className="trophy-card"><div className="trophy-top"><span>THE COMMUNITY CHOICE</span><Sparkles size={17}/></div><div className="trophy-icon"><Trophy size={92} strokeWidth={1.2}/></div><div className="trophy-caption">YOUR VOTE<br/><b>MATTERS.</b></div><div className="trophy-bottom"><span>PLAYER ZA IGRACHKI</span><span>★ 2026 ★</span></div></div>
          <div className="float-tag tag-left">#VOTE</div><div className="float-tag tag-right">YOUR CHOICE</div>
        </div>
      </section>

      <section className="stats-strip">
        <div><strong>{(configured ? nominations.length : 19)}</strong><span>НОМИНАЦИЙ</span></div><div><strong>{Object.keys(myVotes).length}/{(configured ? nominations.length : 19)}</strong><span>ТВОИ ГОЛОСА</span></div><div><strong>{session ? 'ONLINE' : 'OPEN'}</strong><span>{session ? 'ТЫ В СИСТЕМЕ' : 'РЕГИСТРАЦИЯ ОТКРЫТА'}</span></div>
      </section>

      {notice && <div className="notice"><span>{notice}</span><button onClick={()=>setNotice('')}><X size={16}/></button></div>}

      <section className="section" id="nominations">
        <div className="section-heading"><div><div className="eyebrow">THE CATEGORIES</div><h2>Выбирай <span>своих.</span></h2><p>В каждой номинации можно оставить один голос. Свой выбор можно изменить в любой момент.</p></div><div className="section-counter">01 <i>/</i> {(configured ? nominations.length : 19)}</div></div>
        <div className="filterbar"><input aria-label="Поиск номинаций" placeholder="Поиск номинаций..." value={search} onChange={e=>setSearch(e.target.value)}/><select aria-label="Фильтр" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Все номинации</option><option value="done">Проголосованные</option><option value="left">Оставшиеся</option></select></div><div className="nomination-grid">{configured && !nominations.length && <p>{publicLoaded?"Пока нет номинаций.":"Загрузка номинаций…"}</p>}
          {(configured ? nominations : DEFAULT_NOMINATIONS.map((title,i)=>({id:`demo-${i}`,title, demo:true}))).map((nom, index) => {
            if(!nom.title.toLowerCase().includes(search.toLowerCase()) || (filter==='done'&&!myVotes[nom.id]) || (filter==='left'&&myVotes[nom.id])) return null;
            const CategoryIcon = [Crown,Laugh,Newspaper,Gamepad2,Gamepad2,Gamepad2,Zap,Star,Mic,Film,Star,Film,Rocket,Music,Star,Mic,Search,Gamepad2,Zap][index] || Trophy;
            const people = nominees[nom.id] || [];
            const votedFor = myVotes[nom.id];
            return <article className={`nom-card ${nom.title.toLowerCase() === "player king" ? "king-card" : ""}`} key={nom.id}>
              <div className="nom-card-top"><span className="nom-number">CATEGORY {String(index+1).padStart(2,'0')}</span><span className="nom-icon"><CategoryIcon size={22}/></span></div>
              <h3>{nom.title}</h3>
              <div className="nom-rule"/>
              <button className="btn btn-ghost full" onClick={()=>setOpened(nom)}>{nom.title.toLowerCase() === 'player king' ? 'Главная номинация · ' : ''}Открыть номинацию ↗</button>
              <div className="nom-card-footer"><span>{people.length} NOMINEES</span><span>{votedFor ? 'VOTE SAVED' : 'AWAITING VOTES'}</span></div>
            </article>;
          })}
        </div>
      </section>

      {opened && <div className="modal-backdrop" onClick={()=>setOpened(null)}><section className="vote-modal" role="dialog" aria-modal="true" aria-label={opened.title} onClick={e=>e.stopPropagation()}><button className="modal-close" aria-label="Закрыть" onClick={()=>setOpened(null)}><X/></button><div className="eyebrow">VOTE / 2026</div><h2>{opened.title}</h2>{notice && <p role="status">{notice}</p>}{!session && <button className="btn btn-ghost" onClick={()=>{setOpened(null);document.getElementById('auth').scrollIntoView();}}>Войти для голосования</button>}<div className="photo-grid">{(nominees[opened.id]||[]).map(person=><article className="photo-card" key={person.id}>{person.photo_path ? <img src={supabase.storage.from('nominee-photos').getPublicUrl(person.photo_path).data.publicUrl} alt={person.name}/> : <div className="photo-placeholder"><UserRound size={48}/></div>}<div className="candidate-label">НОМИНАНТ / 2026</div><h3>{person.name}</h3>{person.description && <p className="candidate-description">{person.description}</p>}<button className="btn btn-primary full" disabled={!session || busy || myVotes[opened.id]===person.id} onClick={()=>{if(window.confirm(myVotes[opened.id] ? `Изменить голос на ${person.name}?` : `Голосовать за ${person.name}?`))castVote(opened.id,person.id)}}>{myVotes[opened.id]===person.id?'✓ Твой выбор':myVotes[opened.id]?'Изменить голос':'Голосовать'}</button></article>)}</div>{!(nominees[opened.id]||[]).length && <p>Номинанты скоро появятся.</p>}</section></div>}
      <section className="ideas-section" id="ideas"><div><div className="eyebrow">COMMUNITY / OPEN CALL</div><h2><Lightbulb/> Предложить идею</h2><p>Новая номинация или участник? Отправь предложение организатору.</p></div>{session?<form className="idea-form" onSubmit={submitIdea}><label>Тип предложения<select value={ideaKind} onChange={e=>setIdeaKind(e.target.value)}><option value="nomination">Новая номинация</option><option value="nominee">Номинант</option></select></label>{ideaKind==='nominee'&&<label>Номинация<select required value={ideaNom} onChange={e=>setIdeaNom(e.target.value)}><option value="">Выбери номинацию</option>{nominations.map(n=><option key={n.id} value={n.id}>{n.title}</option>)}</select></label>}<label>Название / имя<input required maxLength={120} value={ideaTitle} onChange={e=>setIdeaTitle(e.target.value)}/></label><label>Почему? <textarea maxLength={1000} value={ideaReason} onChange={e=>setIdeaReason(e.target.value)}/></label><button className="btn btn-primary" disabled={ideaBusy}>Отправить предложение</button><p role="status">{ideaMsg}</p></form>:<a className="btn btn-primary" href="#auth">Войти для отправки</a>}</section>
      <section className="auth-section" id="auth">
        <div className="auth-info"><div className="eyebrow">JOIN THE AWARDS</div><h2>Твой голос<br/><span>имеет вес.</span></h2><p>Организатор видит твой выбор. Создай аккаунт, чтобы голосовать. В каждой категории — один выбор, который сохранится в системе.</p><div className="auth-perk"><CheckCircle2/> Голоса привязаны к аккаунту</div><div className="auth-perk"><CheckCircle2/> Можно изменить свой голос</div><div className="auth-perk"><CheckCircle2/> Результаты сохраняются</div></div>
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
          <div className="admin-category-list">{nominations.map(n => <details className="admin-category" key={n.id}><summary><span className="admin-chevron" aria-hidden="true">›</span><b>{n.title}</b><span className="admin-category-count">{(nominees[n.id]||[]).length} ном.</span></summary><div className="admin-category-body"><div className="admin-category-actions"><h4>Добавить номинанта</h4><button type="button" className="btn nominee-remove" disabled={!!removing||uploading} onClick={()=>removeNomination(n)}>{removing===n.id?'Удаление…':'Удалить номинацию'}</button></div><form onSubmit={e=>addNominee(e,n.id)}><input value={newNominee[n.id] || ''} onChange={e=>setNewNominee(s=>({...s,[n.id]:e.target.value}))} placeholder="Имя номинанта" required/><input name="description" placeholder="Описание (необязательно)" maxLength={500}/><input name="photo" type="file" accept="image/jpeg,image/png,image/webp"/><button className="btn btn-ghost" disabled={uploading}>Добавить</button></form><details className="admin-delete-list"><summary>Управление номинантами · {(nominees[n.id]||[]).length}</summary><div className="admin-nominee-list">{(nominees[n.id]||[]).map(person=><div className="admin-nominee-item" key={person.id}><span>{person.name}</span><button type="button" className="btn nominee-remove" disabled={!!removing} onClick={()=>removeNominee(person)}>{removing===person.id?"Удаление…":"Удалить"}</button></div>)}</div>{!(nominees[n.id]||[]).length&&<p>Нет номинантов.</p>}</details></div></details>)}</div>
          <section className="admin-results"><h3>Результаты голосования · {totalVotes}</h3>{adminError&&<p role="alert">{adminError}</p>}{nominations.map(n=>{const rows=adminVotes.filter(v=>v.nomination_id===n.id);const people=nominees[n.id]||[];return <details key={n.id} className="result-group"><summary>{n.title} <b>{rows.length} голосов</b></summary>{people.slice().sort((a,b)=>(results[b.id]||0)-(results[a.id]||0)).map(p=>{const count=results[p.id]||0;const pct=rows.length?count/rows.length*100:0;return <div className="result-line" key={p.id}><span>{p.name}</span><b>{count} · {pct.toFixed(1)}%</b><div className="result-track"><i style={{width:pct+'%'}}/></div></div>})}<details><summary>Кто за кого голосовал</summary>{rows.map(v=><p key={v.id}>{v.profiles?.email||v.user_id} → {v.nominees?.name||v.nominee_id}</p>)}</details></details>})}<h3>Предложения сообщества</h3>{!ideas.length&&<p>Пока нет предложений.</p>}{ideas.map(i=><article className="idea-review" key={i.id}><small>{i.kind==='nomination'?'Номинация':nominations.find(n=>n.id===i.nomination_id)?.title} · {i.profiles?.email} · {i.status}</small><h4>{i.title}</h4><p>{i.reason}</p><button className="btn btn-ghost" onClick={()=>moderate(i.id,'approved')}>Одобрить</button> <button className="btn btn-ghost" onClick={()=>moderate(i.id,'rejected')}>Отклонить</button><p className="admin-hint">Одобрение отмечает идею; публикация через форму добавления выше.</p></article>)}</section>
        </div>}
      </section>}

      <section className="about-section" id="about"><div className="about-badge"><Trophy size={20}/> ABOUT THE AWARD</div><h2>Не просто итоги.<br/><span>История года.</span></h2><p>Player za igrachki award — место, где комьюнити выбирает главные моменты, людей и события года. Решают голоса участников.</p></section>
    </main>
    <footer><a className="brand" href="#"><span className="brand-mark"><Crown size={17}/></span><span>PLAYER ZA <b>IGRACHKI</b></span></a><span>COMMUNITY AWARDS · 2026</span><a href="#top" onClick={e=>{e.preventDefault();window.scrollTo({top:0,behavior:'smooth'})}}>НАВЕРХ ↑</a></footer>
  </div></div>;
}

createRoot(document.getElementById('root')).render(<App/>);
