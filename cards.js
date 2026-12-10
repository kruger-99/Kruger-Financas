'use strict';
(()=>{
 const key='kruger-financas-cartoes-v1';
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const money=v=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(v/100);
 const localDate=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
 const dateOK=s=>/^\d{4}-\d{2}-\d{2}$/.test(s||'')&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
 const monthOK=s=>/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(s||'');
 const displayDate=s=>s?esc(s.split('-').reverse().join('/')):'—';
 const monthAt=(start,offset)=>{const [y,m]=start.split('-').map(Number),n=m-1+offset;return (y+Math.floor(n/12))+'-'+String(n%12+1).padStart(2,'0');};
 const monthText=s=>esc(s.split('-').reverse().join('/'));
 const parseCents=s=>{if(!/^\d{1,9}[.,]?\d{0,2}$/.test(s)||!/^(?:\d{1,9})(?:[.,]\d{1,2})?$/.test(s))return 0;const [a,b='']=s.split(/[.,]/);return Number(a)*100+Number(b.padEnd(2,'0'));};
 function rawLoad(){const raw=localStorage.getItem(key);if(!raw)return {cards:[],purchases:[]};const x=JSON.parse(raw);if(!x||!Array.isArray(x.cards)||!Array.isArray(x.purchases))throw Error('Cadastro inválido');return x;}
 function load(){const s=rawLoad();s.subscriptions??=[];return s;}
 function generate(month){const s=load();let changed=false;for(const a of s.subscriptions){if(!a.active)continue;const c=s.cards.find(x=>x.id===a.cardId);if(!c)continue;for(let i=0;i<1200;i+=a.frequency==='yearly'?12:1){const m=monthAt(a.start.slice(0,7),i);if(m>monthAt(month,1))break;const date=m+'-'+String(dayIn(m,+a.start.slice(8))).padStart(2,'0');if(date<a.effective||a.end&&date>a.end)continue;const firstMonth=suggestedMonth(date,c);if(!firstMonth||firstMonth>month)continue;const id='sub-'+a.id+'-'+m;if(s.purchases.some(p=>p.id===id)||a.skipped?.includes(m))continue;s.purchases.push({id,cardId:a.cardId,scope:a.scope,label:a.label,date,total:a.total,count:1,firstMonth,paid:{},subscriptionId:a.id});changed=true;}}if(changed)localStorage.setItem(key,JSON.stringify(s));return s;}
 const sum=(a,fn)=>a.reduce((n,x)=>n+fn(x),0);
 const historical='historico';
 const validDay=n=>Number.isInteger(n)&&n>=1&&n<=31;
 const dayIn=(m,d)=>Math.min(d,new Date(Number(m.slice(0,4)),Number(m.slice(5,7)),0).getDate());
 function suggestedMonth(date,c){if(!dateOK(date)||!validDay(c?.closingDay)||!validDay(c?.dueDay))return '';const m=date.slice(0,7),close=monthAt(m,Number(date.slice(8))>=dayIn(m,c.closingDay)?1:0);return monthAt(close,c.dueDay<=c.closingDay?1:0);}
 const cardFields=c=>`<label>Nome do cartão<input name="name" required maxlength="60" value="${esc(c?.name||'')}"></label><label>Dia de fechamento<input name="closingDay" type="number" min="1" max="31" value="${esc(c?.closingDay||'')}"></label><label>Dia de vencimento<input name="dueDay" type="number" min="1" max="31" value="${esc(c?.dueDay||'')}"></label><p>Compras no dia do fechamento são sugeridas para o ciclo seguinte. Ajuste a primeira fatura conforme o banco. Alterações não mudam compras antigas.</p>`;

 const installments=p=>Array.from({length:p.count},(_,i)=>({i,month:monthAt(p.firstMonth,i),cents:Math.floor(p.total/p.count)+(i<p.total%p.count?1:0),paidAt:p.paid?.[i]||''}));
 const scopes={pessoal:'Pessoal',pj:'Engenharia',imoveis:'Imóveis e Prédios'};
 const scopeName=p=>Object.hasOwn(scopes,p.scope)?scopes[p.scope]:'Área não informada';
 function breakdown(month,cardId='all'){
  let state;try{state=generate(month);}catch{return '<div class="card"><h2>Faturas dos cartões</h2><p>Não foi possível ler os cartões neste navegador.</p></div>';}
  const slices=state.purchases.filter(p=>cardId==='all'||p.cardId===cardId).flatMap(p=>installments(p).filter(x=>x.month===month).map(x=>({...x,scope:p.scope,count:p.count})));
  const subtotals=[['Total',slices],['Pessoal',slices.filter(x=>x.scope==='pessoal')],['PJ',slices.filter(x=>x.scope==='pj')],['Imóveis e Prédios',slices.filter(x=>x.scope==='imoveis')],['Área não informada',slices.filter(x=>!Object.hasOwn(scopes,x.scope))]];
  return `<div class="card"><h2>Faturas dos cartões no mês</h2><p>Mostra cada parcela na sua fatura. Os valores são integrados ao caixa geral sem criar lançamentos duplicados.</p><div class="scroll"><table><thead><tr><th>Área</th><th>Total</th><th>À vista</th><th>Parcelado</th></tr></thead><tbody>${subtotals.map(([label,list])=>{const cash=sum(list.filter(x=>x.count===1),x=>x.cents),split=sum(list.filter(x=>x.count>1),x=>x.cents);return `<tr><th scope="row">${label}</th><td>${money(cash+split)}</td><td>${money(cash)}</td><td>${money(split)}</td></tr>`;}).join('')}</tbody></table></div></div>`;
 }
 let selected='all';
 function render(root,month){
  let state;
  try{state=generate(month);}catch{root.innerHTML='<div class="card" role="alert">Não foi possível ler os dados dos cartões. Nenhum cadastro foi sobrescrito.</div>';return;}
  const {cards,purchases}=state, byCard=id=>cards.find(c=>c.id===id);
  if(!byCard(selected))selected='all';
  const visible=purchases.filter(p=>selected==='all'||p.cardId===selected);
  const rows=visible.flatMap(p=>installments(p).filter(i=>i.month===month).map(i=>({...i,p}))).sort((a,b)=>a.p.date.localeCompare(b.p.date)||a.p.label.localeCompare(b.p.label));
  const total=sum(rows,r=>r.cents), paid=sum(rows.filter(r=>r.paidAt),r=>r.cents);
  const future=sum(visible.flatMap(installments).filter(r=>r.month>month&&!r.paidAt),r=>r.cents);
  const opts=cards.map(c=>`<option value="${esc(c.id)}" ${selected===c.id?'selected':''}>${esc(c.name)}</option>`).join('');
  root.innerHTML=`<div class="card"><div class="toolbar"><label>Cartão<select id="credit-filter"><option value="all">Todos os cartões</option>${opts}</select></label><button id="new-card">Cadastrar cartão</button>${cards.length?'<button id="edit-card">Editar cartão</button>':''}</div><p>O mês de referência é o mês da fatura. As parcelas aparecem automaticamente nos calendários e indicadores das áreas.</p></div>
  <div class="stats"><div class="card">Total da fatura<strong data-card-total>${money(total)}</strong></div><div class="card">Pago na fatura<strong>${money(paid)}</strong></div><div class="card">Pendente na fatura<strong>${money(total-paid)}</strong></div><div class="card">Parcelas futuras em aberto<strong>${money(future)}</strong></div></div>
  ${subscriptionHTML(state)}
  ${breakdown(month,selected)}
  ${cards.length?`<div class="card"><h2>Nova compra</h2><form id="credit-purchase"><label>Cartão da compra<select name="cardId" required><option value="">Selecione</option>${opts}</select></label><label>Área da compra<select name="scope"><option value="pessoal">Pessoal</option><option value="pj">Engenharia</option><option value="imoveis">Imóveis e Prédios</option></select></label><label>Descrição<input name="label" maxlength="180" required></label><label>Data da compra<input name="date" type="date" value="${localDate()}" required></label><label>Valor total (R$)<input name="value" inputmode="decimal" placeholder="0,00" required></label><label>Forma<select name="type"><option value="cash">À vista</option><option value="split">Parcelada</option></select></label><label id="credit-count" hidden>Número de parcelas<input name="count" type="number" min="2" max="120" step="1" value="2"></label><label id="credit-prior" hidden>Parcelas já pagas<input name="priorPaid" type="number" min="0" step="1" value="0" aria-describedby="prior-hint"><small id="prior-hint">Marca as primeiras parcelas como pagas, sem inventar datas.</small></label><label>Primeira fatura<input name="firstMonth" type="month" value="${esc(month)}" required></label><button>Salvar compra</button></form><p id="credit-status" role="status"></p></div>`:'<div class="card"><p>Cadastre o primeiro cartão para lançar compras.</p></div>'}
  <div class="card"><h2>Parcelas da fatura · ${monthText(month)}</h2><div class="scroll"><table><thead><tr><th>Compra</th><th>Cartão</th><th>Parcela</th><th>Valor</th><th>Situação</th><th>Ação</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.p.label)}</td><td>${esc(byCard(r.p.cardId)?.name)}<br><small>${scopeName(r.p)}</small></td><td>${r.i+1}/${r.p.count}</td><td>${money(r.cents)}</td><td>${r.paidAt===historical?'Paga antes do cadastro':r.paidAt?'Paga em '+displayDate(r.paidAt):'Pendente'}</td><td><button class="${r.paidAt?'secondary':''}" data-payment="${esc(r.p.id)}" data-index="${r.i}">${r.paidAt?'Desfazer baixa':'Dar baixa'}</button></td></tr>`).join('')}</tbody></table></div>${rows.length?'':'<p>Nenhuma parcela nesta fatura.</p>'}</div>
  <div class="card"><h2>Compras e parcelas restantes</h2><div class="scroll"><table><thead><tr><th>Compra</th><th>Cartão</th><th>Data</th><th>Total</th><th>Parcelas</th><th>Pagas</th><th>Faltam</th><th>Próxima</th><th>Ação</th></tr></thead><tbody>${visible.map(p=>{const pieces=installments(p), done=pieces.filter(r=>r.paidAt).length, next=pieces.find(r=>!r.paidAt);return `<tr><td>${esc(p.label)}</td><td>${esc(byCard(p.cardId)?.name)}<br><small>${scopeName(p)}</small></td><td>${displayDate(p.date)}</td><td>${money(p.total)}</td><td>${p.count===1?'1 · À vista':p.count+' · Parcelada'}</td><td>${done}</td><td>${p.count-done}</td><td>${next?(next.i+1)+'/'+p.count+' · '+monthText(next.month):'Quitada'}</td><td><div class="toolbar">${next?`<button data-pay-next="${esc(p.id)}">Quitar parcelas</button>`:''}<button class="secondary" data-edit-purchase="${esc(p.id)}">Editar compra</button><button class="secondary" data-remove-purchase="${esc(p.id)}">Excluir compra</button></div></td></tr>`;}).join('')}</tbody></table></div>${visible.length?'':'<p>Nenhuma compra cadastrada.</p>'}</div>`;
  const status=message=>{const n=root.querySelector('#credit-status');if(n)n.textContent=message;};
  const save=(update,onError)=>{
   try{const latest=load(), next=update(latest);localStorage.setItem(key,JSON.stringify(next));return true;}catch(e){onError(e.message||'Não foi possível salvar.');return false;}
  };
  function dialog(title,body,action,onSubmit){
   const d=document.createElement('dialog');d.innerHTML=`<form class="settlement-form"><h2>${esc(title)}</h2>${body}<p role="alert" hidden></p><div class="toolbar"><button class="secondary" type="button">Cancelar</button><button>${esc(action)}</button></div></form>`;
   document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.querySelector('[type="button"]').onclick=()=>d.close();
   d.querySelector('form').onsubmit=e=>{e.preventDefault();const n=d.querySelector('[role="alert"]');const fail=m=>{n.textContent=m;n.hidden=false;};if(onSubmit(new FormData(e.target),fail)){d.close();render(root,month);}};
   d.showModal();
  }
  bindSubscriptions(root,month,state,dialog,save);
  root.querySelector('#credit-filter').onchange=e=>{selected=e.target.value;render(root,month);};
  function editCard(c){dialog(c?'Editar cartão':'Cadastrar cartão',cardFields(c),'Salvar cartão',(d,fail)=>{
   const name=d.get('name').trim(),closingDay=Number(d.get('closingDay')),dueDay=Number(d.get('dueDay')),id=c?.id||crypto.randomUUID();
   if(!name||((closingDay||dueDay)&&(!validDay(closingDay)||!validDay(dueDay)))){fail('Informe o nome e ambos os dias válidos, ou deixe os dois vazios.');return false;}
   const ok=save(s=>{if(s.cards.some(x=>x.id!==id&&x.name.toLocaleLowerCase('pt-BR')===name.toLocaleLowerCase('pt-BR')))throw Error('Já existe um cartão com esse nome.');return {...s,cards:c?s.cards.map(x=>x.id===id?{...x,name,closingDay,dueDay}:x):[...s.cards,{id,name,closingDay,dueDay}]};},fail);if(ok)selected=id;return ok;
  });}
  root.querySelector('#new-card').onclick=()=>editCard();
  const editCardButton=root.querySelector('#edit-card');if(editCardButton)editCardButton.onclick=()=>{if(byCard(selected))editCard(byCard(selected));else dialog('Selecionar cartão',`<label>Cartão<select name="id">${opts}</select></label>`,'Continuar',(d)=>{const c=byCard(d.get('id'));if(c)setTimeout(()=>editCard(c),0);return true;});};
  const form=root.querySelector('#credit-purchase');
  if(form){
   const n=form.elements.count, prior=form.elements.priorPaid, sync=()=>{const split=form.elements.type.value==='split';root.querySelector('#credit-count').hidden=!split;root.querySelector('#credit-prior').hidden=!split;n.disabled=!split;n.required=split;prior.disabled=!split;prior.required=split;prior.max=String(n.valueAsNumber||0);};const suggest=()=>{const m=suggestedMonth(form.elements.date.value,byCard(form.elements.cardId.value));if(m)form.elements.firstMonth.value=m;};form.elements.cardId.addEventListener('change',suggest);form.elements.date.addEventListener('change',suggest);form.elements.type.onchange=sync;n.addEventListener('input',sync);sync();
   form.onsubmit=e=>{
    e.preventDefault();const d=new FormData(form),cardId=d.get('cardId'),scope=d.get('scope'),label=d.get('label').trim(),date=d.get('date'),firstMonth=d.get('firstMonth'),total=parseCents(d.get('value').trim()),count=d.get('type')==='split'?Number(d.get('count')):1;
    if(!byCard(cardId)||!Object.hasOwn(scopes,scope)||!label||!dateOK(date)||!monthOK(firstMonth)||!total||!Number.isInteger(count)||count<1||count>120||total<count){status('Confira o cartão, a data, o valor e o número de parcelas.');return;}
    const priorPaid=d.get('type')==='split'?Number(d.get('priorPaid')):0;
    if(!Number.isInteger(priorPaid)||priorPaid<0||priorPaid>count){status('As parcelas já pagas não podem exceder o total da compra.');return;}
    if(firstMonth<date.slice(0,7)){status('A primeira fatura não pode ser anterior ao mês da compra.');return;}
    if(!save(s=>{if(!s.cards.some(c=>c.id===cardId))throw Error('Cartão não encontrado.');return {...s,purchases:[...s.purchases,{id:crypto.randomUUID(),cardId,scope,label,date,total,count,firstMonth,paid:Object.fromEntries(Array.from({length:priorPaid},(_,i)=>[i,historical]))}]};},status))return;
    selected=cardId;render(root,month);status('Compra cadastrada. As parcelas aparecem nos meses de cada fatura.');
   };
  }
  root.querySelectorAll('[data-payment]').forEach(button=>button.onclick=()=>{
   const {payment:id,index:indexValue}=button.dataset,i=Number(indexValue),p=purchases.find(x=>x.id===id),piece=p&&installments(p)[i];if(!piece)return;
   if(piece.paidAt&&!confirm('Desfazer a baixa desta parcela?'))return;
   const change=(date,fail)=>save(s=>{const found=s.purchases.find(x=>x.id===id);if(!found||i<0||i>=found.count)throw Error('Parcela não encontrada.');const paid={...found.paid};if(date){if(paid[i])throw Error('A parcela já está paga.');paid[i]=date;}else delete paid[i];return {...s,purchases:s.purchases.map(x=>x.id===id?{...x,paid}:x)};},fail);
   if(piece.paidAt){if(change('',status))render(root,month);return;}
   dialog('Dar baixa na parcela',`<p>${esc(p.label)} · ${i+1}/${p.count} · ${money(piece.cents)}</p><label>Data do pagamento<input name="paidAt" type="date" value="${localDate()}" max="${localDate()}" required></label>`,'Confirmar baixa',(d,fail)=>{const date=d.get('paidAt');if(!dateOK(date)||date>localDate()){fail('Informe uma data válida.');return false;}return change(date,fail);});
  });
  root.querySelectorAll('[data-pay-next]').forEach(button=>button.onclick=()=>{
   const id=button.dataset.payNext,p=purchases.find(x=>x.id===id);if(!p)return;
   const pending=installments(p).filter(x=>!x.paidAt);if(!pending.length)return;
   dialog('Quitar parcelas',`<p>${esc(p.label)} · ${pending.length} pendente(s)</p><label>Quantas próximas parcelas foram pagas?<input name="quantity" type="number" min="1" max="${pending.length}" step="1" value="1" required></label><p id="credit-batch-preview" aria-live="polite"></p><label>Data do pagamento<input name="paidAt" type="date" value="${localDate()}" max="${localDate()}" required></label>`,'Registrar quitação',(d,fail)=>{
    const date=d.get('paidAt'),n=Number(d.get('quantity'));
    if(!dateOK(date)||date>localDate()||!Number.isInteger(n)||n<1||n>pending.length){fail('Confira a data e a quantidade de parcelas.');return false;}
    const picked=pending.slice(0,n).map(x=>x.i);
    return save(s=>{const current=s.purchases.find(x=>x.id===id);
     if(!current||picked.some(i=>i>=current.count||current.paid?.[i]))throw Error('As parcelas mudaram. Feche e confira as parcelas pendentes.');
     const paid={...current.paid};for(const i of picked)paid[i]=date;
     return {...s,purchases:s.purchases.map(x=>x.id===id?{...x,paid}:x)};
    },fail);
   });
   const q=document.querySelector('dialog [name="quantity"]'), summary=document.querySelector('#credit-batch-preview');
   const preview=()=>{const n=q.valueAsNumber,items=Number.isInteger(n)&&n>=1&&n<=pending.length?pending.slice(0,n):[];summary.textContent=items.length?'Parcelas '+items.map(x=>(x.i+1)+'/'+p.count).join(', ')+' · '+money(sum(items,x=>x.cents)):'';};
   q.addEventListener('input',preview);preview();
  });
  root.querySelectorAll('[data-edit-purchase]').forEach(button=>button.onclick=()=>{
   const p=purchases.find(x=>x.id===button.dataset.editPurchase);if(!p)return;
   dialog('Editar compra',`<label>Cartão<select name="cardId">${cards.map(c=>`<option value="${esc(c.id)}" ${c.id===p.cardId?'selected':''}>${esc(c.name)}</option>`).join('')}</select></label><label>Área<select name="scope"><option value="pessoal" ${p.scope==='pessoal'?'selected':''}>Pessoal</option><option value="pj" ${p.scope==='pj'?'selected':''}>Engenharia</option><option value="imoveis" ${p.scope==='imoveis'?'selected':''}>Imóveis e Prédios</option></select></label><label>Descrição<input name="label" required maxlength="180" value="${esc(p.label)}"></label><label>Data da compra<input name="date" type="date" required value="${esc(p.date)}"></label><label>Valor total (R$)<input name="value" required value="${(p.total/100).toFixed(2)}"></label><label>Número de parcelas<input name="count" type="number" min="1" max="120" required value="${p.count}"></label><label>Primeira fatura<input name="firstMonth" type="month" required value="${esc(p.firstMonth)}"></label><p>As baixas serão preservadas pelo número da parcela. Se reduzir o número de parcelas, baixas excedentes serão removidas somente mediante confirmação.</p>`,'Salvar alterações',(d,fail)=>{
    const cardId=d.get('cardId'),scope=d.get('scope'),label=d.get('label').trim(),date=d.get('date'),firstMonth=d.get('firstMonth'),total=parseCents(d.get('value').trim()),count=Number(d.get('count'));
    if(!byCard(cardId)||!Object.hasOwn(scopes,scope)||!label||!dateOK(date)||!monthOK(firstMonth)||firstMonth<date.slice(0,7)||!total||!Number.isInteger(count)||count<1||count>120||total<count){fail('Confira os dados da compra.');return false;}
    return save(s=>{const current=s.purchases.find(x=>x.id===p.id);if(!current)throw Error('Compra não encontrada.');const hasPaid=Object.values(current.paid||{}).some(Boolean);if(hasPaid&&(current.total!==total||current.count!==count||current.firstMonth!==firstMonth||current.cardId!==cardId||current.date!==date||current.scope!==scope)&&!confirm('Esta alteração afeta uma compra com baixas. As baixas serão mantidas pelo número da parcela; baixas excedentes serão removidas. Confirmar?'))throw Error('Alteração cancelada.');const paid=Object.fromEntries(Object.entries(current.paid||{}).filter(([i])=>Number(i)<count));return {...s,purchases:s.purchases.map(x=>x.id===p.id?{...x,cardId,scope,label,date,firstMonth,total,count,paid}:x)};},fail);
   });
  });
  root.querySelectorAll('[data-remove-purchase]').forEach(button=>button.onclick=()=>{
   if(!confirm('Excluir a compra inteira, todas as parcelas e todas as baixas registradas? Esta ação não pode ser desfeita.'))return;
   const id=button.dataset.removePurchase;
   if(save(s=>{const p=s.purchases.find(x=>x.id===id);if(!p)throw Error('Compra não encontrada.');if(p.subscriptionId){const a=s.subscriptions.find(x=>x.id===p.subscriptionId);if(a)a.skipped=[...(a.skipped||[]),p.date.slice(0,7)];}return {...s,purchases:s.purchases.filter(x=>x.id!==id)};},status))render(root,month);
  });
 }
 function subscriptionHTML(s){const active=s.subscriptions.filter(a=>a.active),monthly=sum(active,a=>a.total/(a.frequency==='yearly'?12:1));return `<div class="card subscription-panel"><div class="ledger-heading"><h2>Assinaturas recorrentes</h2><button id="new-sub" ${s.cards.length?'':'disabled'}>+ Nova assinatura</button></div><div class="stats"><div class="card">Ativas<strong>${active.length}</strong></div><div class="card">Custo médio mensal<strong>${money(monthly)}</strong></div><div class="card">Custo anual estimado<strong>${money(monthly*12)}</strong></div></div>${s.subscriptions.map(a=>`<div class="cal-line"><span><b>${esc(a.label)}</b><br><small>${esc(s.cards.find(c=>c.id===a.cardId)?.name)} · ${esc(scopeName(a))} · ${a.active?'Ativa':'Pausada'} · ${a.frequency==='yearly'?'Anual':'Mensal'}</small></span><b>${money(a.total)}</b><button class="secondary" data-sub-edit="${esc(a.id)}">Editar</button><button class="secondary" data-sub-toggle="${esc(a.id)}">${a.active?'Pausar':'Reativar'}</button></div>`).join('')||'<p>Nenhuma assinatura cadastrada.</p>'}<p>As cobranças são geradas ao consultar o mês. Valores já gerados são preservados; edições e pausas valem para cobranças ainda não geradas.</p></div>`;}
 function bindSubscriptions(root,month,state,dialog,save){function edit(a){dialog(a?'Editar assinatura':'Nova assinatura',`<label>Descrição<input name="label" required value="${esc(a?.label||'')}"></label><label>Cartão<select name="cardId">${state.cards.map(c=>`<option value="${esc(c.id)}" ${c.id===a?.cardId?'selected':''}>${esc(c.name)}</option>`).join('')}</select></label><label>Área<select name="scope">${Object.entries(scopes).map(([k,v])=>`<option value="${k}" ${k===a?.scope?'selected':''}>${v}</option>`).join('')}</select></label><label>Valor por cobrança<input name="value" required value="${a?(a.total/100).toFixed(2):''}"></label><label>Periodicidade<select name="frequency"><option value="monthly">Mensal</option><option value="yearly" ${a?.frequency==='yearly'?'selected':''}>Anual</option></select></label><label>Primeira cobrança<input type="date" name="start" required value="${esc(a?.start||localDate())}" ${a?'readonly':''}></label><label>Última cobrança (opcional)<input type="date" name="end" value="${esc(a?.end||'')}"></label>`, 'Salvar assinatura',(d,fail)=>{const label=d.get('label').trim(),total=parseCents(d.get('value').trim()),cardId=d.get('cardId'),scope=d.get('scope'),start=d.get('start'),end=d.get('end'),frequency=d.get('frequency'),c=state.cards.find(x=>x.id===cardId);if(!label||!total||!dateOK(start)||end&&(!dateOK(end)||end<start)||!validDay(c?.dueDay)||!validDay(c?.closingDay)){fail('Confira os campos e configure fechamento e vencimento do cartão.');return false;}return save(s=>{const item={...a,id:a?.id||crypto.randomUUID(),label,total,cardId,scope,start,end,frequency,active:a?.active??true,effective:a?localDate():start};s.subscriptions=a?s.subscriptions.map(x=>x.id===a.id?item:x):[...s.subscriptions,item];return s;},fail);});}root.querySelector('#new-sub').onclick=()=>edit();root.querySelectorAll('[data-sub-edit]').forEach(b=>b.onclick=()=>edit(state.subscriptions.find(a=>a.id===b.dataset.subEdit)));root.querySelectorAll('[data-sub-toggle]').forEach(b=>b.onclick=()=>{if(!confirm('Alterar situação da assinatura? Cobranças já geradas serão mantidas.'))return;if(save(s=>{const a=s.subscriptions.find(x=>x.id===b.dataset.subToggle);a.active=!a.active;if(a.active)a.effective=localDate();return s;},alert))render(root,month);});}
 function obligations(month){const s=monthOK(month)?generate(month):load();return s.purchases.flatMap(p=>{const c=s.cards.find(c=>c.id===p.cardId);return installments(p).map(i=>({id:p.id,index:i.i,area:p.scope==='pj'?'engenharia':p.scope,description:p.label+' · '+(c?.name||'Cartão')+' · '+(i.i+1)+'/'+p.count,cardId:p.cardId,card:c?.name||'Cartão',month:i.month,date:validDay(c?.dueDay)?i.month+'-'+String(dayIn(i.month,c.dueDay)).padStart(2,'0'):'',cents:i.cents,kind:i.paidAt?'Pago':'A pagar',settledAt:i.paidAt===historical?'':i.paidAt,historical:i.paidAt===historical,paymentMode:p.count>1?'split':'cash',credit:true}));});}
 function settleCredit(id,index,date){if(!dateOK(date)||date>localDate())throw Error('Data inválida');const s=load(),p=s.purchases.find(p=>p.id===id);if(!p||index<0||index>=p.count||p.paid?.[index])throw Error('Parcela indisponível');p.paid={...p.paid,[index]:date};localStorage.setItem(key,JSON.stringify(s));}
 function settleInvoice(cardId,month,date){if(!dateOK(date)||date>localDate())throw Error('Data inválida');const s=load();let n=0;for(const p of s.purchases.filter(p=>p.cardId===cardId)){for(const i of installments(p).filter(i=>i.month===month&&!i.paidAt)){p.paid={...p.paid,[i.i]:date};n++;}}if(!n)throw Error('Nenhuma parcela pendente');localStorage.setItem(key,JSON.stringify(s));} window.KrugerCards={render,breakdown,obligations,settleCredit,settleInvoice};
})();
