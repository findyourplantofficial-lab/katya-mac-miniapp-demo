/* Катя о душевном · Mini App v2
   Static, privacy-first, no telemetry, no sending of personal notes.
   All prompts are invitations to self-reflection, never a psychological diagnosis. */
'use strict';

(function () {
  const APP_VERSION = '3.4.0';
  const params = new URLSearchParams(location.search);
  const hashParams = new URLSearchParams(location.hash.slice(1));
  let entryMode = params.get('mode') || params.get('tgWebAppStartParam') || hashParams.get('tgWebAppStartParam') || 'all';
  if(!['mac','tests','card'].includes(entryMode))entryMode='all';
  const ROOT = document.getElementById('app');
  const BACK = document.getElementById('top-back');
  const RAIL = document.getElementById('progress-rail');
  const BAR = document.getElementById('progress-bar');
  const TOAST = document.getElementById('toast');
  const HOME = document.getElementById('top-home');
  const ENGINE = window.KatyaQuestionnaires;
  let catalogue = null;
  let catalogueStatus = 'loading';
  let survey = {id:null,index:0,answers:{},safetyChoice:null,resumeIndex:null};
  let tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  let telegramInitialized = false;

  const cards = [
    { id: 1, title: 'Росток среди камней', image: 'assets/card_1.jpg', wallpaper: 'assets/wallpaper_1_clean.jpg' },
    { id: 2, title: 'Женщина у окна', image: 'assets/card_2.jpg', wallpaper: 'assets/wallpaper_2_clean.jpg' },
    { id: 3, title: 'Творческая мастерская', image: 'assets/card_3.jpg', wallpaper: 'assets/wallpaper_3_clean.jpg' }
  ];

  // One coherent practice. No artificial topic gate without different content.
  // Curated cards remain the three reviewed illustrations.

  // Four core steps: observe -> feel -> connect with life -> find support.
  // Optional deeper steps never replace the closing question.
  const questions = [
  {
    "id": 0,
    "title": "Что ты видишь на карте?",
    "body": "Какие две-три детали первыми привлекли твоё внимание?",
    "hint": "Можно начать словами «Я вижу…» или «Моё внимание привлекает…».",
    "placeholder": "Я вижу…"
  },
  {
    "id": 1,
    "title": "Какие чувства у тебя возникают, когда ты смотришь на эти детали или на карту целиком?",
    "body": "",
    "hint": "Можно назвать одно чувство или просто пойти дальше.",
    "placeholder": "Когда я смотрю, мне…"
  },
  {
    "id": 2,
    "title": "Что этот образ напоминает тебе о твоей жизни сейчас?",
    "body": "",
    "hint": "Если связи с жизнью не возникает, это тоже нормально.",
    "placeholder": "Мне вспоминается…"
  },
  {
    "id": 3,
    "title": "Что в этом образе могло бы стать для тебя поддержкой?",
    "body": "Или: что тебе хотелось бы изменить или добавить на картине?",
    "hint": "Можно подумать про себя. Не нужно искать ответ любой ценой.",
    "placeholder": "Для меня опорой могло бы стать…"
  },
  {
    "id": 4,
    "title": "Что ещё ты замечаешь при повторном взгляде?",
    "body": "",
    "hint": "Может быть, ничего не изменилось. Не обязательно находить новое.",
    "placeholder": "Сейчас я замечаю…"
  },
  {
    "id": 5,
    "title": "Что хочется сохранить в этом образе?",
    "body": "",
    "hint": "Достаточно одной детали или чувства.",
    "placeholder": "Мне хочется сохранить…"
  },
  {
    "id": 6,
    "title": "Что сделало бы изображённую ситуацию легче?",
    "body": "",
    "hint": "Можно мысленно представить небольшое изменение.",
    "placeholder": "Было бы легче, если…"
  },
  {
    "id": 7,
    "title": "Что тебе хотелось бы добавить на картине?",
    "body": "",
    "hint": "Можно ничего не добавлять.",
    "placeholder": "Я бы добавила…"
  }
];
  const initialSteps = [0, 1, 2, 3];
  const deeperSteps = [4, 5, 6, 7];

  const state = {
    screen: 'catalog',
    history: [],
    card: null,
    steps: [...initialSteps],
    index: 0,
    notes: {},
    phrase: '',
    hintOpen: false,
    fromQuestion: 0,
    imageBlob: null,
    imageUrl: null
  };
  let toastTimer = null;
  let cardRevision = 0;
  let cardRenderTimer = null;

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
    ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const chosen = () => cards[state.card - 1] || cards[0];
  const icon = (name) => {
    const common = 'viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
    const paths = {
      arrow:'<path d="M5 12h14m-6-6 6 6-6 6"/>',
      spark:'<path d="m12 3 1.8 6.2L20 11l-6.2 1.8L12 19l-1.8-6.2L4 11l6.2-1.8L12 3Z"/><path d="m19 18 .7 2.3L22 21l-2.3.7L19 24l-.7-2.3L16 21l2.3-.7L19 18Z"/>',
      download:'<path d="M12 3v12m-4-4 4 4 4-4"/><path d="M5 18v3h14v-3"/>',
      eye:'<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/>',
      heart:'<path d="M20.8 9.3c0 4.5-8.8 10.6-8.8 10.6S3.2 13.8 3.2 9.3C3.2 3.6 9 3.4 12 6.9c3-3.5 8.8-3.3 8.8 2.4Z"/>',
      clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
      users:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2c0-3 3-5 6-5s6 2 6 5v2"/><path d="M17 5c3 0 4 2 4 4s-1 3-3 3m-1 2c2.2.3 4 1.8 4 4v2"/>',
      pin:'<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
      edit:'<path d="m4 20 4.5-.6L20 8a3 3 0 0 0-4-4L4.5 15.5 4 20Z"/>'
    };
    return '<svg '+common+'>'+paths[name]+'</svg>';
  };

  const act = (text, action, cls='primary', ico='') =>
    '<button class="'+cls+'" type="button" data-action="'+action+'">'+text+(ico?icon(ico):'')+'</button>';

  function haptic() {
    try { if(tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred('light'); } catch {}
  }

  function showToast(text) {
    clearTimeout(toastTimer);
    TOAST.textContent=text;
    TOAST.classList.remove('hidden');
    toastTimer=setTimeout(()=>TOAST.classList.add('hidden'),3600);
  }

  function invalidateImage() {
    cardRevision++;
    clearTimeout(cardRenderTimer);
    if (state.imageUrl) { URL.revokeObjectURL(state.imageUrl); state.imageUrl=null; }
    state.imageBlob=null;
  }

  function scheduleCardRender() {
    clearTimeout(cardRenderTimer);
    cardRenderTimer=setTimeout(() => {
      if(state.screen==='result' && !state.imageBlob){
        generateCard().catch(error => console.warn('Preview card generation failed', error));
      }
    },180);
  }

  function updateNavigation() {
    const isSurvey=state.screen.startsWith('survey-');
    const show=isSurvey || state.history.length>0;
    BACK.classList.toggle('hidden',!show);
    HOME.classList.toggle('hidden',state.screen==='catalog');
    RAIL.classList.toggle('hidden',state.screen==='intro' || state.screen==='catalog' || state.screen==='survey-intro');
    document.querySelector('.slow-label').classList.toggle('hidden',state.screen!=='catalog');
    let progress=0;
    if(isSurvey && currentSurvey()) {
      progress=state.screen==='survey-result'||state.screen==='survey-share'?100:
        state.screen==='survey-safety'?96:100*survey.index/currentSurvey().questions.length;
    }
    if(state.screen==='deck') progress=10;
    if(state.screen==='reveal') progress=22;
    if(state.screen==='question') progress=27 + 52*(state.index+1)/state.steps.length;
    if(state.screen==='closing') progress=94;
    if(state.screen==='depth') progress=80;
    if(state.screen==='result') progress=100;
    BAR.style.width=progress+'%';
    RAIL.setAttribute('role','progressbar');
    RAIL.setAttribute('aria-valuemin','0');
    RAIL.setAttribute('aria-valuemax','100');
    RAIL.setAttribute('aria-valuenow',String(Math.round(progress)));
    const footer=document.querySelector('.footer');
    footer.innerHTML=isSurvey?'<span>Ответы остаются в этой вкладке</span>':
      '<span>Твой темп.</span><span class="footer-star" aria-hidden="true">✧</span><span>Пространство для себя.</span>';
    try {
      if (tg && tg.BackButton) show ? tg.BackButton.show() : tg.BackButton.hide();
    } catch {}
  }

  function go(screen, save=true) {
    if(save) state.history.push({screen:state.screen,index:state.index,steps:[...state.steps]});
    state.screen=screen;
    state.hintOpen=false;
    render();
  }

  function back() {
    if(document.getElementById('leave-dialog')){closeLeaveDialog();return;}
    if(document.getElementById('save-image-overlay')){closeSavePreview();return;}
    if(document.getElementById('card-zoom-overlay')){closeCardOverlay();return;}
    if(state.screen.startsWith('survey-')){surveyBack();return;}
    if(!state.history.length)return;
    if(state.history[state.history.length-1].screen==='catalog'){requestCatalogue();return;}
    const last=state.history.pop();
    state.screen=last.screen;
    state.index=last.index;
    state.steps=[...last.steps];
    state.hintOpen=false;
    haptic();
    render();
  }

  function render() {
    updateNavigation();
    switch(state.screen) {
      case 'catalog': renderCatalogue();break;
      case 'survey-intro': renderSurveyIntro();break;
      case 'survey-question': renderSurveyQuestion();break;
      case 'survey-support': renderSurveySupport();break;
      case 'survey-safety': renderSurveySafety();break;
      case 'survey-result': renderSurveyResult();break;
      case 'survey-share': renderSurveyShare();break;
      case 'intro': renderIntro();break;
      case 'deck': renderDeck();break;
      case 'reveal': renderReveal();break;
      case 'question': renderQuestion();break;
      case 'closing': renderClosing();break;
      case 'depth': renderDepth();break;
      case 'result': renderResult();break;
      default: renderIntro();
    }
  }

  function setHtml(html) {
    ROOT.innerHTML='<div class="scene">'+html+'</div>';
    window.scrollTo({top:0,behavior:'auto'});
  }

  function fan() {
    return '<div class="intro-art" aria-hidden="true"><div class="orbit"></div>'+
      '<div class="paper-fan one"><img src="'+cards[0].image+'" alt=""></div>'+
      '<div class="paper-fan three"><img src="'+cards[2].image+'" alt=""></div>'+
      '<div class="paper-fan two"><img src="'+cards[1].image+'" alt=""></div>'+
      '<span class="floating-star">✳</span><span class="floating-star alt">✧</span></div>';
  }

  function renderIntro() {
    setHtml('<div class="intro-scene scene">'+
      '<p class="eyebrow"><span class="dash"></span>ПРАКТИКА С МЕТАФОРИЧЕСКИМИ КАРТАМИ</p>'+
      '<div class="hero-title"><h1>Когда<br>всё <em>на тебе.</em></h1>'+
      '<p class="lead">Выбери одну из трёх карт. Через образ и несколько вопросов можно заметить, что сейчас важно именно тебе.</p></div>'+
      fan()+
      '<div class="intro-bottom"><div class="action-stack">'+act('Начать практику','start','primary','arrow')+
      '</div><span class="small-copy">5–7 минут · В своём темпе · Можно пропускать</span></div>'+
    '</div>');
  }

  function renderDeck() {
    setHtml('<div class="selection-scene"><p class="eyebrow"><span class="dash"></span>ШАГ 1 · ОБРАЗ</p>'+
      '<h2>Какая карта <em>тебя зовёт?</em></h2>'+
      '<p class="lead">Выбери одну из трёх карт, на которой хочется задержать взгляд. Здесь нет правильного выбора.</p>'+
      '<div class="deck" role="group" aria-label="Выбор карты">'+cards.map(c=>'<button type="button" class="deck-card" data-action="card" data-value="'+c.id+'" aria-label="Выбрать карту '+esc(c.title)+'"><img src="'+c.image+'" alt="'+esc(c.title)+'"></button>').join('')+
      '</div><div class="deck-labels">'+cards.map(c=>'<span>'+esc(c.title)+'</span>').join('')+'</div>'+
      '<p class="hint-line">Ты сама решаешь, что значат для тебя эти образы.</p></div>');
  }

  function renderReveal() {
    setHtml('<div class="reveal-scene scene">'+
      '<p class="eyebrow"><span class="dash"></span>ТВОЯ КАРТА</p>'+
      '<div class="reveal-card"><div class="inner"><img src="'+chosen().image+'" alt="'+esc(chosen().title)+'"></div></div>'+
      '<h2>'+esc(chosen().title)+'</h2>'+
      '<p class="lead">Немного побудь с образом. Рассмотри его детали. Здесь нет готового толкования — важны твои собственные ассоциации.</p>'+
      '<div class="action-stack">'+act('Продолжить практику','begin','primary','arrow')+'</div>'+
      '</div>');
  }

  function renderQuestion() {
    const qId=state.steps[state.index];
    const q=questions[qId];
    const last=state.index===state.steps.length-1;
    const value=state.notes[qId]||'';
    setHtml('<div class="practice-scene scene">'+
      '<div class="practice-meta"><span class="eyebrow" style="margin:0"><span class="dash"></span>ПРАКТИКА С КАРТОЙ</span><span class="badge">'+(state.index+1)+' / '+state.steps.length+'</span></div>'+
      '<div class="prompt-head">'+
      '<button type="button" class="card-zoom" data-action="view-card" aria-label="Увеличить выбранную карту">'+
      '<img src="'+chosen().image+'" alt="'+esc(chosen().title)+'"><span aria-hidden="true" class="card-zoom-symbol">⤢</span></button>'+
      '<h2>'+esc(q.title)+'</h2>'+(q.body?'<p class="prompt-body">'+esc(q.body)+'</p>':'')+'</div>'+
      '<div class="journal-block"><label class="journal-label" for="reflection">Запиши, если хочется <span>необязательно</span></label>'+
      '<textarea id="reflection" data-note="'+qId+'" maxlength="280" placeholder="'+esc(q.placeholder)+'">'+esc(value)+'</textarea>'+
      (state.index===0?'<p class="journal-note">Заметки остаются только в памяти этой страницы и не отправляются боту.</p>':'')+'</div>'+
      (state.hintOpen?'<div class="hint-area">'+esc(q.hint)+'</div>':'')+
      '<div class="question-bottom"><div class="action-stack">'+
      '<button type="button" class="text-button" data-action="hint">'+(state.hintOpen?'Скрыть подсказку':'Нужна подсказка?')+'</button>'+
      act(last?'Продолжить':'Дальше','next','primary','arrow')+'</div></div></div>');
  }

  function closeCardOverlay() {
    const overlay=document.getElementById('card-zoom-overlay');
    if(overlay)overlay.remove();
    const trigger=ROOT.querySelector('[data-action="view-card"]');
    if(trigger)trigger.focus({preventScroll:true});
  }

  function showCardOverlay() {
    if(document.getElementById('card-zoom-overlay'))return;
    const overlay=document.createElement('div');
    overlay.className='card-zoom-overlay';
    overlay.id='card-zoom-overlay';
    overlay.innerHTML='<section class="card-zoom-dialog" role="dialog" aria-modal="true" aria-label="Рассмотреть карту">'+
      '<button type="button" class="card-zoom-close" aria-label="Закрыть увеличенную карту">×</button>'+
      '<img src="'+chosen().image+'" alt="'+esc(chosen().title)+'"><p>'+esc(chosen().title)+'</p></section>';
    overlay.addEventListener('click',event=>{
      if(event.target===overlay || event.target.closest('.card-zoom-close'))closeCardOverlay();
    });
    document.body.appendChild(overlay);
    overlay.querySelector('.card-zoom-close').focus({preventScroll:true});
  }

  function renderDepth() {
    setHtml('<div class="depth-scene scene">'+
      '<p class="eyebrow"><span class="dash"></span>ОСНОВНАЯ ЧАСТЬ ПРОЙДЕНА</p>'+
      '<h2>Можно <em>завершить.</em><br>А можно — глубже.</h2>'+
      '<p class="lead">Ты прошла основные вопросы. Можно перейти к спокойному завершению или ещё 3–4 минуты поисследовать образ — необязательно.</p>'+
      fan()+
      '<div class="action-stack">'+act('Перейти к итогу','finish','primary','arrow')+
      act('Ещё 4 вопроса','deeper','secondary','spark')+'</div>'+
      '<p class="quiet-note">В обоих случаях будет короткое завершение.</p></div>');
  }

  function renderClosing() {
    setHtml('<div class="closing-scene scene">'+
      '<p class="eyebrow"><span class="dash"></span>ЗАВЕРШЕНИЕ</p>'+
      '<h2>Завершение <em>практики.</em></h2>'+
      '<div class="closing-prompts"><p>Что бы ты изменила в картине?</p><p>С какой мыслью или опорой ты уходишь?</p><p>Какой первый маленький шаг ты могла бы сделать сегодня?</p></div>'+
      '<p class="lead">Прежде чем закончить, посмотри вокруг и почувствуй, где ты сейчас. Можно подумать про себя. Отвечать письменно необязательно, и не нужно заставлять себя искать ответ.</p>'+
      '<div class="closing-card"><img src="'+chosen().image+'" alt="'+esc(chosen().title)+'"></div>'+
      '<div class="journal-block"><label class="journal-label" for="personal-phrase">Если появилась мысль — запиши <span>необязательно</span></label>'+
      '<textarea maxlength="110" id="personal-phrase" rows="2" placeholder="Сегодня я хочу запомнить…">'+esc(state.phrase)+'</textarea>'+
      '<p class="journal-note">Если ничего не написать, останется просто выбранная карта. Заметки не отправляются.</p></div>'+
      '<div class="action-stack closing-bottom">'+act('Забрать итог практики','complete','primary','arrow')+'</div>'+
      '</div>');
  }

  function renderResult() {
    const hasThought=Boolean(state.phrase.trim());
    const label=hasThought ? state.phrase.trim() : chosen().title;
    setHtml('<div class="result-scene scene"><p class="eyebrow"><span class="dash"></span>ИТОГ ПРАКТИКИ</p>'+
      '<h2>Возьми с собой <em>свою карту.</em></h2>'+
      '<p class="lead" style="margin:0 0 18px">'+(hasThought?'На карточке — твоя фраза. Можно сохранить её на телефон.':'Ты не обязана придумывать итог. Можно сохранить только выбранный образ.')+'</p>'+
      '<div class="personal-card"><img src="'+chosen().wallpaper+'" alt="Карта для телефона">'+
      '<div class="overlay"><small id="live-caption">'+(hasThought?'МОЯ МЫСЛЬ':'МОЯ КАРТА')+'</small><strong id="live-phrase">'+esc(label)+'</strong></div></div>'+
      '<p class="result-gift-label">Твоя карточка для телефона</p>'+
      '<div class="result-input"><label for="personal-phrase">'+(hasThought?'Изменить свою фразу':'Если хочешь, добавь свою мысль')+'</label>'+
      '<textarea maxlength="110" id="personal-phrase" rows="2" placeholder="Сегодня я хочу запомнить…">'+esc(state.phrase)+'</textarea>'+
      '<small>Текст остаётся в этой вкладке до её закрытия или обновления; боту не передаётся.</small></div>'+
      '<div class="action-stack">'+act('Сохранить итог','download','primary','download')+
      act('Посмотреть изображение','preview-image','secondary','eye')+
      '<p class="save-explanation">На телефоне откроется меню сохранения. Если его нет, выбери «Посмотреть изображение».</p>'+
      '<p class="result-signoff">С теплом, Катя о душевном 🌿</p></div>'+
      act('Вернуться к выбору','catalog','text-button')+
      '</div>');
    scheduleCardRender();
  }

  async function generateCard() {
    if (state.imageBlob) return state.imageBlob;
    const revision=cardRevision;
    const asset=chosen().wallpaper;
    const hasThought=Boolean(state.phrase.trim());
    const phrase=(hasThought?state.phrase.trim():chosen().title).slice(0,110);
    const image=new Image();
    image.decoding='async';
    image.src=asset;
    await image.decode();
    const canvas=document.createElement('canvas');
    canvas.width=1080;
    canvas.height=1920;
    const ctx=canvas.getContext('2d');
    if(!ctx) throw new Error('Canvas is not supported');
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    const txt=phrase;
    const maxWidth=840;
    const lines=wrapText(ctx,txt,maxWidth);
    const y=1260,h=410;
    ctx.fillStyle='rgba(33,43,35,.74)';
    roundRect(ctx,104,y,872,h,34);
    ctx.fill();
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    ctx.fillStyle='#f5efdf';
    ctx.font='700 24px Manrope, Arial, sans-serif';
    ctx.fillText(hasThought?'М О Я   М Ы С Л Ь':'М О Я   К А Р Т А',540,y+78);
    ctx.font='500 64px Georgia, serif';
    lines.forEach((line,i)=>ctx.fillText(line,540,y+188+(i-(lines.length-1)/2)*87));
    const blob=await new Promise((res,rej)=>canvas.toBlob(x=>x?res(x):rej(new Error('Canvas export failed')),'image/jpeg',.94));
    if(revision!==cardRevision)return generateCard(); // The phrase changed during canvas export.
    if(state.imageBlob)return state.imageBlob;
    state.imageBlob=blob;
    state.imageUrl=URL.createObjectURL(blob);
    return blob;
  }

  function wrapText(ctx,text,maxWidth) {
    ctx.font='500 64px Georgia, serif';
    const parts=text.split(/\s+/).filter(Boolean);
    const result=[];
    let row='';
    for(const word of parts) {
      const candidate=row?row+' '+word:word;
      if(ctx.measureText(candidate).width<=maxWidth) {
        row=candidate;
      } else {
        if(row)result.push(row);
        if(ctx.measureText(word).width<=maxWidth) row=word;
        else {
          let small='';
          for(const c of word){
            if(ctx.measureText(small+c).width>maxWidth){if(small)result.push(small);small=c;}
            else small+=c;
          }
          row=small;
        }
      }
    }
    if(row)result.push(row);
    if(result.length>4) {result.length=4;result[3]=result[3].slice(0,17)+'…';}
    return result;
  }

  function roundRect(ctx,x,y,w,h,r) {
    ctx.beginPath();
    ctx.moveTo(x+r,y);
    ctx.lineTo(x+w-r,y);ctx.quadraticCurveTo(x+w,y,x+w,y+r);
    ctx.lineTo(x+w,y+h-r);ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
    ctx.lineTo(x+r,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-r);
    ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);
    ctx.closePath();
  }

  // The image and personal phrase stay inside the device's WebView.
  // iOS Photo Library writes require a system/user action; there is no silent save.
  const iosClient=() => /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
  const mobileClient=() => iosClient() || /Android/i.test(navigator.userAgent);

  function browserDownload() {
    if(!state.imageUrl)return;
    const a=document.createElement('a');
    a.href=state.imageUrl;
    a.download='moya-opora-katya.jpg';
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast('Файл подготовлен. Проверь папку «Загрузки».');
  }

  function closeSavePreview() {
    const existing=document.getElementById('save-image-overlay');
    if(existing)existing.remove();
    const btn=ROOT.querySelector('[data-action="download"]');
    if(btn)btn.focus({preventScroll:true});
  }

  function showSavePreview() {
    if(!state.imageUrl) {
      showToast('Не удалось открыть изображение. Попробуй ещё раз.');
      return;
    }
    if(document.getElementById('save-image-overlay'))return;
    const overlay=document.createElement('div');
    overlay.id='save-image-overlay';
    overlay.className='save-image-overlay';
    overlay.innerHTML=
      '<section class="save-image-dialog" role="dialog" aria-modal="true" aria-labelledby="save-image-title">'+
      '<button type="button" class="save-image-close" data-save-action="close" aria-label="Закрыть">×</button>'+
      '<p class="eyebrow">ТВОЯ ЛИЧНАЯ КАРТОЧКА</p>'+
      '<h2 id="save-image-title">Сохрани её <em>в «Фото».</em></h2>'+
      '<p class="save-image-guide">Нажми и удерживай изображение → «Сохранить изображение». '+
      'Если такого пункта нет, нажми «Поделиться» и в системном меню выбери «Сохранить изображение».</p>'+
      '<img class="save-image-photo" src="'+state.imageUrl+'" draggable="false" alt="Твоя готовая персональная карта, которую можно сохранить в Фото">'+
      '<div class="save-image-actions">'+
      '<button type="button" class="primary" data-save-action="system">Поделиться с телефоном</button>'+
      '<button type="button" class="secondary" data-save-action="file">Скачать JPG-файл</button>'+
      '<button type="button" class="text-button" data-save-action="close">Вернуться к практике</button>'+
      '</div><p class="save-image-note">Изображение создаётся в браузере. '+
      'Мы не получаем и не сохраняем твою фразу.</p></section>';
    overlay.addEventListener('click',event=>{
      if(event.target===overlay){closeSavePreview();return;}
      const btn=event.target.closest('[data-save-action]');
      if(!btn)return;
      const action=btn.dataset.saveAction;
      if(action==='close')closeSavePreview();
      else if(action==='file')browserDownload();
      else if(action==='system'&&!nativeFileShare(state.imageBlob))
        showToast('Системное меню недоступно. Удерживай изображение, чтобы сохранить его.');
    });
    document.body.appendChild(overlay);
    overlay.querySelector('[data-save-action="close"]').focus({preventScroll:true});
  }

  // Call navigator.share directly inside the user's tap handler whenever
  // the JPEG is already ready. WebKit may discard gesture activation after
  // awaiting an image decode or canvas export.
  function nativeFileShare(blob) {
    if(!blob || typeof navigator.share!=='function' ||
       typeof navigator.canShare!=='function')return false;
    try {
      const file=new File([blob],'moya-opora-katya.jpg',{type:'image/jpeg'});
      if(!navigator.canShare({files:[file]}))return false;
      const operation=navigator.share({files:[file],title:'Моя опора — Катя о душевном'});
      Promise.resolve(operation).then(
        ()=>showToast('Если выбрала «Сохранить изображение», проверь приложение «Фото».'),
        error=>{
          if(error && error.name==='AbortError')return;
          console.warn('Native file share failed',error);
          showSavePreview();
        }
      );
      return true;
    }catch(error){
      console.warn('Native file share unavailable',error);
      return false;
    }
  }

  function downloadCard() {
    if(state.imageBlob){
      if(mobileClient() || (tg && tg.initData)){
        if(!nativeFileShare(state.imageBlob))showSavePreview();
      }else{
        browserDownload();
      }
      return;
    }
    // Slow first load: render locally, then show a persistent tappable
    // preview rather than losing the user gesture in an async native share.
    generateCard().then(()=>{
      if(mobileClient() || (tg && tg.initData))showSavePreview();
      else browserDownload();
    }).catch(error=>{
      console.error('Image creation failed',error);
      showToast('Не удалось создать изображение. Попробуй ещё раз.');
    });
  }

  function shareCard() {
    if(state.imageBlob){
      if(!nativeFileShare(state.imageBlob))showSavePreview();
      return;
    }
    generateCard().then(showSavePreview).catch(error=>{
      console.error('Image preview failed',error);
      showToast('Не удалось открыть изображение. Попробуй ещё раз.');
    });
  }

  function previewCard() {
    if(state.imageBlob){showSavePreview();return;}
    generateCard().then(showSavePreview).catch(error=>{
      console.error('Image preview failed',error);
      showToast('Не удалось открыть изображение. Попробуй ещё раз.');
    });
  }

  // Questionnaire answers live only in this closure, until an explicit reset or tab close.
  const paragraphs = text => String(text || '').split(/\n+/).filter(Boolean).map(p=>'<p>'+esc(p)+'</p>').join('');
  const currentSurvey = () => catalogue && catalogue.questionnaires.find(q=>q.id===survey.id);
  const contact = () => {
    const c=window.KATYA_CONTACT;
    return c && c.verified === true && /^[A-Za-z0-9_]{5,32}$/.test(c.username || '') ? c : null;
  };

  async function loadCatalogue() {
    catalogueStatus='loading';
    if(state.screen==='catalog')render();
    try {
      const response=await fetch('questionnaires.json?v='+APP_VERSION,{credentials:'omit',cache:'no-cache'});
      if(!response.ok)throw new Error('Catalogue unavailable');
      catalogue=ENGINE.validateCatalogue(await response.json());
      catalogueStatus='ready';
    } catch(error) {
      catalogueStatus='error';
      console.warn('Questionnaires could not be loaded');
    }
    if(state.screen==='catalog')render();
  }

  function renderCatalogue() {
    const descriptions={
      bdi2:'Заметьте, как менялось ваше самочувствие в последние две недели.',
      gad7:'Оцените, насколько часто появлялись тревожные переживания.',
      relationships:'Прислушайтесь к тому, как вы сейчас чувствуете себя в паре.'
    };
    let surveys='';
    if(catalogueStatus==='ready') surveys=catalogue.questionnaires.map((q,i)=>
      '<button type="button" class="catalogue-card" data-action="survey-open" data-value="'+esc(q.id)+'">'+
      '<span class="catalogue-number">0'+(i+2)+'</span><span class="catalogue-copy"><strong>'+esc(q.title)+'</strong>'+
      '<span>'+esc(descriptions[q.id] || q.description)+'</span><small>'+q.questions.length+' вопросов'+'</small></span>'+icon('arrow')+'</button>'
    ).join('');
    else surveys=catalogueStatus==='error'?'<div class="catalogue-message"><p>Опросники пока не загрузились. Практика с картами доступна.</p>'+act('Попробовать ещё раз','catalogue-retry','text-button')+'</div>':
      '<p class="catalogue-message" role="status">Загружаем опросники…</p>';
    setHtml('<div class="catalogue-scene"><p class="eyebrow"><span class="dash"></span>КАТЯ О ДУШЕВНОМ</p>'+
      (entryMode==='tests'?'<h1>Опросники<br><em>Кати.</em></h1><p class="lead">Выберите опросник. В конце вы получите пояснение и рекомендации. Можно остановиться в любой момент.</p>':'<h1>Несколько минут<br><em>для себя.</em></h1><p class="lead">Выберите то, что сейчас ближе. Можно остановиться в любой момент.</p>')+
      '<div class="catalogue-list">'+(entryMode==='tests'?'':'<button type="button" class="catalogue-card catalogue-mac" data-action="mac">'+
      '<span class="catalogue-number">01</span><span class="catalogue-copy"><strong>Когда всё на тебе</strong><span>Практика с метафорическими картами. Образ, несколько вопросов и ваша личная карточка.</span><small>5–7 минут · можно пропускать</small></span>'+icon('arrow')+'</button>')+surveys+'</div>'+
      '<p class="catalogue-privacy">Личные ответы остаются в этой вкладке. Вы сами решаете, сохранять ли итог и делиться ли им.</p>'+(entryMode==='tests'?act('Все материалы','all-products','text-button'):'')+'</div>');
  }

  function resetAll() {
    clearTimeout(toastTimer);TOAST.classList.add('hidden');TOAST.textContent='';
    state.screen='catalog';state.history=[];state.card=null;state.steps=[...initialSteps];state.index=0;
    state.notes={};state.phrase='';state.hintOpen=false;
    survey={id:null,index:0,answers:{},safetyChoice:null,resumeIndex:null};
    invalidateImage();closeCardOverlay();closeSavePreview();closeLeaveDialog();
    render();
  }

  function hasPrivateProgress() {
    return Object.keys(survey.answers).length>0 || Object.values(state.notes).some(Boolean) || Boolean(state.phrase) || Boolean(state.card);
  }

  function closeLeaveDialog() {
    document.getElementById('leave-dialog')?.remove();
  }

  function requestCatalogue() {
    if(!hasPrivateProgress()){resetAll();return;}
    if(document.getElementById('leave-dialog'))return;
    const overlay=document.createElement('div');
    overlay.id='leave-dialog';overlay.className='leave-overlay';
    overlay.innerHTML='<section class="leave-panel" role="dialog" aria-modal="true" aria-labelledby="leave-title">'+
      '<p class="eyebrow">МОЖНО ОСТАНОВИТЬСЯ</p><h2 id="leave-title">Вернуться<br>к выбору?</h2>'+
      '<p class="lead">Ответы и итог будут удалены из этой вкладки. Ничего не отправится Кате.</p>'+
      '<div class="action-stack"><button type="button" class="primary" data-leave="confirm">Удалить ответы и выйти</button>'+
      '<button type="button" class="secondary" data-leave="stay">Продолжить</button></div></section>';
    overlay.addEventListener('click',event=>{
      const action=event.target.closest('[data-leave]')?.dataset.leave;
      if(action==='confirm')resetAll();
      if(action==='stay'||event.target===overlay){closeLeaveDialog();HOME.focus({preventScroll:true});}
    });
    overlay.addEventListener('keydown',event=>{
      if(event.key==='Escape'){event.preventDefault();event.stopPropagation();closeLeaveDialog();HOME.focus({preventScroll:true});return;}
      if(event.key==='Tab'){
        const buttons=[...overlay.querySelectorAll('button')];
        if(event.shiftKey && document.activeElement===buttons[0]){event.preventDefault();buttons[1].focus();}
        else if(!event.shiftKey && document.activeElement===buttons[1]){event.preventDefault();buttons[0].focus();}
      }
    });
    document.body.appendChild(overlay);
    overlay.querySelector('[data-leave="stay"]').focus();
  }

  function openSurvey(id) {
    if(!catalogue?.questionnaires.some(q=>q.id===id))return;
    resetAll();
    survey.id=id;state.screen='survey-intro';render();
  }

  function surveyScreen(screen) {
    state.screen=screen;render();
  }

  function renderSurveyIntro() {
    const q=currentSurvey();
    if(!q){resetAll();return;}
    setHtml('<div class="survey-scene survey-intro"><p class="eyebrow"><span class="dash"></span>В СВОЁМ ТЕМПЕ</p>'+
      '<h2>'+esc(q.title)+'</h2><div class="survey-meta"><span>'+q.questions.length+' вопросов</span></div>'+
      '<div class="survey-note">'+paragraphs(q.instructions)+'</div>'+
      '<p class="survey-notice">'+esc(q.notice)+'</p><div class="action-stack">'+act('Начать опросник','survey-begin','primary','arrow')+
      act('Вернуться к выбору','catalog','text-button')+'</div><p class="survey-privacy">Ответы остаются в этой вкладке и исчезают при её закрытии или обновлении. Ничего не отправляется автоматически.</p></div>');
  }

  function renderSurveyQuestion() {
    const q=currentSurvey();
    const question=q?.questions[survey.index];
    if(!question){resetAll();return;}
    const selected=survey.answers[question.id];
    const valid=question.options.some(o=>o.id===selected);
    const substantiveTitle=!/^(Вопрос|Утверждение) \d+$/i.test(question.title);
    const title=substantiveTitle?question.title:question.text;
    const body=substantiveTitle?question.text:'';
    setHtml('<div class="survey-scene survey-question"><div class="survey-question-meta"><span>'+esc(q.title)+'</span><span>'+String(survey.index+1).padStart(2,'0')+' / '+q.questions.length+'</span></div>'+
      '<h2 id="survey-question-title">'+esc(title)+'</h2>'+(body?'<p class="survey-question-body">'+esc(body)+'</p>':'')+
      (q.id==='gad7'?'<p class="survey-question-body">За последние 14 дней</p>':'')+
      '<fieldset class="survey-options" aria-labelledby="survey-question-title"><legend class="sr-only">Выберите один ответ</legend>'+question.options.map((option,i)=>
        '<label class="survey-option'+(selected===option.id?' selected':'')+'"><input type="radio" name="survey-answer" value="'+esc(option.id)+'"'+(selected===option.id?' checked':'')+'><span class="option-mark" aria-hidden="true"></span><span>'+esc(option.label)+'</span></label>'
      ).join('')+'</fieldset><div class="survey-question-controls"><button type="button" class="primary" data-action="survey-next"'+(!valid?' disabled':'')+'>'+(survey.index===q.questions.length-1?'Завершить опросник':'Дальше')+icon('arrow')+'</button>'+
      '<p class="survey-choice-hint">Один ответ. Его можно изменить, вернувшись назад.</p>'+act('Остановиться и удалить ответы','catalog','text-button')+'</div></div>');
  }

  function surveyNext() {
    const q=currentSurvey();
    if(!q || state.screen!=='survey-question')return;
    const question=q.questions[survey.index];
    if(!question.options.some(o=>o.id===survey.answers[question.id]))return;
    if(q.safety?.type==='self_harm' && question.id===q.safety.item_id && ENGINE.safetySignal(q,survey.answers)) {
      survey.resumeIndex=survey.index+1;surveyScreen('survey-support');return;
    }
    if(survey.index<q.questions.length-1){survey.index++;surveyScreen('survey-question');return;}
    if(q.safety?.type==='optional_question'){surveyScreen('survey-safety');return;}
    surveyScreen('survey-result');
  }

  function supportMarkup(text) {
    return '<section class="support-panel"><p class="eyebrow">СНАЧАЛА О ПОДДЕРЖКЕ</p><div>'+paragraphs(text)+'</div></section>';
  }

  function renderSurveySupport() {
    const q=currentSurvey();
    const signal=q && ENGINE.safetySignal(q,survey.answers);
    if(!signal){surveyScreen('survey-question');return;}
    setHtml('<div class="survey-scene"><h2>Сейчас важнее<br><em>поддержка.</em></h2>'+supportMarkup(signal.text)+
      '<p class="survey-notice">Вы можете закончить здесь. Продолжать опросник необязательно.</p><div class="action-stack">'+act('Остановиться и удалить ответы','catalog','primary')+
      act('Продолжить, если сейчас удобно','survey-support-continue','secondary')+'</div></div>');
  }

  function ordinaryResultMarkup(q,result,includePlan=true) {
    const lines=ENGINE.reflectionLines(q,survey.answers);
    const report=result.expanded_report, rich=result.rich_report;
    const list=(heading,items,tag='ul',note='')=>items.length?'<section class="result-recommendations"><h3>'+heading+'</h3>'+(note?'<p class="survey-notice">'+esc(note)+'</p>':'')+'<'+tag+'>'+items.map(t=>'<li>'+esc(t)+'</li>').join('')+'</'+tag+'></section>':'';
    const section=(heading,text)=>'<section class="result-recommendations"><h3>'+heading+'</h3><div class="survey-description">'+paragraphs(text)+'</div></section>';
    const body='<h2 class="survey-result-title">'+esc(report.heading)+'</h2>'+
      section('🌿 Что означает результат',report.meaning)+section('Как это может отражаться на жизни',report.context)+
      list('💭 Возможно, вам знакомы такие ситуации',rich.situations,'ul','Это примеры для размышления, а не утверждения о вас.')+
      list('🔎 Что видно по вашим ответам',lines)+list('✨ Что можно сделать',report.steps,'ol')+
      section('Когда стоит обратиться за поддержкой',report.support)+
      '<p class="survey-notice">'+(q.id==='relationships'?'Авторский опросник для размышления. Диапазоны не являются клиническими нормами.':'Это автоматическая расшифровка ответов, не диагноз и не индивидуальный план лечения.')+'</p>';
    if(!includePlan)return body;
    return body+'<section class="rich-plan"><p class="eyebrow">ПРОДОЛЖЕНИЕ РАЗБОРА</p><h2>🌱 Как применить это<br>в обычной жизни</h2><p class="lead">Не обязательно пробовать всё. Выберите то, что подходит вам сейчас.</p>'+
      rich.routine.map(x=>'<div class="rich-plan-item"><h3>'+esc(x.label)+'</h3><p>'+esc(x.text)+'</p></div>').join('')+'</section>'+
      section('🗓 На ближайшую неделю',rich.week)+section('Что не нужно требовать от себя',rich.avoid)+section('💬 Вопрос к себе',rich.question)+
      '<section class="rich-summary"><h3>Коротко о главном</h3><p>'+esc(rich.summary)+'</p><small>Общие идеи для саморефлексии, не индивидуальное назначение.</small></section>';
  }

  function renderSurveySafety() {
    const q=currentSurvey();
    const safety=q?.safety;
    if(safety?.type!=='optional_question'){surveyScreen('survey-result');return;}
    const evaluated=currentEvaluation();
    if(!evaluated?.complete){surveyScreen('survey-question');return;}
    setHtml('<div class="survey-scene"><p class="eyebrow"><span class="dash"></span>ВАШ ИТОГ</p>'+
      '<p class="result-questionnaire-name">'+esc(q.title)+'</p><div class="result-score"><strong>'+evaluated.score+'</strong><span>из '+evaluated.maximum+' баллов</span></div>'+
      ordinaryResultMarkup(q,evaluated.result,false)+'<p class="survey-notice">Это опросник для размышления, а не оценка партнёра. По желанию — один вопрос о безопасности. Затем покажем практические рекомендации; вопрос можно пропустить.</p>'+
      '<p class="eyebrow">ПО ЖЕЛАНИЮ</p>'+
      '<h2 class="safety-heading">'+esc(safety.text)+'</h2><p class="survey-notice">Этот ответ не влияет на балл и никому не передаётся. Можно не отвечать.</p>'+
      '<div class="action-stack safety-options">'+safety.options.map(o=>'<button type="button" class="secondary" data-action="survey-safety-answer" data-value="'+esc(o.id)+'">'+esc(o.label)+'</button>').join('')+'</div>'+act('Остановиться и удалить ответы','catalog','text-button')+'</div>');
  }

  function currentEvaluation() {
    const q=currentSurvey();
    return q?ENGINE.evaluate(q,survey.answers):null;
  }

  function renderSurveyResult() {
    const q=currentSurvey();
    const evaluated=currentEvaluation();
    if(!evaluated?.complete){
      if(q){survey.index=q.questions.findIndex(question=>evaluated.missing.includes(question.id));surveyScreen('survey-question');}
      else resetAll();
      return;
    }
    const signal=ENGINE.safetySignal(q,survey.answers);
    const relationshipSafety=q.safety?.type==='optional_question' && survey.safetyChoice===q.safety.trigger_option;
    const canInvite=contact() && !relationshipSafety && !(signal && q.safety?.suppress_routine_invitation_on_trigger);
    const result=evaluated.result;
    let body='';
    if(relationshipSafety) body='<p class="survey-notice">Число баллов не отменяет важность вашей безопасности. Обычные рекомендации о разговоре с партнёром здесь не показаны.</p>';
    else if(signal) body='<p class="survey-notice">Общая сумма не отменяет важность отмеченных мыслей. Ориентируйтесь прежде всего на рекомендации о поддержке выше.</p>';
    else body=ordinaryResultMarkup(q,result,true);
    setHtml('<div class="survey-scene survey-result"><p class="eyebrow"><span class="dash"></span>ВАШ ИТОГ</p>'+
      (signal?supportMarkup(signal.text):relationshipSafety?supportMarkup(q.safety.response):'')+
      '<p class="result-questionnaire-name">'+esc(q.title)+'</p><div class="result-score"><strong>'+evaluated.score+'</strong><span>из '+evaluated.maximum+' баллов</span></div>'+body+
      '<p class="survey-notice">'+esc(q.notice)+'</p><div class="action-stack">'+act('Сохранить или поделиться итогом','survey-share','primary','download')+'</div>'+
      (canInvite?'<section class="result-invitation"><h3>Можно обсудить с Катей</h3><p>'+esc(q.invitation.text)+'</p>'+act('Знакомство на 15 минут','survey-contact','secondary')+'<small>Откроется черновик сообщения. Результат к нему не прикрепляется, время встречи вы согласуете в диалоге.</small></section>':'')+
      '<div class="result-secondary-actions">'+act('Вернуться к ответам','survey-edit','text-button')+act('Завершить и удалить ответы','catalog','text-button')+'</div></div>');
  }

  function shareSummary() {
    const q=currentSurvey();const evaluated=currentEvaluation();
    return evaluated?.complete?q.title+'\nИтоговый балл: '+evaluated.score+' из '+evaluated.maximum+'\nЭто результат самооценки, не диагноз.':null;
  }

  function renderSurveyShare() {
    const summary=shareSummary();const q=currentSurvey();
    if(!summary || !q){surveyScreen('survey-result');return;}
    const signal=ENGINE.safetySignal(q,survey.answers);
    const canContact=contact() && !(signal && q.safety?.suppress_routine_invitation_on_trigger) && !(q.safety?.type==='optional_question' && survey.safetyChoice===q.safety.trigger_option);
    setHtml('<div class="survey-scene"><p class="eyebrow"><span class="dash"></span>ВЫ РЕШАЕТЕ, ЧЕМ ПОДЕЛИТЬСЯ</p><h2>Только<br><em>краткий итог.</em></h2>'+
      '<p class="lead">Вот весь текст, который попадёт в файл или сообщение. В нём нет ваших ответов и имени.</p><pre class="share-preview">'+esc(summary)+'</pre>'+
      (canContact?'<p class="survey-notice">Если отправите сообщение, Катя увидит итог и ваш профиль Telegram. Отдельные ответы не передаются.</p>':'')+
      '<div class="action-stack">'+act('Сохранить TXT на устройство','survey-download','primary','download')+
      (typeof navigator.share==='function'?act('Поделиться через устройство','survey-native-share','secondary'):'')+
      (canContact?act('Открыть диалог с Катей с этим итогом','survey-send-result','secondary'):'')+
      act('Вернуться к результату','survey-share-back','text-button')+'</div>'+
      '<p class="survey-privacy">Ничего не отправляется автоматически. В Telegram откроется черновик, который вы сможете изменить или удалить. Для отправки нужно нажать кнопку в самом Telegram.</p>'+
      (signal?'<p class="survey-notice">Не откладывайте живую поддержку ради отправки результата. Этот сервис не отслеживает сообщения о риске в реальном времени.</p>':'')+'</div>');
  }

  function openKatyaDraft(text) {
    const c=contact();if(!c)return;
    // The sensitive summary is only placed in a URL after the explicit preview/consent click.
    const url='https://t.me/'+c.username+'?text='+encodeURIComponent(text);
    try {
      if(tg && typeof tg.openTelegramLink==='function'){tg.openTelegramLink(url);return;}
    } catch {}
    const link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.click();
  }

  function downloadSurvey() {
    const summary=shareSummary();if(!summary || state.screen!=='survey-share')return;
    const blob=new Blob(['\ufeff'+summary+'\n'],{type:'text/plain;charset=utf-8'});
    const url=URL.createObjectURL(blob);
    const link=document.createElement('a');link.href=url;link.download='katya-'+survey.id+'-result.txt';
    document.body.appendChild(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    showToast('Файл подготовлен. Проверьте загрузки устройства.');
  }

  function surveyBack() {
    if(state.screen==='survey-share'){surveyScreen('survey-result');return;}
    if(state.screen==='survey-result'){
      if(currentSurvey()?.safety?.type==='optional_question')surveyScreen('survey-safety');
      else {survey.index=currentSurvey().questions.length-1;surveyScreen('survey-question');}
      return;
    }
    if(state.screen==='survey-support'){surveyScreen('survey-question');return;}
    if(state.screen==='survey-safety'){survey.index=currentSurvey().questions.length-1;surveyScreen('survey-question');return;}
    if(state.screen==='survey-question'){
      if(survey.index>0){survey.index--;surveyScreen('survey-question');}
      else surveyScreen('survey-intro');
      return;
    }
    requestCatalogue();
  }

  function handleSurvey(action,value) {
    if(action==='catalog'){requestCatalogue();return true;}
    if(action==='catalogue-retry'){loadCatalogue();return true;}
    if(action==='all-products'){entryMode='all';resetAll();return true;}
    if(action==='mac'){
      resetAll();state.history=[{screen:'catalog',index:0,steps:[...initialSteps]}];state.screen='intro';render();return true;
    }
    if(action==='survey-open'){openSurvey(value);return true;}
    if(!action.startsWith('survey-'))return false;
    const q=currentSurvey();if(!q)return true;
    if(action==='survey-begin'){survey.index=0;surveyScreen('survey-question');}
    if(action==='survey-next')surveyNext();
    if(action==='survey-support-continue' && state.screen==='survey-support'){
      survey.index=survey.resumeIndex;survey.resumeIndex=null;
      surveyScreen(survey.index<q.questions.length?'survey-question':'survey-result');
    }
    if(action==='survey-safety-answer' && state.screen==='survey-safety' && q.safety.options.some(o=>o.id===value)){
      survey.safetyChoice=value;surveyScreen('survey-result');
    }
    if(action==='survey-edit'){survey.index=0;survey.safetyChoice=null;surveyScreen('survey-question');}
    if(action==='survey-share' && state.screen==='survey-result')surveyScreen('survey-share');
    if(action==='survey-share-back')surveyScreen('survey-result');
    if(action==='survey-download')downloadSurvey();
    if(action==='survey-send-result' && state.screen==='survey-share' && shareSummary())openKatyaDraft(shareSummary());
    if(action==='survey-contact' && state.screen==='survey-result')openKatyaDraft('Здравствуйте! Хочу записаться на бесплатное знакомство на 15 минут.');
    if(action==='survey-native-share' && state.screen==='survey-share' && shareSummary() && typeof navigator.share==='function'){
      try {Promise.resolve(navigator.share({text:shareSummary()})).catch(error=>{if(error?.name!=='AbortError')showToast('Не удалось открыть меню. Можно сохранить итог в TXT.');});}
      catch {showToast('Можно сохранить итог в TXT.');}
    }
    return true;
  }

  function handle(action,value) {
    haptic();
    if(handleSurvey(action,value))return;
    if(action==='start'){go('deck');return;}
    if(action==='card'){
      const card=Number(value);
      if(!cards.some(x=>x.id===card))return;
      if(state.card!==card){state.notes={};state.phrase='';invalidateImage();}
      state.card=card;go('reveal');return;
    }
    if(action==='begin'){state.index=0;go('question');return;}
    if(action==='hint'){state.hintOpen=!state.hintOpen;renderQuestion();return;}
    if(action==='view-card'){showCardOverlay();return;}
    if(action==='back'){back();return;}
    if(action==='next'){
      if(state.index<state.steps.length-1){
        state.history.push({screen:'question',index:state.index,steps:[...state.steps]});
        state.index++;state.hintOpen=false;render();
      }else if(state.steps.length===initialSteps.length)go('depth');
      else go('closing');
      return;
    }
    if(action==='deeper'){
      state.steps=[...initialSteps,...deeperSteps];
      state.index=initialSteps.length;
      go('question');
      return;
    }
    if(action==='finish'){go('closing');return;}
    if(action==='complete'){go('result');return;}
    if(action==='download'){downloadCard();return;}
    if(action==='share'){shareCard();return;}
    if(action==='preview-image'){previewCard();return;}
  }

  function updatePhrase(el) {
    state.phrase=el.value.slice(0,110);
    invalidateImage();
    const text=document.getElementById('live-phrase');
    if(text)text.textContent=state.phrase.trim()||chosen().title;
    const label=document.getElementById('live-caption');
    if(label)label.textContent=state.phrase.trim()?'МОЯ МЫСЛЬ':'МОЯ КАРТА';
    scheduleCardRender();
  }

  ROOT.addEventListener('click',event=>{
    const b=event.target.closest('[data-action]');
    if(!b)return;
    handle(b.dataset.action,b.dataset.value||'');
  });

  ROOT.addEventListener('input',event=>{
    const target=event.target;
    if(target.id==='personal-phrase')updatePhrase(target);
    if(target.dataset && target.dataset.note!==undefined) {
      const n=Number(target.dataset.note);
      if(Number.isInteger(n)&&n>=0&&n<questions.length)state.notes[n]=target.value.slice(0,280);
    }
  });

  ROOT.addEventListener('change',event=>{
    const target=event.target;
    if(target.name!=='survey-answer' || state.screen!=='survey-question')return;
    const q=currentSurvey();const question=q?.questions[survey.index];
    if(!question?.options.some(o=>o.id===target.value))return;
    survey.answers[question.id]=target.value;
    ROOT.querySelectorAll('.survey-option').forEach(label=>label.classList.toggle('selected',label.querySelector('input').checked));
    ROOT.querySelector('[data-action="survey-next"]').disabled=false;
    if(q.safety?.type==='self_harm' && question.id===q.safety.item_id && ENGINE.safetySignal(q,survey.answers)) {
      survey.resumeIndex=survey.index+1;surveyScreen('survey-support');
    }
  });

  BACK.addEventListener('click',back);
  HOME.addEventListener('click',requestCatalogue);
  window.addEventListener('keydown',e=>{
    if(e.key==='Escape'){
      if(document.getElementById('leave-dialog')){
        e.preventDefault();closeLeaveDialog();HOME.focus({preventScroll:true});
      }else if(document.getElementById('save-image-overlay')){
        e.preventDefault();closeSavePreview();
      }else if(document.getElementById('card-zoom-overlay')){e.preventDefault();closeCardOverlay();}
      else if(state.history.length){e.preventDefault();back();}
    }
  });
  function initializeTelegram() {
    if (telegramInitialized) return;
    const instance = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
    if (!instance) return;
    tg = instance;
    telegramInitialized = true;
    try {
      tg.ready();
      tg.expand();
      if(typeof tg.setHeaderColor==='function')tg.setHeaderColor('#f6f2eb');
      if(typeof tg.setBackgroundColor==='function')tg.setBackgroundColor('#f6f2eb');
      if(tg.BackButton)tg.BackButton.onClick(back);
    } catch(e){console.warn('Telegram UI not initialized',e);}
  }
  const telegramSdkScript = document.getElementById('telegram-sdk');
  if(telegramSdkScript) telegramSdkScript.addEventListener('load',initializeTelegram,{once:true});
  initializeTelegram();

  window.__KATYA_DEMO__={
    version:APP_VERSION,
    state:()=>({screen:state.screen,card:state.card,steps:[...state.steps],index:state.index,
                noteCount:Object.values(state.notes).filter(x=>x.trim()).length,imageReady:!!state.imageBlob,
                surveyId:survey.id,surveyIndex:survey.index,answerCount:Object.keys(survey.answers).length,
                catalogueStatus}),
    reset:resetAll
  };
  if(entryMode==='mac') {state.screen='intro';state.history=[{screen:'catalog',index:0,steps:[...initialSteps]}];}
  if(entryMode==='card'){
    const id=Number(params.get('card'));
    if(cards.some(c=>c.id===id)){state.card=id;state.screen='result';}
    else entryMode='all';
  }
  render();
  loadCatalogue();
})();
