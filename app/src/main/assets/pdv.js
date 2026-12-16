/* Bora de Açaí PDV - autenticação e dados compartilhados via Supabase */
(()=>{'use strict';
const $=id=>document.getElementById(id), money=v=>Number(v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
let sb=null, session=null, profile=null, cash=null, sales=[], moves=[];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const admin=()=>profile?.role==='admin';
function style(){const s=document.createElement('style');s.textContent=`
#pdv-lock{position:fixed;inset:0;z-index:99999;background:#100e16;display:grid;place-items:center;padding:20px}
#pdv-lock .box{width:min(100%,420px);background:#211d2b;border:1px solid #393343;border-radius:20px;padding:24px;box-shadow:0 20px 60px #0009}
#pdv-lock h2{text-align:center;margin:0 0 8px}#pdv-lock p{font-size:12px;color:#aaa3b5;text-align:center}
#pdv-lock input,#pdv-panel input,#pdv-panel select,#pdv-modal input,#pdv-modal select{width:100%;background:#100e16;border:1px solid #393343;border-radius:10px;color:white;padding:12px;margin:5px 0 12px}
#pdv-lock button,#pdv-panel button,#pdv-modal button{background:#d91f3e;color:#fff;padding:12px;border-radius:10px;font-weight:750}
#pdv-panel{background:#211d2b;border:1px solid #393343;border-radius:16px;padding:15px;margin:10px 0 15px}
#pdv-panel .stats{display:grid;grid-template-columns:1fr 1fr;gap:8px}
#pdv-panel .stat{background:#100e16;padding:12px;border-radius:10px;font-size:11px;color:#aaa3b5}
#pdv-panel .stat b{display:block;color:white;font-size:18px;margin-top:4px}
#pdv-panel .actions{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}
#pdv-panel button.alt,#pdv-modal button.alt{background:#393044}#pdv-panel .full{grid-column:1/-1}
#pdv-modal{position:fixed;inset:0;z-index:99998;background:#000b;display:none;place-items:center;padding:15px}
#pdv-modal .box{width:min(100%,480px);max-height:88vh;overflow:auto;background:#211d2b;border:1px solid #393343;border-radius:16px;padding:18px}
#pdv-modal h3{margin-top:0}#pdv-modal label{display:block;margin-top:8px}
#pdv-modal .actions{display:flex;gap:8px;margin-top:12px}#pdv-modal .actions button{flex:1}
.pdv-row{display:flex;justify-content:space-between;gap:10px;padding:9px 0;border-bottom:1px solid #393343;font-size:12px}
`;document.head.appendChild(s)}
function modal(title,html,fn){$('pdv-modal').innerHTML='<div class="box"><h3>'+title+'</h3>'+html+'<div class="actions"><button class="alt" id="pdv-cancel">VOLTAR</button><button id="pdv-ok">CONFIRMAR</button></div></div>';$('pdv-modal').style.display='grid';$('pdv-cancel').onclick=()=>$('pdv-modal').style.display='none';$('pdv-ok').onclick=async()=>{const b=$('pdv-ok');b.disabled=true;try{if(await fn()!==false)$('pdv-modal').style.display='none'}catch(e){alert('Erro: '+(e.message||e))}finally{b.disabled=false}}}
function err(e){console.error(e);alert(e?.message||'Não foi possível concluir. Verifique sua conexão.')}
async function refresh(){
 const [c,s,m]=await Promise.all([
  sb.from('cash_sessions').select('*').order('opened_at',{ascending:false}).limit(100),
  sb.from('sales').select('*').order('created_at',{ascending:false}).limit(500),
  sb.from('cash_movements').select('*').order('created_at',{ascending:false}).limit(500)
 ]);
 if(c.error)throw c.error;if(s.error)throw s.error;if(m.error)throw m.error;
 cash=(c.data||[]).find(x=>x.status==='open')||null;sales=s.data||[];moves=m.data||[];render();
}
function render(){
 $('pdv-status').textContent=cash?'CAIXA ABERTO':'CAIXA FECHADO';
 $('pdv-cash-info').textContent=cash?'Aberto por '+cash.opened_by_name+' • '+new Date(cash.opened_at).toLocaleString('pt-BR'):'Abra o caixa para começar. Os registros são compartilhados entre os celulares.';
 const ss=cash?sales.filter(x=>x.cash_id===cash.id):[];
 $('pdv-sales-total').textContent=money(ss.reduce((a,x)=>a+Number(x.total),0));$('pdv-sales-count').textContent=ss.length;
 $('pdv-open').style.display=cash?'none':'block';$('pdv-close').style.display=cash&&admin()?'block':'none';
 $('pdv-move').style.display=cash?'block':'none';$('pdv-history').style.display=admin()?'block':'none';
 $('pdv-user-label').textContent=profile.name+' • '+(admin()?'Administrador':'Funcionário');
}
async function openCash(){modal('Abertura de caixa','<label>Valor inicial em dinheiro (R$)</label><input id="pdv-opening" type="number" min="0" step=".01" value="0">',async()=>{const v=Number($('pdv-opening').value);if(!Number.isFinite(v)||v<0){alert('Valor inválido.');return false}const {data,error}=await sb.from('cash_sessions').insert({opened_by:session.user.id,opened_by_name:profile.name,opening_amount:v}).select().single();if(error)throw error;cash=data;await refresh()})}
async function movement(){modal('Movimentação de caixa','<label>Tipo</label><select id="pdv-mtype"><option>Entrada</option><option>Sangria</option></select><label>Valor (R$)</label><input id="pdv-mvalue" type="number" min=".01" step=".01"><label>Motivo</label><input id="pdv-mdesc" placeholder="Ex.: troco, compra emergencial">',async()=>{const v=Number($('pdv-mvalue').value),d=$('pdv-mdesc').value.trim();if(!v||v<=0||!d){alert('Informe valor e motivo.');return false}const {error}=await sb.from('cash_movements').insert({cash_id:cash.id,user_id:session.user.id,employee_name:profile.name,movement_type:$('pdv-mtype').value,amount:v,description:d});if(error)throw error;await refresh()})}
async function closeCash(){if(!cash)return;const ss=sales.filter(x=>x.cash_id===cash.id),mm=moves.filter(x=>x.cash_id===cash.id);const moneySales=ss.filter(x=>x.payment_method==='Dinheiro').reduce((a,x)=>a+Number(x.total),0),ins=mm.filter(x=>x.movement_type==='Entrada').reduce((a,x)=>a+Number(x.amount),0),outs=mm.filter(x=>x.movement_type==='Sangria').reduce((a,x)=>a+Number(x.amount),0),expected=Number(cash.opening_amount)+moneySales+ins-outs,total=ss.reduce((a,x)=>a+Number(x.total),0);
 modal('Fechamento de caixa','<div class="pdv-row"><span>Fundo inicial</span><b>'+money(cash.opening_amount)+'</b></div><div class="pdv-row"><span>Vendas em dinheiro</span><b>'+money(moneySales)+'</b></div><div class="pdv-row"><span>Entradas / sangrias</span><b>'+money(ins-outs)+'</b></div><div class="pdv-row"><b>Dinheiro esperado</b><b>'+money(expected)+'</b></div><div class="pdv-row"><b>Total de vendas</b><b>'+money(total)+'</b></div><label>Dinheiro contado (R$)</label><input id="pdv-counted" type="number" min="0" step=".01">',async()=>{const counted=Number($('pdv-counted').value);if(!Number.isFinite(counted)||counted<0){alert('Informe o dinheiro contado.');return false}const {error}=await sb.from('cash_sessions').update({status:'closed',closed_by:session.user.id,closed_by_name:profile.name,closed_at:new Date().toISOString(),expected_amount:expected,counted_amount:counted,difference:counted-expected,total_sales:total,sales_count:ss.length}).eq('id',cash.id);if(error)throw error;await refresh();alert('Caixa fechado. Diferença: '+money(counted-expected))})}
function history(){const html='<p>'+sales.length+' vendas registradas no sistema.</p><div style="max-height:50vh;overflow:auto">'+sales.slice(0,100).map(s=>'<div class="pdv-row"><span>'+new Date(s.created_at).toLocaleString('pt-BR')+' • '+esc(s.employee_name)+'<br>'+esc(s.payment_method)+'</span><b>'+money(s.total)+'</b></div>').join('')+'</div>';modal('Histórico compartilhado',html,async()=>true);$('pdv-ok').textContent='FECHAR'}
async function recordSale(method){if(!cash){alert('Abra o caixa antes de registrar a venda.');return false}const total=Number(window.boraGetTotal?window.boraGetTotal():0);if(total<=0){alert('O total da venda precisa ser maior que zero.');return false}const {error}=await sb.from('sales').insert({cash_id:cash.id,user_id:session.user.id,employee_name:profile.name,total,payment_method:method});if(error)throw error;await refresh();return true}
function loginScreen(message=''){const lock=$('pdv-lock');lock.style.display='grid';lock.innerHTML='<div class="box"><div style="text-align:center;font-size:42px">🍧</div><h2>BORA DE AÇAÍ</h2><p>PDV conectado • entre com seu e-mail e senha</p><label>E-mail</label><input id="pdv-email" type="email" autocomplete="username" placeholder="seu@email.com"><label>Senha</label><input id="pdv-pass" type="password" autocomplete="current-password"><button id="pdv-login" style="width:100%">ENTRAR</button><p id="pdv-error">'+esc(message)+'</p><p>Use a conta cadastrada no Supabase.</p></div>';$('pdv-login').onclick=async()=>{const b=$('pdv-login');b.disabled=true;try{const {data,error}=await sb.auth.signInWithPassword({email:$('pdv-email').value.trim(),password:$('pdv-pass').value});if(error)throw error;session=data.session;await loadProfile();lock.style.display='none';await refresh()}catch(e){$('pdv-error').textContent=e.message||'Falha no login.'}finally{b.disabled=false}}}
async function loadProfile(){const {data,error}=await sb.from('profiles').select('id,name,email,role,active').eq('id',session.user.id).single();if(error)throw error;if(!data||!data.active)throw new Error('Seu usuário não está ativo no cadastro de perfis.');profile=data}
async function boot(){style();const lock=document.createElement('div');lock.id='pdv-lock';document.body.appendChild(lock);const modalEl=document.createElement('div');modalEl.id='pdv-modal';document.body.appendChild(modalEl);const panel=document.createElement('section');panel.id='pdv-panel';panel.innerHTML='<div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><b>🧾 PDV • CAIXA</b><b id="pdv-status">CONECTANDO</b></div><p id="pdv-user-label" style="font-size:12px;color:#aaa3b5"></p><p id="pdv-cash-info" style="font-size:11px;color:#aaa3b5"></p><div class="stats"><div class="stat">VENDAS NO CAIXA<b id="pdv-sales-total">R$ 0,00</b></div><div class="stat">QUANTIDADE<b id="pdv-sales-count">0</b></div></div><div class="actions"><button id="pdv-open">ABRIR CAIXA</button><button id="pdv-close">FECHAR CAIXA</button><button class="alt" id="pdv-move">ENTRADA / SANGRIA</button><button class="alt" id="pdv-history">HISTÓRICO</button><button class="alt full" id="pdv-logout">SAIR / TROCAR USUÁRIO</button></div>';const main=document.querySelector('main');main.insertBefore(panel,main.children[1]);$('pdv-open').onclick=()=>openCash().catch(err);$('pdv-close').onclick=()=>closeCash().catch(err);$('pdv-move').onclick=()=>movement().catch(err);$('pdv-history').onclick=history;
 $('pdv-logout').onclick=async()=>{await sb.auth.signOut();session=null;profile=null;cash=null;loginScreen()};
 if(!window.supabase||!window.BORA_SUPABASE_URL||!window.BORA_SUPABASE_ANON_KEY){loginScreen('Configuração Supabase não encontrada.');return}
 sb=window.supabase.createClient(window.BORA_SUPABASE_URL,window.BORA_SUPABASE_ANON_KEY);const {data}=await sb.auth.getSession();session=data.session;
 if(session){try{await loadProfile();lock.style.display='none';await refresh()}catch(e){await sb.auth.signOut();loginScreen(e.message)}}else loginScreen();
 sb.auth.onAuthStateChange((_event,s)=>{if(!s){session=null;profile=null;cash=null;loginScreen()}});
 const original=window.concluirPagamento;window.concluirPagamento=async()=>{if(!cash){alert('Abra o caixa antes de finalizar a venda.');return}if(!confirm('Você já conferiu o recebimento no banco?'))return;const method=prompt('Forma de pagamento: Dinheiro, Pix, Cartão ou Outro','Pix');if(!method)return;try{if(await recordSale(method)){alert('Venda registrada e sincronizada!');original()}}catch(e){err(e)}};
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();