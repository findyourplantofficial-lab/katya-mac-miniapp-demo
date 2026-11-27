'use strict';

/* Generic scoring only. All questions, weights and bands come from the shared catalogue. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.KatyaQuestionnaires = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function validateCatalogue(data) {
    if (!data || data.schema_version !== 1 || !Array.isArray(data.questionnaires)) throw new Error('Unsupported questionnaire catalogue');
    const identifiers = new Set();
    for (const item of data.questionnaires) {
      if (!item || typeof item.id !== 'string' || identifiers.has(item.id)) throw new Error('Invalid questionnaire identifier');
      identifiers.add(item.id);
      if (!item.title || !Array.isArray(item.questions) || !item.questions.length || !Array.isArray(item.results)) throw new Error('Incomplete questionnaire');
      const qids = new Set();
      for (const q of item.questions) {
        if (!q.id || qids.has(q.id) || !Array.isArray(q.options) || q.options.length < 2) throw new Error('Invalid question');
        qids.add(q.id);
        const optionIds = new Set();
        for (const option of q.options) {
          if (typeof option.id !== 'string' || optionIds.has(option.id) || typeof option.label !== 'string' || !Number.isInteger(option.score) || option.score < 0) throw new Error('Invalid answer option');
          optionIds.add(option.id);
        }
      }
      const min = item.questions.reduce((n, q) => n + Math.min(...q.options.map(o => o.score)), 0);
      const max = item.questions.reduce((n, q) => n + Math.max(...q.options.map(o => o.score)), 0);
      for (let score = min; score <= max; score++) {
        if (item.results.filter(r => Number.isInteger(r.min) && Number.isInteger(r.max) && score >= r.min && score <= r.max).length !== 1) throw new Error('Ambiguous result ranges');
      }
      if (item.safety && item.safety.type === 'self_harm' && !qids.has(item.safety.item_id)) throw new Error('Unknown safety question');
    }
    for (const id of ['bdi2', 'gad7', 'relationships']) if (!identifiers.has(id)) throw new Error('Missing questionnaire');
    return data;
  }

  function evaluate(questionnaire, answers) {
    const missing = [];
    let score = 0;
    let maximum = 0;
    for (const q of questionnaire.questions) {
      const selected = q.options.find(o => o.id === answers[q.id]);
      maximum += Math.max(...q.options.map(o => o.score));
      if (!selected) missing.push(q.id);
      else score += selected.score;
    }
    if (missing.length) return { complete: false, missing, score: null, maximum, result: null };
    const result = questionnaire.results.find(r => score >= r.min && score <= r.max);
    if (!result) throw new Error('No matching result');
    return { complete: true, missing: [], score, maximum, result };
  }

  function reflectionLines(q, answers) {
    const rows=q.questions.map(item=>({id:item.id,score:item.options.find(o=>o.id===answers[item.id])?.score,topic:q.reflection_topics?.[item.id]})).filter(x=>Number.isInteger(x.score)&&x.topic);
    if(!rows.length)return [];
    const lines=[];
    if(q.id==='relationships'){
      for(const [lo,hi,label] of [[3,3,'Наиболее устойчивые стороны'],[2,2,'Скорее есть опора'],[0,1,'Что сейчас может требовать внимания']]){
        const items=rows.filter(x=>x.score>=lo&&x.score<=hi).map(x=>x.topic.label);
        if(items.length)lines.push(label+': '+items.join(', ')+'.');
      }
      const weak=rows.filter(x=>x.score<3).sort((a,b)=>a.score-b.score);
      const strong=rows.filter(x=>x.score>=2).sort((a,b)=>b.score-a.score);
      const focus=[];
      if(weak.length)focus.push(weak[0]);
      if(strong.length&&!focus.includes(strong[0]))focus.push(strong[0]);
      for(const row of [...rows].sort((a,b)=>a.score-b.score)){
        if(focus.length>=3)break;
        if(!focus.includes(row))focus.push(row);
      }
      for(const {score,topic:t} of focus){
        const label=['полное несогласие','скорее несогласие','скорее согласие','полное согласие'][score];
        lines.push(t.label.charAt(0).toUpperCase()+t.label.slice(1)+' ('+label+'). '+t.detail);
      }
      if(weak.length)lines.push('Ваш небольшой шаг: '+weak[0].topic.step);
      else lines.push('Все восемь ответов высокие. Не нужно искусственно искать недостатки; отметьте, что поддерживает вас.');
    }else{
      const marked=rows.filter(x=>x.score>0&&!(q.id==='bdi2'&&x.id==='q9')).sort((a,b)=>b.score-a.score);
      if(!marked.length)return ['По этим ответам отдельных отмеченных симптомов не выделилось. Это не исключает трудностей, о которых опросник не спрашивал.'];
      lines.push('Отмечены проявления по '+marked.length+' из '+rows.length+' вопросов. Ниже — примеры тем с наиболее высокими отметками; при одинаковом балле порядок не означает большую важность.');
      for(const {score,topic:t} of marked.slice(0,3)){
        const label=q.id==='gad7'?['','несколько дней','более недели','почти каждый день'][score]:'выбранный ответ: '+score+' из 3';
        lines.push(t.label.charAt(0).toUpperCase()+t.label.slice(1)+' ('+label+'). '+t.detail);
      }
      if(marked.length>3)lines.push('Другие отмеченные темы: '+marked.slice(3).map(x=>x.topic.label).join(', ')+'.');
      const quiet=rows.filter(x=>x.score===0&&!(q.id==='bdi2'&&x.id==='q9')).slice(0,3).map(x=>x.topic.label);
      if(quiet.length)lines.push('Что по ответам сейчас не отмечено: '+quiet.join(', ')+'. Это только отдельные пункты опросника, не общая оценка благополучия.');
      lines.push('Ваш небольшой шаг: '+marked[0].topic.step);
    }
    return lines;
  }

  function safetySignal(questionnaire, answers) {
    const rule = questionnaire.safety;
    if (!rule || rule.type !== 'self_harm') return null;
    const question = questionnaire.questions.find(q => q.id === rule.item_id);
    const option = question && question.options.find(o => o.id === answers[question.id]);
    if (!option || option.score < rule.threshold_score) return null;
    const urgent = option.score >= rule.urgent_threshold_score;
    return { urgent, text: urgent ? rule.urgent_text : rule.text };
  }

  function minutesLabel(item) {
    const time = item.estimated_minutes || {};
    return time.min === time.max ? `около ${time.min} минут` : `${time.min}–${time.max} минут`;
  }

  return { validateCatalogue, evaluate, safetySignal, minutesLabel, reflectionLines };
});
