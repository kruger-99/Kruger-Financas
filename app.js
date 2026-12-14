'use strict';
const labels={visao:'Visão geral',pessoal:'Pessoal',cartoes:'Cartões de crédito',engenharia:'Krüger Engenharia',receitas:'Receitas',imoveis:'Imóveis e Prédios',investimentos:'Investimentos',relatorios:'Relatórios'};
const areas=['pessoal','engenharia','imoveis']; const root=document.querySelector('#principal'); const f=document.querySelector('#month');
const now=new Date();f.value=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');
let entries=[];let storageOk=true;try{const raw=localStorage.getItem('kruger-financas-lancamentos-v1');if(raw){entries=JSON.parse(raw);if(!Array.isArray(entries))throw Error();}}catch{storageOk=false;entries=[];}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=c=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(c/100);
const iso=s=>/^\d{4}-\d{2}-\d{2}$/.test(s||'')&&!Number.isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
const settled=e=>e.kind==='Pago'||e.kind==='Recebido';
const actual=e=>settled(e)&&!e.historical?(e.settledAt||e.date):'';
const inMonth=d=>Boolean(d?.startsWith(f.value+'-'));
const brDate=d=>d?esc(d.split('-').reverse().join('/')):'—';
function getPage(){const s=location.hash.slice(1).split('/')[0];return Object.hasOwn(labels,s)?s:'visao';}
function getRows(area){return entries.filter(e=>(inMonth(e.date)||inMonth(actual(e)))&&(!area||e.area===area)).sort((a,b)=>a.date.localeCompare(b.date));}
const sum=(rows,kind)=>rows.filter(e=>e.kind===kind).reduce((a,e)=>a+e.cents,0);
function write(next){try{if(!storageOk) return false;localStorage.setItem('kruger-financas-lancamentos-v1',JSON.stringify(next));entries=next;return true;}catch{return false;}}
const propertyKey='kruger-financas-imoveis-v1';
let properties=[], propertyStorageOk=true, propertyFilter='all', reportFilter='all';
try{const raw=localStorage.getItem(propertyKey);if(raw){properties=JSON.parse(raw);if(!Array.isArray(properties)||properties.some(p=>!p||typeof p.id!=='string'||typeof p.name!=='string'))throw Error();}}catch{propertyStorageOk=false;properties=[];}
const findProperty=id=>properties.find(p=>p.id===id);
const propertyName=e=>findProperty(e.propertyId)?.name||'Sem imóvel vinculado';
const propOpts=(selected)=>properties.map(p=>`<option value="${esc(p.id)}" ${p.id===selected?'selected':''}>${esc(p.name)}</option>`).join('');
const propertyMatches=(e,filter)=>filter==='all'||e.area==='imoveis'&&(filter==='unlinked'?!findProperty(e.propertyId):e.propertyId===filter);
function propertyDialog(entry){
 const dialog=document.createElement('dialog');
 dialog.innerHTML=entry?`<form class="settlement-form"><h2>Vincular imóvel</h2><p>${esc(entry.description)}</p><label>Imóvel<select name="propertyId" required><option value="">Selecione o imóvel</option>${propOpts(entry.propertyId)}</select></label><p role="alert" class="property-error" hidden></p><div class="toolbar"><button type="button" class="secondary">Cancelar</button><button>Salvar vínculo</button></div></form>`:`<form class="settlement-form"><h2>Cadastrar imóvel</h2><label>Nome do imóvel<input name="name" placeholder="Ex.: Edifício Centro" maxlength="100" required></label><label>Endereço (opcional)<input name="address" maxlength="220"></label><p role="alert" class="property-error" hidden></p><div class="toolbar"><button type="button" class="secondary">Cancelar</button><button>Salvar imóvel</button></div></form>`;
 document.body.append(dialog);
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 dialog.querySelector('button[type=button]').onclick=()=>dialog.close();
 dialog.querySelector('form').onsubmit=ev=>{
  ev.preventDefault();const d=new FormData(ev.target),error=dialog.querySelector('.property-error');
  const fail=message=>{error.textContent=message;error.hidden=false;};
  if(entry){
   const propertyId=d.get('propertyId');
   if(!findProperty(propertyId))return fail('Selecione um imóvel cadastrado.');
   if(!write(entries.map(e=>e.id===entry.id?{...e,propertyId}:e)))return fail('Não foi possível salvar o vínculo.');
  }else{
   const name=d.get('name').trim(),address=d.get('address').trim(),fold=v=>v.trim().toLocaleLowerCase('pt-BR');
   if(!name)return fail('Informe o nome do imóvel.');
   if(properties.some(p=>fold(p.name)===fold(name)))return fail('Já existe um imóvel com esse nome.');
   if(!propertyStorageOk)return fail('O cadastro não pôde ser carregado. Nenhum dado foi sobrescrito.');
   const id=crypto.randomUUID(), next=[...properties,{id,name,address}];
   try{localStorage.setItem(propertyKey,JSON.stringify(next));properties=next;propertyFilter=id;}catch{return fail('Não foi possível salvar o imóvel neste navegador.');}
  }
  dialog.close();render();
 };
 dialog.showModal();
}
const outgoing=e=>e.kind==='Pago'||e.kind==='A pagar';
const paymentLabels={cash:'À vista',split:'Parcelado',unknown:'Sem classificação'};
const paymentMode=e=>Object.hasOwn(paymentLabels,e.paymentMode)?e.paymentMode:'unknown';
const paymentLabel=e=>outgoing(e)?(e.method?e.method+' · ':'')+paymentLabels[paymentMode(e)]+(e.installment?` · ${e.installment.number}/${e.installment.count}`:''):'—';
function nextDue(date,offset){
 const [year,month,day]=date.split('-').map(Number),n=month-1+offset,y=year+Math.floor(n/12),m=n%12;
 const last=new Date(Date.UTC(y,m+1,0)).getUTCDate();
 return [String(y).padStart(4,'0'),String(m+1).padStart(2,'0'),String(Math.min(day,last)).padStart(2,'0')].join('-');
}
function paymentTotals(rows){
 return rows.filter(outgoing).reduce((t,e)=>{t[paymentMode(e)]+=e.cents;return t;},{cash:0,split:0,unknown:0});
}
function breakdown(title,rows,note){
 return `<div class="card"><h2>${esc(title)}</h2><p>${esc(note)}</p><div class="scroll"><table><thead><tr><th>Área</th><th>Total</th><th>À vista</th><th>Parcelado</th><th>Sem classificação</th></tr></thead><tbody>${rows.map(([label,t])=>`<tr><th scope="row">${esc(label)}</th><td>${money(t.cash+t.split+t.unknown)}</td><td>${money(t.cash)}</td><td>${money(t.split)}</td><td>${money(t.unknown)}</td></tr>`).join('')}</tbody></table></div></div>`;
}
const byArea=(list,area)=>list.filter(e=>e.area===area);
let calendarDay='';
function calendar(rows,error){const [y,m]=f.value.split('-').map(Number),n=new Date(y,m,0).getDate(),offset=new Date(y,m-1,1).getDay(),prefix=f.value+'-';const expenses=rows.filter(outgoing),missing=expenses.filter(e=>e.credit&&!e.date&&e.month===f.value);const cells=Array.from({length:n},(_,i)=>{const d=prefix+String(i+1).padStart(2,'0'),list=expenses.filter(e=>e.date===d),paid=list.filter(settled).length,cls=!list.length?'empty':paid===list.length?'paid':paid||list.some(e=>e.partial)?'partial':'pending';return `<button class="cal-day ${cls}" data-cal="${d}"><b>${i+1}</b>${list.length?`<span>${money(list.reduce((a,e)=>a+e.cents,0))}</span><small>${list.length} conta(s)</small>`:''}</button>`;}).join('');return `<div class="card"><h2>Calendário financeiro</h2><p>Valores por vencimento · vermelho: pendente · amarelo: parcial · verde: quitado.</p>${error?'<p role="alert">Não foi possível carregar cartões.</p>':''}${missing.length?`<p role="alert">${missing.length} parcela(s) sem dia de vencimento configurado: ${money(missing.reduce((a,e)=>a+e.cents,0))}. Configure em Cartões. Incluídas nos totais mensais.</p>`:''}<div class="cal-grid">${['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'].map(x=>`<b>${x}</b>`).join('')}${'<span></span>'.repeat(offset)}${cells}</div><div id="cal-detail"></div></div>`;}
function bindCalendar(rows){const detail=root.querySelector('#cal-detail');if(!detail)return;function show(date){calendarDay=date;const list=rows.filter(e=>outgoing(e)&&e.date===date),total=list.reduce((a,e)=>a+e.cents,0),paid=list.reduce((a,e)=>a+(e.invoice?e.paidCents:settled(e)?e.cents:0),0);detail.innerHTML=`<h3>${brDate(date)}</h3><p>Total: ${money(total)} · Pago: ${money(paid)} · Falta: ${money(total-paid)}</p>${list.map((e,i)=>`<div class="cal-line"><span>${esc(e.description)} · ${esc(labels[e.area]||'Área não informada')}${e.area==='imoveis'?' · '+esc(propertyName(e)):''}${e.installment?' · Parcela '+e.installment.number+'/'+e.installment.count:''}<br><small>${esc(e.kind)}</small></span><b>${money(e.cents)}</b>${settled(e)?'':`<button data-cal-pay="${i}">Dar baixa</button>`}</div>`).join('')||'<p>Nenhuma conta.</p>'}`;detail.querySelectorAll('[data-cal-pay]').forEach(b=>b.onclick=()=>{const e=list[Number(b.dataset.calPay)],d=prompt('Data do pagamento (AAAA-MM-DD)',today());if(d===null)return;if(!iso(d)||d>today()){alert('Data inválida.');return;}try{if(e.invoice){if(!confirm('Dar baixa em todas as parcelas pendentes desta fatura, inclusive de outras áreas?'))return;window.KrugerCards.settleInvoice(e.cardId,e.month,d);}else if(e.credit)window.KrugerCards.settleCredit(e.id,e.index,d);else if(!write(entries.map(x=>x.id===e.id?{...x,kind:'Pago',settledAt:d}:x)))throw Error('Não foi possível salvar');render();}catch(err){alert(err.message);}});}root.querySelectorAll('[data-cal]').forEach(b=>b.onclick=()=>show(b.dataset.cal));if(calendarDay.startsWith(f.value+'-'))show(calendarDay);}

function render(){
 const p=getPage(); if(p==='imoveis'&&location.hash.includes('/')){const id=location.hash.split('/')[1];propertyFilter=findProperty(id)?id:'all';} updateNav(); const isInvest=p==='investimentos';
 const [year,month]=f.value.split('-').map(Number);
 const formatted=year&&month?new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(Date.UTC(year,month-1,15))):'Escolher mês';
 document.querySelector('#month-display').textContent=formatted.charAt(0).toLocaleUpperCase('pt-BR')+formatted.slice(1);
 document.querySelector('#title').textContent=labels[p]; document.querySelector('#month-label').hidden=isInvest;
 document.querySelectorAll('nav a').forEach(a=>a.getAttribute('href')==='#'+p?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
 document.querySelector('#invest').hidden=!isInvest;root.hidden=isInvest;
 if(isInvest){document.querySelector('#invest > .info')?.remove();const m=document.querySelector('#module');if(!m.hasAttribute('src'))m.src='modulos/investimentos/original.html';return;}
 if(p==='cartoes'){window.KrugerCards.render(root,f.value);return;}
 const area=areas.includes(p)?p:null, showProperty=p==='imoveis'||p==='relatorios', propFilter=p==='imoveis'?propertyFilter:p==='relatorios'?reportFilter:'all', rows=getRows(area).filter(e=>propertyMatches(e,propFilter)&&(p!=='receitas'||!outgoing(e))); let credits=[],creditError=false;try{credits=p==='receitas'?[]:window.KrugerCards.obligations(f.value).filter(e=>(!area||e.area===area)&&propFilter==='all'&&(e.month===f.value||inMonth(actual(e))));}catch{creditError=true;} const combined=[...rows,...credits], cash=combined.filter(e=>inMonth(actual(e))), inc=sum(cash,'Recebido'), exp=sum(cash,'Pago'), open=sum(rows.filter(e=>inMonth(e.date)),'A receber'), due=sum(combined.filter(e=>e.credit?e.month===f.value:inMonth(e.date)),'A pagar');
 const showRemits=p==='visao'||p==='relatorios'||Boolean(area);
 const sections=area?[[labels[area],area]]:propFilter!=='all'?[['Imóveis e Prédios','imoveis']]:[['Total',null],['Pessoal','pessoal'],['Engenharia / PJ','engenharia'],['Imóveis e Prédios','imoveis']];
 const sectionSums=(list)=>sections.map(([name,key])=>[name,paymentTotals(key?byArea(list,key):list)]);
 const dueTotals=sectionSums(combined.filter(e=>e.credit?e.month===f.value:inMonth(e.date)));
 const cashTotals=sectionSums(cash);
 const dateLabel=esc(f.value);
 root.innerHTML=(!storageOk?'<p role="alert">Os lançamentos locais não puderam ser lidos. Nenhum dado foi sobrescrito.</p>':'')+
 `<div class="stats"><div class="card metric" role="button" tabindex="0" data-metric="0">Receitas recebidas<strong>${money(inc)}</strong></div><div class="card metric" role="button" tabindex="0" data-metric="1">Despesas pagas<strong>${money(exp)}</strong></div><div class="card metric" role="button" tabindex="0" data-metric="2">Resultado do mês<strong>${money(inc-exp)}</strong></div><div class="card metric" role="button" tabindex="0" data-metric="3">A receber<strong>${money(open)}</strong></div><div class="card metric" role="button" tabindex="0" data-metric="4">A pagar<strong>${money(due)}</strong></div></div><div id="metric-detail"></div>
 ${showProperty?`<div class="card"><div class="toolbar"><label>Filtrar por imóvel<select id="property-filter"><option value="all" ${propFilter==='all'?'selected':''}>${p==='imoveis'?'Todos os imóveis':'Todas as áreas'}</option><option value="unlinked" ${propFilter==='unlinked'?'selected':''}>Sem imóvel vinculado</option>${propOpts(propFilter)}</select></label>${p==='imoveis'?'<button id="add-property">Cadastrar imóvel</button>':''}</div>${findProperty(propFilter)?.address?`<p>${esc(findProperty(propFilter).address)}</p>`:''}${p==='imoveis'&&!properties.length?'<p>Cadastre um imóvel para começar a separar seus lançamentos.</p>':''}</div>`:''}
 ${p==='receitas'?revenueForm():p!=='relatorios'?calendar(groupInvoices(combined),creditError):''}
 <div class="card"><h2>${p==='relatorios'?'Relatório do mês · '+dateLabel:'Receitas e despesas'}</h2><p>O caixa soma somente pagamentos e recebimentos ocorridos no mês selecionado.</p><div class="chart">${[['Receitas recebidas',inc],['Despesas pagas',exp]].map(([name,v])=>`<div class="barrow"><b>${name}<span>${money(v)}</span></b><div class="bar" aria-hidden="true"><span style="width:${v/Math.max(inc,exp,1)*100}%"></span></div></div>`).join('')}</div></div>
 ${showRemits?breakdown('Pagamentos no caixa',cashTotals,'Somente despesas pagas no mês da baixa.')+breakdown('Compras e despesas por vencimento',dueTotals,'Inclui contas pagas e a pagar. Uma compra parcelada entra pelo valor da parcela que vence no mês.'):''}
 ${p==='visao'?window.KrugerCards.breakdown(f.value):''}

 ${area&&(area!=='imoveis'||properties.length)?`<div class="card no-print"><h2>Novo lançamento</h2><form id="entry">${area==='imoveis'?`<label>Imóvel do lançamento<select name="propertyId" required><option value="">Selecione o imóvel</option>${propOpts(propFilter)}</select></label>`:''}<label>Descrição<input name="description" maxlength="180" required></label><label>Vencimento<input type="date" name="date" required></label><label id="entry-paid-label" hidden>Data do pagamento ou recebimento<input type="date" name="paidDate"></label><label><span id="entry-value-label">Valor (R$)</span><input name="value" inputmode="decimal" placeholder="0,00" required></label><label>Status<select name="kind"><option>Pago</option><option>Recebido</option><option>A receber</option><option>A pagar</option></select></label><label>Meio de pagamento<select name="method"><option value="">Não informado</option><option>Pix</option><option>Débito</option><option>Dinheiro</option><option>Boleto</option><option>Transferência</option><option>Outros</option></select></label><label id="entry-mode">Forma do pagamento<select name="paymentMode"><option value="cash">À vista</option><option value="split">Parcelado</option></select></label><label id="entry-count" hidden>Número de parcelas<input name="installmentCount" type="number" min="2" max="120" step="1" value="2"></label><label id="entry-start" hidden>Parcela inicial<input name="installmentStart" type="number" min="1" max="120" step="1" value="1"></label><label id="entry-total" hidden>Valor total da obrigação<input name="planTotal" readonly></label><small id="entry-plan-hint" hidden></small><button type="submit">Salvar</button></form></div>`:''}${area||p==='receitas'?'<div id="status" aria-live="polite" class="no-print"></div>':''}
 ${ledgerHTML(rows,p,area,propFilter)}`;
 const ledger=root.querySelector('#ledger-filters');if(ledger)ledger.onchange=()=>{const d=new FormData(ledger);ledgerFilters[p]={order:d.get('order'),state:d.get('state'),area:d.get('area'),property:d.get('property')};render();};
 bindCalendar(groupInvoices(combined)); bindIndicators(combined); if(p==='receitas')bindRevenue(); bindEntryEdits();
 const filterEl=root.querySelector('#property-filter');
 if(filterEl)filterEl.onchange=()=>{if(p==='imoveis'){propertyFilter=filterEl.value;history.replaceState(null,'','#imoveis');}else reportFilter=filterEl.value;render();};
 const addProperty=root.querySelector('#add-property');
 if(addProperty)addProperty.onclick=()=>propertyDialog();
 root.querySelectorAll('[data-property]').forEach(b=>b.onclick=()=>{const entry=entries.find(e=>e.id===b.dataset.property&&e.area==='imoveis');if(entry)propertyDialog(entry);});
 root.querySelector('#print').onclick=()=>window.print();
 root.querySelector('#csv').onclick=()=>{
    const quote=s=>{s=String(s);return '"'+(/^[=+@\-\t\r]/.test(s)?"'":"")+s.replaceAll('"','""')+'"';};
    const out=['Descrição;Área;Imóvel;Vencimento;Data da baixa;Forma;Valor;Status',...rows.map(e=>[e.description,labels[e.area],e.area==='imoveis'?propertyName(e):'',e.date,actual(e),paymentLabel(e),(e.cents/100).toFixed(2).replace('.',','),e.kind].map(quote).join(';'))].join('\r\n');
    const href=URL.createObjectURL(new Blob(['\ufeff'+out],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.download='kruger-'+p+'-'+f.value+'.csv';a.href=href;a.click();setTimeout(()=>URL.revokeObjectURL(href),3000);
 };
 if(area||p==='receitas'){
  const form=root.querySelector('#entry');
  if(form){
  const paidLabel=form.querySelector('#entry-paid-label'), paidInput=form.elements.paidDate;
  const payMode=form.elements.paymentMode, pieces=form.elements.installmentCount, hint=form.querySelector('#entry-plan-hint');
  const syncPaid=()=>{
   const state={kind:form.elements.kind.value}, needs=settled(state), expense=outgoing(state), split=expense&&payMode.value==='split';
   paidLabel.hidden=!needs;paidInput.disabled=!needs;paidInput.required=needs;if(needs&&!paidInput.value)paidInput.value=today();
   form.querySelector('#entry-mode').hidden=!expense;payMode.disabled=!expense;
   form.querySelector('#entry-count').hidden=!split;pieces.disabled=!split;pieces.required=split;
   const start=form.elements.installmentStart;form.querySelector('#entry-start').hidden=!split;start.disabled=!split;start.required=split;start.max=pieces.value;form.querySelector('#entry-total').hidden=!split;form.querySelector('#entry-value-label').textContent=split?'Valor mensal da parcela (R$)':'Valor (R$)';const v=form.elements.value.value.trim(),n=Number(pieces.value),a=Number(start.value),c=/^\d{1,10}([.,]\d{1,2})?$/.test(v)?Math.round(Number(v.replace(',','.'))*100):0;form.elements.planTotal.value=c>0&&n>=2?money(c*n):'';hint.hidden=!split;hint.textContent=split&&a>=1&&a<=n?`${n-a+1} parcela(s) a cadastrar · saldo do plano: ${money(c*(n-a+1))}. Vencimento informado = parcela ${a}. Parcelas anteriores não serão criadas.${needs?' Apenas a parcela inicial será baixada.':''}`:'Confira a parcela inicial.';
  };
  paidInput.max=today();form.elements.kind.addEventListener('change',syncPaid);payMode.addEventListener('change',syncPaid);[pieces,form.elements.installmentStart,form.elements.value].forEach(el=>el.addEventListener('input',syncPaid));syncPaid();
  form.onsubmit=ev=>{
    ev.preventDefault();const d=new FormData(ev.target), description=d.get('description').trim(), date=d.get('date'), value=d.get('value').trim(), kind=d.get('kind');
    const status=root.querySelector('#status');if(!description||!iso(date)||!/^\d{1,10}([.,]\d{1,2})?$/.test(value)){status.textContent='Preencha a descrição, a data e o valor sem separador de milhar.';return;}
    const [reais,dec='']=value.split(/[.,]/);const cents=Number(reais)*100+Number(dec.padEnd(2,'0'));if(cents<=0){status.textContent='Informe um valor maior que zero.';return;}
    const propertyId=area==='imoveis'?d.get('propertyId'):null;if(area==='imoveis'&&!findProperty(propertyId)){status.textContent='Selecione o imóvel do lançamento.';return;}
    const paidDate=d.get('paidDate');if(settled({kind})&&(!iso(paidDate)||paidDate>today())){status.textContent='Informe uma data de pagamento ou recebimento válida.';return;}
    const payType=outgoing({kind})?d.get('paymentMode'):null;
    const count=payType==='split'?Number(d.get('installmentCount')):1;
    if(!Number.isInteger(count)||count<1||(payType==='split'&&count<2)||count>120){status.textContent='Confira o número de parcelas e o valor da compra.';return;}
    const start=payType==='split'?Number(d.get('installmentStart')):1;if(!Number.isInteger(start)||start<1||start>count){status.textContent='Confira a parcela inicial.';return;}const groupId=count>1?crypto.randomUUID():null;
    const added=Array.from({length:count-start+1},(_,i)=>({
      id:crypto.randomUUID(),description,date:nextDue(date,i),kind:i===0?kind:'A pagar',
      method:d.get('method'),cents,area,...(propertyId?{propertyId}:{}),
      ...(paidDate&&i===0?{settledAt:paidDate}:{}),...(payType?{paymentMode:payType}:{}),
      ...(groupId?{installment:{id:groupId,number:start+i,count}}:{})
    }));
    if(!write([...entries,...added])){status.textContent='Não foi possível salvar neste navegador.';return;}
    f.value=date.slice(0,7);render();root.querySelector('#status').textContent=count>1?added.length+' parcelas cadastradas.':'Lançamento salvo.';
  };
  }
  root.querySelectorAll('[data-settle]').forEach(b=>b.onclick=()=>{
   const entry=entries.find(e=>e.id===b.dataset.settle);
   if(!entry||!['A pagar','A receber'].includes(entry.kind))return;
   const receive=entry.kind==='A receber';
   const dialog=document.createElement('dialog');
   dialog.innerHTML=`<form class="settlement-form"><h2>Dar baixa</h2><p>${esc(entry.description)} · ${money(entry.cents)}<br>Vencimento: ${brDate(entry.date)}</p><label>Data do ${receive?'recebimento':'pagamento'}<input type="date" name="settledAt" max="${today()}" value="${today()}" required></label><p role="alert" id="settlement-error"></p><div class="toolbar"><button type="button" class="secondary">Cancelar</button><button type="submit">Confirmar baixa</button></div></form>`;
   document.body.append(dialog);
   dialog.addEventListener('close',()=>dialog.remove(),{once:true});
   dialog.querySelector('button[type="button"]').onclick=()=>dialog.close();
   dialog.querySelector('form').onsubmit=ev=>{ev.preventDefault();
    const settledAt=new FormData(ev.target).get('settledAt');
    const existing=entries.find(e=>e.id===entry.id);
    const error=dialog.querySelector('#settlement-error');
    if(!iso(settledAt)||settledAt>today()){error.textContent='Informe uma data válida, sem usar data futura.';return;}
    if(!existing||existing.kind!==entry.kind){error.textContent='Este lançamento já foi alterado.';return;}
    if(!write(entries.map(e=>e.id===entry.id?{...e,settledAt,kind:receive?'Recebido':'Pago'}:e))){error.textContent='Não foi possível salvar a baixa.';return;}
    dialog.close();render();if(root.querySelector('#status'))root.querySelector('#status').textContent='Baixa registrada.';
   };
   dialog.showModal();
  });
  root.querySelectorAll('[data-delete]').forEach(b=>b.onclick=()=>{if(confirm('Excluir este lançamento?')){if(write(entries.filter(e=>e.id!==b.dataset.delete)))render();else root.querySelector('#status').textContent='Não foi possível salvar a alteração.';}});
 }
}
function updateNav(){document.querySelector('aside small').textContent='V0.1.16 · Dados neste navegador';const nav=document.querySelector('nav');if(!nav.querySelector('[href="#receitas"]')){const a=document.createElement('a');a.href='#receitas';a.textContent='Receitas';nav.querySelector('[href="#engenharia"]').before(a);}nav.querySelector('[href="#engenharia"]').textContent='Krüger Engenharia';nav.querySelector('#property-nav')?.remove();nav.querySelector('[href="#imoveis"]').onclick=()=>{propertyFilter='all';if(location.hash==='#imoveis')render();};}
const ledgerFilters={};
function ledgerHTML(rows,p,area,propFilter){
 const q=ledgerFilters[p]||{order:'asc',state:'all',area:'all',property:'all'};
 const opt=(v,t,selected)=>`<option value="${esc(v)}" ${v===selected?'selected':''}>${esc(t)}</option>`;
 const listRows=rows.filter(e=>(q.state==='all'||(q.state==='done'?settled(e):!settled(e)))&&(!q.area||q.area==='all'||e.area===q.area)&&(!q.property||propertyMatches(e,q.property))).sort((a,b)=>(q.order==='desc'?-1:1)*a.date.localeCompare(b.date)||a.description.localeCompare(b.description,'pt-BR'));
 const table=(title,list)=>`<section class="ledger-section ${title==='Recebimentos'?'ledger-income':'ledger-expense'}"><div class="ledger-heading"><h3>${title}</h3><span>${list.length} lançamento(s) · ${money(list.reduce((a,e)=>a+e.cents,0))}</span></div><p class="ledger-summary">${title==='Recebimentos'?'Recebido':'Pago'}: ${money(list.filter(settled).reduce((a,e)=>a+e.cents,0))} · Pendente: ${money(list.filter(e=>!settled(e)).reduce((a,e)=>a+e.cents,0))}</p><div class="scroll"><table><thead><tr><th>Descrição</th><th>Área</th>${true?'<th>Imóvel</th>':''}<th>Vencimento</th><th>Data da baixa</th><th>Forma</th><th>Valor</th><th>Status</th>${area||p==='receitas'?'<th class="no-print">Ações</th>':''}</tr></thead><tbody>${list.map(e=>`<tr><td>${esc(e.description)}</td><td>${esc(labels[e.area])}</td>${true?`<td>${e.propertyId||e.area==='imoveis'?esc(propertyName(e)):'—'}</td>`:''}<td>${brDate(e.date)}</td><td>${brDate(actual(e))}</td><td>${esc(paymentLabel(e))}</td><td>${money(e.cents)}</td><td>${esc(e.kind)}</td>${area||p==='receitas'?`<td class="no-print"><div class="toolbar">${e.area==='imoveis'&&properties.length?`<button type="button" class="secondary" data-property="${esc(e.id)}">${findProperty(e.propertyId)?'Alterar imóvel':'Vincular imóvel'}</button>`:''}<button type="button" class="secondary" data-edit-entry="${esc(e.id)}">Editar</button>${settled(e)?`<button type="button" class="secondary" data-undo-entry="${esc(e.id)}">Desfazer baixa</button>`:`<button type="button" data-settle="${esc(e.id)}">Dar baixa</button>`}<button type="button" data-delete="${esc(e.id)}" class="secondary">Excluir</button></div></td>`:''}</tr>`).join('')}</tbody></table></div>${list.length?'':'<p>Nenhum lançamento para os filtros selecionados.</p>'}</section>`;
 return `<div class="card ledger"><h2>Lançamentos do mês</h2><form id="ledger-filters" class="no-print"><label>Ordenar por vencimento<select name="order">${opt('asc','Mais antigos primeiro',q.order)}${opt('desc','Mais recentes primeiro',q.order)}</select></label><label>Situação<select name="state">${opt('all','Todas',q.state)}${opt('open','Pendentes',q.state)}${opt('done','Baixadas',q.state)}</select></label>${!area?`<label>Área<select name="area">${opt('all','Todas as áreas',q.area)}${areas.map(a=>opt(a,labels[a],q.area)).join('')}</select></label><label>Imóvel<select name="property">${opt('all','Todos',q.property)}${opt('unlinked','Sem vínculo',q.property)}${propOpts(q.property)}</select></label>`:''}</form><div class="toolbar"><button id="print">Imprimir / salvar PDF</button><button class="secondary" id="csv">Exportar CSV do mês</button></div>${table('Recebimentos',listRows.filter(e=>!outgoing(e)))}${p==='receitas'?'':table('Contas a pagar e despesas',listRows.filter(outgoing))}</div>`;
}
function groupInvoices(rows){const map=new Map(),out=[];for(const e of rows){if(!e.credit){out.push(e);continue;}const key=e.cardId+'|'+e.month;let g=map.get(key);if(!g){g={...e,invoice:true,description:'Fatura '+e.card,area:'',cents:0,paidCents:0,kind:'Pago',count:0};map.set(key,g);out.push(g);}g.cents+=e.cents;g.count++;if(settled(e))g.paidCents+=e.cents;else g.kind='A pagar';g.partial=g.paidCents>0&&g.kind==='A pagar';g.description='Fatura '+e.card+' · '+g.count+' lançamento(s)';}return out;}
function bindIndicators(rows){const target=root.querySelector('#metric-detail');if(!target)return;const show=i=>{const cash=rows.filter(e=>inMonth(actual(e))),due=rows.filter(e=>e.credit?e.month===f.value:inMonth(e.date));const lists=[cash.filter(e=>e.kind==='Recebido'),cash.filter(e=>e.kind==='Pago'),cash,due.filter(e=>e.kind==='A receber'),due.filter(e=>e.kind==='A pagar')];const list=lists[i];target.innerHTML=`<div class="card"><h2>${['Receitas recebidas','Despesas pagas','Resultado do mês','A receber','A pagar'][i]}</h2><p>Total: ${money(list.reduce((a,e)=>a+(i===2&&outgoing(e)?-e.cents:e.cents),0))}</p><div class="scroll"><table><thead><tr><th>Descrição</th><th>Área / imóvel</th><th>Vencimento</th><th>Baixa</th><th>Valor</th></tr></thead><tbody>${list.map(e=>`<tr><td>${esc(e.description)}</td><td>${esc(labels[e.area]||'Cartões')}${e.area==='imoveis'?' · '+esc(propertyName(e)):''}</td><td>${brDate(e.date)}</td><td>${brDate(actual(e))}</td><td>${money(i===2&&outgoing(e)?-e.cents:e.cents)}</td></tr>`).join('')}</tbody></table></div>${list.length?'':'<p>Nenhum lançamento.</p>'}</div>`;target.scrollIntoView({block:'nearest'});};root.querySelectorAll('[data-metric]').forEach(b=>{b.onclick=()=>show(+b.dataset.metric);b.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();b.click();}}});}
function revenueForm(){return `<div class="card"><h2>Novo recebimento</h2><form id="revenue"><label>Área<select name="area"><option value="pessoal">Pessoal</option><option value="engenharia">Krüger Engenharia</option><option value="imoveis">Imóveis e Prédios</option></select></label><label>Imóvel<select name="propertyId"><option value="">Selecione</option>${propOpts()}</select></label><label>Descrição / serviço<input name="description" required></label><label>Cliente / locatário<input name="client"></label><label>Sala (opcional)<input name="unit"></label><label>Valor total (R$)<input name="value" inputmode="decimal" required></label><label>Parcelas mensais<input name="count" type="number" min="1" max="120" value="1" required></label><label>Primeiro vencimento<input name="date" type="date" required></label><button>Salvar previsão</button></form><p>Para aluguéis, informe o total do período e a quantidade de meses. Dê baixa em cada recebimento na tabela abaixo.</p></div>`;}
function bindRevenue(){const form=root.querySelector('#revenue');if(!form)return;form.onsubmit=ev=>{ev.preventDefault();const d=new FormData(form),area=d.get('area'),propertyId=d.get('propertyId'),date=d.get('date'),count=Number(d.get('count')),v=d.get('value').trim(),cents=Math.round(Number(v.replace(',','.'))*100);if(!areas.includes(area)||!iso(date)||!/^\d{1,10}([.,]\d{1,2})?$/.test(v)||!Number.isInteger(count)||count<1||count>120||cents<count||(area==='imoveis'&&!findProperty(propertyId)))return alert('Confira os campos, o valor e o imóvel.');const id=crypto.randomUUID(),description=[d.get('description').trim(),d.get('unit').trim(),d.get('client').trim()].filter(Boolean).join(' · '),base=Math.floor(cents/count);if(!description)return;const added=Array.from({length:count},(_,i)=>({id:crypto.randomUUID(),area,description,date:nextDue(date,i),kind:'A receber',cents:i===count-1?cents-base*(count-1):base,...(propertyId?{propertyId}:{}),...(count>1?{installment:{id,number:i+1,count}}:{})}));if(!write([...entries,...added]))return alert('Não foi possível salvar.');f.value=date.slice(0,7);render();};}

function bindEntryEdits(){
 root.querySelectorAll('[data-undo-entry]').forEach(b=>b.onclick=()=>{if(!confirm('Desfazer esta baixa?'))return; if(write(entries.map(e=>e.id===b.dataset.undoEntry?{...e,kind:outgoing(e)?'A pagar':'A receber',settledAt:undefined,historical:undefined}:e)))render();else alert('Não foi possível salvar.');});
 root.querySelectorAll('[data-edit-entry]').forEach(b=>b.onclick=()=>{
 const e=entries.find(x=>x.id===b.dataset.editEntry);if(!e)return;const d=document.createElement('dialog');
 d.innerHTML=`<form class="settlement-form"><h2>Editar lançamento</h2><label>Descrição<input name="description" required value="${esc(e.description)}"></label><label>Área<select name="area">${areas.map(a=>`<option value="${a}" ${a===e.area?'selected':''}>${labels[a]}</option>`).join('')}</select></label><label>Imóvel vinculado<select name="propertyId"><option value="">Nenhum</option>${propOpts(e.propertyId)}</select></label><label>Valor (R$)<input name="value" required value="${(e.cents/100).toFixed(2)}"></label><label>Vencimento<input type="date" name="date" required value="${esc(e.date)}"></label>${settled(e)?`<label>Data da baixa<input type="date" name="paidDate" max="${today()}" value="${esc(actual(e))}"></label>`:''}<label>Meio de pagamento<select name="method">${[...new Set(['', 'Pix','Débito','Dinheiro','Boleto','Transferência','Outros',e.method||''])].map(m=>`<option value="${esc(m)}" ${m===(e.method||'')?'selected':''}>${esc(m||'Não informado')}</option>`).join('')}</select></label>${e.installment?'<label>Aplicar alterações<select name="scope"><option value="one">Somente esta parcela</option><option value="future">Esta e futuras pendentes</option></select></label>':''}<p>${esc(e.kind)} · A baixa será preservada.</p><p role="alert"></p><div class="toolbar"><button type="button" class="secondary">Cancelar</button><button>Salvar alterações</button></div></form>`;
 document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.querySelector('[type=button]').onclick=()=>d.close();d.querySelector('form').onsubmit=ev=>{ev.preventDefault();const q=new FormData(ev.target),description=q.get('description').trim(),area=q.get('area'),propertyId=q.get('propertyId'),date=q.get('date'),v=q.get('value').trim(),cents=Math.round(Number(v.replace(',','.'))*100),paid=q.get('paidDate');const fail=m=>d.querySelector('[role=alert]').textContent=m;if(!description||!areas.includes(area)||!iso(date)||!/^\d{1,10}([.,]\d{1,2})?$/.test(v)||cents<=0||(area==='imoveis'&&!findProperty(propertyId))||(paid&&(!iso(paid)||paid>today())))return fail('Confira os campos.');if(settled(e)&&cents!==e.cents&&!confirm('Alterar o valor já baixado?'))return;const future=q.get('scope')==='future'&&e.installment;if(future&&!confirm('Aplicar também às parcelas posteriores ainda pendentes?'))return;const next=entries.map(x=>{const same=x.id===e.id, later=future&&!settled(x)&&x.installment?.id===e.installment.id&&x.installment.number>e.installment.number;if(!same&&!later)return x;return {...x,description,area,propertyId:propertyId||undefined,cents,method:q.get('method'),date:same?date:nextDue(date,x.installment.number-e.installment.number),...(same&&paid?{settledAt:paid,historical:false}:{})};});if(!write(next))return fail('Não foi possível salvar.');d.close();render();};d.showModal();
 });
}

f.addEventListener('change',render);window.addEventListener('hashchange',render);render();
/* Ordenação visual independente: não altera os registros armazenados. */
(()=>{
const states=new Map();
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
function value(s){s=s.trim();if(/^[-+]?\s*(?:R\$|US\$|\$)\s*[-+]?\s*[\d.,]+$/.test(s))return Number(s.replace(/[^\d,.-]/g,'').replace(/\./g,'').replace(',','.'));let m=s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);if(m)return Number(m[3]+m[2]+m[1]);if(/^\d{4}-\d{2}-\d{2}$/.test(s))return Number(s.replace(/-/g,''));if(/^\d+\/\d+$/.test(s))return Number(s.split('/')[0]);if(/^[-+]?\d+(?:[.,]\d+)?$/.test(s))return Number(s.replace(',','.'));return norm(s);}
function enhance(){document.querySelectorAll('table').forEach((t,i)=>{if(t.dataset.krSort||!t.tBodies.length)return;const h=t.tHead?.rows[0]||t.rows[0];if(!h||!Array.from(h.cells).every(c=>c.tagName==='TH'))return;const body=t.tBodies[0], rows=Array.from(body.rows).filter(r=>r!==h);if(!rows.length||rows.some(r=>r.cells.length!==h.cells.length))return;const cols=Array.from(h.cells).map((c,j)=>({j,n:c.textContent.trim()})).filter(c=>c.n&&!/aç(?:ão|ões)|acao|acoes/i.test(c.n));if(!cols.length)return;t.dataset.krSort='1';const key=location.hash+'|'+(t.closest('.card,section')?.querySelector('h2,h3')?.textContent||'')+'|'+cols.map(c=>c.n).join('|')+'|'+i;const bar=document.createElement('div');bar.className='toolbar';bar.style.cssText='display:flex;flex-wrap:wrap;gap:8px;align-items:end;margin:8px 0';const label=document.createElement('label');label.textContent='Ordenar por ';const sel=document.createElement('select');sel.add(new Option('Ordem original',''));cols.forEach(c=>{sel.add(new Option(c.n+' ↑',c.j+':1'));sel.add(new Option(c.n+' ↓',c.j+':-1'));});label.append(sel);bar.append(label);const search=document.createElement('input');search.type='search';search.placeholder='Filtrar nesta tabela';search.setAttribute('aria-label','Filtrar nesta tabela');bar.append(search);const count=document.createElement('small');bar.append(count);const wrap=t.parentElement; if(wrap.classList.contains('scroll'))wrap.before(bar);else t.before(bar);const state=states.get(key)||{};sel.value=state.sort||'';search.value=state.q||'';function apply(){states.set(key,{sort:sel.value,q:search.value});const [j,d]=sel.value.split(':').map(Number);const ordered=rows.slice();if(sel.value)ordered.sort((a,b)=>{const x=value(a.cells[j].textContent),y=value(b.cells[j].textContent);return d*(typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y),'pt-BR',{numeric:true}));});let n=0;ordered.forEach(r=>{const show=norm(r.textContent).includes(norm(search.value));r.hidden=!show;if(show)n++;body.append(r);});count.textContent=n+' de '+rows.length+' registros';}sel.onchange=apply;search.oninput=apply;apply();});}
let queued=false;const schedule=()=>{if(queued)return;queued=true;queueMicrotask(()=>{queued=false;enhance();});};new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true});schedule();
})();
