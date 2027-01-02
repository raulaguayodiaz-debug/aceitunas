/* Gestión del Campo · código de la app (v20). Se carga desde index.html */
if(typeof firebase==='undefined'){document.getElementById('app').innerHTML='<div class="boot">📡 No se ha podido cargar la app.<br>Conéctate a internet y recarga la página.</div>';throw new Error('Firebase no cargado')}
const firebaseConfig=window.FIREBASE_CONFIG||{};
if(!firebaseConfig.apiKey||/PEGA_/.test(JSON.stringify(firebaseConfig))){document.getElementById('app').innerHTML='<div class="boot">⚙️ Falta configurar Firebase.<br><span>Rellena el archivo public/firebase-config.js (mira el LEEME).</span></div>';throw new Error('Firebase sin configurar')}
const KEY='campanas_aceituna_v1';
const CATS=['Estacas','Gomas','Tala','Arreglo cuba','Arreglos','Líquido cuba','Riesgos laborales','Líquido curar hierba','Picar leña','Aproliva','Gasolina coche','Gasolina máquina','Otros'];
const APP_V='v62 · 29 dic 2026';

/* ---- Validación de datos: se aplica a todo lo que entra (móvil, nube e importaciones) ---- */
const SAFE_ID=/^[\w-]{1,64}$/,BAD_KEY=/^(__proto__|constructor|prototype)$/;
const sid=v=>SAFE_ID.test(String(v==null?'':v))?String(v):uid();
const sn=v=>{const x=typeof v==='number'?v:parseFloat(String(v==null?'':v).replace(',','.'));return Number.isFinite(x)?x:0};
const sd=v=>/^\d{4}-\d{2}-\d{2}$/.test(String(v))?String(v):'';
const ss=(v,m)=>String(v==null?'':v).replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,m||300);
const pnm=v=>{const x=ss(v,60).trim();return BAD_KEY.test(x)?x+'_':x};
const NUMK=new Set(['kg','rend','amount','price','jornal','phora','ssdia','sacos','precio','olivos','ingOver','pVE','pV','pL','ps','sup','ha','anyo','cant']);
const arr=v=>Array.isArray(v)?v.slice(0,5000):[];
function cleanRec(r){const o={};if(!r||typeof r!=='object'||Array.isArray(r))return {id:uid()};
 for(const k of Object.keys(r)){if(!/^[A-Za-z]\w{0,30}$/.test(k)||BAD_KEY.test(k))continue;const v=r[k];
  o[k]=k==='id'?sid(v):(k==='date'||k==='anot')?sd(v):k==='parcel'?pnm(v):NUMK.has(k)?sn(v):typeof v==='string'?ss(v):typeof v==='boolean'?v:typeof v==='number'?(Number.isFinite(v)?v:0):''}
 if(!o.id)o.id=uid();return o}
const CAMP_KEYS=['id','name','price','jornal','phora','ssdia','pVE','pV','pL','ingOver','autoP','parcels','olivos','pdata','workers','kilos','gastos','abonos','fuera','pac','tratas','titular','finca','codigo','nif','sistema','nifap','nivel','roma','iteafu','cultivos','iteaf','ord','upd'];
function clean(c){if(!c||typeof c!=='object')return c;
 for(const k of Object.keys(c))if(!CAMP_KEYS.includes(k))delete c[k];
 c.id=sid(c.id);c.name=ss(c.name,80);
 for(const k of ['price','jornal','phora','ssdia','pVE','pV','pL','ingOver','ord','upd'])if(k in c)c[k]=sn(c[k]);
 if('autoP' in c&&typeof c.autoP!=='boolean')delete c.autoP;
 c.parcels=[...new Set(arr(c.parcels).map(pnm).filter(Boolean))];
 if(c.olivos&&typeof c.olivos==='object'){const o={};for(const k of Object.keys(c.olivos)){const p=pnm(k);if(p)o[p]=sn(c.olivos[k])}c.olivos=o}else delete c.olivos;
 const pd={};if(c.pdata&&typeof c.pdata==='object')for(const k of Object.keys(c.pdata)){const p=pnm(k),r=c.pdata[k];if(!p||!r||typeof r!=='object')continue;const q={};
  for(const f of ['ha','anyo'])if(f in r)q[f]=sn(r[f]);for(const f of ['agr','zon','rec','hacult','codcult','codvar','frec','variedad','riego','sigpac','notas','sg_sup','sg_pend','sg_reg','sg_uso'])if(f in r)q[f]=ss(r[f],120);if(r._ini)q._ini=1;pd[p]=q}
 c.pdata=pd;
 c.workers=arr(c.workers).map(w=>{w=w&&typeof w==='object'?w:{};const dp={};
  if(w.dp&&typeof w.dp==='object')for(const d of Object.keys(w.dp)){const dd=sd(d),p=pnm(w.dp[d]);if(dd&&p)dp[dd]=p}
  return{id:sid(w.id),name:ss(w.name,60),cj:w.cj!==false,ss:w.ss===true,dni:ss(w.dni,15),nopdf:arr(w.nopdf).map(sd).filter(Boolean).slice(-400),firmas:cleanFirmas(w.firmas),naf:ss(w.naf,20),fich:cleanFich(w.fich),days:[...new Set(arr(w.days).map(sd).filter(Boolean))],dp,pagos:arr(w.pagos).map(x=>{x=cleanRec(x);return{id:sid(x.id),date:x.date||'',amount:sn(x.amount)}})}});
 for(const k of ['kilos','gastos','abonos','fuera','pac','tratas'])c[k]=arr(c[k]).map(cleanRec);
 for(const k of ['titular','finca','codigo','nif','sistema','nifap','nivel','roma','iteafu','cultivos','iteaf'])if(k in c)c[k]=ss(c[k],120);
 return c}
function cleanS(){S.camps=arr(S.camps).filter(x=>x&&typeof x==='object').slice(0,60);
 S.known=arr(S.known).map(String).filter(x=>SAFE_ID.test(x));S.dels=arr(S.dels).map(String).filter(x=>SAFE_ID.test(x));
 if(!SAFE_ID.test(String(S.cur))&&S.camps[0])S.cur=S.camps[0].id}

/* ---- Bloqueo con PIN: protege la app en este móvil ----
   El PIN no se guarda: solo una huella (PBKDF2-SHA256, 150.000 vueltas, sal aleatoria). Tras 5 fallos hay que esperar. */
const PIN_K='pin_v1',PIN_IT=150000;
const pinOk=()=>!!(window.crypto&&crypto.subtle&&crypto.getRandomValues&&window.TextEncoder);
const pinGet=()=>{try{const o=JSON.parse(localStorage.getItem(PIN_K));return o&&o.h&&o.s&&o.n>=4?o:null}catch(e){return null}};
const pinPut=o=>{try{if(o)localStorage.setItem(PIN_K,JSON.stringify(o));else localStorage.removeItem(PIN_K)}catch(e){}};
const b64=u=>btoa(String.fromCharCode(...u)),unb64=t=>Uint8Array.from(atob(t),c=>c.charCodeAt(0));
async function pinHash(pin,salt,it){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(pin),'PBKDF2',false,['deriveBits']);return new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations:it},k,256))}
const eqB=(a,b)=>{if(a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a[i]^b[i];return d===0};
async function pinMake(pin,mins){const salt=crypto.getRandomValues(new Uint8Array(16));return{s:b64(salt),h:b64(await pinHash(pin,salt,PIN_IT)),i:PIN_IT,n:pin.length,m:mins,f:0,t:0}}
async function pinCheck(pin){const o=pinGet();if(!o)return true;try{return eqB(await pinHash(String(pin),unb64(o.s),o.i),unb64(o.h))}catch(e){return false}}
let locked=false,pinBuf='',hiddenAt=0,lockTick=null,lgFail=0,lgUntil=0;
const pinWait=()=>{const o=pinGet();return o&&o.t>Date.now()?'Demasiados intentos. Espera '+Math.ceil((o.t-Date.now())/1000)+' s':''};
function lockEl(){let e=document.getElementById('lock');if(!e){e=document.createElement('div');e.id='lock';e.setAttribute('role','dialog');e.setAttribute('aria-label','App bloqueada');document.body.appendChild(e)}return e}
function lockDraw(msg){const o=pinGet(),n=o?o.n:4;
 lockEl().innerHTML=`<div class="lk"><div class="lk-t">🔒 Gestión del Campo</div><div class="mu">Introduce tu PIN</div>
 <div class="lk-d" role="img" aria-label="${pinBuf.length} de ${n} cifras">${Array.from({length:n},(_,i)=>`<i class="${i<pinBuf.length?'on':''}"></i>`).join('')}</div>
 <div class="lk-m" role="status">${esc(msg||'')}</div>
 <div class="lk-k">${[1,2,3,4,5,6,7,8,9].map(d=>`<button type="button" data-a="pk" data-v="${d}">${d}</button>`).join('')}<span></span><button type="button" data-a="pk" data-v="0">0</button><button type="button" data-a="pkdel" aria-label="Borrar">⌫</button></div>
 <button type="button" class="lk-f" data-a="pkfg">${armed==='pk'?'Se borrarán los datos de este móvil (siguen en la nube). Pulsa otra vez':'¿Olvidaste el PIN? Cerrar sesión'}</button></div>`}
function lockWatch(){clearInterval(lockTick);if(!pinWait())return;lockTick=setInterval(()=>{if(!locked){clearInterval(lockTick);return}const w=pinWait();lockDraw(w);if(!w)clearInterval(lockTick)},1000)}
function lockApp(){if(!pinGet())return;locked=true;pinBuf='';lockEl().style.display='flex';lockDraw(pinWait());lockWatch();const a=document.getElementById('app');if(a){a.inert=true;a.setAttribute('aria-hidden','true')}}
function unlockApp(){locked=false;pinBuf='';clearInterval(lockTick);const e=document.getElementById('lock');if(e)e.style.display='none';const a=document.getElementById('app');if(a){a.inert=false;a.removeAttribute('aria-hidden')}}
async function pinPress(d){if(!locked)return;const o=pinGet();if(!o){unlockApp();return}
 if(o.t>Date.now()){lockDraw(pinWait());return}
 if(pinBuf.length>=o.n)return;pinBuf+=d;lockDraw('');
 if(pinBuf.length===o.n){const entered=pinBuf,good=await pinCheck(entered);
  if(good){o.f=0;o.t=0;pinPut(o);unlockApp();return}
  o.f=(o.f||0)+1;if(o.f>=5)o.t=Date.now()+Math.min(30*Math.pow(2,o.f-5),900)*1000;pinPut(o);pinBuf='';
  lockDraw(o.f>=5?pinWait():'PIN incorrecto ('+o.f+' de 5)');lockWatch()}}
function secCard(){const o=pinGet(),ok=pinOk(),f=(id,l)=>`<label>${l}<input id="${id}" type="password" inputmode="numeric" autocomplete="off" maxlength="6" pattern="[0-9]*"></label>`;
 const body=!ok?'<p class="mu" style="margin:0">Este navegador no permite el bloqueo con PIN.</p>':o
  ?`<div class="kv"><span>Bloqueo con PIN</span><b class="good">Activo ✓</b></div>
   <label>Bloquear la app después de<select id="pin-m">${[[0,'Al salir de la app'],[1,'1 minuto fuera'],[5,'5 minutos fuera'],[15,'15 minutos fuera']].map(([v,l])=>`<option value="${v}"${(o.m||0)===v?' selected':''}>${l}</option>`).join('')}</select></label>
   <div style="margin-top:8px">${f('pin0','PIN actual')}</div>
   <div class="g" style="margin-top:8px">${f('pin1','PIN nuevo')}${f('pin2','Repetir')}</div>
   <div class="row" style="margin-top:10px"><button class="btn" data-a="pinchg">Cambiar PIN</button><button class="btn d" data-a="pinoff">Quitar PIN</button></div>`
  :`<p class="mu" style="margin:0 0 10px">Pide un PIN al abrir la app. Útil si otra persona usa tu móvil.</p>
   <div class="g">${f('pin1','PIN (4 a 6 cifras)')}${f('pin2','Repetir')}</div>
   <button class="btn" style="width:100%;margin-top:10px" data-a="pinon">Activar bloqueo</button>`;
 return `<details class="card dd" data-od="seg"${od('seg')}><summary>🔒 Seguridad<small>${o?'Bloqueo con PIN activo':'Bloqueo con PIN desactivado'}</small></summary><div style="margin-top:12px">${body}<div class="mu" id="pin-msg" style="margin-top:8px"></div>
 <p class="mu" style="margin:10px 0 0">El PIN protege la app en este móvil. Tus datos viajan cifrados y solo se leen con tu correo y contraseña. Quien tenga acceso a fondo al móvil podría saltárselo, así que no sustituye a su bloqueo de pantalla.</p></div></details>`}
const ROWCAP=100;let showAllRows={};
const lim=(rows,k)=>showAllRows[k]?rows:rows.slice(0,ROWCAP);
const more=(rows,k)=>rows.length>ROWCAP&&!showAllRows[k]?`<button class="btn o" style="width:100%;margin-top:10px" data-a="showall" data-v="${k}">Mostrar las ${rows.length-ROWCAP} anteriores</button>`:'';

/* ---- Terreno y clima por parcela (parcelas_geo.json) y aptitud de cultivos ---- */
let GEO=null;
const USOS={OV:'Olivar',OF:'Olivar-frutal',TA:'Tierra arable',TH:'Huerta',VI:'Viñedo',FY:'Frutos secos',FO:'Forestal',PA:'Pasto con arbolado',PR:'Pasto arbustivo',PS:'Pastizal',IM:'Improductivo',IV:'Invernadero',CI:'Cítricos',ED:'Edificaciones',AG:'Aguas',CA:'Viales',ZU:'Zona urbana',ZV:'Zona verde'};
const gn=v=>typeof v==='number'&&Number.isFinite(v)?v:null;
function cleanGeo(j){if(!j||typeof j!=='object'||!j.parcelas||typeof j.parcelas!=='object')return null;
 const o={generado:/^\d{4}-\d{2}-\d{2}$/.test(String(j.generado))?String(j.generado):'',anios:arr(j.anios).map(gn).slice(0,2),parcelas:{}};
 for(const k of Object.keys(j.parcelas).slice(0,60)){const p=pnm(k),g=j.parcelas[k];if(!p||!g||typeof g!=='object')continue;const r={};
  const sg=g.sigpac;if(sg&&typeof sg==='object')r.sigpac={sup:gn(sg.sup),pend:gn(sg.pend),reg:gn(sg.reg),uso:ss(sg.uso,3),usos:Object.fromEntries(Object.entries(sg.usos&&typeof sg.usos==='object'?sg.usos:{}).slice(0,8).map(([a,b])=>[ss(a,3),gn(b)||0])),
   recintos:arr(sg.recintos).slice(0,30).map(x=>x&&typeof x==='object'?{rec:gn(x.rec),sup:gn(x.sup),pend:gn(x.pend),reg:gn(x.reg),uso:ss(x.uso,3)}:{})};
  const so=g.suelo;if(so&&typeof so==='object'){r.suelo={};for(const f of ['clay','sand','silt','ph','mo','cfvo','bdod'])r.suelo[f]=gn(so[f]);r.suelo.textura=ss(so.textura,30);r.suelo.prof=ss(so.prof,20)}
  const cl=g.clima;if(cl&&typeof cl==='object'){r.clima={};for(const f of ['tmedia','tmin_mes_frio','tmax_mes_calido','tmin_abs','dias_helada','dias_helada_fuerte','helada_feb','helada_mar','helada_abr','dias_calor35','lluvia_era5','lluvia_min','lluvia_max'])r.clima[f]=gn(cl[f]);r.clima.mes_frio=ss(cl.mes_frio,12);r.clima.mes_calido=ss(cl.mes_calido,12);r.clima.anios=arr(cl.anios).map(gn).slice(0,2)}
  if(g.lluvia&&typeof g.lluvia==='object')r.lluvia={chelsa_mm:gn(g.lluvia.chelsa_mm)};
  if(g.cuenca&&typeof g.cuenca==='object')r.cuenca={nombre:ss(g.cuenca.nombre,80),fuente:ss(g.cuenca.fuente,100),aprox:g.cuenca.aprox===true};
  r.altitud=gn(g.altitud);r.obsoleto=arr(g.obsoleto).map(x=>ss(x,12)).slice(0,8);
  r.errores=g.errores&&typeof g.errores==='object'?Object.fromEntries(Object.entries(g.errores).slice(0,8).map(([a,b])=>[ss(a,12),ss(b,160)])):{};
  o.parcelas[p]=r}
 return o}
async function loadGeo(){try{const r=await fetch('parcelas_geo.json',{cache:'no-cache'});if(!r.ok)return;const g=cleanGeo(await r.json());if(!g)return;GEO=g;
 try{localStorage.setItem('geo_v1',JSON.stringify(g))}catch(e){}if(USER&&tab==='par'&&!editing())render()}catch(e){}}

/* Datos SIGPAC: lo escrito a mano manda sobre lo automático */
const mv=x=>{const t=String(x==null?'':x).trim();return t===''?null:num(t)};
function sgVals(c,p){const d=(c.pdata||{})[p]||{},g=((GEO&&GEO.parcelas[p])||{}).sigpac||{},f=(m,a)=>{const x=mv(m);return x!=null?{v:x,src:'manual'}:a!=null?{v:a,src:'auto'}:{v:null,src:''}};
 const u=String(d.sg_uso||'').trim().toUpperCase().slice(0,3);
 return{sup:f(d.sg_sup,g.sup),pend:f(d.sg_pend,g.pend),reg:f(d.sg_reg,g.reg),uso:u?{v:u,src:'manual'}:g.uso?{v:g.uso,src:'auto'}:{v:'',src:''}}}
function datosP(c,p){const G=(GEO&&GEO.parcelas[p])||{},sg=sgVals(c,p),cl=G.clima||{},so=G.suelo||{};
 return{pend:sg.pend.v,reg:sg.reg.v,rain:(G.lluvia||{}).chelsa_mm??cl.lluvia_era5??null,tmin:cl.tmin_abs??null,hprim:cl.helada_feb!=null&&cl.helada_mar!=null?cl.helada_feb+cl.helada_mar:null,habr:cl.helada_abr??null,
  calor:cl.dias_calor35??null,clay:so.clay??null,ph:so.ph??null,cfvo:so.cfvo??null,riego:(((c.pdata||{})[p]||{}).riego==='Riego')||(sg.reg.v>0)}}

/* Aptitud: umbrales agronómicos generales y orientativos (no calibrados para tu zona). Un criterio malo basta para bajar el nivel. */
const alto=(a,b)=>v=>v>=a?2:v>=b?1:0,bajo=(a,b)=>v=>v<=a?2:v<=b?1:0,entre=(a,b,c,d)=>v=>v>=b&&v<=c?2:v>=a&&v<=d?1:0;
const K_=(t,g,f,n)=>({t,g,f,n});
const kLluvia=(a,b)=>K_('Lluvia anual',d=>d.rain,v=>fm(v)+' mm',alto(a,b)),kFrio=(a,b)=>K_('Frío extremo (mínima en 10 años)',d=>d.tmin,v=>fm(v)+' °C',alto(a,b)),kPend=(a,b)=>K_('Pendiente',d=>d.pend,v=>fm(v)+' %',bajo(a,b)),
 kArc=(a,b)=>K_('Arcilla',d=>d.clay,v=>fm(v)+' %',bajo(a,b)),kPh=(a,b,c,e)=>K_('pH del suelo',d=>d.ph,v=>fm(v),entre(a,b,c,e)),kPied=(a,b)=>K_('Piedras en el suelo',d=>d.cfvo,v=>fm(v)+' %',bajo(a,b)),
 kHel=(t,k,a,b)=>K_(t,d=>d[k],v=>fm(v)+' días/año',bajo(a,b)),kCalor=(a,b)=>K_('Calor de verano (días > 35 °C)',d=>d.calor,v=>fm(v)+' días/año',alto(a,b));
const CULT=[
 {id:'olivo_s',n:'Olivar de secano',agua:false,c:[kLluvia(450,300),kFrio(-8,-12),kPend(20,35),kArc(50,60),kPh(5,6,8.5,9),kPied(40,60)]},
 {id:'olivo_r',n:'Olivar de regadío',agua:true,c:[kFrio(-8,-12),kPend(20,35),kArc(50,60),kPh(5,6,8.5,9),kPied(40,60)]},
 {id:'almendro_s',n:'Almendro de secano',agua:false,c:[kLluvia(450,350),kHel('Heladas en floración (feb-mar)','hprim',1,3),kPend(15,25),kArc(40,50),kPh(6,6.5,8.2,8.8),kPied(35,50)]},
 {id:'almendro_r',n:'Almendro de regadío',agua:true,c:[kHel('Heladas en floración (feb-mar)','hprim',1,3),kPend(15,25),kArc(40,50),kPh(6,6.5,8.2,8.8),kPied(35,50)]},
 {id:'pistacho_s',n:'Pistachero de secano',agua:false,c:[kLluvia(350,250),kHel('Heladas en floración (abril)','habr',0.5,2),kFrio(-15,-20),kCalor(5,1),kPend(20,30),kArc(45,55),kPh(6.5,7,8.5,9),kPied(40,60)]},
 {id:'pistacho_r',n:'Pistachero de regadío',agua:true,c:[kHel('Heladas en floración (abril)','habr',0.5,2),kFrio(-15,-20),kCalor(5,1),kPend(20,30),kArc(45,55),kPh(6.5,7,8.5,9),kPied(40,60)]},
 {id:'cereal_s',n:'Cereal de secano (trigo, cebada)',agua:false,c:[kLluvia(400,320),kPend(8,12),K_('Arcilla',d=>d.clay,v=>fm(v)+' %',entre(8,15,45,55)),kPied(20,35),kPh(5.8,6.5,8.5,9)]}];
const NIVT=['no encaja','justo','bien'];
function aptitud(c,p){const d=datosP(c,p);
 return CULT.map(cu=>{const ev=cu.c.map(k=>{const v=k.g(d);return v==null?{t:k.t,sin:true}:{t:k.t,txt:k.f(v),n:k.n(v)}}),con=ev.filter(x=>!x.sin);
  let niv='sin';if(con.length>=3){const m=Math.min(...con.map(x=>x.n));niv=m===2?'apto':m===1?'justo':'no';if(cu.agua&&!d.riego&&niv!=='no')niv='agua'}
  return{id:cu.id,n:cu.n,niv,ev,sin:ev.length-con.length,score:con.length?con.filter(x=>x.n===2).length/con.length:0}})
 .sort((a,b)=>({apto:0,justo:1,agua:2,no:3,sin:4}[a.niv]-{apto:0,justo:1,agua:2,no:3,sin:4}[b.niv])||b.score-a.score)}

/* Márgenes de referencia (€/ha). Son aproximaciones: no incluyen la inversión de plantar ni la tierra. */
const REF_ALM={precio:5.3,fecha:'dic. 2026',m:{sb:{coste:792,kg:209,t:'secano, pendiente baja'},sa:{coste:896,kg:134,t:'secano, pendiente alta'},r:{coste:2272,kg:921,t:'regadío'}}};
function olivoPropio(){const rows=[];S.camps.forEach(x=>{ens(x);const q=calc(x);let ha=0,kg=0;x.parcels.forEach(p=>{const h=((x.pdata||{})[p]||{}).ha||0;if(h>0){ha+=h;kg+=sum(x.kilos.filter(k=>k.parcel===p),k=>k.kg)}});
 if(ha>0&&kg>0&&q.gas>0&&q.rend>0)rows.push({kgha:kg/ha,gasha:q.gas/ha,rend:q.rend})});
 if(!rows.length)return null;const m=k=>sum(rows,r=>r[k])/rows.length;return{n:rows.length,kgha:m('kgha'),gasha:m('gasha'),rend:m('rend')}}
function margenRef(c,p,id,pend){const e0=v=>(v<0?'−':'+')+eur(Math.abs(v)).replace(/\s?€/,' €')+'/ha';
 if(id==='olivo_s'){const o=olivoPropio();if(!o)return{res:'Sin referencia propia: faltan hectáreas o kilos en tus campañas',det:'Apunta las hectáreas de cada pedazo y los kilos para calcularlo con tus datos.'};
  const q=calc(c),pr=q.pmed>0?q.pmed:PRECIOS.r[0][1],m=o.kgha*o.rend/100*pr-o.gasha;
  return{res:`Tu referencia: ${e0(m)} (sin PAC)`,det:`Media de ${o.n} campaña${o.n>1?'s':''} tuyas: ${fm(o.kgha)} kg de aceituna/ha, rendimiento ${fm(o.rend)} %, gastos ${eur(o.gasha)}/ha, al precio medio de ${f2(pr)} €/L.`,src:'Tus propios datos de la app'}}
 if(id==='almendro_s'||id==='almendro_r'){const k=id==='almendro_r'?'r':(pend!=null&&pend>15?'sa':'sb'),mo=REF_ALM.m[k],m=mo.kg*REF_ALM.precio-mo.coste;
  return{res:`Referencia: ${e0(m)} (${mo.t})`,det:`Coste de referencia ${eur(mo.coste)}/ha y ${fm(mo.kg)} kg de almendra/ha: hace falta vender a ${f2(mo.coste/mo.kg)} €/kg para no perder. Precio usado: ${f2(REF_ALM.precio)} €/kg (almendra comuna, ${REF_ALM.fecha}). No incluye el coste de plantar ni la tierra.`,src:'Costes de referencia de la Junta de Andalucía (publicados en Andalucía Informa, 2026) y cotización de la Lonja de Albacete'}}
 if(id==='pistacho_s'||id==='pistacho_r')return{res:'Sin cifra fiable'+(id==='pistacho_s'?' en secano':''),det:'La prensa económica de 2026 habla de 3.000 a 8.500 €/ha netos en plantaciones bien llevadas, pero son escenarios de precio alto y no están contrastados. Pide a tu técnico un estudio con tus costes.',src:'Prensa (no contrastado)'};
 if(id==='olivo_r')return{res:'Sin referencia propia (tus datos son de secano)',det:'El informe del Ministerio sobre redes de olivar compara sistemas de secano y regadío; consúltalo o pide un estudio a tu técnico.',src:''};
 return{res:'Sin referencia cargada',det:'No he encontrado una cifra pública fiable para este cultivo.',src:''}}

// Lee la referencia SIGPAC: "23/2 · Pol. 28 · Parc. 27", "23/2/28/27" o "23:2:0:0:28:27".
function leerRef(ref){
 const t=String(ref||'');let m=/pol\.?\s*(\d+)\D*?parc?\.?\s*(\d+)/i.exec(t);
 if(m){const p=/(\d+)\s*\/\s*(\d+)/.exec(t.slice(0,m.index));return{po:+m[1],pa:+m[2],pr:p?+p[1]:0,mu:p?+p[2]:0}}
 const n=t.trim().split(/\s*[:\/\-]\s*/).map(Number);if(n.some(x=>!Number.isInteger(x)))return null;
 if(n.length>=6)return{pr:n[0],mu:n[1],ag:n[2],zo:n[3],po:n[4],pa:n[5]};
 if(n.length===4)return{pr:n[0],mu:n[1],po:n[2],pa:n[3]};
 if(n.length===2&&t.trim())return{po:n[0],pa:n[1],pr:0,mu:0};
 return null;
}
const refDe=(c,p)=>[c,...[...S.camps].reverse()].map(x=>((x.pdata||{})[p]||{}).sigpac).find(Boolean)||'';
function polPar(c,p){const r=leerRef(refDe(c,p));return r?'Pol. '+r.po+' · Parc. '+r.pa:''}
// Pide al servidor los datos del SIGPAC y rellena la superficie y la referencia del pedazo.
async function desdeSigpac(cid,n,ref){
 const aviso=t=>showBar(t,'Vale',()=>{},8000);aviso('Consultando el SIGPAC…');
 let j;try{const r=await fetch('api/parcela',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({nombre:n,...ref})});j=await r.json()}catch(e){aviso('Sin conexión: vuelve a probar con cobertura');return}
 if(!j.ok){aviso(j.error==='sesion'?'Vuelve a iniciar sesión':j.error||'No se ha podido consultar');return}
 const c=S.camps.find(x=>x.id===cid);if(!c)return;const d=c.pdata[n]||(c.pdata[n]={});d.sigpac=j.ref;if(j.sup>0)d.ha=j.sup;
 save();await loadGeo();render();aviso(n+': '+(j.sup>0?fm(j.sup)+' ha según SIGPAC':'referencia guardada'));
}
function geoBlock(c,p,i){const G=(GEO&&GEO.parcelas[p])||null,sg=sgVals(c,p),d=(c.pdata||{})[p]||{},pid=esc(p);
 const src=x=>x.src==='manual'?' <span class="ps">a mano</span>':x.src==='auto'?' <span class="ps g">SIGPAC</span>':'',val=(x,f)=>x.v==null?'—':f(x.v),kv=(l,v)=>`<div class="kv"><span>${l}</span><b>${v}</b></div>`;
 const inp=(f,l,ph)=>`<label>${l}<input type="text" inputmode="decimal" autocomplete="off" data-t="pd" data-p="${pid}" data-f="${f}" value="${esc(d[f]||'')}"${ph?` placeholder="${ph}"`:''}></label>`;
 const ha=d.ha||0,dif=sg.sup.v!=null&&ha>0&&Math.abs(sg.sup.v-ha)/ha>0.1;
 const ob=G&&G.obsoleto&&G.obsoleto.length?`<p class="mu" style="margin:6px 0">⚠️ Datos de una consulta anterior: ${esc(G.obsoleto.join(', '))}.</p>`:'';
 const er=G&&G.errores&&Object.keys(G.errores).length?`<p class="mu" style="margin:6px 0">No se pudo obtener: ${esc(Object.keys(G.errores).join(', '))}.</p>`:'';
 const so=G&&G.suelo,cl=G&&G.clima,ll=G&&G.lluvia,cu=G&&G.cuenca;
 let t=`<div class="mu" style="font-weight:700;color:var(--ink);margin:2px 0 4px">SIGPAC</div>
 ${kv('Superficie del recinto'+src(sg.sup),val(sg.sup,v=>fm(v)+' ha'))}${dif?`<p class="mu" style="margin:0 0 6px">⚠️ Difiere de la superficie de tu ficha (${fm(ha)} ha).</p>`:''}
 ${kv('Uso'+src(sg.uso),sg.uso.v?esc(sg.uso.v)+(USOS[sg.uso.v]?' · '+USOS[sg.uso.v]:''):'—')}
 ${kv('Pendiente media'+src(sg.pend),val(sg.pend,v=>fm(v)+' %'))}
 ${kv('Coeficiente de regadío'+src(sg.reg),val(sg.reg,v=>fm(v)+' %'+(v>0?' (regable)':' (secano)')))}
 <details class="tm"><summary>Escribir los datos del SIGPAC a mano</summary><div><div class="g">${inp('sg_sup','Superficie (ha)')}${inp('sg_uso','Uso (código)','OV')}${inp('sg_pend','Pendiente (%)')}${inp('sg_reg','Coef. de regadío (%)')}</div><p class="mu" style="margin:6px 0 0">Lo que escribas aquí manda sobre los datos automáticos. Déjalo vacío para usar los automáticos.</p></div></details>`;
 if(so)t+=`<div class="mu" style="font-weight:700;color:var(--ink);margin:12px 0 4px">Suelo (SoilGrids, ${esc(so.prof||'0-30 cm')})</div>
 ${kv('Textura',esc(so.textura||'—'))}${kv('Arcilla · arena · limo',[so.clay,so.sand,so.silt].map(v=>v==null?'—':fm(v)+' %').join(' · '))}${kv('pH',so.ph==null?'—':fm(so.ph))}${kv('Materia orgánica',so.mo==null?'—':fm(so.mo)+' %')}${kv('Piedras',so.cfvo==null?'—':fm(so.cfvo)+' %')}`;
 if(ll||cl){t+=`<div class="mu" style="font-weight:700;color:var(--ink);margin:12px 0 4px">Lluvia y temperaturas</div>`;
  if(ll&&ll.chelsa_mm!=null)t+=kv('Lluvia media anual (CHELSA, 1981-2010)',fm(ll.chelsa_mm)+' mm');
  else if(cl&&cl.lluvia_era5!=null)t+=kv('Lluvia media anual (ERA5, últimos 10 años)',fm(cl.lluvia_era5)+' mm');
  if(cl){const a=(cl.anios&&cl.anios[0])?`${cl.anios[0]}-${cl.anios[1]}`:'10 años';
   if(cl.lluvia_era5!=null)t+=kv(`Lluvia en ${a} (ERA5-Land)`,fm(cl.lluvia_era5)+' mm'+(cl.lluvia_min!=null?` · de ${fm(cl.lluvia_min)} a ${fm(cl.lluvia_max)}`:''));
   if(cl.tmedia!=null)t+=kv(`Temperatura media ${a}`,fm(cl.tmedia)+' °C');
   if(cl.tmin_mes_frio!=null)t+=kv(`Mes más frío${cl.mes_frio?' ('+esc(cl.mes_frio)+')':''}: mínima media`,fm(cl.tmin_mes_frio)+' °C');
   if(cl.tmin_abs!=null)t+=kv('Mínima absoluta',fm(cl.tmin_abs)+' °C');
   if(cl.dias_helada!=null)t+=kv('Días de helada al año',fm(cl.dias_helada)+(cl.helada_feb!=null?` · feb ${fm(cl.helada_feb)} · mar ${fm(cl.helada_mar)} · abr ${fm(cl.helada_abr)}`:''));
   if(cl.tmax_mes_calido!=null)t+=kv(`Mes más cálido${cl.mes_calido?' ('+esc(cl.mes_calido)+')':''}: máxima media`,fm(cl.tmax_mes_calido)+' °C');
   if(cl.dias_calor35!=null)t+=kv('Días de más de 35 °C al año',fm(cl.dias_calor35))}}
 if(G&&G.altitud!=null)t+=kv('Altitud aproximada',fm(G.altitud)+' m');
 if(cu&&cu.nombre)t+=kv('Cuenca hidrográfica',esc(cu.nombre)+(cu.aprox?' <span class="ps w">aprox.</span>':''));
 t+=ob+er;
 if(!G)t+=`<p class="mu" style="margin:10px 0 0">Aún no hay datos automáticos de suelo, clima ni cuenca para este pedazo. Mira "Datos del terreno y clima" arriba para saber cómo cargarlos.</p>`;
 const ap=aptitud(c,p),ref=sg.uso.v==='OV'?'olivo':'';
 const lab={apto:['✅ Encaja bien','g'],justo:['🟡 Justo','w'],agua:['💧 Necesita riego','w'],no:['⛔ No encaja','r'],sin:['Faltan datos','']};
 const cul=ap.map(a=>{const mg=margenRef(c,p,a.id,sg.pend.v),[tx,cl2]=lab[a.niv],act=(a.id==='olivo_s'||a.id==='olivo_r')&&ref;
  return `<details class="tr"><summary><span class="t1">${esc(a.n)}</span> <span class="ps${cl2?' '+cl2:''}">${tx}</span>${act?' <span class="ps">cultivo actual</span>':''}<br><span class="t2">${esc(mg.res)}</span></summary>
  <div style="margin-top:8px">${a.ev.map(e=>e.sin?`<div class="kv"><span>${esc(e.t)}</span><b>sin dato</b></div>`:`<div class="kv"><span>${esc(e.t)}</span><b class="${e.n===0?'neg':e.n===2?'good':''}">${esc(e.txt)} · ${NIVT[e.n]}</b></div>`).join('')}
  ${a.niv==='agua'?'<p class="mu" style="margin:6px 0">El terreno encaja, pero necesita agua de riego y no consta que este pedazo la tenga (coeficiente de regadío 0). Si tiene riego, márcalo como "Riego" en su ficha.</p>':''}
  <p class="mu" style="margin:8px 0 0">${esc(mg.det||'')}</p>${mg.src?`<p class="mu" style="margin:4px 0 0">Fuente: ${esc(mg.src)}</p>`:''}</div></details>`}).join('');
 return `<details class="tm" data-od="ter${i}"${od('ter'+i)}><summary>🛰️ Terreno y clima</summary><div>${t}</div></details>
 <details class="tm" data-od="cul${i}"${od('cul'+i)}><summary>🌱 Qué cultivos le encajan</summary><div><p class="mu" style="margin:0 0 6px">Orientativo: usa datos de baja resolución y reglas generales. No sustituye a un análisis de suelo ni a un estudio de un técnico: plantar es una inversión a muchos años.</p>${cul}</div></details>`}
function geoIntro(){const n=GEO?Object.keys(GEO.parcelas).length:0,fe=GEO&&GEO.generado?GEO.generado:'',an=GEO&&GEO.anios&&GEO.anios[0]?`${GEO.anios[0]}-${GEO.anios[1]}`:'';
 return `<details class="card dd" data-od="geo"${openD.geo===undefined&&!GEO?' open':od('geo')}><summary>🛰️ Datos del terreno y clima<small>${GEO?`Actualizados el ${esc(fe)}${an?' · clima '+esc(an):''}`:'Aún sin cargar'}</small></summary><div style="margin-top:12px">
 <p class="mu" style="margin:0 0 8px">${GEO?`Hay datos automáticos de ${n} pedazo${n===1?'':'s'}. Puedes corregir a mano los del SIGPAC en cada ficha.`:'Todavía no hay datos automáticos. Los reúne el servidor de Cloudflare solo, una parcela en cada pasada. Mientras tanto puedes escribir a mano los datos del SIGPAC en cada pedazo.'}</p>
 <p style="margin:8px 0 0;font-size:13.5px" class="mu"><b>Fuentes.</b> SIGPAC (FEGA, Ministerio de Agricultura): superficie, uso, pendiente y coeficiente de regadío. SoilGrids 2.0 (ISRIC, CC BY 4.0): suelo a 250 m. ERA5-Land (Copernicus Climate Change Service), servido por Open-Meteo.com (CC BY 4.0): temperaturas y lluvia de los últimos 10 años en celdas de unos 9 km. Ministerio para la Transición Ecológica: demarcación hidrográfica.</p>
 <p style="margin:8px 0 0;font-size:13.5px" class="mu"><b>Límites.</b> El suelo y el clima salen de mapas de baja resolución: en sierras la temperatura real de una parcela puede ser más fría o más cálida que la de su celda. La aptitud de cultivos aplica reglas generales y no tiene en cuenta la profundidad del suelo, el agua disponible ni las variedades. Los márgenes son aproximaciones con datos públicos y no incluyen la inversión de plantar.</p></div></details>`}
const NUMF=['kg','rend','amount','price','jornal','phora','ssdia','sacos','precio','olivos','ingOver','pVE','pV','pL','ps','sup','ha','anyo','cant'];
const $=s=>document.querySelector(s);
const uid=()=>Math.random().toString(36).slice(2,9);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>{const n=parseFloat(String(v).replace(',','.'));return isFinite(n)?n:0};
const sum=(a,f)=>a.reduce((s,x)=>s+f(x),0);
const NF_FM=new Intl.NumberFormat('es-ES',{maximumFractionDigits:2,useGrouping:'always'}),NF_EUR=new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR',useGrouping:'always'}),NF_F2=new Intl.NumberFormat('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2,useGrouping:'always'});
const fm=n=>NF_FM.format(+n||0);
const eur=n=>NF_EUR.format(+n||0);
const today=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
const fdate=d=>d?d.split('-').reverse().join('/'):'';
let S,tab='res',armed=null,adding=false,lastDate='',lastParcel='';

function newCamp(name,from){return{id:uid(),name,price:3.56,pVE:PRECIOS.r[0][1],pV:PRECIOS.r[1][1],pL:PRECIOS.r[2][1],jornal:0,phora:from&&from.phora||0,
 parcels:from?[...from.parcels]:['Laguna','Cabaña','Habanero','Lagunillas'],
 olivos:from?{...from.olivos}:{Laguna:65,Cabaña:95,Habanero:190,Lagunillas:170},
 workers:(from?from.workers:[]).map(w=>({id:uid(),name:w.name,cj:w.cj!==false,ss:!!w.ss,dni:w.dni||'',naf:w.naf||'',days:[]})),
 titular:from&&from.titular||'',finca:from&&from.finca||'',codigo:from&&from.codigo||'',nif:from&&from.nif||'',sistema:from&&from.sistema||'',nifap:from&&from.nifap||'',nivel:from&&from.nivel||'',roma:from&&from.roma||'',iteafu:from&&from.iteafu||'',cultivos:from&&from.cultivos||'',iteaf:from&&from.iteaf||'',kilos:[],gastos:[],abonos:[],fuera:[],pac:[],tratas:[],pdata:from?JSON.parse(JSON.stringify(from.pdata||{})):{}}}
function norm(c){clean(c);c.pac=c.pac||[];(c.workers||[]).forEach(w=>{w.days=(w.days||[]).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d));w.dp=w.dp||{};w.pagos=w.pagos||[]});if(c.autoP===undefined&&!/^h\d/.test(c.id)&&isPast(c))c.autoP=false;if(autoOn(c)){c.pVE=PRECIOS.r[0][1];c.pV=PRECIOS.r[1][1];c.pL=PRECIOS.r[2][1]}(c.kilos||[]).forEach(k=>{if(k.tipo==='Mezcla')k.tipo='Revuelta'});c.abonos=c.abonos||[];c.fuera=c.fuera||[];c.tratas=c.tratas||[];c.pdata=c.pdata||{};if(!c.olivos){c.olivos={};const d={Laguna:65,Cabaña:95,Habanero:190,Lagunillas:170};c.parcels.forEach(p=>{if(d[p])c.olivos[p]=d[p]})}}
function load(){load0()}
function load0(){try{const r=localStorage.getItem(KEY);if(r){const o=JSON.parse(r);if(o&&o.camps&&o.camps.length){S=o;cleanS();S.camps.forEach(norm);return}}}catch(e){}
 const c=newCamp('Campaña 26/27');S={cur:c.id,camps:[c]}}
firebase.initializeApp(firebaseConfig);
const auth=firebase.auth(),fs=firebase.firestore();
let USER=null,authReady=false,synced=false,pushed={},ptimer=null,busy=false,again=false,syncMsg='',dirty=false,syncing=false,wasEmpty=false;
const colRef=()=>fs.collection('users').doc(USER.uid).collection('campanas');
function setSync(m){syncMsg=m;const e=document.getElementById('sync');if(e)e.textContent=m}
function save(ns){if(!ns){const c=cur();if(c)c.upd=Date.now()}try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}schedulePush()}
function schedulePush(){if(!USER||!synced)return;dirty=true;setSync('☁️ Guardando…');clearTimeout(ptimer);ptimer=setTimeout(push,700)}
async function push(){if(busy){again=true;return}busy=true;dirty=false;
 try{const ids=new Set(S.camps.map(c=>c.id));
  for(let i=0;i<S.camps.length;i++){const c=S.camps[i],j=JSON.stringify({...c,ord:i});
   if(pushed[c.id]!==j){await colRef().doc(c.id).set(JSON.parse(j));pushed[c.id]=j}}
  for(const id of Object.keys(pushed)){if(!ids.has(id)){await colRef().doc(id).delete();delete pushed[id];S.dels=(S.dels||[]).filter(x=>x!==id)}}
  saveKnown();setSync('☁️ Guardado en la nube')}
 catch(e){setSync('⚠️ No se pudo guardar en la nube ('+(e.code||'error')+'). Sigue guardado en este dispositivo')}
 busy=false;if(again){again=false;schedulePush()}}
function saveKnown(){S.known=Object.keys(pushed);try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}}
const pending=()=>S.camps.some((c,i)=>pushed[c.id]!==JSON.stringify({...c,ord:i}));
const editing=()=>{const a=document.activeElement;return !!(a&&/^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)&&$('#app').contains(a))};
async function initSync(){await initSync0()}
/* Fusiona nube y dispositivo por campaña: gana la que tenga `upd` mas reciente.
   S.known = campañas que ya estaban en la nube; S.dels = borradas aqui pendientes de borrar alli. */
async function initSync0(quiet){if(syncing)return;syncing=true;try{
 if(!quiet)setSync('☁️ Conectando…');
 const snap=await colRef().get();
 if(snap.metadata.fromCache){setSync('⚠️ Sin conexión con la nube. Datos solo en este dispositivo');return}
 const cloud=snap.docs.map(d=>JSON.parse(JSON.stringify(d.data()))).sort((a,b)=>(a.ord||0)-(b.ord||0));
 const before=JSON.stringify(S.camps)+S.cur;wasEmpty=!cloud.length;
 if(cloud.length){
  const dels=new Set(S.dels||[]),known=new Set(S.known||[]),ids=new Set(cloud.map(c=>c.id)),out=[],np={};
  for(const d of cloud){if(dels.has(d.id))continue;
   const l=known.size?S.camps.find(x=>x.id===d.id):null;
   if(l&&(l.upd||0)>(d.upd||0))out.push(l);
   else{np[d.id]=JSON.stringify({...d,ord:out.length});norm(d);out.push(d)}}
  if(known.size)S.camps.forEach(l=>{if(!ids.has(l.id)&&!known.has(l.id))out.push(l)});
  if(!out.length)out.push(newCamp('Campaña nueva'));
  for(const id of dels)if(ids.has(id))await colRef().doc(id).delete();
  S.dels=[];S.camps=out;pushed=np;
  if(!S.camps.some(x=>x.id===S.cur))S.cur=S.camps[0].id}
 else pushed={};
 synced=true;saveKnown();lastSyncAt=Date.now();
 if(!quiet||JSON.stringify(S.camps)+S.cur!==before&&!editing())render();
 setSync('☁️ Guardado en la nube');
 if(wasEmpty)await push();else if(pending())schedulePush();
}catch(e){setSync((e.code==='unavailable'||!navigator.onLine)?'⚠️ Sin conexión con la nube. Datos solo en este dispositivo':'⚠️ No se pudo conectar con la nube ('+(e.code||'error')+')')}
finally{syncing=false}}
let lastSyncAt=0;
function resync(ev){if(!USER||syncing)return;if(!synced){initSync();return}if(busy||dirty)return;if(!(ev&&ev.type==='online')&&Date.now()-lastSyncAt<60000)return;initSync0(true)}
function vLogin(){return `<h1>🫒 Campaña de aceituna</h1><div class="card"><h2>Entrar</h2>
 <label>Correo<input type="email" id="lg-e" autocomplete="username"></label>
 <label style="margin-top:8px">Contraseña<input type="password" id="lg-p" autocomplete="current-password" data-enter="login"></label>
 <button class="btn" style="width:100%;margin-top:10px" data-a="login">Entrar</button><div class="mu" id="lg-m" style="margin-top:8px" role="status"></div></div>`}
const cur=()=>S.camps.find(c=>c.id===S.cur)||S.camps[0];

function seasonStart(){const d=new Date();return d.getMonth()>=7?d.getFullYear():d.getFullYear()-1}
function isPast(c){const m=/(\d{2})\/(\d{2})/.exec(c.name||'');return !!m&&2000+(+m[1])<seasonStart()}
function autoOn(c){return c.autoP===undefined?(!/^h\d/.test(c.id)&&!isPast(c)):c.autoP}
function priceOf(c,t){const f=t==='Vuelo'?'pVE':t==='Revuelta'?'pV':t==='Suelo'?'pL':'';if(!f)return c.price;const v=autoOn(c)?PRECIOS.r[{pVE:0,pV:1,pL:2}[f]][1]:c[f];return v>0?v:c.price}
// Cuota por jornada según el año de cada día; si se escribe un importe en Ajustes, manda ese.
const CUOTAS={2026:14.54};
const ssDia=(c,d)=>{if(c.ssdia>0)return c.ssdia;const a=+String(d||today()).slice(0,4),k=Object.keys(CUOTAS).map(Number).sort((x,y)=>x-y);return CUOTAS[k.filter(y=>y<=a).pop()||k[0]]};
const ssSum=(c,w)=>w.ss?sum(w.days,d=>ssDia(c,d)):0;
fetch('cuotas.json',{cache:'no-cache'}).then(r=>r.ok?r.json():{}).then(j=>{let n=0;for(const [a,v] of Object.entries(j))if(v>8&&v<30&&CUOTAS[a]!==v){CUOTAS[a]=v;n=1}if(n)paint()}).catch(()=>{});
// Quien no cobra (casilla desmarcada) cuenta sus jornales, pero no suman dinero.
const cobra=w=>w.cj!==false,hayPrecio=c=>c.phora>0||c.jornal>0;
// Con precio por hora se paga según las horas apuntadas; si no, el precio antiguo por jornal.
const minsDia=(w,d)=>sum((w.fich||[]).filter(f=>f.date===d),mins);
const costeDia=(c,w,d)=>c.phora>0?minsDia(w,d)/60*c.phora:c.jornal||0;
const costeW=(c,w)=>cobra(w)?Math.round(sum(w.days,d=>costeDia(c,w,d))*100)/100:0;
const costeTotal=c=>sum(c.workers,w=>costeW(c,w));
function calc(c){const kg=sum(c.kilos,k=>k.kg),wr=c.kilos.filter(k=>k.rend>0),wk=sum(wr,k=>k.kg);
 const rend=wk?sum(wr,k=>k.kg*k.rend)/wk:0,litros=kg*rend/100,ing=c.ingOver>0?c.ingOver:sum(c.kilos,k=>k.kg*(k.rend>0?k.rend:rend)/100*priceOf(c,k.tipo));
 const seg=sum(c.workers,w=>ssSum(c,w));
 const dias=sum(c.workers,w=>w.days.length),jor=costeTotal(c),gas=sum(c.gastos,g=>g.amount)+sum(c.abonos||[],g=>g.amount)+sum(c.tratas||[],t=>t.amount)+jor+seg;
 const pac=sum(c.pac||[],p=>p.amount);return{kg,rend,litros,ing,pac,dias,jor,seg,gas,ben:ing+pac-gas,clit:litros>0?gas/litros:0,ckg:kg>0?gas/kg:0,pmin:litros>0?Math.max(0,(gas-pac)/litros):0,pmed:litros>0?ing/litros:0,kjor:dias>0?kg/dias:0}}
function calcMap(){const c=cur(),r=calc(c),m={};
 m.kg=fm(r.kg)+' kg';m.rend=r.rend?fm(r.rend)+' %':'—';m.litros=fm(r.litros)+' L';m.ing=eur(r.ing);
 m.gas=eur(r.gas);m.ben=eur(r.ben);
 const be=r.litros>0,sgn=(v,u)=>(v<0?'−':'+')+f2(Math.abs(v))+' '+u;
 m.pmin=be?f2(r.pmin)+' €/L':'—';m.clit=be?f2(r.clit)+' €/L':'—';m.pmed=be?f2(r.pmed)+' €/L':'—';m.ckg=r.kg>0?f2(r.ckg)+' €/kg':'—';m.bkg=r.kg>0?sgn(r.ben/r.kg,'€/kg'):'—';
 m.verd=!be?'Apunta kilos con rendimiento para calcularlo':r.pmed>=r.pmin?'✅ Con tu precio medio cubres costes':'⚠️ Con tu precio medio pierdes '+f2(r.pmin-r.pmed)+' €/L';
 PRECIOS.r.forEach((p,i)=>m['m'+i]=be?sgn(p[1]-r.pmin,'€/L'):'—');
 ens(c);m.ttr=eur(sum(c.tratas,t=>t.amount));m.tn=String(c.tratas.length);
 let tha=0,tol=0,kh=0,hh=0,ko=0,oo=0;
 c.parcels.forEach(p=>{const d=c.pdata[p]||{},ks=c.kilos.filter(k=>k.parcel===p),kg=sum(ks,k=>k.kg),ol=c.olivos[p]||0,ha=d.ha||0,
  lit=sum(ks,k=>k.kg*(k.rend>0?k.rend:r.rend)/100),
  dir=sum(c.gastos.filter(g=>g.parcel===p),g=>g.amount)+sum(c.abonos.filter(a=>a.parcel===p),a=>a.amount)+sum(c.tratas.filter(t=>t.parcel===p),t=>t.amount);
  tha+=ha;tol+=ol;if(ha>0){hh+=ha;kh+=kg}if(ol>0){oo+=ol;ko+=kg}
  m['pkg:'+p]=fm(kg)+' kg';m['pko:'+p]=ol>0&&kg>0?fm(kg/ol)+' kg':'—';m['pkh:'+p]=ha>0&&kg>0?fm(kg/ha)+' kg/ha':'—';
  m['pdn:'+p]=ol>0&&ha>0?fm(Math.round(ol/ha))+' olivos/ha':'—';m['plt:'+p]=kg>0?fm(lit)+' L':'—';m['pcs:'+p]=eur(dir)});
 m.tha=fm(tha)+' ha';m.tol=fm(tol);m.tkh=hh>0&&kh>0?fm(kh/hh)+' kg/ha':'—';m.tko=oo>0&&ko>0?fm(ko/oo)+' kg':'—';
 {const dj=r.dias>0;m.kjor=dj&&r.kg>0?fm(r.kg/r.dias)+' kg':'—';m.ljor=dj&&r.litros>0?fm(r.litros/r.dias)+' L':'—';
  m.jk1000=dj&&r.kg>0?fm(Math.round(r.dias/r.kg*10000)/10)+' jornales':'—';
  m.cjkg=dj&&r.kg>0&&hayPrecio(c)?f2(r.jor/r.kg)+' €/kg':'—';m.cjl=dj&&r.litros>0&&hayPrecio(c)?f2(r.jor/r.litros)+' €/L':'—';
  m.pjor=r.gas>0&&r.jor>0?fm(Math.round(r.jor/r.gas*100))+' %':'—'}
 {const sp=simSp(r),lit=r.litros,bs=lit*sp+r.pac-r.gas;
  m.simv=f2(sp)+' €/L';m.simi=lit>0?eur(lit*sp+r.pac):'—';m.simb=lit>0?eur(bs):'—';
  m.simd=lit>0?(bs-r.ben<0?'−':'+')+eur(Math.abs(bs-r.ben)):'—';m.simm=lit>0?sgn(sp-r.pmin,'€/L'):'—';m.sim10=lit>0?eur(lit*0.1):'—';
  const fc=forecast(c,r);
  if(fc){fc.sc.forEach((x,i)=>{const l=x.kg*fc.rend/100;m['fk'+i]=fm(Math.round(x.kg));m['fl'+i]=fc.rend>0?fm(Math.round(l)):'—';m['fb'+i]=fc.rend>0?eur(l*sp+r.pac-fc.gas):'—'});
   m.fgas=eur(fc.gas);m.fprog=fc.avgKg>0?fm(r.kg)+' kg · '+fm(Math.round(r.kg/fc.avgKg*100))+' %':'—'}}m.dias=String(r.dias);m.jor=eur(r.jor);
 m.tkg=fm(r.kg);m.pacT=eur(r.pac);m.tab=eur(sum(c.abonos,a=>a.amount));m.tsac=fm(sum(c.abonos,a=>a.sacos));c.abonos.forEach(a=>m['ol:'+a.id]=fm(c.olivos[a.parcel]||0));m.fd=String(c.fuera.length);m.fp=eur(sum(c.fuera,f=>f.amount));m.tlit=fm(sum(c.kilos,k=>k.kg*k.rend/100));m.gall=eur(r.gas);
 c.kilos.forEach(k=>m['lit:'+k.id]=k.rend?fm(k.kg*k.rend/100):'—');
 let tpg=0,tpe=0;
 c.workers.forEach(w=>{m['wd:'+w.id]=String(w.days.length);w.days.forEach(d=>{m['fd:'+w.id+':'+d]=estadoDia(w,d)});const mt=sum(w.days,d=>minsDia(w,d)),sinH=w.days.filter(d=>!minsDia(w,d)).length;m['wc:'+w.id]=(mt?hm(mt)+' · ':'')+(hayPrecio(c)&&cobra(w)?eur(costeW(c,w)):'')+(c.phora>0&&cobra(w)&&sinH?' · ⚠️ '+sinH+' días sin horas':'')+(w.ss?' · SS '+eur(ssSum(c,w)):'');
  const pg=sum(w.pagos||[],x=>x.amount),pen=costeW(c,w)-pg;tpg+=pg;if(hayPrecio(c)&&cobra(w)&&pen>0)tpe+=pen;
  m['wpag:'+w.id]=eur(pg);m['wpen:'+w.id]=!hayPrecio(c)||!cobra(w)?'—':Math.abs(pen)<0.005?'✅ Al día':pen>0?eur(pen):eur(-pen)+' pagado de más'});
 m.tpag=eur(tpg);m.tpen=hayPrecio(c)?eur(tpe):'—';
 return m}
function olHtml(){return '<span id="b-ol" style="display:block;margin-top:4px;color:var(--ac);font-weight:700;font-size:13px"></span><button type="button" class="x" data-a="editol" style="padding:2px 0;font-size:13px;color:var(--ac);font-weight:700">✏️ Editar olivos</button>'}
function updOl(){const e=document.getElementById('b-ol');if(e)e.textContent='🌳 '+fm(cur().olivos[val('b-p')]||0)+' olivos'}
function paint(){updOl();const m=calcMap(),q=calc(cur());document.querySelectorAll('[data-calc]').forEach(el=>{const k=el.dataset.calc;el.textContent=m[k]==null?'':m[k];
 if(k==='ben'||k==='bkg')el.classList.toggle('neg',q.ben<0);
 if(k==='verd')el.classList.toggle('neg',q.litros>0&&q.pmed<q.pmin);
 if(/^m\d$/.test(k)){const lo=q.litros>0&&PRECIOS.r[+k[1]][1]<q.pmin;el.classList.toggle('neg',lo);el.classList.toggle('good',q.litros>0&&!lo)}
 if(k==='simb'||k==='simd'||k==='simm'){const sp=simSp(q),bs=q.litros*sp+q.pac-q.gas;
  if(k==='simb')el.classList.toggle('neg',q.litros>0&&bs<0);
  if(k==='simd'){el.classList.toggle('neg',q.litros>0&&bs<q.ben);el.classList.toggle('good',q.litros>0&&bs>q.ben)}
  if(k==='simm'){const lo=q.litros>0&&sp<q.pmin;el.classList.toggle('neg',lo);el.classList.toggle('good',q.litros>0&&!lo)}}
 if(/^fb\d$/.test(k))el.classList.toggle('neg',/^[-−]/.test(m[k]))})}

const opts=(list,sel,extra)=>(extra||'')+list.map(p=>`<option${p===sel?' selected':''}>${esc(p)}</option>`).join('');
const parcelOpts=(c,sel,blank)=>{const l=[...c.parcels];if(sel&&!l.includes(sel))l.push(sel);
 return (blank!=null?`<option value="">${blank}</option>`:'')+opts(l,sel)};

function head(){const c=cur();
 const nm=c.name.replace(/(\d{2})\/(\d{2})/,(m,a,b)=>(+a+1)+'/'+(+b+1));
 return `<div class="row" style="margin-bottom:10px">${tab!=='res'?'<button class="btn o" data-a="back" aria-label="Atrás" style="padding:6px 14px;font-size:20px">←</button>':''}<h1 style="margin:0">🫒 Campaña de aceituna</h1></div><div id="sync" class="mu" style="margin:-6px 0 10px"></div>
 <div class="row" style="margin-bottom:12px;flex-wrap:nowrap;align-items:center">${nav()}<select id="camp" style="margin:0;flex:1;width:auto;min-width:0;height:48px;padding:6px 8px;font-size:15px">${S.camps.map(x=>`<option value="${x.id}"${x.id===c.id?' selected':''}>${esc(x.name)}</option>`).join('')}</select>
 <button class="btn" data-a="newc" style="height:48px;padding:0 10px;font-size:14px;white-space:nowrap">＋ Campaña</button></div>
 ${adding?`<div class="card"><label>Nombre de la nueva campaña<input id="ncn" value="${esc(nm)}" data-enter="savec"></label>
 <label style="margin:8px 0;display:flex;gap:8px;align-items:center"><input type="checkbox" id="ncc" checked style="width:auto;margin:0"> Copiar pedazos y jornaleros de la campaña actual</label>
 <div class="row"><button class="btn" data-a="savec">Crear campaña</button><button class="btn o" data-a="cancelc">Cancelar</button></div></div>`:''}`}

function vAju(){const c=cur();return `<div class="card"><h2>⚙️ Ajustes</h2><div>
 <label>Nombre<input data-t="c" data-f="name" value="${esc(c.name)}"></label>
 <div class="g" style="margin-top:8px"><label>Precio general (€/litro)<input type="number" step="any" inputmode="decimal" data-t="c" data-f="price" value="${c.price}"></label>
 <label>Precio por hora (€)<input type="number" step="any" inputmode="decimal" data-t="c" data-f="phora" value="${c.phora>0?c.phora:''}"></label>${c.jornal>0&&!(c.phora>0)?`<label>Precio por jornal antiguo (se usa sin precio por hora)<input type="number" step="any" inputmode="decimal" data-t="c" data-f="jornal" value="${c.jornal}"></label>`:''}<label>Seguridad Social por jornal (€)<input type="number" step="any" inputmode="decimal" data-t="c" data-f="ssdia" value="${c.ssdia>0?c.ssdia:''}" placeholder="Automático (${f2(ssDia(c))})"></label></div>
 <label style="display:flex;gap:8px;align-items:center;margin:4px 0 10px;font-size:14px;color:var(--ink)"><input type="checkbox" id="autoP"${autoOn(c)?' checked':''} style="width:auto;margin:0"> Aplicar automáticamente los precios vigentes</label>
 <div class="g"><label>Virgen extra · vuelo (€/L)<input type="number" step="any" inputmode="decimal" data-t="c" data-f="pVE" value="${autoOn(c)?PRECIOS.r[0][1]:c.pVE||''}"${autoOn(c)?' readonly':''}></label><label>Virgen · revuelta (€/L)<input type="number" step="any" inputmode="decimal" data-t="c" data-f="pV" value="${autoOn(c)?PRECIOS.r[1][1]:c.pV||''}"${autoOn(c)?' readonly':''}></label><label>Lampante · suelo (€/L)<input type="number" step="any" inputmode="decimal" data-t="c" data-f="pL" value="${autoOn(c)?PRECIOS.r[2][1]:c.pL||''}"${autoOn(c)?' readonly':''}></label></div>
 <p class="mu" style="margin:0 0 10px">Ingresos: vuelo con el precio del virgen extra, revuelta con el del virgen y suelo con el del lampante. Si una entrada no tiene tipo o el precio está vacío, se usa el precio general.</p>
 <div style="margin-bottom:12px"><label>Ingresos por kilos: cifra manual (€, opcional)<input type="number" step="any" inputmode="decimal" data-t="c" data-f="ingOver" value="${c.ingOver||''}" placeholder="Vacío = se calcula solo"></label></div>

 ${S.camps.length>1?`<div style="margin-top:14px"><button class="btn d" data-a="delc">${armed==='c'?'¿Seguro? Se borra con todos sus datos':'Borrar esta campaña'}</button></div>`:''}</div></div>
 ${secCard()}
 <div class="card"><h2>Copia de seguridad</h2><p class="mu" style="margin:0 0 10px">Tus datos se guardan en la nube (Cloudflare). También puedes descargar un archivo de copia en tu dispositivo o cargar uno guardado anteriormente.</p>
 <input type="file" id="bk-f" accept=".json,application/json" style="display:none">
 <div class="row"><button class="btn" data-a="exp">📥 Guardar copia</button><button class="btn o" data-a="imp">📤 Cargar copia</button></div><div class="mu" id="msg" style="margin-top:6px"></div>
 <div style="margin-top:12px"><button class="btn o" data-a="logout">Cerrar sesión</button></div>
 <div class="row" style="margin-top:12px;justify-content:space-between"><span class="mu">Versión ${APP_V}</span><button class="btn o" data-a="hardreload" style="padding:6px 12px;font-size:13px">🔄 Recargar la app</button></div></div>`}
function nav(){const t=[['res','📊','Resumen'],['kil','🫒','Kilos'],['jor','👷','Jornales'],['abo','🌿','Tratamientos'],['gas','💶','Gastos'],['par','🗺️','Parcelas'],['fue','🚜','Mis jornales'],['pac','🏛️','PAC'],['aju','⚙️','Ajustes']];
 return `<details class="menu"><summary aria-label="Menú"><b>☰</b><span>Menú</span></summary><nav>${t.map(x=>`<button data-a="tab" data-v="${x[0]}" class="${tab===x[0]?'on':''}"><span>${x[1]}</span>${x[2]}</button>`).join('')}</nav></details>`}

function bars(o,f){const e=Object.entries(o).sort((a,b)=>b[1]-a[1]);if(!e.length)return '<div class="empty">Sin datos todavía</div>';
 const mx=Math.max(...e.map(x=>x[1]),1);
 return e.map(([k,v])=>`<div class="bar"><span>${esc(k)}</span><div><i style="width:${Math.max(3,v/mx*100)}%"></i></div><b>${f(v)}</b></div>`).join('')}

/* base:'semana' usa la media de la última semana; 'mes' usa la del último mes (más estable). */
const PRECIOS={base:'semana',fecha:'',iso:'',fuente:'',otro:null,r:[['Virgen extra',0,'Jaén','pVE','vuelo'],['Virgen',0,'media España','pV','revuelta'],['Lampante',0,'Jaén','pL','suelo']]};
/* Último dato conocido al preparar la app; precios.json (se actualiza cada día) lo sustituye. */
applyPrecios({fecha:'2026-12-18',fuente:'Poolred · COAG Jaén',semana:{txt:'12-18 dic 2026',pVE:2.79,pV:2.34,pL:2.04,origen:{pVE:'Jaén',pV:'media España',pL:'Jaén'}},mes:{txt:'19 nov-18 dic',pVE:3.04,pV:2.6,pL:2.48}});
const f2=n=>NF_F2.format(+n||0);
function beCard(c){const mk=autoOn(c)?PRECIOS.r.map((p,i)=>`<div class="mk"><span><b>${p[0]}</b> a ${f2(p[1])} €/L</span><b data-calc="m${i}"></b></div>`).join(''):'';
 return `<details class="card dd" data-od="be"${od('be')}><summary>¿Salgo ganando?<small data-calc="verd"></small></summary><div style="margin-top:12px">
 <div class="mu">Precio mínimo del aceite para no perder</div><div class="pm" data-calc="pmin"></div>
 <div style="margin:4px 0 12px;font-weight:700" data-calc="verd"></div>
 <div class="kv"><span>Coste por litro de aceite</span><b data-calc="clit"></b></div>
 <div class="kv"><span>Coste por kg de aceituna</span><b data-calc="ckg"></b></div>
 <div class="kv"><span>Precio medio que aplicas</span><b data-calc="pmed"></b></div>
 <div class="kv"><span>Beneficio por kg de aceituna</span><b data-calc="bkg"></b></div>
 ${mk?'<div class="mu" style="margin-top:12px">Si vendieras hoy, margen por litro:</div>'+mk:''}
 <p class="mu" style="margin:10px 0 0">Gastos (jornales y abono incluidos) menos PAC, entre los litros. Será más exacto cuando tengas todos los kilos apuntados.</p></div></details>`}
/* ---- Simulador de precio y previsión ---- */
let simP=null;
const simSp=q=>simP>0?simP:(q.pmed>0?q.pmed:PRECIOS.r[0][1]);
function forecast(c,r){
 const prev=S.camps.filter(x=>x.id!==c.id).map(x=>{ens(x);let k=0,o=0;Object.keys(x.olivos||{}).forEach(p=>{const ol=x.olivos[p]||0;if(ol>0){o+=ol;k+=sum(x.kilos.filter(z=>z.parcel===p),z=>z.kg)}});const q=calc(x);return{kpo:o>0?k/o:0,kg:q.kg,lit:q.litros,gas:q.gas}}).filter(x=>x.kpo>0);
 const olNow=sum(c.parcels,p=>c.olivos[p]||0);if(!prev.length||!(olNow>0))return null;
 const ks=prev.map(x=>x.kpo),avg=ks.reduce((a,b)=>a+b,0)/ks.length;
 const sc=prev.length>1?[{n:'Baja',kg:olNow*Math.min(...ks)},{n:'Media',kg:olNow*avg},{n:'Alta',kg:olNow*Math.max(...ks)}]:[{n:'Estimada',kg:olNow*avg}];
 const pl=prev.filter(x=>x.lit>0),rp=pl.length?sum(pl,x=>x.lit)/sum(pl,x=>x.kg)*100:0,gp=prev.filter(x=>x.gas>0);
 return{olNow,sc,avgKg:olNow*avg,rend:r.rend>0?r.rend:rp,gas:Math.max(r.gas,gp.length?sum(gp,x=>x.gas)/gp.length:0)}}
function simCard(c,r){const sp=simSp(r),v=Math.min(5,Math.max(1,Math.round(sp*20)/20));
 return `<details class="card dd" data-od="sim"${od('sim')}><summary>🎛️ ¿Y si cambia el precio?<small>Mueve el precio y mira cuánto ganarías</small></summary><div style="margin-top:12px">
 <div class="mu">Precio del aceite que simulas</div><div class="pm" data-calc="simv"></div>
 <input type="range" id="sim-r" min="1" max="5" step="0.05" value="${v}" aria-label="Precio del aceite en euros por litro">
 <div class="seg" style="margin:6px 0 10px"><button type="button" data-a="simset" data-v="med">Mi precio medio</button><button type="button" data-a="simset" data-v="min">Precio mínimo</button><button type="button" data-a="simset" data-v="ve">Virgen extra hoy</button><button type="button" data-a="simset" data-v="lam">Lampante hoy</button></div>
 <div class="kv"><span>Ingresos (aceite + PAC)</span><b data-calc="simi"></b></div>
 <div class="kv"><span>Beneficio</span><b data-calc="simb"></b></div>
 <div class="kv"><span>Frente a ahora</span><b data-calc="simd"></b></div>
 <div class="kv"><span>Margen sobre el precio mínimo</span><b data-calc="simm"></b></div>
 <div class="kv"><span>Cada 10 céntimos del litro son</span><b data-calc="sim10"></b></div>
 ${r.litros>0?'':'<p class="mu" style="margin:8px 0 0">Apunta kilos con rendimiento para que el simulador pueda calcular.</p>'}</div></details>`}
function fcCard(c,r){const fc=forecast(c,r);
 if(!fc)return '<details class="card dd" data-od="fc"'+od('fc')+'><summary>🔮 Previsión de la campaña<small>Kilos y beneficio esperados</small></summary><p class="mu" style="margin:12px 0 0">Para estimarla necesito al menos una campaña anterior con kilos recogidos y el número de olivos de cada pedazo.</p></details>';
 return `<details class="card dd" data-od="fc"${od('fc')}><summary>🔮 Previsión de la campaña<small>Kilos y beneficio esperados</small></summary><div style="margin-top:12px">
 <p class="mu" style="margin:0 0 10px">Tus ${fm(fc.olNow)} olivos con lo que dieron las campañas anteriores${fc.rend>0?', rendimiento '+fm(fc.rend)+' %':''}, al precio del simulador.</p>
 ${fc.sc.map((x,i)=>`<div class="kv"><span><b>${x.n}</b> · <span data-calc="fk${i}"></span> kg${fc.rend>0?` · <span data-calc="fl${i}"></span> L`:''}</span><b data-calc="fb${i}"></b></div>`).join('')}
 <div class="kv" style="margin-top:10px"><span>Llevas recogido</span><b data-calc="fprog"></b></div>
 <p class="mu" style="margin:8px 0 0">Beneficio = litros × precio simulado + PAC − gastos previstos (<span data-calc="fgas"></span>, lo mayor entre los de ahora y la media de campañas anteriores). Es orientativo: el olivar da más un año que otro.</p></div></details>`}
function vRes(){const c=cur(),r=calc(c);
 const pk={};c.kilos.forEach(k=>{const p=k.parcel||'Sin pedazo';pk[p]=(pk[p]||0)+k.kg});
 const gc=Object.create(null);c.gastos.forEach(g=>gc[g.cat]=(gc[g.cat]||0)+g.amount);if(r.jor)gc['Jornales']=r.jor;if(r.seg)gc['Seguridad Social']=(gc['Seguridad Social']||0)+r.seg;const ab=sum(c.abonos,a=>a.amount);if(ab)gc['Abono']=(gc['Abono']||0)+ab;const trc=sum(c.tratas||[],t=>t.amount);if(trc)gc['Tratamientos']=(gc['Tratamientos']||0)+trc;
 const st=(l,k,h)=>`<div class="st${h?' hl':''}"><span>${l}</span><b data-calc="${k}"></b></div>`;
 return `<div class="stats">${st('Kilos recogidos','kg')}${st('Rendimiento medio','rend')}${st('Litros de aceite','litros')}${st('Ingresos por kilos','ing')}${st('Ingresos PAC','pacT')}${st('Gastos','gas')}<div class="st hl" style="grid-column:1/-1"><span>Beneficio (ingresos + PAC − gastos)</span><b data-calc="ben"></b></div></div>
 <div class="card"><h2>Precio del aceite en origen · Jaén</h2>
 ${PRECIOS.r.map(p=>`<div class="row" style="margin:8px 0"><span style="flex:1"><b>${p[0]}</b><br><span class="mu">${esc(p[2])} · aceituna de ${p[4]}</span></span><b style="font:700 20px var(--hd)">${fm(p[1])} €/kg</b></div>`).join('')}
 ${autoOn(c)?'<div class="mu" style="margin-top:6px">✓ Estos precios se aplican solos a esta campaña.</div>':'<button class="btn" data-a="usep3" style="width:100%;margin-top:6px">Aplicar estos precios a esta campaña</button>'}
 <p class="mu" style="margin:8px 0 0">${PRECIOS.base==='mes'?'Último mes':'Semana'} ${esc(PRECIOS.fecha)} · ${esc(PRECIOS.fuente)}. Los ingresos se calculan con el virgen extra para vuelo, el virgen para revuelta y el lampante para suelo.</p>${priceNote()}</div>
 ${beCard(c)}
 ${simCard(c,r)}
 ${fcCard(c,r)}
 <div class="card"><h2>Kilos por pedazo</h2>${bars(pk,v=>fm(v)+' kg')}</div>
 <div class="card"><h2>Gastos por concepto</h2>${bars(gc,eur)}</div>
 ${S.camps.length>1?'<button class="btn o" data-a="tab" data-v="cmp" style="width:100%;margin:0 0 14px">📊 Comparar campañas</button>':''}
 ${installCard()}
`}

let setOpen=false;
let openD={};try{openD=JSON.parse(localStorage.getItem('det_v1'))||{}}catch(e){}
const od=k=>openD[k]?' open':'';
const TIPOS=['Suelo','Vuelo','Revuelta'];let lastTipo='';
/* ---- Ticket de la almazara (foto o PDF) por recogida ---- */
const tkHtml=k=>/^[0-9a-f-]{36}$/.test(k.tk||'')?`<a class="btn o" href="api/tickets/${k.tk}" target="_blank" rel="noopener" style="text-decoration:none">📄 Ver ticket</a> <button class="x" data-a="deltk" data-id="${k.id}" aria-label="Quitar ticket">✕</button>`:`<button class="btn o" data-a="addtk" data-id="${k.id}">📎 Adjuntar ticket</button>`;
// Reduce la foto para que ocupe poco; los PDF se suben tal cual.
async function prepararTicket(f){
 if(f.type==='application/pdf')return f;
 const img=await createImageBitmap(f,{imageOrientation:'from-image'});
 for(const [max,q] of [[1800,.8],[1400,.7],[1000,.6]]){
  const e=Math.min(1,max/Math.max(img.width,img.height)),cv=document.createElement('canvas');cv.width=Math.round(img.width*e);cv.height=Math.round(img.height*e);
  cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);const b=await new Promise(r=>cv.toBlob(r,'image/jpeg',q));if(b&&b.size<=1700000)return b}
 throw new Error('grande');
}
function pedirTicket(cid,kid){
 const i=document.createElement('input');i.type='file';i.accept='image/*,application/pdf';i.id='tk-f';i.style.display='none';
 document.querySelectorAll('#tk-f').forEach(x=>x.remove());document.body.appendChild(i);
 i.onchange=async()=>{const f=i.files[0];i.remove();if(!f)return;const aviso=t=>showBar(t,'Vale',()=>{},8000);
  let body;try{body=await prepararTicket(f)}catch(e){aviso('No se puede leer ese archivo. Prueba con una foto o un PDF.');return}
  if(body.size>1800000){aviso('El PDF pesa demasiado (máximo 1,8 MB). Haz una foto del ticket.');return}
  aviso('Subiendo el ticket…');let r,j;
  try{r=await fetch('api/tickets',{method:'POST',body});j=await r.json()}catch(e){aviso('Sin conexión: vuelve a subirlo con cobertura');return}
  if(!r.ok){aviso(r.status===401?'Vuelve a iniciar sesión':'No se ha podido subir el ticket');return}
  const c=S.camps.find(x=>x.id===cid),k=c&&c.kilos.find(x=>x.id===kid);if(!k)return;k.tk=j.id;save();render();aviso('Ticket guardado')};
 i.click();
}
function vKil(){const c=cur();
 const rows=[...c.kilos].sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:0);
 const f=(k,fl,t)=>`<input type="${t||'number'}" ${t==='text'||t==='date'?'':'step="any" inputmode="decimal"'} data-t="k" data-id="${k.id}" data-f="${fl}" value="${esc(k[fl]||'')}">`;
 return `<div class="card"><div class="row" style="justify-content:space-between;margin-bottom:10px"><h2 style="margin:0">Añadir recogida</h2><span class="mu" style="font-weight:700;color:var(--ac)" data-calc="kg"></span></div><div class="g">
 <label>Día<input type="date" id="k-d" value="${lastDate||today()}"></label>
 <label>Pedazo<select id="k-p">${parcelOpts(c,lastParcel)}</select></label>
 <label>Kg<input type="number" step="any" inputmode="decimal" id="k-kg" data-enter="addk"></label>
 <label>N.º muestra<input id="k-s" data-enter="addk"></label>
 <label>Tipo<select id="k-t">${opts(TIPOS,lastTipo,'<option value="">—</option>')}</select></label>
 <label>Rendimiento (%)<input type="number" step="any" inputmode="decimal" id="k-r" data-enter="addk"></label>
 <div style="grid-column:1/-1"><button class="btn" style="width:100%" data-a="addk">Añadir</button></div></div></div>
 <div class="card"><h2>Registro <span class="mu">· ${c.kilos.length} entradas</span></h2>
 ${rows.length?`<div class="tw"><table style="min-width:660px"><thead><tr><th>Día</th><th>Pedazo</th><th>Kg</th><th>Tipo</th><th>Muestra</th><th>Rend. %</th><th class="r">Litros</th><th></th></tr></thead><tbody>
 ${lim(rows,'kil').map(k=>`<tr><td style="min-width:128px">${f(k,'date','date')}</td><td style="min-width:104px"><select data-t="k" data-id="${k.id}" data-f="parcel">${parcelOpts(c,k.parcel)}</select></td>
 <td style="min-width:76px">${f(k,'kg')}</td><td style="min-width:92px"><select data-t="k" data-id="${k.id}" data-f="tipo">${opts(TIPOS,k.tipo||'','<option value="">—</option>')}</select></td><td style="min-width:64px">${f(k,'sample','text')}</td><td style="min-width:68px">${f(k,'rend')}</td>
 <td class="r" data-calc="lit:${k.id}"></td><td><button class="x" data-a="delk" data-id="${k.id}">✕</button></td></tr><tr><td colspan="8" style="padding-top:0">${tkHtml(k)}</td></tr>`).join('')}</tbody>
 <tfoot><tr><td colspan="2">Total</td><td data-calc="tkg"></td><td></td><td></td><td></td><td class="r" data-calc="tlit"></td><td></td></tr></tfoot></table></div>`:'<div class="empty">Todavía no hay kilos. Añade la primera recogida arriba.</div>'}</div>`}

/* ---- Productividad de la recogida ---- */
function dayProd(c){const kg={},jn={};c.kilos.forEach(k=>{if(k.date)kg[k.date]=(kg[k.date]||0)+k.kg});c.workers.forEach(w=>(w.days||[]).forEach(d=>{jn[d]=(jn[d]||0)+1}));
 const ds=[...new Set([...Object.keys(kg),...Object.keys(jn)])].sort();
 return{rows:ds.filter(d=>kg[d]>0&&jn[d]>0).map(d=>({d,kg:kg[d],j:jn[d],v:kg[d]/jn[d]})),soloKg:ds.filter(d=>kg[d]>0&&!jn[d]).length,soloJ:ds.filter(d=>jn[d]>0&&!(kg[d]>0)).length}}
function dayChart(rows,avg){const n=rows.length,W=360,H=190,T=22,B=30,ph=H-T-B,mx=(Math.max(...rows.map(r=>r.v),avg||0)*1.08)||1,y=v=>T+(mx-v)/mx*ph,slot=(W-16)/n,bw=Math.min(28,slot*.72),best=Math.max(...rows.map(r=>r.v)),worst=Math.min(...rows.map(r=>r.v)),step=Math.ceil(n/8),few=n<=9;
 let g=`<line class="cz" x1="8" x2="${W-8}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}"/>`;
 if(avg>0)g+=`<line class="cz" stroke-dasharray="4 3" style="stroke:var(--mu)" x1="8" x2="${W-8}" y1="${y(avg).toFixed(1)}" y2="${y(avg).toFixed(1)}"/>`;
 rows.forEach((r,i)=>{const cx=8+slot*i+slot/2,top=y(r.v),h=Math.max(2,y(0)-top);
  g+=`<rect class="cb${n>1&&r.v===best?' cur':''}${n>2&&worst<best&&r.v===worst?' n':''}" x="${(cx-bw/2).toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="4"/>`;
  if(few)g+=`<text class="cv" x="${cx.toFixed(1)}" y="${(top-5).toFixed(1)}">${fm(Math.round(r.v))}</text>`;
  if(i%step===0)g+=`<text class="cx" x="${cx.toFixed(1)}" y="${H-10}">${fmtD(r.d)}</text>`});
 return `<svg class="cht" viewBox="0 0 ${W} ${H}" role="img" aria-label="Kilos por jornal cada día">${g}</svg>`}
function prodCard(c){const dp=dayProd(c),rows=dp.rows,tk=sum(rows,r=>r.kg),tj=sum(rows,r=>r.j),avg=tj>0?tk/tj:0;
 const pv=S.camps.filter(x=>x.id!==c.id).map(x=>{const q=calc(x);return{lab:(/(\d{2}\/\d{2})/.exec(x.name||'')||[])[1]||x.name||'',v:q.dias>0?q.kg/q.dias:0}}).filter(x=>x.v>0);
 let cmp='';if(pv.length){const m=pv.reduce((t,x)=>t+x.v,0)/pv.length,b=pv.reduce((a,x)=>x.v>a.v?x:a);
  cmp=`<div class="kv"><span>Media de las ${pv.length} anteriores</span><b>${fm(m)} kg por jornal</b></div><div class="kv"><span>Mejor campaña</span><b>${esc(b.lab)} · ${fm(b.v)} kg</b></div>`}
 let det='';
 if(rows.length){const bd=rows.reduce((a,r)=>r.v>a.v?r:a),wd=rows.reduce((a,r)=>r.v<a.v?r:a);
  det=`<div class="mu" style="margin:14px 0 2px;font-weight:700;color:var(--ink)">Kg por jornal cada día</div>${dayChart(rows,avg)}
  <div class="mu">En amarillo el mejor día, en rojo el peor y la línea de puntos es la media.</div>
  <div class="kv"><span>Mejor día</span><b>${fmtD(bd.d)} · ${fm(bd.v)} kg por jornal</b></div>${rows.length>1?`<div class="kv"><span>Día más flojo</span><b>${fmtD(wd.d)} · ${fm(wd.v)} kg por jornal</b></div>`:''}`}
 else det='<p class="mu" style="margin:12px 0 0">Para ver el detalle por día, apunta kilos y jornales con la misma fecha.</p>';
 const gap=(dp.soloKg?`${dp.soloKg} ${dp.soloKg===1?'día con kilos pero sin jornales apuntados':'días con kilos pero sin jornales apuntados'}`:'')+(dp.soloKg&&dp.soloJ?' y ':'')+(dp.soloJ?`${dp.soloJ} ${dp.soloJ===1?'día con jornales pero sin kilos':'días con jornales pero sin kilos'}`:'');
 return `<div class="card"><h2>⚡ Productividad de la recogida</h2>
 <div class="kv"><span>Kg por jornal</span><b data-calc="kjor"></b></div>
 <div class="kv"><span>Litros por jornal</span><b data-calc="ljor"></b></div>
 <div class="kv"><span>Jornales por cada 1.000 kg</span><b data-calc="jk1000"></b></div>
 <div class="kv"><span>Coste de recoger cada kg</span><b data-calc="cjkg"></b></div>
 <div class="kv"><span>Jornales por litro de aceite</span><b data-calc="cjl"></b></div>
 <div class="kv"><span>Jornales sobre el total de gastos</span><b data-calc="pjor"></b></div>
 ${hayPrecio(c)?'':'<p class="mu" style="margin:6px 0 0">Pon el precio por hora en Menú → Ajustes para ver los costes.</p>'}
 ${cmp}${det}${gap?`<p class="mu" style="margin:10px 0 0">${gap}. Esos días no entran en la gráfica.</p>`:''}</div>`}
/* ---- Jornales: pagos y rentabilidad por parcela ---- */
function parcelProfit(c){const r=calc(c);ens(c);
 const jp={};let asig=0;c.workers.forEach(w=>(w.days||[]).forEach(d=>{const p=(w.dp||{})[d];if(p){jp[p]=(jp[p]||0)+1;asig++}}));
 const sinAsig=r.dias-asig,ref=[...c.kilos.map(k=>k.parcel),...c.gastos.map(g=>g.parcel),...c.abonos.map(a=>a.parcel),...c.tratas.map(t=>t.parcel),...Object.keys(jp)].filter(Boolean);
 const names=[...new Set([...c.parcels,...ref])];if(c.kilos.some(k=>!k.parcel))names.push('');
 const rows=names.map(p=>{const ks=c.kilos.filter(k=>k.parcel===p),kg=sum(ks,k=>k.kg),lit=sum(ks,k=>k.kg*(k.rend>0?k.rend:r.rend)/100),
  ing=sum(ks,k=>k.kg*(k.rend>0?k.rend:r.rend)/100*priceOf(c,k.tipo)),
  dir=p?sum(c.gastos.filter(g=>g.parcel===p),g=>g.amount)+sum(c.abonos.filter(a=>a.parcel===p),a=>a.amount)+sum(c.tratas.filter(t=>t.parcel===p),t=>t.amount):0,
  dj=jp[p]||0;return{p,kg,lit,ing,dir,dj,ha:p?((c.pdata[p]||{}).ha||0):0}});
 const tkg=sum(rows,x=>x.kg);
 const pagEn=p=>p?sum(c.workers,w=>cobra(w)?sum(w.days.filter(d=>(w.dp||{})[d]===p),d=>costeDia(c,w,d)):0):0,pagSin=costeTotal(c)-sum(rows,x=>pagEn(x.p));
 rows.forEach(x=>{x.jor=pagEn(x.p)+(tkg>0?pagSin*x.kg/tkg:0);x.ben=x.ing-x.dir-x.jor;x.kgj=x.dj>0?x.kg/x.dj:0});
 const gen=sum(c.gastos.filter(g=>!g.parcel),g=>g.amount)+sum(c.abonos.filter(a=>!a.parcel),a=>a.amount)+sum(c.tratas.filter(t=>!t.parcel),t=>t.amount)+r.seg;
 return{rows:rows.filter(x=>x.kg>0||x.dir>0||x.dj>0),gen,genJor:r.jor-sum(rows,x=>x.jor),pac:r.pac,r}}
function profCard(c){const pp=parcelProfit(c),rows=pp.rows;
 if(!rows.length)return '';
 const useHa=rows.some(x=>x.ha>0)&&rows.every(x=>x.ha>0||x.kg===0),val=x=>useHa&&x.ha>0?x.ben/x.ha:x.ben;
 const sorted=[...rows].sort((a,b)=>val(b)-val(a)),neg=v=>v<0?' neg':'',sg=v=>(v<0?'−':'')+eur(Math.abs(v));
 const chart=sorted.length>1?cmpChart(sorted.map(x=>({lab:(x.p||'Sin pedazo').slice(0,10),v:val(x),q:{kg:x.kg||1},cur:false})),'ben',useHa?'beneficio por hectárea':'beneficio por pedazo'):'';
 const list=sorted.map(x=>`<div class="kv"><span><b>${esc(x.p||'Sin pedazo')}</b> · ${fm(x.kg)} kg</span><b class="${neg(x.ben).trim()}">${sg(x.ben)}</b></div>
 <div class="mu" style="margin:-3px 0 10px;font-size:12.5px">Ingresos ${eur(x.ing)} · Gastos ${eur(x.dir)} · Jornales ${eur(x.jor)}${x.ha>0?' · '+sg(x.ben/x.ha)+'/ha':''}${x.kgj>0?' · '+fm(x.kgj)+' kg por jornal':''}</div>`).join('');
 const genT=pp.gen+pp.genJor,cierre=c.ingOver>0?'<p class="mu" style="margin:8px 0 0">Tienes una cifra manual de ingresos en Ajustes. Aquí se usan los kilos apuntados, por eso el total puede no coincidir con el Resumen.</p>'
  :`<div class="kv" style="margin-top:6px"><span>Gastos generales (sin pedazo)</span><b>${genT>0?'−':''}${eur(genT)}</b></div>
 <div class="kv"><span>PAC</span><b>+${eur(pp.pac)}</b></div>
 <div class="kv" style="font-weight:700"><span>Beneficio de la campaña</span><b class="${neg(pp.r.ben).trim()}">${sg(pp.r.ben)}</b></div>`;
 return `<div class="card"><h2>🌳 Rentabilidad por parcela</h2>
 <p class="mu" style="margin:-4px 0 10px">${useHa?'Ordenadas por beneficio por hectárea.':'Ordenadas por beneficio.'} Cada jornal se carga al pedazo donde lo apuntaste; los que no tienen pedazo se reparten según los kilos.</p>
 ${chart}${list}${cierre}</div>`}
/* ---- Fichaje de los trabajadores ---- */
const ahora=()=>new Date().toTimeString().slice(0,5);
const sh=v=>/^([01]\d|2[0-3]):[0-5]\d$/.test(v||'')?v:'';
const mins=f=>{if(!f.e||!f.s)return 0;const m=h=>+h.slice(0,2)*60 + +h.slice(3);return Math.max(0,m(f.s)-m(f.e)-(f.p||0))};
const hm=m=>Math.floor(m/60)+' h '+String(m%60).padStart(2,'0')+' min';
const cleanFich=a=>arr(a).map(f=>({id:sid(f&&f.id),date:sd(f&&f.date),e:sh(f&&f.e),s:sh(f&&f.s),p:Math.max(0,sn(f&&f.p)||0)}));
// Estado de la firma de un día, para mostrarlo al lado.
const estadoDia=(w,d)=>{const mes=d.slice(0,7),f=firmaDe(w,mes),l=filasFirma(w,mes).filter(x=>x.date===d);if(!f||!l.length)return '✍️ Sin firmar';const c=l.find(x=>x.cambio);return c?'⚠️ '+c.cambio:'✅ Firmado el '+f.t};
function diasHtml(w){
 const id=w.id,dp=w.dp||{},filas=[];
 for(const d of [...w.days].sort().reverse()){const l=(w.fich||[]).filter(f=>f.date===d);(l.length?l:[{id:'',date:d}]).forEach(f=>filas.push(f))}
 const fila=f=>{const d=f.date,inp=(k,t,v)=>`<input type="${t}" data-fi="${k}" data-id="${id}" data-r="${f.id}" data-d="${d}" value="${esc(v||'')}">`;
  return `<div style="border-top:1px solid rgba(127,127,127,.3);padding:8px 0"><div class="row" style="justify-content:space-between;align-items:center"><b><label style="display:inline-flex;gap:8px;align-items:center;margin:0;color:inherit"><input type="checkbox" data-pdf="${id}" data-d="${d}"${fuera_(w).has(d)?'':' checked'} style="width:22px;height:22px;margin:0"> PDF</label> · ${fdate(d)}${dp[d]?' · '+esc(dp[d]):''}</b><button class="x" data-a="deld" data-id="${id}" data-d="${d}">✕</button></div>
  <div class="mu" style="font-size:13px" data-calc="fd:${id}:${d}">${esc(estadoDia(w,d))}</div>
  <div style="display:grid;grid-template-columns:1fr 1fr .8fr;gap:6px;margin-top:4px"><label>Entrada${inp('e','time',f.e)}</label><label>Salida${inp('s','time',f.s)}</label><label>Descanso${inp('p','number',f.p)}</label></div></div>`};
 return `<div style="margin-top:8px">${w.days.length?`<div class="row" style="margin-bottom:4px"><button class="btn o" data-a="pdfall" data-id="${id}">☑ Marcar todos</button><button class="btn o" data-a="pdfnone" data-id="${id}">☐ Quitar todos</button></div>`:''}${filas.slice(0,7).map(fila).join('')}${filas.length>7?`<details class="tm" data-od="ds${id}"${od('ds'+id)}><summary>Ver días anteriores (${filas.length-7})</summary><div>${filas.slice(7).map(fila).join('')}</div></details>`:''}</div>`;
}
/* ---- Firma del trabajador con el dedo ---- */
let fiMes='';
const mesSel=()=>fiMes||today().slice(0,7);
const delMes=(w,mes)=>{const fs=(w.fich||[]).filter(f=>f.date.startsWith(mes)),dias=w.days.filter(d=>d.startsWith(mes)&&!fs.some(f=>f.date===d));return [...fs,...dias.map(d=>({date:d}))].sort((x,y)=>(x.date+(x.e||'')).localeCompare(y.date+(y.e||'')))};
// Huella de lo firmado: si cambian días u horas, la firma deja de valer.
const clave=f=>[f.date,f.e||'',f.s||'',f.p||0].join(' ');
const huella=(w,per)=>delMes(w,per).map(clave).join('|');
// Firma que vale para un mes: la del propio mes o, si no, la de la temporada.
const firmaDe=(w,mes)=>{const f=w.firmas||{};return f[mes]||(f.todo&&f.todo.h.split('|').some(k=>k.startsWith(mes))?f.todo:null)};
const mesesDe=w=>[...new Set([...w.days.map(d=>d.slice(0,7)),...Object.values(w.firmas||{}).flatMap(f=>f.h.split('|').map(k=>k.slice(0,7)))])].filter(Boolean).sort();
const horasFirm=k=>{const [,e,s,p]=k.split(' ');return (e||'-')+' a '+(s||'-')+(+p?', descanso '+p+' min':'')};
// Filas de un mes: lo firmado, lo cambiado después (marcado) y lo borrado. Lo nunca firmado no sale.
const filasFirma=(w,mes)=>{const f=firmaDe(w,mes);if(!f)return [];const keys=f.h.split('|').filter(k=>k.startsWith(mes)),ok=new Set(keys),cur_=delMes(w,mes);
 const filas=cur_.filter(x=>ok.has(clave(x))||keys.some(k=>k.startsWith(x.date))).map(x=>ok.has(clave(x))?x:{...x,cambio:'Modificado después de firmar. Firmado: '+keys.filter(k=>k.startsWith(x.date)).map(horasFirm).join(' / ')});
 for(const d of new Set(keys.map(k=>k.slice(0,10))))if(!cur_.some(x=>x.date===d))filas.push({date:d,borrado:1,cambio:'Borrado después de firmar. Firmado: '+keys.filter(k=>k.startsWith(d)).map(horasFirm).join(' / ')});
 return filas.sort((a,b)=>(a.date+(a.e||'')).localeCompare(b.date+(b.e||'')))};
const cleanFirmas=o=>{const r={};if(o&&typeof o==='object')for(const k of Object.keys(o).slice(-36)){const f=o[k];if(!/^(\d{4}-\d{2}|todo)$/.test(k)||!f)continue;r[k]={t:ss(f.t,20),h:String(f.h||'').replace(/[^0-9: |-]/g,'').slice(0,20000),l:arr(f.l).slice(0,80).map(t=>arr(t).slice(0,800).map(n=>Math.max(0,Math.min(300,Math.round(+n)||0))))}}return r};
function firmar(c,w,mes){
 const per=mes==='todo'?'':mes,fs=delMes(w,per);if(!fs.length){showBar('No hay jornales que firmar','Vale',()=>{},6000);return}
 const o=document.createElement('div');o.style.cssText='position:fixed;inset:0;z-index:999;background:#fff;color:#111;overflow:auto;padding:16px;padding-top:max(16px,env(safe-area-inset-top))';
 o.innerHTML=`<h2 style="margin:0 0 4px">${esc(w.name)}</h2><p style="margin:0 0 8px">Registro de jornada ${mes==='todo'?'de toda la temporada':mes.slice(5)+'/'+mes.slice(0,4)}. Revisa antes de firmar:</p>
 <div style="max-height:35vh;overflow:auto;border:1px solid #ccc;padding:8px;font-size:14px">${fs.map(f=>`<div>${fLarga(f.date)} · ${f.e||'-'} a ${f.s||'-'}${f.p?' · descanso '+f.p+' min':''} · ${f.e&&f.s?hm(mins(f)):f.e?'sin salida':'sin fichaje'}</div>`).join('')}<b>Total: ${hm(fs.reduce((s,f)=>s+mins(f),0))}</b></div>
 <p style="margin:10px 0 4px">Firma aquí con el dedo:</p><canvas width="300" height="150" style="width:100%;max-width:600px;aspect-ratio:2/1;border:2px dashed #555;touch-action:none;background:#fff"></canvas>
 <div class="row" style="margin-top:10px"><button class="btn" data-k="ok">Guardar firma</button><button class="btn o" data-k="del">Borrar</button><button class="btn o" data-k="no">Cancelar</button></div>`;
 document.body.appendChild(o);
 const cv=o.querySelector('canvas'),g=cv.getContext('2d');let l=[],cur_=null;g.lineWidth=2;g.lineCap=g.lineJoin='round';g.strokeStyle='#111';
 const pt=e=>{const r=cv.getBoundingClientRect();return [Math.round(Math.max(0,Math.min(300,(e.clientX-r.left)*300/r.width))),Math.round(Math.max(0,Math.min(150,(e.clientY-r.top)*150/r.height)))]};
 cv.onpointerdown=e=>{e.preventDefault();cv.setPointerCapture(e.pointerId);cur_=pt(e);l.push(cur_)};
 cv.onpointermove=e=>{if(!cur_||cur_.length>=798)return;const [x,y]=pt(e),n=cur_.length;if(x===cur_[n-2]&&y===cur_[n-1])return;g.beginPath();g.moveTo(cur_[n-2],cur_[n-1]);g.lineTo(x,y);g.stroke();cur_.push(x,y)};
 cv.onpointerup=cv.onpointercancel=()=>{cur_=null};
 o.onclick=e=>{const k=e.target.dataset.k;if(!k)return;
  if(k==='del'){l=[];g.clearRect(0,0,300,150);return}
  if(k==='ok'){if(l.reduce((s,t)=>s+t.length,0)<20){showBar('Falta la firma','Vale',()=>{},4000);return}
   const act=cur(),wk=act.workers.find(x=>x.id===w.id);if(wk){wk.firmas=wk.firmas||{};if(mes==='todo')wk.firmas={};wk.firmas[mes]={t:fLarga(today())+' '+ahora(),h:huella(wk,per),l};save();render()}}
  o.remove()};
}
// Días marcados para el PDF (todos salvo los desmarcados), estén firmados o no.
const fuera_=w=>new Set(w.nopdf||[]);
const filasPdf=(w,mes)=>{const no=fuera_(w),f=filasFirma(w,mes),vistos=new Set(f.map(x=>x.date));
 const resto=delMes(w,mes).filter(x=>!vistos.has(x.date)).map(x=>({...x,sin:1,cambio:'Sin firmar por el trabajador'}));
 return [...f,...resto].filter(x=>!no.has(x.date)).sort((a,b)=>(a.date+(a.e||'')).localeCompare(b.date+(b.e||'')))};
const estadoFirma=(w,mes)=>{const l=filasFirma(w,mes);if(!l.length)return '';const n=l.filter(f=>f.cambio).length;return n?' · ⚠️ '+n+' con cambios':' · ✅ firmado'};
const fichCard=()=>{const c=cur(),mes=mesSel();return `<div class="card"><h2>📄 PDF para la gestoría</h2><label>Mes<input type="month" id="fi-mes" value="${mes}"></label>
 ${c.workers.map(w=>`<div style="padding:8px 0"><div><b>${esc(w.name)}</b>${estadoFirma(w,mes)}</div><div class="row" style="margin-top:6px"><button class="btn o" data-a="firmar" data-id="${w.id}">✍️ Firmar mes</button><button class="btn o" data-a="firmart" data-id="${w.id}">✍️ Firmar temporada</button></div></div>`).join('')}
 <button class="btn" style="width:100%;margin-top:8px" data-a="pdffi">Descargar el mes</button><button class="btn o" style="width:100%;margin-top:8px" data-a="pdfte">Descargar toda la temporada</button></div>`};
function preguntarPdf(c,mes){
 const mesesPdf=w=>mes==='todo'?mesesDe(w):[mes];
 const con=c.workers.filter(w=>mesesPdf(w).some(m=>filasPdf(w,m).length));
 if(!con.length){showBar('No hay días marcados para el PDF','Vale',()=>{},6000);return}
 const o=document.createElement('div');o.style.cssText='position:fixed;inset:0;z-index:999;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:16px';
 o.innerHTML=`<div class="card" style="width:100%;max-width:360px;max-height:80vh;overflow:auto;margin:0"><h2>¿Qué trabajador quieres exportar?</h2>${con.map(w=>`<button class="btn" style="width:100%;margin-bottom:8px" data-w="${w.id}">${esc(w.name)}</button>`).join('')}${con.length>1?'<button class="btn o" style="width:100%;margin-bottom:8px" data-w="*">Todos</button>':''}<button class="btn o" style="width:100%" data-w="">Cancelar</button></div>`;
 o.onclick=e=>{const b=e.target.closest('[data-w]');if(!b)return;o.remove();if(b.dataset.w)pdfFichajes(c,mes,b.dataset.w)};
 document.body.appendChild(o);
}
function pdfFichajes(c,mes,quien){
 const b=[];let n=0;
 for(const w of c.workers.filter(w=>quien==='*'||w.id===quien))for(const m1 of mes==='todo'?mesesDe(w):[mes]){
  const filas=filasPdf(w,m1);if(!filas.length)continue;
  const firma=firmaDe(w,m1),vivas=filas.filter(f=>!f.borrado),[an,me]=m1.split('-');
  if(n++)b.push(['\f']);
  b.push(['Registro de jornada - '+me+'/'+an,16,1],['Empresa o titular: '+(c.titular||'(sin anotar)')],['Código de explotación: '+codExp(c)],['Explotación: '+([...new Set(vivas.map(f=>(w.dp||{})[f.date]).filter(Boolean))].join(', ')||c.finca||'(sin anotar)')],['Trabajador: '+w.name,11,1,8],['DNI/NIE: '+(w.dni||'(sin anotar)')],['Nº de la Seguridad Social: '+(w.naf||'(sin anotar)')],[['Fecha','Entrada','Salida','Descanso','Horas','Pedazo'],10,1,10]);
  let tot=0;
  filas.forEach(f=>{if(f.borrado){b.push([fLarga(f.date)+' - '+f.cambio,9]);return}const m=mins(f);tot+=m;b.push([[fLarga(f.date),f.e||'-',f.s||'-',f.p?f.p+' min':'-',f.e&&f.s?hm(m):(f.e?'sin salida':'sin fichaje'),String((w.dp||{})[f.date]||'-').slice(0,24)]]);if(f.cambio)b.push(['* '+f.cambio,8])});
  const apuntados=new Set(delMes(w,m1).map(f=>f.date)).size,puestos=new Set(vivas.map(f=>f.date)).size;
  b.push([`Días: ${new Set(vivas.map(f=>f.date)).size} - Total de horas: ${hm(tot)}`,11,1,10]);
  if(puestos<apuntados)b.push([`Selección: este documento recoge ${puestos} de los ${apuntados} días apuntados en el mes.`,9]);
  if(filas.some(f=>f.cambio&&!f.sin))b.push(['Atención: los días marcados se cambiaron después de la firma. El trabajador firmó las horas que se indican como "Firmado".',9]);
  if(firma)b.push(['Firma del trabajador: (firmado en el móvil el '+firma.t+(firma===(w.firmas||{}).todo?', firma de temporada':'')+')',10,0,20],[{trazos:firma.l}]);else b.push(['Firma del trabajador:',10,0,20],['',10,0,50]);
  b.push(['Firma del titular:',10,0,20]);
 }
 if(!n)return false;
 bajarPdf(hacerPdf(b,'Generado el '+fLarga(today())+' · Gestión del Campo'),'jornada_'+(mes==='todo'?'temporada':mes)+(quien==='*'?'':'_'+(c.workers.find(w=>w.id===quien)||{name:''}).name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\W+/g,'-'))+'.pdf');return true;
}
function bajarPdf(bytes,nombre){const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'})),el=document.createElement('a');el.href=url;el.download=nombre;document.body.appendChild(el);el.click();el.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}
function workerCard(c,w){const id=w.id,dp=w.dp||{},pg=w.pagos||[];
 return `<details class="card dd" data-od="wk${id}"${od('wk'+id)}><summary>👷 ${esc(w.name)}<small><span data-calc="wd:${id}"></span> jornales · pendiente <span data-calc="wpen:${id}"></span></small></summary><div style="margin-top:12px"><div class="row"><input data-t="w" data-id="${id}" data-f="name" value="${esc(w.name)}" style="font-weight:700;margin:0">
 <button class="x${armed==='w'+id?' arm':''}" data-a="delw" data-id="${id}">${armed==='w'+id?'¿Seguro?':'✕'}</button></div>
 <div class="big"><b data-calc="wd:${id}"></b> jornales <span data-calc="wc:${id}"></span></div>
 <label style="display:flex;gap:8px;align-items:center;margin:8px 0"><input type="checkbox" data-cj="${id}"${cobra(w)?' checked':''} style="width:auto;margin:0"> Sumar precio del jornal a gastos</label>
 <label style="display:flex;gap:8px;align-items:center;margin:8px 0"><input type="checkbox" data-ss="${id}"${w.ss?' checked':''} style="width:auto;margin:0"> Sumar Seguridad Social a gastos</label>
 <div class="kv"><span>Pagado</span><b data-calc="wpag:${id}"></b></div>
 <div class="kv"><span>Pendiente de pagar</span><b data-calc="wpen:${id}"></b></div>
 <details class="tm"><summary>💶 Registrar un pago</summary><div>
 <div class="g"><label>Importe (€)<input id="pa-${id}" type="number" step="any" inputmode="decimal"></label><label>Fecha<input id="pf-${id}" type="date" value="${today()}"></label></div>
 <div class="row" style="margin-top:8px"><button class="btn" data-a="addpg" data-id="${id}">Registrar pago</button><button class="btn o" data-a="paytot" data-id="${id}">Pagar lo pendiente</button></div>
 ${pg.length?`<div style="margin-top:10px">${[...pg].sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:0).map(x=>`<div class="kv"><span>${fdate(x.date)}</span><b>${eur(x.amount)} <button class="x" data-a="delpg" data-id="${id}" data-p="${x.id}">✕</button></b></div>`).join('')}</div>`:''}</div></details>
 <div class="g" style="margin-top:8px"><label>Día<input type="date" id="d-${id}" value="${lastDate||today()}"></label><label>Pedazo<select id="dp-${id}">${parcelOpts(c,lastParcel,'Sin pedazo')}</select></label>
 <label>Entrada<input type="time" id="he-${id}"></label><label>Salida<input type="time" id="hs-${id}"></label><label>Descanso (min)<input type="number" inputmode="numeric" id="hp-${id}"></label></div>
 <div class="g" style="margin-top:8px"><label>DNI / NIE<input data-t="w" data-id="${id}" data-f="dni" maxlength="15" value="${esc(w.dni||'')}"></label><label>Nº Seguridad Social<input data-t="w" data-id="${id}" data-f="naf" maxlength="20" value="${esc(w.naf||'')}"></label></div>
 <button class="btn" style="width:100%;margin-top:8px" data-a="addd" data-id="${id}">Añadir día</button>
 ${diasHtml(w)}</div></details>`}
function vJor(){const c=cur();
 return `<div class="stats"><div class="st"><span>Jornales totales</span><b data-calc="dias"></b></div><div class="st"><span>Coste jornales</span><b data-calc="jor"></b></div><div class="st"><span>Pagado</span><b data-calc="tpag"></b></div><div class="st"><span>Pendiente de pagar</span><b data-calc="tpen"></b></div></div>
 ${c.workers.map(w=>workerCard(c,w)).join('')}
 <div class="card"><div class="row"><input id="nw" placeholder="Nuevo jornalero" data-enter="addw" style="margin:0"><button class="btn o" data-a="addw">Añadir</button></div></div>
 ${c.workers.length?fichCard():''}
 ${prodCard(c)}
 ${profCard(c)}`}

function vGas(){const c=cur(),rows=[...c.gastos].sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:0);
 const inp=(g,fl,t)=>`<input type="${t}" ${t==='number'?'step="any" inputmode="decimal"':''} data-t="g" data-id="${g.id}" data-f="${fl}" value="${esc(g[fl]||'')}">`;
 return `<div class="stats"><div class="st hl" style="grid-column:1/-1"><span>Total gastos (incluye abono${hayPrecio(c)?', jornales':''}, Seguridad Social y tratamientos)</span><b data-calc="gall"></b></div></div>
 <div class="card"><h2>Añadir gasto</h2><div class="g">
 <label>Fecha<input type="date" id="g-d" value="${lastDate||today()}"></label>
 <label>Concepto<input type="text" id="g-c" list="conc" maxlength="60" autocomplete="off" placeholder="Escribe o elige"></label><datalist id="conc">${[...new Set([...CATS,...c.gastos.map(g=>g.cat).filter(Boolean)])].map(n=>`<option value="${esc(n)}">`).join('')}</datalist>
 <label>Pedazo<select id="g-p">${parcelOpts(c,'','General')}</select></label>
 <label>Importe (€)<input type="number" step="any" inputmode="decimal" id="g-a" data-enter="addg"></label></div>
 <label>Nota (opcional)<input id="g-n" data-enter="addg"></label>
 <button class="btn" style="width:100%;margin-top:8px" data-a="addg">Añadir gasto</button></div>
 <div class="card"><h2>Registro <span class="mu">· ${c.gastos.length} gastos</span></h2>
 ${rows.length?`<div class="tw"><table style="min-width:640px"><thead><tr><th>Fecha</th><th>Concepto</th><th>Pedazo</th><th>Nota</th><th>€</th><th></th></tr></thead><tbody>
 ${lim(rows,'gas').map(g=>`<tr><td style="min-width:128px">${inp(g,'date','date')}</td><td style="min-width:130px"><input type="text" list="conc" maxlength="60" autocomplete="off" data-t="g" data-id="${g.id}" data-f="cat" value="${esc(g.cat||'')}"></td>
 <td style="min-width:100px"><select data-t="g" data-id="${g.id}" data-f="parcel">${parcelOpts(c,g.parcel,'General')}</select></td>
 <td style="min-width:110px">${inp(g,'note','text')}</td><td style="min-width:80px">${inp(g,'amount','number')}</td><td><button class="x" data-a="delg" data-id="${g.id}">✕</button></td></tr>`).join('')}</tbody></table></div>${more(rows,'gas')}${more(rows,'kil')}`:'<div class="empty">Todavía no hay gastos.</div>'}</div>`}

/* ---- Campo: abono · tratamientos · parcelas ---- */
const ens=c=>{c.tratas=c.tratas||[];c.pdata=c.pdata||{};return c};
let campoV='abo';
const PLAGAS=['Repilo','Mosca del olivo','Prays','Barrenillo','Cochinilla','Tuberculosis','Malas hierbas','Abonado foliar','Otro'];
const VARS=['Picual','Arbequina','Hojiblanca','Cornicabra','Lechín','Verdial','Manzanilla','Empeltre','Picudo','Otra'];
const addDays=(d,n)=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(d||''))return '';const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
const fmtD=d=>d?d.slice(8,10)+'/'+d.slice(5,7):'';
const psLibre=t=>t.date&&t.ps>0?addDays(t.date,t.ps):'';
function psWarn(c,parcel,date){let hit=null;(c.tratas||[]).forEach(t=>{const l=psLibre(t);if(l&&(!t.parcel||t.parcel===parcel)&&date>=t.date&&date<l&&(!hit||l>hit.l))hit={l,p:t.prod}});return hit}
function psActive(c){const o={},hoy=today();(c.tratas||[]).forEach(t=>{const l=psLibre(t);if(l&&l>hoy&&t.date<=hoy){const k=t.parcel||'Todas las parcelas';if(!o[k]||l>o[k].l)o[k]={l,p:t.prod}}});return o}
const dBetween=(a,b)=>Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/864e5);
const seasonNum=x=>{const m=/(\d{2})\/(\d{2})/.exec(x.name||'');return m?+m[1]:999};
const trLate=t=>!!(t.anot&&t.date)&&dBetween(t.date,t.anot)>31;
const dosisCant=(d,sup)=>{const m=/^\s*([\d.,]+)\s*(l|kg)\s*\/\s*ha\s*$/i.exec(d||'');if(!m||!(sup>0))return null;const v=parseFloat(m[1].replace(',','.'));return v>0?{cant:Math.round(v*sup*100)/100,u:m[2].toLowerCase()==='l'?'L':'kg'}:null};
function effSup(c,t){return t.sup>0?t.sup:t.parcel?((c.pdata[t.parcel]||{}).ha||0):sum(c.parcels,p=>(c.pdata[p]||{}).ha||0)}
/* Datos mínimos del registro (Anexo III del RD 1311/2012 y Reglamento UE 2023/564). El asesor solo si lo hay. */
function trMissing(c,t){const m=[],e=v=>!(String(v==null?'':v).trim());
 if(!t.date)m.push('fecha');if(e(t.prod))m.push('producto');if(e(t.reg))m.push('nº de registro');if(e(t.plaga))m.push('plaga');
 if(!(t.cant>0))m.push('cantidad aplicada');if(!(effSup(c,t)>0))m.push('superficie');if(e(t.equipo))m.push('equipo');if(e(t.apl))m.push('aplicador');if(e(t.carne))m.push('nº de carné');return m}
const CSV_H=['Campaña','Fecha de aplicación','Fecha de anotación','Parcela','Ref. SIGPAC','Cultivo','Variedad','Superficie tratada (ha)','Plaga o motivo','Producto (nombre comercial)','Nº de registro del producto','Dosis','Cantidad aplicada','Unidad','Plazo de seguridad (días)','Libre para recoger desde','Equipo de aplicación (nº ROMA)','Aplicador','Nº de carné del aplicador','Asesor (nº ROPO)','Coste (€)','Nota'];
function trRowsCSV(c){ens(c);const r2=x=>String(Math.round(x*100)/100).replace('.',',');const out=[];
 [...c.tratas].sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0).forEach(t=>{let tg;
  if(t.parcel)tg=[{p:t.parcel,ha:t.sup>0?t.sup:((c.pdata[t.parcel]||{}).ha||0),sh:1}];
  else{const has=c.parcels.filter(p=>((c.pdata[p]||{}).ha||0)>0),tot=sum(has,p=>c.pdata[p].ha);tg=has.length?has.map(p=>({p,ha:c.pdata[p].ha,sh:c.pdata[p].ha/tot})):[{p:'',ha:t.sup||0,sh:1}]}
  tg.forEach(x=>{const d=c.pdata[x.p]||{};out.push([c.name,t.date,t.anot||'',x.p||'Todas',d.sigpac||'','Olivo',d.variedad||'',x.ha>0?r2(x.ha):'',t.plaga,t.prod,t.reg,t.dosis,t.cant>0?r2(t.cant*x.sh):'',t.cant>0?(t.cantu||'L'):'',t.ps>0?t.ps:'',psLibre(t),t.equipo,t.apl,t.carne,t.asesor,t.amount>0?r2(t.amount*x.sh):'',t.note])})});return out}
function csvText(rows){const q=v=>'"'+String(v==null?'':v).replace(/"/g,'""')+'"';return [CSV_H,...rows].map(r=>r.map(q).join(';')).join('\r\n')}
const trCSV=c=>csvText(trRowsCSV(c));
const trCSVall=()=>csvText([...S.camps].sort((a,b)=>seasonNum(a)-seasonNum(b)).flatMap(trRowsCSV));
function dlFile(name,text,type){const blob=new Blob(['\ufeff'+text],{type:type+';charset=utf-8'});
 try{const f=new File([blob],name,{type});if(isIOS&&navigator.canShare&&navigator.canShare({files:[f]})){navigator.share({files:[f]}).catch(()=>{});return}}catch(e){}
 const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000)}

/* ---- Cuaderno de explotación en PDF (sin librerías) ---- */
const EXPL=[['titular','Titular'],['finca','Explotación'],['codigo','Código de explotación'],['nif','NIF del titular'],['sistema','Sistema de producción (Convencional, Integrada o Ecológica)'],['nifap','NIF del aplicador'],['nivel','Nivel del carné del aplicador']];
// Código de explotación: el de la campaña, el de otra o el indicado por el titular.
const codExp=c=>[c,...[...S.camps].reverse()].map(x=>x.codigo).find(Boolean)||'ES010001489';
const masMes=d=>{if(!d)return '';const x=new Date(d+'T12:00:00Z'),dia=x.getUTCDate();x.setUTCMonth(x.getUTCMonth()+1);if(x.getUTCDate()!==dia)x.setUTCDate(0);return x.toISOString().slice(0,10)};
const fLarga=d=>d?d.split('-').reverse().join('/'):'';
function hacerPdf(bloques,pie){
 const W=595,H=842,M=48,pags=[[]];let y=H-M;
 const lat=s=>String(s).replace(/€/g,'\x80').replace(/[’‘]/g,"'").replace(/[“”]/g,'"').replace(/[–—]/g,'-').replace(/[^\x20-\x7e\x80\xa0-\xff]/g,'?');
 const lit=s=>lat(s).replace(/[\\()]/g,'\\$&');
 for(const [txt,size=10,bold=0,gap=0] of bloques){
  if(txt&&txt.trazos){if(y<M+90){pags.push([]);y=H-M}const yt=y;y-=80;pags[pags.length-1].push('q 1 w 1 J 1 j '+txt.trazos.filter(t=>t.length>1).map(t=>{let p='';for(let i=0;i<t.length;i+=2)p+=`${(M+t[i]/2).toFixed(1)} ${(yt-t[i+1]/2).toFixed(1)} ${i?'l':'m'} `;if(t.length===2)p+=`${(M+t[0]/2).toFixed(1)} ${(yt-t[1]/2).toFixed(1)} l `;return p+'S '}).join('')+'Q');continue}
  if(txt==='\f'){pags.push([]);y=H-M;continue}
  if(Array.isArray(txt)){y-=gap;if(y<M+40){pags.push([]);y=H-M}y-=size*1.5;txt.forEach((t,i)=>pags[pags.length-1].push(`BT /F${bold?2:1} ${size} Tf ${M+[0,75,135,195,265,355][i]} ${y.toFixed(1)} Td (${lit(t)}) Tj ET`));continue}
  const max=Math.floor((W-2*M)/(size*(bold?.57:.52))),lin=[];let l='';
  for(let w of lat(txt).split(' ')){while(w.length>max){if(l){lin.push(l);l=''}lin.push(w.slice(0,max));w=w.slice(max)}
   if((l+' '+w).trim().length>max){lin.push(l);l=w}else l=(l?l+' ':'')+w}
  lin.push(l);y-=gap;
  if(bold&&y<M+90){pags.push([]);y=H-M}
  for(const t of lin){if(y<M+30){pags.push([]);y=H-M}y-=size*1.35;pags[pags.length-1].push(`BT /F${bold?2:1} ${size} Tf ${M} ${y.toFixed(1)} Td (${lit(t)}) Tj ET`)}
 }
 const obj=['<</Type/Catalog/Pages 2 0 R>>','','<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>','<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>'],kids=[];
 pags.forEach((p,i)=>{const s=p.join('\n')+`\nBT /F1 8 Tf ${M} 28 Td (${lit(pie+' · Página '+(i+1)+'/'+pags.length)}) Tj ET`,n=obj.length+1;kids.push(n+' 0 R');
  obj.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</Font<</F1 3 0 R/F2 4 0 R>>>>/Contents ${n+1} 0 R>>`,`<</Length ${s.length}>>\nstream\n${s}\nendstream`)});
 obj[1]=`<</Type/Pages/Kids[${kids.join(' ')}]/Count ${kids.length}>>`;
 let out='%PDF-1.4\n';const off=obj.map((o,i)=>{const at=out.length;out+=`${i+1} 0 obj\n${o}\nendobj\n`;return at});
 const x=out.length;out+=`xref\n0 ${obj.length+1}\n0000000000 65535 f \n${off.map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<</Size ${obj.length+1}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`;
 return Uint8Array.from(out,ch=>ch.charCodeAt(0));
}
function pdfCuaderno(c){
 ens(c);const b=[],v=x=>String(x==null?'':x).trim()||'(sin anotar)',par=(k,x)=>b.push([k+': '+v(x)]);
 const uniq=k=>[...new Set(c.tratas.map(t=>[].concat(k).map(f=>t[f]).filter(Boolean).join(' - carné ')).filter(Boolean))].join('; ');
 const plazo=(date,anot)=>(anot?'Registrado: '+fLarga(anot)+(dBetween(date,anot)>dBetween(date,masMes(date))?' (fuera de plazo)':' (en plazo)'):'Fecha de anotación: (sin anotar)')+' - Límite de registro: '+fLarga(masMes(date));
 b.push(['Cuaderno de explotación - Carpeta para inspección',16,1],['Campaña '+String(c.name).replace(/^campaña\s*/i,''),11]);
 b.push(['1. La explotación',13,1,14]);
 par('Titular',c.titular);par('Explotación',c.finca||explDe(c,''));par('Código de explotación',codExp(c));par('NIF del titular',c.nif);par('Sistema de producción',c.sistema);par('Aplicador',uniq(['apl','carne']));par('NIF del aplicador',c.nifap);par('Nivel del carné',c.nivel);par('Asesor',uniq('asesor'));par('Última ITEAF',c.iteafu);
 par('Equipo',uniq('equipo'));
 b.push(['Parcelas',11,1,8]);
 c.parcels.forEach(p=>{const d=c.pdata[p]||{},r=leerRef(refDe(c,p))||{};b.push([`${p}: provincia ${v(r.pr||'')}, municipio ${v(r.mu||'')}, agregado ${d.agr||r.ag||0}, zona ${d.zon||r.zo||0}, polígono ${v(r.po)}, parcela ${v(r.pa)}, recinto ${v(d.rec)}`,10,0,6]);b.push([`Superficie cultivada: ${v(d.hacult)} ha - Régimen: ${v(d.riego)} - Cultivo ${d.codcult||'101'} (olivo) - Variedad: código ${v(d.codvar||(/picual/i.test(d.variedad||'')?'10':''))} - Plantación: ${v(d.anyo||'')} - Recolección: ${v(fLarga(d.frec))}`]);b.push([`${p} - Olivar ${d.variedad||''} - ${d.ha>0?fm(d.ha)+' ha':'superficie sin anotar'} - SIGPAC: ${v(d.sigpac)}`])});
 if(!c.parcels.length)b.push(['(sin parcelas)']);
 b.push(['2. Registro de tratamientos y abonados',13,1,14]);
 const supDe=r=>r.parcel?((c.pdata[r.parcel]||{}).ha||0):sum(c.parcels,p=>(c.pdata[p]||{}).ha||0);
 const todo=[...c.tratas.map(t=>({t,date:t.date})),...c.abonos.map(a=>({a,date:a.date}))].sort((x,y)=>x.date<y.date?-1:1);
 for(const {t,a,date} of todo){
  if(t){const sup=effSup(c,t),falta=trMissing(c,t),u=t.cantu||'L';
   b.push([`Tratamiento del ${fLarga(date)}${falta.length?' - Pendiente de datos':''}`,11,1,12]);
   par('Parcela',(t.parcel||'Todas')+(sup>0?' ('+fm(sup)+' ha)':''));par('Plaga o motivo',t.plaga);par('Producto',t.prod);par('Nº de registro',t.reg);
   par('Cantidad',t.cant>0?fm(t.cant)+' '+u:'');par('Dosis por hectárea',t.cant>0&&sup>0?fm(Math.round(t.cant/sup*1000)/1000)+' '+u+'/ha':t.dosis);
   par('Aplicador y equipo',[t.apl,t.carne&&'carné '+t.carne,t.equipo].filter(Boolean).join(' - '));par('Datos del aplicador',['NIF '+v(c.nifap),'nivel '+v(c.nivel),'última ITEAF '+v(fLarga(c.iteafu))].join(', '));par('Explotación',[v(c.titular),'NIF '+v(c.nif),'código '+codExp(c),explDe(c,t.parcel)].join(', '));
   if(t.ps>0)par('Plazo de seguridad',t.ps+' días');
   par('Eficacia',[t.efi||'Pendiente de recoger',t.efin].filter(Boolean).join(' - '));
   if(falta.length)par('Falta',falta.join(', '));
  }else{const sup=supDe(a);
   b.push([`Abonado del ${fLarga(date)}`,11,1,12]);
   par('Parcela',(a.parcel||'Todas')+(sup>0?' ('+fm(sup)+' ha)':''));par('Producto',a.prod);par('Tipo de fertilizante',a.tipof);par('Riqueza N-P-K',a.npk);if(/org/i.test(a.tipof||''))par('Procedencia',a.proc);par('Cantidad',a.sacos>0?fm(a.sacos)+' kg':'');
   par('Dosis por hectárea',a.sacos>0&&sup>0?fm(Math.round(a.sacos/sup*1000)/1000)+' kg/ha':'');
  }
  b.push([plazo(date,(t||a).anot)]);
 }
 if(!todo.length)b.push(['Todavía no hay tratamientos ni abonados en esta campaña.']);
 b.push(['3. Notas de la carpeta',13,1,14],['El registro recoge lo anotado por el titular. Esta app no comprueba los productos ni las dosis contra el registro oficial de fitosanitarios.'],['Los datos que faltan aparecen como "(sin anotar)".']);
 const url=URL.createObjectURL(new Blob([hacerPdf(b,'Generado el '+fLarga(today())+' · Gestión del Campo')],{type:'application/pdf'})),el=document.createElement('a');
 el.href=url;el.download='cuaderno_'+String(c.name).replace(/^campaña\s*/i,'').replace(/\W+/g,'-')+'.pdf';document.body.appendChild(el);el.click();el.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
/* ---- Excel con las columnas del modelo del Ministerio (sin librerías) ---- */
function hacerXlsx(hojas){
 const enc=new TextEncoder(),T=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0});
 const crc=b=>{let c=~0;for(const x of b)c=T[(c^x)&255]^(c>>>8);return (~c)>>>0};
 const xml=s=>String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
 const col=i=>i<26?String.fromCharCode(65+i):'A'+String.fromCharCode(39+i),H='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships',M='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
 const files=[['[Content_Types].xml',`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${hojas.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
  ['_rels/.rels',`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
  ['xl/workbook.xml',`<workbook xmlns="${M}" xmlns:r="${R}"><sheets>${hojas.map((h,i)=>`<sheet name="${xml(h[0])}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`],
  ['xl/_rels/workbook.xml.rels',`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${hojas.map((_,i)=>`<Relationship Id="rId${i+1}" Type="${R}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}</Relationships>`],
  ...hojas.map((h,i)=>[`xl/worksheets/sheet${i+1}.xml`,`<worksheet xmlns="${M}"><sheetFormatPr defaultRowHeight="15" defaultColWidth="18"/><sheetData>${h[1].map((f,y)=>`<row r="${y+1}">${f.map((v,x)=>v===''||v==null?'':typeof v==='number'&&isFinite(v)?`<c r="${col(x)}${y+1}"><v>${v}</v></c>`:`<c r="${col(x)}${y+1}" t="inlineStr"><is><t>${xml(v)}</t></is></c>`).join('')}</row>`).join('')}</sheetData></worksheet>`])];
 const out=[],cen=[];let pos=0;const u16=n=>[n&255,(n>>8)&255],u32=n=>[...u16(n&0xffff),...u16(n>>>16)];
 for(const [nombre,txt] of files){const n=enc.encode(nombre),d=enc.encode(H+txt),m=[...u16(20),...u16(0x800),...u16(0),...u32(0x00210000),...u32(crc(d)),...u32(d.length),...u32(d.length),...u16(n.length),...u16(0)];
  const loc=new Uint8Array([80,75,3,4,...m]);out.push(loc,n,d);cen.push(new Uint8Array([80,75,1,2,...u16(20),...m,...u16(0),...u16(0),...u16(0),...u32(0),...u32(pos)]),n);pos+=loc.length+n.length+d.length}
 const tam=cen.reduce((s,b)=>s+b.length,0);
 return new Blob([...out,...cen,new Uint8Array([80,75,5,6,0,0,0,0,...u16(files.length),...u16(files.length),...u32(tam),...u32(pos),0,0])],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
function excelCuaderno(c){
 ens(c);const d=p=>c.pdata[p]||{},orden=p=>p?c.parcels.indexOf(p)+1:'Todas',ha=p=>+(d(p).hacult||d(p).ha)||'',vari=p=>d(p).variedad||'';
 const tr=[...c.tratas].sort((a,b)=>a.date<b.date?-1:1);
 const general=[['1. INFORMACIÓN GENERAL'],['Explotación / titular',c.titular||''],['Nombre de la explotación',c.finca||explDe(c,'')],['Año / campaña',c.name],['NIF',c.nif||''],['Código de explotación',codExp(c)],['Sistema de producción',c.sistema||''],['Aplicador: NIF',c.nifap||''],['Aplicador: nivel de carné',c.nivel||''],['Fecha última ITEAF',fLarga(c.iteafu)]];
 const parc=[['Nº de orden','Denominación','Código provincia','Término municipal','Código agregado','Zona','Nº de polígono','Nº de parcela','Nº de recinto','Uso SIGPAC','Superficie SIGPAC (ha)','Superficie cultivada (ha)','Especie','Variedad','Código EPPO','Fecha de siembra/plantación','Fecha de recolección','Secano/Regadío'],
  ...c.parcels.map((p,i)=>{const x=d(p),r=leerRef(refDe(c,p))||{};return [i+1,p,r.pr||'',r.mu||'',x.agr||r.ag||0,x.zon||r.zo||0,r.po||'',r.pa||'',x.rec||'',x.sg_uso||'',+x.ha||'',+x.hacult||'','Olivo',vari(p),'OLVEU',x.anyo||'',fLarga(x.frec),x.riego||'']})];
 const fito=[['Id. parcelas','Especie','Variedad','Superficie cultivada (ha)','Superficie tratada (ha)','Fecha inicio','Fecha fin','Problema fitosanitario','Nombre comercial','Nº registro','Dosis (cantidad)','Dosis (unidad)','Aplicador','Nº de carné','Equipo','Plazo de seguridad (días)','Eficacia','Observaciones','Titular','NIF titular','Código de explotación','NIF aplicador','Nivel de carné'],
  ...tr.map(t=>{const sup=effSup(c,t),u=t.cantu||'L';return [orden(t.parcel),'Olivo',t.parcel?vari(t.parcel):'',t.parcel?ha(t.parcel):'',sup||'',fLarga(t.date),fLarga(t.date),t.plaga||'',t.prod||'',t.reg||'',t.cant>0&&sup>0?Math.round(t.cant/sup*1000)/1000:t.dosis||'',t.cant>0&&sup>0?u+'/ha':'',t.apl||'',t.carne||'',t.equipo||'',t.ps||'',t.efi||'',[t.efin,t.note].filter(Boolean).join(' · '),c.titular||'',c.nif||'',codExp(c),c.nifap||'',c.nivel||'']})];
 const abo=[['Fecha','Id. parcela','Producto','Tipo de fertilizante','Riqueza N-P-K','Cantidad (kg)','Procedencia'],...c.abonos.map(a=>[fLarga(a.date),orden(a.parcel),a.prod||'',a.tipof||'',a.npk||'',a.sacos||'',a.proc||''])];
 const cos=[['Fecha','Producto','Cantidad de producto (kg)','Nº orden parcela','Nº albarán o factura','Nº lote','Cliente'],...[...c.kilos].sort((a,b)=>a.date<b.date?-1:1).map(k=>[fLarga(k.date),'Aceituna',k.kg,orden(k.parcel),k.sample||'','',''])];
 const url=URL.createObjectURL(hacerXlsx([['1-Información general',general],['2-Parcelario',parc],['3-GIP y fitosanitarios',fito],['Abonado',abo],['5-Cosecha',cos]])),el=document.createElement('a');
 el.href=url;el.download='cuaderno_'+String(c.name).replace(/^campaña\s*/i,'').replace(/\W+/g,'-')+'.xlsx';document.body.appendChild(el);el.click();el.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
// Listas de ayuda: materias activas habituales del olivar. La autorización se comprueba en la etiqueta.
const PRODUCTOS=[['Repilo y aceituna jabonosa',['Cobre (oxicloruro)','Cobre (hidróxido)','Caldo bordelés (sulfato cuprocálcico)','Difenoconazol','Dodina']],
 ['Mosca, prays y otras plagas',['Deltametrina 2,5%','Lambda cihalotrin 10%','Acetamiprid 20%','Spinosad cebo (Spintor-Cebo)','Beauveria bassiana (Naturalis)','Bacillus thuringiensis','Caolín']],
 ['Herbicidas',['Glifosato 36%','MCPA','Diflufenican']]];
const EQUIPOS=['Atomizador (turbo) suspendido','Atomizador (turbo) arrastrado','Pulverizador de barras (herbicida)','Cuba con pistolas o mangueras','Mochila manual','Mochila de batería','Mochila a motor','Dron'];
const usadosDe=campo=>[...new Set(S.camps.flatMap(x=>(x.tratas||[]).map(t=>t[campo]).filter(Boolean)))];
const combo=(id,campo,base,valor,ph)=>`<div style="position:relative"><input id="${id}" data-combo="${campo}" value="${esc(valor)}" placeholder="${ph} ▾" autocomplete="off" maxlength="80" data-enter="addt"><div class="cb" hidden style="position:absolute;left:0;right:0;top:100%;z-index:20;max-height:240px;overflow:auto;background:#fff;color:#1d2b1f;box-shadow:0 10px 24px rgba(0,0,0,.25);border:1px solid #9aa88f;border-radius:12px">${[...new Set([...usadosDe(campo),...base])].map(v=>`<div data-op="${esc(v)}" style="padding:11px 12px;font-size:15px;cursor:pointer">${esc(v)}</div>`).join('')}</div></div>`;
const cbDe=i=>i.parentElement.querySelector('.cb');
const filtrar=(i,todo)=>{const l=cbDe(i),q=todo?'':i.value.trim().toLowerCase();let n=0;for(const o of l.children){const ok=o.dataset.op.toLowerCase().includes(q);o.hidden=!ok;if(ok)n++}l.hidden=!n};
for(const ev of ['focusin','click'])document.addEventListener(ev,e=>{if(e.target.dataset&&e.target.dataset.combo)filtrar(e.target,true)});
document.addEventListener('input',e=>{if(e.target.dataset&&e.target.dataset.combo)filtrar(e.target)});
document.addEventListener('click',e=>{const o=e.target.closest&&e.target.closest('[data-op]');
 if(o){e.preventDefault();const l=o.parentElement,i=l.parentElement.querySelector('input');i.value=o.dataset.op;l.hidden=true;
  if(i.dataset.combo==='prod'){const prev=S.camps.flatMap(x=>x.tratas||[]).reverse().find(t=>t.prod===i.value&&t.reg),r=document.getElementById('t-reg');if(r)r.value=prev?prev.reg:''}return}
 document.querySelectorAll('.cb').forEach(l=>{if(!l.parentElement.contains(e.target))l.hidden=true})},true);
/* ---- Relleno automático del tratamiento ---- */
const MUNIS={'23/2':'Alcalá la Real'};
const muniDe=(c,p)=>{const r=leerRef(refDe(c,p));return r&&r.pr&&r.mu?MUNIS[r.pr+'/'+r.mu]||'municipio '+r.pr+'/'+r.mu:''};
const explDe=(c,p)=>{const ps=p?[p]:c.parcels;return [ps.join(', '),[...new Set(ps.map(x=>muniDe(c,x)).filter(Boolean))].join(', ')].filter(Boolean).join(', ')};
const supPedazo=(c,p)=>{const ha=x=>{const d=c.pdata[x]||{};return num(d.hacult)||num(d.ha)||0};const v=p?ha(p):sum(c.parcels,ha);return v>0?Math.round(v*1000)/1000:''};
function autoTrat(e){const id=e.target.id;if(!['t-p','t-do','t-sup'].includes(id))return;const $i=x=>document.getElementById(x),c=cur();if(!$i('t-sup'))return;
 if(id==='t-p'){const p=$i('t-p').value;$i('t-sup').value=supPedazo(c,p);const f=$i('t-finca');if(f)f.value=explDe(c,p)}
 const dc=dosisCant($i('t-do').value.trim(),num($i('t-sup').value));if(dc){$i('t-ct').value=Math.round(dc.cant*1000)/1000;$i('t-cu').value=dc.u}}
document.addEventListener('input',autoTrat);document.addEventListener('change',autoTrat);
const explHtml=(c,ult)=>`<details class="tm" data-od="expl"${od('expl')}><summary>👤 Datos de la explotación y del aplicador</summary><div>${EXPL.map(([k,l])=>k==='finca'?`<label style="display:block;margin-bottom:8px">${l} (pedazo y municipio)<input type="text" id="t-finca" readonly value="${esc(explDe(c,lastParcel))}"></label>`:`<label style="display:block;margin-bottom:8px">${l}<input type="text" maxlength="120" data-t="c" data-f="${k}" value="${esc(k==='codigo'?codExp(c):c[k]||'')}"></label>`+(k==='nifap'?`<label style="display:block;margin-bottom:8px">Aplicador<input id="t-ap" value="${esc(ult('apl'))}"></label><label style="display:block;margin-bottom:8px">Nº de carné<input id="t-cn" value="${esc(ult('carne'))}"></label>`:'')).join('')}</div></details>`;
const pdfCard=c=>`<details class="card dd" data-od="pdf"${od('pdf')}><summary>📄 Cuaderno en PDF<small>Descargar en PDF o Excel</small></summary><div style="margin-top:12px"><button class="btn" style="width:100%" data-a="pdf">Descargar PDF</button><button class="btn o" style="width:100%;margin-top:8px" data-a="xls">Descargar Excel (modelo del Ministerio)</button></div></details>`;
function vCampo(){ens(cur());
 return pdfCard(cur())+`<div class="seg">${[['abo','Abono'],['tra','T. Fitosanitarios']].map(([k,l])=>`<button type="button" data-a="campov" data-v="${k}" class="${k===campoV?'on':''}">${l}</button>`).join('')}</div>`+({abo:vAbo,tra:vTra}[campoV]||vAbo)()}
function trRow(c,t){const l=psLibre(t),act=l&&l>today()&&t.date<=today(),id=`data-t="t" data-id="${t.id}"`,miss=trMissing(c,t),late=trLate(t);
 const inp=(f,ty)=>`<input type="${ty}" ${ty==='number'?'step="any" inputmode="decimal"':''} ${id} data-f="${f}" value="${esc(t[f]||'')}">`;
 const pl=PLAGAS.includes(t.plaga)||!t.plaga?PLAGAS:[...PLAGAS,t.plaga];
 return `<details class="tr"><summary><span class="t1">${fmtD(t.date)} · ${esc(t.parcel||'Todas')} · ${esc(t.prod)}</span><br><span class="t2">${esc(t.plaga||'')}${t.dosis?' · '+esc(t.dosis):''}</span>${l?` <span class="ps${act?' w':''}">${act?'⚠️ hasta '+fmtD(l):'PS '+t.ps+' d'}</span>`:''} <span class="ps${miss.length?' w':''}">${miss.length?'⚠️ Faltan '+miss.length:'✅ Completo'}</span>${late?' <span class="ps w">Anotado tarde</span>':''}</summary>
 <div style="margin-top:10px">${miss.length?`<p class="mu" style="margin:0 0 8px">Para el registro oficial faltan: ${miss.join(', ')}.</p>`:''}${late?'<p class="mu" style="margin:0 0 8px">Se anotó más de un mes después del tratamiento.</p>':''}
 <div class="g"><label>Fecha${inp('date','date')}</label><label>Pedazo<select ${id} data-f="parcel">${parcelOpts(c,t.parcel,'Todas')}</select></label></div>
 <label>Producto${inp('prod','text')}</label>
 <div class="g" style="margin-top:8px"><label>Nº de registro del producto${inp('reg','text')}</label><label>Plaga o motivo<select ${id} data-f="plaga">${opts(pl,t.plaga||'')}</select></label>
 <label>Dosis${inp('dosis','text')}</label><label>Cantidad total${inp('cant','number')}</label>
 <label>Unidad<select ${id} data-f="cantu">${opts(['L','ml','kg','g'],t.cantu||'L')}</select></label><label>Superficie (ha)${inp('sup','number')}</label>
 <label>Plazo de seguridad (días)${inp('ps','number')}</label><label>Coste (€)${inp('amount','number')}</label></div>
 <label style="display:block;margin-top:8px">Equipo de aplicación (nº ROMA)${inp('equipo','text')}</label>
 <div class="g" style="margin-top:8px"><label>Aplicador${inp('apl','text')}</label><label>Nº de carné${inp('carne','text')}</label></div>
 <label style="display:block;margin-top:8px">Asesor (nombre y nº ROPO, si lo hay)${inp('asesor','text')}</label><label style="display:block;margin-top:8px">Nota${inp('note','text')}</label>
 <div class="g" style="margin-top:8px"><label>Eficacia<select ${id} data-f="efi">${opts(['Pendiente de recoger','Buena','Regular','Mala'],t.efi||'Pendiente de recoger')}</select></label><label>Observación de eficacia${inp('efin','text')}</label></div>
 <button class="btn d" style="margin-top:10px" data-a="delt" data-id="${t.id}">Borrar tratamiento</button></div></details>`}
function fitCard(c){const d=dBetween(today(),'2027-01-01'),vig=d<=0,n=c.tratas.length,ok=c.tratas.filter(t=>!trMissing(c,t).length).length,late=c.tratas.filter(trLate).length;
 const sub=vig?'Obligatorio desde el 1 de enero de 2027':`Obligatorio desde el 1 de enero de 2027 · faltan ${d} ${d===1?'día':'días'}`,pg='style="margin:10px 0 0;font-size:14px"';
 const A=(u,t)=>`<a href="${u}" target="_blank" rel="noopener noreferrer">${t}</a>`;
 return `<details class="card dd" data-od="fit"${openD.fit===undefined?' open':od('fit')}><summary>📋 Registro fitosanitario 2027<small>${esc(sub)}</small></summary><div style="margin-top:12px">
 <div class="kv"><span>Tu registro</span><b class="${n&&ok<n?'':'good'}">${n?`${ok} de ${n} con todos los datos`:'Aún sin tratamientos'}</b></div>${late?`<div class="kv"><span>Anotados con más de un mes de retraso</span><b class="neg">${late}</b></div>`:''}
 <p ${pg}><b>Qué cambia.</b> Desde el 1 de enero de 2027 el registro de tratamientos fitosanitarios debe llevarse en formato electrónico legible por máquina. El papel solo valía hasta el 31 de diciembre de 2026. Afecta a cualquier explotación, de cualquier tamaño, y solo a los tratamientos: el resto del cuaderno de explotación sigue siendo voluntario.</p>
 <p ${pg}><b>Plazos.</b> Cada tratamiento se anota como máximo un mes después de hacerlo, y los registros se guardan al menos 3 años.</p>
 <p ${pg}><b>En Andalucía.</b> Una nota de la Junta del 22 de diciembre de 2026 considera válido llevar el registro en un formato legible por máquina, como una hoja de cálculo digital, o bien en el cuaderno digital del Ministerio o en uno comercial. Esta app guarda tus tratamientos y los descarga en un CSV, que se abre como hoja de cálculo. No los envía a ningún sistema oficial.</p>
 <p ${pg}><b>Qué hay que anotar.</b> Fecha, pedazo y cultivo, superficie tratada en hectáreas, plaga, producto (nombre comercial y nº de registro), cantidad aplicada, equipo de aplicación (nº ROMA), aplicador con su carné y, si lo hay, el asesor. En cada tratamiento verás ⚠️ si falta alguno.</p>
 <p class="mu" ${pg}>Es una ayuda para organizarte, no asesoramiento legal. Confirma con tu técnico o tu cooperativa si tu caso tiene alguna particularidad.</p>
 <p ${pg}>${A('https://www.juntadeandalucia.es/organismos/agriculturapescaaguaydesarrollorural/areas/agricultura/cuaderno-explotacion.html','Junta de Andalucía')} · ${A('https://www.juntadeandalucia.es/sites/default/files/inline-files/2026/12/Nota%20informativa%20cuaderno%20fitosanitario%28F%29.pdf','Nota informativa (PDF)')} · ${A('https://www.mapa.gob.es/es/agricultura/temas/sanidad-vegetal/productos-fitosanitarios/uso-sostenible-de-productos-fitosanitarios','Ministerio (modelo Excel)')}</p></div></details>`}
function vTra(){const c=ens(cur()),rows=[...c.tratas].sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:0),act=psActive(c),ak=Object.keys(act);
 const prods=[...new Set(c.tratas.map(t=>t.prod).filter(Boolean))],ult=k=>{const x=[...c.tratas].reverse().find(t=>t[k]);return x?x[k]:''},hay=ult('equipo')||ult('apl');
 const otras=S.camps.some(x=>x.id!==c.id&&(x.tratas||[]).length);
 return `${ak.length?`<div class="warn"><b>⚠️ Plazo de seguridad activo</b>${ak.map(k=>`<div>${esc(k)}: no recoger hasta el ${fmtD(act[k].l)} <span class="mu">(${esc(act[k].p)})</span></div>`).join('')}</div>`:''}
 ${fitCard(c)}
 <div class="stats"><div class="st"><span>Tratamientos</span><b data-calc="tn"></b></div><div class="st"><span>Coste</span><b data-calc="ttr"></b></div></div>
 <div class="card"><h2>Apuntar tratamiento</h2><p class="mu" style="margin:-4px 0 10px">Apunta los datos del registro. Se guardan en tu cuenta y puedes descargarlos en CSV. Si apuntas aquí el coste, no lo repitas en Gastos.</p>
 ${explHtml(c,ult)}
 <div class="g"><label>Fecha<input type="date" id="t-d" value="${lastDate||today()}"></label><label>Pedazo<select id="t-p">${parcelOpts(c,lastParcel,'Todas')}</select></label></div>
 <label>Producto (nombre comercial)${combo('t-pr','prod',PRODUCTOS.flatMap(x=>x[1]),'','Escribe o elige')}</label>
 <div class="g" style="margin-top:8px"><label>Nº de registro del producto<input id="t-reg" data-enter="addt"></label><label>Plaga o motivo<select id="t-pl">${opts(PLAGAS,'')}</select></label>
 <label>Dosis<input id="t-do" placeholder="Ej.: 2 L/ha" data-enter="addt"></label><label>Cantidad total<div class="row" style="gap:6px"><input id="t-ct" type="number" step="any" inputmode="decimal" style="margin:0" data-enter="addt"><select id="t-cu" style="width:84px;margin:0"><option>L</option><option>ml</option><option>kg</option><option>g</option></select></div></label></div>
 <details class="tm"${hay?'':' open'}><summary>Más datos: equipo, aplicador, plazo de seguridad…</summary><div>
 <label>Equipo de aplicación (nº ROMA)${combo('t-eq','equipo',EQUIPOS,ult('equipo'),'Escribe o elige')}</label>
 <label style="display:block;margin-top:8px">Fecha de la última ITEAF<input type="date" data-t="c" data-f="iteafu" value="${esc(c.iteafu||'')}"></label>
 <label style="display:block;margin-top:8px">Asesor (nombre y nº ROPO, si lo hay)<input id="t-as" value="${esc(ult('asesor'))}" data-enter="addt"></label>
 <div class="g" style="margin-top:8px"><label>Plazo de seguridad (días)<input id="t-ps" type="number" inputmode="numeric" data-enter="addt"></label><label>Superficie (ha)<input id="t-sup" type="number" step="any" inputmode="decimal" value="${supPedazo(c,lastParcel)}" data-enter="addt"></label>
 <label>Coste (€)<input id="t-am" type="number" step="any" inputmode="decimal" data-enter="addt"></label><label>Nota<input id="t-n" data-enter="addt"></label></div></div></details>
 <button class="btn" style="width:100%" data-a="addt">Apuntar tratamiento</button></div>
 <div class="card"><h2>Registro <span class="mu">· ${rows.length} tratamientos</span></h2>
 ${rows.length?rows.map(t=>trRow(c,t)).join('')+'<button class="btn o" style="width:100%;margin-top:10px" data-a="expt">📄 Descargar esta campaña (CSV)</button>'+(otras||rows.length?'<button class="btn o" style="width:100%;margin-top:8px" data-a="expa">📄 Descargar todas las campañas (CSV)</button>':''):'<div class="empty">Todavía no hay tratamientos.</div>'}</div>`}
function vPar(){const c=ens(cur());
 const inp=(p,f,ty,ph)=>`<input type="${ty}" ${ty==='number'?'step="any" inputmode="decimal"':''} data-t="pd" data-p="${esc(p)}" data-f="${f}" value="${esc((c.pdata[p]||{})[f]||'')}"${ph?` placeholder="${ph}"`:''}>`;
 const kv=(l,k,p)=>`<div class="kv"><span>${l}</span><b data-calc="${k}:${esc(p)}"></b></div>`;
 return `<div class="stats"><div class="st"><span>Superficie</span><b data-calc="tha"></b></div><div class="st"><span>Olivos</span><b data-calc="tol"></b></div><div class="st"><span>Kg por hectárea</span><b data-calc="tkh"></b></div><div class="st"><span>Kg por olivo</span><b data-calc="tko"></b></div></div>
 <datalist id="vars">${VARS.map(v=>`<option value="${v}">`).join('')}</datalist>
 ${c.parcels.map((p,i)=>{const d=c.pdata[p]||{};return `<details class="card dd" data-od="pz${esc(p)}"${od('pz'+p)}><summary>🌳 ${esc(p)}${polPar(c,p)?` <span class="mu" style="font-size:13px;font-weight:600">${polPar(c,p)}</span>`:''}<small>${d.ha>0?fm(d.ha)+' ha':'sin superficie'} · ${c.olivos[p]||0} olivos</small></summary><div style="margin-top:12px">
 <div class="g"><label>Superficie total (ha)${inp(p,'ha','number')}</label><label>Olivos<input type="number" inputmode="numeric" data-t="ol" data-p="${esc(p)}" value="${c.olivos[p]||''}"></label>
 <label>Variedad<input list="vars" autocomplete="off" data-t="pd" data-p="${esc(p)}" data-f="variedad" value="${esc(d.variedad||'')}"></label>
 <label>Secano o riego<select data-t="pd" data-p="${esc(p)}" data-f="riego">${opts(['Secano','Riego'],d.riego||'','<option value=""></option>')}</select></label>
 <label>Año de plantación${inp(p,'anyo','number')}</label><label>Ref. SIGPAC${inp(p,'sigpac','text','23/2 · Pol. 28 · Parc. 27')}</label>
 <label>Agregado${inp(p,'agr','text','0')}</label><label>Zona${inp(p,'zon','text','0')}</label><label>Recinto${inp(p,'rec','text')}</label><label>Superficie cultivada (ha)${inp(p,'hacult','text')}</label>
<label>Fecha de recolección${inp(p,'frec','date')}</label></div>
 <button class="btn o" style="width:100%;margin:8px 0" data-a="sgp" data-p="${esc(p)}">📡 Rellenar desde SIGPAC</button>
 <label>Notas${inp(p,'notas','text')}</label>
 <div style="margin-top:10px">${kv('Kilos recogidos','pkg',p)}${kv('Kg por olivo','pko',p)}${kv('Kg por hectárea','pkh',p)}${kv('Densidad','pdn',p)}${kv('Litros de aceite','plt',p)}${kv('Gastos directos','pcs',p)}</div>${geoBlock(c,p,i)}<button class="btn d" style="margin-top:10px" data-a="delp" data-i="${i}">Borrar pedazo</button></div></details>`}).join('')||'<div class="empty">Añade tu primer pedazo.</div>'}
 ${geoIntro()}
 <p class="mu" style="margin:-6px 0 14px">Gastos directos: abono, tratamientos y gastos apuntados a ese pedazo, sin jornales.</p>
 <div class="card"><h2>Añadir pedazo</h2><div class="g" style="margin-bottom:8px"><label>Provincia<input id="np-pr" type="number" inputmode="numeric" placeholder="Jaén: 23"></label><label>Municipio<input id="np-mu" type="number" inputmode="numeric" placeholder="Alcalá la Real: 2"></label><label>Polígono<input id="np-pol" type="number" inputmode="numeric"></label><label>Parcela<input id="np-par" type="number" inputmode="numeric"></label></div><p class="mu" style="margin:0 0 8px">Con provincia, municipio, polígono y parcela, la superficie y el terreno se rellenan solos.</p><div class="row"><input id="np" placeholder="Nombre" data-enter="addp" style="margin:0"><input id="np-o" type="number" inputmode="numeric" placeholder="Olivos" data-enter="addp" style="width:96px;margin:0"><button class="btn o" data-a="addp">Añadir</button></div>
 <p class="mu" style="margin:8px 0 0">Para quitar un pedazo: Menú → Ajustes.</p></div>`}
function vAbo(){const c=cur(),rows=[...c.abonos].sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:0);
 const inp=(g,fl,t)=>`<input type="${t}" ${t==='number'?'step="any" inputmode="decimal"':''} data-t="b" data-id="${g.id}" data-f="${fl}" value="${esc(g[fl]||'')}">`;
 const pb={};c.abonos.forEach(a=>{const p=a.parcel||'Sin pedazo';pb[p]=(pb[p]||0)+a.amount});
 return `<div class="stats"><div class="st hl" style="grid-column:1/-1"><span>Total abono</span><b data-calc="tab"></b></div></div>
 <div class="card"><div class="row" style="justify-content:space-between;margin-bottom:10px"><h2 style="margin:0">Añadir abono</h2><span class="mu" style="font-weight:700;color:var(--ac)"><span data-calc="tsac"></span> kg</span></div><div class="g">
 <label>Fecha<input type="date" id="b-d" value="${lastDate||today()}"></label>
 <label>Pedazo<select id="b-p">${parcelOpts(c,lastParcel)}</select><div id="b-olw">${olHtml()}</div></label>
 <label>Producto<input type="text" id="b-n" maxlength="80" list="b-prods" autocomplete="off" placeholder="Ej.: NPK 15-15-15"></label><datalist id="b-prods">${[...new Set(c.abonos.map(a=>a.prod).filter(Boolean))].map(n=>`<option value="${esc(n)}">`).join('')}</datalist>
 <label>Tipo de fertilizante<select id="b-tf"><option value="">(elegir)</option><option>Mineral</option><option>Orgánico</option><option>Órgano-mineral</option><option>Foliar</option></select></label><label>Riqueza N-P-K<input type="text" id="b-npk" maxlength="30" placeholder="15-15-15"></label><label>Procedencia (si es orgánico: REGA o justificante)<input type="text" id="b-or" maxlength="60"></label>
 <label>Kilos<input type="number" step="any" inputmode="decimal" id="b-s" data-enter="addb"></label>
 <label>€ por kilo<input type="number" step="any" inputmode="decimal" id="b-pr" data-enter="addb"></label>
 
 <label>Importe (€)<input type="number" step="any" inputmode="decimal" id="b-a" data-enter="addb"></label></div>
 <p class="mu" style="margin:0 0 8px">Si pones kilos y € por kilo, el importe se calcula solo.</p>
 <button class="btn" style="width:100%" data-a="addb">Añadir abono</button></div>
 <div class="card"><h2>Abono por pedazo</h2>${bars(pb,eur)}</div>
 <div class="card"><h2>Registro <span class="mu">· ${c.abonos.length} entradas</span></h2>
 ${rows.length?`<div class="tw"><table style="min-width:680px"><thead><tr><th>Fecha</th><th>Pedazo</th><th>Producto</th><th>Tipo</th><th>N-P-K</th><th>Procedencia</th><th>Kilos</th><th>€/kilo</th><th>Olivos</th><th>Importe €</th><th></th></tr></thead><tbody>
 ${rows.map(g=>`<tr><td style="min-width:128px">${inp(g,'date','date')}</td><td style="min-width:104px"><select data-t="b" data-id="${g.id}" data-f="parcel">${parcelOpts(c,g.parcel)}</select></td>
 <td style="min-width:130px">${inp(g,'prod','text')}</td><td style="min-width:100px">${inp(g,'tipof','text')}</td><td style="min-width:90px">${inp(g,'npk','text')}</td><td style="min-width:120px">${inp(g,'proc','text')}</td><td style="min-width:64px">${inp(g,'sacos','number')}</td><td style="min-width:64px">${inp(g,'precio','number')}</td><td class="r" data-calc="ol:${g.id}"></td><td style="min-width:80px">${inp(g,'amount','number')}</td><td><button class="x" data-a="delb" data-id="${g.id}">✕</button></td></tr>`).join('')}</tbody>
 <tfoot><tr><td colspan="6">Total</td><td data-calc="tsac"></td><td></td><td></td><td data-calc="tab"></td><td></td></tr></tfoot></table></div>`:'<div class="empty">Todavía no hay abono apuntado.</div>'}</div>`}

const CMP=[['ben','Beneficio'],['kg','Kilos'],['litros','Litros'],['rend','Rendimiento'],['ing','Ingresos'],['gas','Gastos'],['clit','Coste por litro'],['kjor','Kg por jornal']];
let cmpM='ben';
const cmpVal=(q,k)=>k==='ing'?q.ing+q.pac:q[k];
const cmpShort=(v,k)=>{if(k==='clit')return f2(v);if(k==='rend')return fm(Math.round(v*10)/10);const a=Math.abs(v);return (v<0?'−':'')+(a>=1000?fm(Math.round(a/100)/10)+'k':fm(Math.round(a)))};
const cmpLong=(v,k)=>k==='clit'?f2(v)+' €/L':k==='rend'?fm(v)+' %':k==='kg'?fm(v)+' kg':k==='litros'?fm(v)+' L':k==='kjor'?fm(v)+' kg/jornal':eur(v);
function cmpChart(rows,k,name){const n=rows.length,W=360,H=220,T=24,B=36,ph=H-T-B,vs=rows.map(r=>r.v),mx=Math.max(0,...vs),mn=Math.min(0,...vs),rg=(mx-mn)||1,y=v=>T+(mx-v)/rg*ph,y0=y(0),slot=(W-16)/n,bw=Math.min(36,slot*.7);
 let g=`<line class="cz" x1="8" x2="${W-8}" y1="${y0}" y2="${y0}"/>`;
 rows.forEach((r,i)=>{const cx=8+slot*i+slot/2,yy=y(r.v),h=Math.max(2,Math.abs(yy-y0)),top=Math.min(yy,y0);
  if(r.v!==0)g+=`<rect class="cb${r.cur?' cur':''}${r.v<0?' n':''}" x="${(cx-bw/2).toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="5"/>`;
  if(r.q.kg>0&&(k!=='kjor'||r.v>0))g+=`<text class="cv" x="${cx.toFixed(1)}" y="${(r.v<0?y0+h+12:top-5).toFixed(1)}">${cmpShort(r.v,k)}</text>`;
  g+=`<text class="cx" x="${cx.toFixed(1)}" y="${H-10}">${esc(r.lab)}</text>`});
 return `<svg class="cht" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfica de ${esc(name)} por campaña">${g}</svg>`}
function vCmp(){const yr=x=>{const m=/(\d{2})\/(\d{2})/.exec(x.name||'');return m?+m[1]:999};
 const rows=S.camps.map((x,i)=>({x,i,q:calc(x),cur:x.id===S.cur,lab:(/(\d{2}\/\d{2})/.exec(x.name||'')||[])[1]||(x.name||'').slice(0,8)})).sort((a,b)=>yr(a.x)-yr(b.x)||a.i-b.i);
 rows.forEach(r=>r.v=cmpVal(r.q,cmpM));
 const nm=(CMP.find(m=>m[0]===cmpM)||CMP[0])[1],has=rows.filter(r=>r.q.kg>0&&(cmpM!=='kjor'||r.v>0)),cu=rows.find(r=>r.cur),oth=has.filter(r=>!r.cur),up=['ben','kg','litros','rend','ing','kjor'].includes(cmpM);
 let ins='';
 if(cu&&cu.q.kg>0&&(cmpM!=='kjor'||cu.v>0)&&oth.length){const avg=oth.reduce((t,r)=>t+r.v,0)/oth.length;ins+=`<div class="kv"><span>Esta campaña</span><b>${cmpLong(cu.v,cmpM)}</b></div><div class="kv"><span>Media de las ${oth.length} anteriores</span><b>${cmpLong(avg,cmpM)}</b></div>`}
 if(has.length>1){const best=has.reduce((a,r)=>(up?r.v>a.v:r.v<a.v)?r:a);ins+=`<div class="kv"><span>${up?'Mejor':'Más baja'}</span><b>${esc(best.lab)} · ${cmpLong(best.v,cmpM)}</b></div>`}
 return `<div class="card"><h2>Evolución por campaña</h2>
 <div class="seg">${CMP.map(([k,l])=>`<button type="button" data-a="cmpm" data-v="${k}" class="${k===cmpM?'on':''}">${l}</button>`).join('')}</div>
 ${cmpChart(rows,cmpM,nm)}
 <div class="mu" style="margin-bottom:6px">En amarillo, la campaña que tienes abierta.</div>${ins}</div>
 <div class="card"><h2>Comparar campañas</h2><div class="tw"><table style="min-width:700px"><thead><tr><th>Campaña</th><th class="r">Kg</th><th class="r">Litros</th><th class="r">Rend.</th><th class="r">Ingresos</th><th class="r">Gastos</th><th class="r">Beneficio</th><th class="r">Coste/L</th></tr></thead><tbody>
 ${[...rows].reverse().map(({x,q})=>`<tr><td>${esc(x.name)}</td><td class="r">${fm(q.kg)}</td><td class="r">${fm(q.litros)}</td><td class="r">${q.rend?fm(q.rend)+' %':'—'}</td><td class="r">${eur(q.ing+q.pac)}</td><td class="r">${eur(q.gas)}</td><td class="r"${q.ben<0?' style="color:var(--dg)"':''}>${eur(q.ben)}</td><td class="r">${q.litros>0?f2(q.clit):'—'}</td></tr>`).join('')}</tbody></table></div></div>`}
function vPac(){const c=cur(),rows=[...c.pac].sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:0);
 const inp=(g,fl,t)=>`<input type="${t}" ${t==='number'?'step="any" inputmode="decimal"':''} data-t="y" data-id="${g.id}" data-f="${fl}" value="${esc(g[fl]||'')}">`;
 return `<div class="stats"><div class="st hl" style="grid-column:1/-1"><span>Total PAC (subvención)</span><b data-calc="pacT"></b></div></div>
 <div class="card"><h2>Apuntar ingreso de la PAC</h2><div class="g">
 <label>Fecha<input type="date" id="y-d" value="${lastDate||today()}"></label>
 <label>Importe (€)<input type="number" step="any" inputmode="decimal" id="y-a" data-enter="addy"></label></div>
 <label>Concepto<input id="y-c" placeholder="Ayuda básica, eco-régimen…" data-enter="addy"></label>
 <button class="btn" style="width:100%;margin-top:8px" data-a="addy">Añadir ingreso</button>
 <p class="mu" style="margin:8px 0 0">Todo lo que apuntes aquí se suma al beneficio de la campaña.</p></div>
 <div class="card"><h2>Registro</h2>
 ${rows.length?`<div class="tw"><table style="min-width:520px"><thead><tr><th>Fecha</th><th>Concepto</th><th>€</th><th></th></tr></thead><tbody>
 ${rows.map(g=>`<tr><td style="min-width:128px">${inp(g,'date','date')}</td><td style="min-width:150px">${inp(g,'concept','text')}</td><td style="min-width:90px">${inp(g,'amount','number')}</td><td><button class="x" data-a="dely" data-id="${g.id}">✕</button></td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">Todavía no has apuntado ingresos de la PAC.</div>'}</div>`}

function vFue(){const c=cur(),rows=[...c.fuera].sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:0);
 const inp=(g,fl,t)=>`<input type="${t}" ${t==='number'?'step="any" inputmode="decimal"':''} ${fl==='who'?'list="pers"':''} data-t="f" data-id="${g.id}" data-f="${fl}" value="${esc(g[fl]||'')}">`;
 const pw={};c.fuera.forEach(f=>pw[f.who||'Sin nombre']=(pw[f.who||'Sin nombre']||0)+1);
 const names=[...new Set(c.fuera.map(f=>f.who).filter(Boolean))];
 return `<div class="stats"><div class="st hl"><span>Mis jornales</span><b data-calc="fd"></b></div><div class="st"><span>Cobrado</span><b data-calc="fp"></b></div></div>
 <datalist id="pers">${names.map(n=>`<option value="${esc(n)}">`).join('')}</datalist>
 <div class="card"><h2>Apuntar mi jornal</h2><p class="mu" style="margin:0 0 8px">Días que has trabajado para otra persona. Cada registro cuenta como un jornal.</p><div class="g">
 <label>Fecha<input type="date" id="f-d" value="${lastDate||today()}"></label>
 <label>Con quién<input id="f-w" list="pers" data-enter="addf"></label>
 <label>Importe (€, opcional)<input type="number" step="any" inputmode="decimal" id="f-a" data-enter="addf"></label>
 <label>Nota<input id="f-n" data-enter="addf"></label></div>
 <button class="btn" style="width:100%" data-a="addf">Añadir jornal</button></div>
 <div class="card"><h2>Jornales por persona</h2>${bars(pw,v=>v)}</div>
 <div class="card"><h2>Registro</h2>
 ${rows.length?`<div class="tw"><table style="min-width:560px"><thead><tr><th>Fecha</th><th>Con quién</th><th>€</th><th>Nota</th><th></th></tr></thead><tbody>
 ${rows.map(g=>`<tr><td style="min-width:128px">${inp(g,'date','date')}</td><td style="min-width:110px">${inp(g,'who','text')}</td><td style="min-width:76px">${inp(g,'amount','number')}</td><td style="min-width:110px">${inp(g,'note','text')}</td><td><button class="x" data-a="delf" data-id="${g.id}">✕</button></td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">Todavía no has apuntado jornales tuyos.</div>'}</div>`}

function render(){if(!authReady){$('#app').innerHTML='<p class="mu" style="padding:20px">Cargando…</p>';return}if(!USER){$('#app').innerHTML=vLogin();return}$('#app').innerHTML=head()+({aju:vAju,res:vRes,kil:vKil,jor:vJor,abo:vCampo,gas:vGas,par:vPar,fue:vFue,pac:vPac,cmp:vCmp}[tab])();paint();setSync(syncMsg);document.querySelectorAll('#app .x:not([aria-label])').forEach(b=>b.setAttribute('aria-label','Borrar'))}
const val=id=>{const e=document.getElementById(id);return e?e.value:''};
const focusId=id=>setTimeout(()=>{const e=document.getElementById(id);e&&e.focus()},0);

document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;
 const a=b.dataset.a,id=b.dataset.id,c=cur(),was=armed;armed=null;
 if(a==='bar'){const f=barFn;barFn=null;hideBar();if(f)f();return}
 if(a==='pk'){pinPress(b.dataset.v);return}
 if(a==='pkdel'){pinBuf=pinBuf.slice(0,-1);lockDraw(pinWait());return}
 if(a==='pkfg'){if(was!=='pk'){armed='pk';lockDraw('');return}try{localStorage.removeItem(KEY);localStorage.removeItem(PIN_K)}catch(e){}auth.signOut().then(()=>location.reload(),()=>location.reload());return}
 if(a==='pinon'){(async()=>{const p1=val('pin1'),p2=val('pin2'),m=$('#pin-msg');
  if(!/^\d{4,6}$/.test(p1)){m.textContent='El PIN debe tener de 4 a 6 cifras.';return}
  if(p1!==p2){m.textContent='Los dos PIN no coinciden.';return}
  pinPut(await pinMake(p1,1));showBar('🔒 Bloqueo con PIN activado','Vale',()=>{},4000);render()})();return}
 if(a==='pinchg'){(async()=>{const o=pinGet(),m=$('#pin-msg'),p1=val('pin1'),p2=val('pin2');if(!o)return;
  if(!(await pinCheck(val('pin0')))){m.textContent='El PIN actual no es correcto.';return}
  if(!/^\d{4,6}$/.test(p1)||p1!==p2){m.textContent='El PIN nuevo debe tener de 4 a 6 cifras y coincidir en los dos campos.';return}
  pinPut(await pinMake(p1,o.m));showBar('PIN cambiado','Vale',()=>{},4000);render()})();return}
 if(a==='pinoff'){(async()=>{const m=$('#pin-msg');if(!(await pinCheck(val('pin0')))){m.textContent='Escribe tu PIN actual para quitarlo.';return}
  pinPut(null);showBar('Bloqueo con PIN desactivado','Vale',()=>{},4000);render()})();return}
 const pre=/^(del[kgbyfdwpt]|delpg)$/.test(a)?JSON.stringify(c):null;
 if(pre)setTimeout(()=>{if(JSON.stringify(cur())!==pre){const cid=c.id;showBar('Eliminado','Deshacer',()=>undoTo(cid,pre),6000)}},0);
 if(a==='install'){if(deferredPrompt){const p=deferredPrompt;deferredPrompt=null;p.prompt();p.userChoice.finally(()=>render())}return}
 if(a==='hideios'){try{localStorage.setItem('ios_tip','1')}catch(e){}render();return}
 if(a==='cmpm'){cmpM=b.dataset.v;render();return}
 if(a==='campov'){campoV=b.dataset.v;render();return}
 if(a==='showall'){showAllRows[b.dataset.v]=true;render();return}
 if(a==='hardreload'){(async()=>{try{const rs=await navigator.serviceWorker.getRegistrations();await Promise.all(rs.map(r=>r.unregister()));const ks=await caches.keys();await Promise.all(ks.map(k=>caches.delete(k)))}catch(e){}location.reload()})();return}
 if(a==='simset'){const q=calc(c),v=b.dataset.v;simP=v==='min'?Math.ceil(q.pmin*20)/20:v==='med'?(q.pmed>0?q.pmed:null):v==='ve'?PRECIOS.r[0][1]:PRECIOS.r[2][1];
  const sl=document.getElementById('sim-r');if(sl&&simP>0)sl.value=Math.min(5,Math.max(1,Math.round(simP*20)/20));paint();return}
 if(a==='addtk'){pedirTicket(c.id,id);return}
 if(a==='deltk'){const k=c.kilos.find(x=>x.id===id);if(!k||!confirm('¿Quitar este ticket?'))return;const t=k.tk;k.tk='';save();render();fetch('api/tickets/'+t,{method:'DELETE'}).catch(()=>{});return}
 if(a==='xls'){excelCuaderno(c);return}
 if(a==='pdf'){pdfCuaderno(c);return}
 if(a==='addt'){ens(c);const pr=val('t-pr').trim();if(!pr){focusId('t-pr');return}
  lastDate=val('t-d')||today();lastParcel=val('t-p');
  let sup=num(val('t-sup'));if(!(sup>0))sup=lastParcel?((c.pdata[lastParcel]||{}).ha||0):sum(c.parcels,p=>(c.pdata[p]||{}).ha||0);
  const dosis=val('t-do').trim();let cant=num(val('t-ct')),cantu=val('t-cu')||'L';
  if(!(cant>0)){const dc=dosisCant(dosis,sup);if(dc){cant=dc.cant;cantu=dc.u}}
  c.tratas.push({id:uid(),date:lastDate,anot:today(),parcel:lastParcel,prod:pr,reg:val('t-reg').trim(),plaga:val('t-pl'),dosis,cant:cant>0?cant:0,cantu,ps:num(val('t-ps')),sup,equipo:val('t-eq').trim(),apl:val('t-ap').trim(),carne:val('t-cn').trim(),asesor:val('t-as').trim(),amount:num(val('t-am')),note:val('t-n').trim()});
  save();render();focusId('t-pr');return}
 if(a==='delt'){ens(c);c.tratas=c.tratas.filter(x=>x.id!==id);save();render();return}
 if(a==='expt'){dlFile('registro_fitosanitarios_'+(c.name||'campana').replace(/[^\wáéíóúñ]+/gi,'_')+'.csv',trCSV(c),'text/csv');return}
 if(a==='expa'){dlFile('registro_fitosanitarios_todas_las_campanas.csv',trCSVall(),'text/csv');return}
 if(a==='login'){const m=$('#lg-m'),em=val('lg-e').trim();
  if(Date.now()<lgUntil){m.textContent='Demasiados intentos. Espera '+Math.ceil((lgUntil-Date.now())/1000)+' s.';return}
  if(!em||!val('lg-p')){m.textContent='Escribe tu correo y tu contraseña.';return}
  m.textContent='Entrando…';
  auth.signInWithEmailAndPassword(em,val('lg-p')).then(()=>{lgFail=0}).catch(err=>{
   if(err.code==='auth/network-request-failed'){m.textContent='Sin conexión a internet.';return}
   lgFail++;if(lgFail>=5)lgUntil=Date.now()+Math.min(30*Math.pow(2,lgFail-5),600)*1000;
   m.textContent=err.code==='auth/too-many-requests'?'Demasiados intentos. Prueba de nuevo en unos minutos.':'Correo o contraseña incorrectos.'});return}
 if(a==='lgreset'){const m=$('#lg-m'),em=val('lg-e').trim();
  if(!/^\S+@\S+\.\S+$/.test(em)){m.textContent='Escribe tu correo arriba y vuelve a pulsar.';return}
  auth.sendPasswordResetEmail(em).then(()=>{m.textContent='Si ese correo tiene cuenta, te hemos enviado un enlace para crear una contraseña nueva.'},err=>{m.textContent=err.code==='auth/network-request-failed'?'Sin conexión a internet.':'Si ese correo tiene cuenta, te hemos enviado un enlace para crear una contraseña nueva.'});return}

 if(a==='logout'){try{localStorage.removeItem(KEY);localStorage.removeItem(PIN_K)}catch(e){}auth.signOut().then(()=>location.reload());return}
 if(a==='tab'){go(b.dataset.v);return}
 if(a==='back'){backTab();return}
 if(a==='newc'){adding=true;render();focusId('ncn');return}
 if(a==='cancelc'){adding=false;render();return}
 if(a==='savec'){const n=val('ncn').trim()||'Campaña nueva',k=newCamp(n,$('#ncc').checked?c:null);S.camps.push(k);S.cur=k.id;adding=false;tab='kil';save();render();return}
 if(a==='addk'){const kg=num(val('k-kg'));if(!(kg>0)){focusId('k-kg');return}
  lastDate=val('k-d')||today();lastParcel=val('k-p');
  c.kilos.push({id:uid(),date:lastDate,parcel:lastParcel,kg,sample:val('k-s').trim(),rend:num(val('k-r')),tipo:(lastTipo=val('k-t'))});const pw=psWarn(c,lastParcel,lastDate);save();render();focusId('k-kg');if(pw)showBar('⚠️ Plazo de seguridad hasta el '+fmtD(pw.l),'Vale',()=>{},9000);return}
 if(a==='delk'){c.kilos=c.kilos.filter(x=>x.id!==id);save();render();return}
 if(a==='firmar'){const w=c.workers.find(x=>x.id===id);if(w)firmar(c,w,mesSel());return}
 if(a==='firmart'){const w=c.workers.find(x=>x.id===id);if(w)firmar(c,w,'todo');return}
 if(a==='pdfall'||a==='pdfnone'){const w=c.workers.find(x=>x.id===id);if(w){w.nopdf=a==='pdfall'?[]:[...w.days];save();render()}return}
 if(a==='pdfte'){preguntarPdf(c,'todo');return}
 if(a==='pdffi'){preguntarPdf(c,val('fi-mes')||today().slice(0,7));return}
 if(a==='addd'){const w=c.workers.find(x=>x.id===id),d=val('d-'+id)||today(),pp=val('dp-'+id),e=val('he-'+id),sal=val('hs-'+id),des=val('hp-'+id);lastDate=d;lastParcel=pp;if(!w.days.includes(d))w.days.push(d);w.dp=w.dp||{};if(pp)w.dp[d]=pp;
  if(e||sal||des){w.fich=w.fich||[];let f=w.fich.find(x=>x.date===d);if(!f){f={id:uid(),date:d,e:'',s:'',p:0};w.fich.push(f)}if(e)f.e=e;if(sal)f.s=sal;if(des)f.p=Math.max(0,num(des))}
  save();render();showBar('Día '+fLarga(d)+' guardado','Vale',()=>{},4000);return}
 if(a==='addpg'){const w=c.workers.find(x=>x.id===id),am=num(val('pa-'+id));if(!w)return;if(!(am>0)){focusId('pa-'+id);return}
  w.pagos=w.pagos||[];w.pagos.push({id:uid(),date:val('pf-'+id)||today(),amount:am});save();render();return}
 if(a==='paytot'){const w=c.workers.find(x=>x.id===id);if(!w)return;const pen=costeW(c,w)-sum(w.pagos||[],x=>x.amount);
  if(!(pen>0.005)){showBar('No hay nada pendiente','Vale',()=>{},4000);return}
  w.pagos=w.pagos||[];w.pagos.push({id:uid(),date:today(),amount:Math.round(pen*100)/100});save();render();return}
 if(a==='delpg'){const w=c.workers.find(x=>x.id===id);if(!w)return;w.pagos=(w.pagos||[]).filter(x=>x.id!==b.dataset.p);save();render();return}
 if(a==='deld'){const w=c.workers.find(x=>x.id===id);w.days=w.days.filter(x=>x!==b.dataset.d);w.fich=(w.fich||[]).filter(f=>f.date!==b.dataset.d);if(w.dp)delete w.dp[b.dataset.d];save();render();return}
 if(a==='addw'){const n=val('nw').trim();if(!n){focusId('nw');return}const nid=uid();openD['wk'+nid]=true;c.workers.push({id:nid,name:n,days:[],dp:{},pagos:[]});save();render();return}
 if(a==='delw'){if(was!=='w'+id){armed='w'+id;render();return}c.workers=c.workers.filter(x=>x.id!==id);save();render();return}
 if(a==='addg'){const am=num(val('g-a'));if(!(am>0)){focusId('g-a');return}
  lastDate=val('g-d')||today();c.gastos.push({id:uid(),date:lastDate,cat:val('g-c').trim()||'Otros',parcel:val('g-p'),note:val('g-n').trim(),amount:am});save();render();focusId('g-a');return}
 if(a==='delg'){c.gastos=c.gastos.filter(x=>x.id!==id);save();render();return}
 if(a==='addb'){const s=num(val('b-s')),pr=num(val('b-pr'));const am=s>0&&pr>0?s*pr:num(val('b-a'));if(!(am>0)){focusId('b-a');return}
  lastDate=val('b-d')||today();lastParcel=val('b-p');c.abonos.push({id:uid(),date:lastDate,parcel:lastParcel,prod:val('b-n').trim(),tipof:val('b-tf'),npk:val('b-npk').trim(),proc:val('b-or').trim(),anot:today(),sacos:s,precio:pr,amount:am});save();render();focusId('b-s');return}
 if(a==='delb'){c.abonos=c.abonos.filter(x=>x.id!==id);save();render();return}
 if(a==='addf'){const w=val('f-w').trim();if(!w){focusId('f-w');return}lastDate=val('f-d')||today();c.fuera.push({id:uid(),date:lastDate,who:w,amount:num(val('f-a')),note:val('f-n').trim()});save();render();focusId('f-w');return}
 if(a==='delf'){c.fuera=c.fuera.filter(x=>x.id!==id);save();render();return}
 if(a==='addy'){const am=num(val('y-a'));if(!(am>0)){focusId('y-a');return}lastDate=val('y-d')||today();c.pac.push({id:uid(),date:lastDate,concept:val('y-c').trim(),amount:am});save();render();focusId('y-c');return}
 if(a==='dely'){c.pac=c.pac.filter(x=>x.id!==id);save();render();return}
 if(a==='editol'){const p=val('b-p'),w=document.getElementById('b-olw');w.innerHTML='<div class="row" style="margin-top:4px"><input type="number" inputmode="numeric" id="b-oi" data-enter="saveol" value="'+(c.olivos[p]||'')+'" placeholder="Olivos" style="margin:0;padding:7px 8px"><button type="button" class="btn" data-a="saveol" style="padding:9px 12px">Guardar</button><button type="button" class="x" data-a="cancelol">✕</button></div>';focusId('b-oi');return}
 if(a==='saveol'){c.olivos[val('b-p')]=num(val('b-oi'));save();document.getElementById('b-olw').innerHTML=olHtml();paint();return}
 if(a==='cancelol'){document.getElementById('b-olw').innerHTML=olHtml();updOl();return}
 if(a==='usep'){c[b.dataset.f]=num(b.dataset.v);save();render();return}
 if(a==='usep3'){c.autoP=true;save();render();return}
 if(a==='addp'){const n=val('np').trim();if(n&&!c.parcels.includes(n)){c.parcels.push(n);c.olivos[n]=num(val('np-o'));openD['pz'+n]=true;save();const r={pr:num(val('np-pr')),mu:num(val('np-mu')),po:num(val('np-pol')),pa:num(val('np-par'))};if(r.po>0&&r.pa>0){if(r.pr>0&&r.mu>0)desdeSigpac(c.id,n,r);else showBar('Pedazo añadido. Falta provincia o municipio: complétalo en su Ref. SIGPAC','Vale',()=>{},9000)}}render();return}
 if(a==='sgp'){const n=b.dataset.p,r=leerRef(refDe(c,n));if(!r||!(r.pr>0&&r.mu>0&&r.po>0&&r.pa>0)){showBar('Escribe la Ref. SIGPAC completa: 23/2 · Pol. 28 · Parc. 27','Vale',()=>{},9000);return}desdeSigpac(c.id,n,r);return}
 if(a==='delp'){if(!confirm('¿Borrar el pedazo '+c.parcels[+b.dataset.i]+' de esta campaña?'))return;delete c.olivos[c.parcels.splice(+b.dataset.i,1)[0]];save();render();return}
 if(a==='delc'){if(was!=='c'){armed='c';render();return}S.dels=(S.dels||[]).concat(c.id);S.camps=S.camps.filter(x=>x.id!==c.id);S.cur=S.camps[0].id;save(true);render();return}
 if(a==='exp'){const blob=new Blob([JSON.stringify(S,null,2)],{type:'application/json'}),u=URL.createObjectURL(blob),dl=document.createElement('a');dl.href=u;dl.download='copia_aceituna_'+today()+'.json';document.body.appendChild(dl);dl.click();dl.remove();setTimeout(()=>URL.revokeObjectURL(u),1000);$('#msg').textContent='Copia descargada en tu dispositivo.';return}
 if(a==='imp'){const fi=document.getElementById('bk-f');if(fi){fi.value='';fi.click()}return}
});
document.addEventListener('change',e=>{const t=e.target,c=cur();
 if(t.id==='camp'){S.cur=t.value;simP=null;showAllRows={};save(true);render();return}
 if(t.id==='pin-m'){const o=pinGet();if(o){o.m=+t.value||0;pinPut(o)}return}
 if(t.id==='bk-f'){const f=t.files&&t.files[0];if(!f)return;if(f.size>5e6){$('#msg').textContent='Ese archivo es demasiado grande para ser una copia.';return}const r=new FileReader();r.onload=()=>{try{const o=JSON.parse(r.result);
 // Archivo de campañas sueltas: se añaden sin tocar las que ya hay.
 if(o&&Array.isArray(o.nuevas)){const hay=new Set(S.camps.map(x=>x.name.trim().toLowerCase())),nv=o.nuevas.filter(x=>x&&x.name&&!hay.has(String(x.name).trim().toLowerCase()));
  if(!nv.length){$('#msg').textContent='Esas campañas ya están en la app.';return}
  const ok=S.known,od=S.dels,cu=S.cur,ids=new Set(nv.map(x=>x.id)),an=x=>+((/(\d{2})\/\d{2}/.exec(x.name)||[0,99])[1]);S.camps=S.camps.concat(nv);cleanS();S.known=ok;S.dels=od;if(Array.isArray(S.dels))S.dels=S.dels.filter(i=>!ids.has(i));
  S.camps.forEach(x=>{if(ids.has(x.id)){norm(x);x.upd=Date.now()}});S.camps.sort((x,y)=>an(x)-an(y));S.cur=cu;save();render();$('#msg').textContent='Añadidas '+nv.length+' campañas.';return}
 if(!o||!Array.isArray(o.camps)||!o.camps.length)throw 0;const ok=S.known,od=S.dels;S=o;cleanS();S.known=ok;S.dels=od;S.camps.forEach(x=>{norm(x);x.upd=Date.now()});if(!S.camps.some(x=>x.id===S.cur))S.cur=S.camps[0].id;save();render();$('#msg').textContent='Copia cargada correctamente.'}catch(err){$('#msg').textContent='No he podido leer ese archivo. Revisa que sea una copia válida.'}};r.readAsText(f);return}
 if(t.id==='fi-mes'){fiMes=t.value;render();return}
 if(t.dataset.fi){const w=c.workers.find(x=>x.id===t.dataset.id);if(!w)return;w.fich=w.fich||[];const d=t.dataset.d,k=t.dataset.fi;let f=w.fich.find(x=>x.id===t.dataset.r)||(!t.dataset.r&&w.fich.find(x=>x.date===d));if(!f){f={id:uid(),date:d,e:'',s:'',p:0};w.fich.push(f)}f[k]=k==='p'?Math.max(0,num(t.value)):t.value;save();paint();return}
 if(t.dataset.pdf){const w=c.workers.find(x=>x.id===t.dataset.pdf);if(w){const v=fuera_(w);t.checked?v.delete(t.dataset.d):v.add(t.dataset.d);w.nopdf=[...v];save()}return}
 if(t.dataset.cj){const w=c.workers.find(x=>x.id===t.dataset.cj);if(w){w.cj=t.checked;save();render()}return}
 if(t.dataset.ss){const w=c.workers.find(x=>x.id===t.dataset.ss);if(w){w.ss=t.checked;save();render()}return}
 if(t.id==='autoP'){c.autoP=t.checked;if(!c.autoP)PRECIOS.r.forEach(p=>{if(!(c[p[3]]>0))c[p[3]]=p[1]});save();render();return}
 if(t.dataset.t==='ol'){c.olivos[t.dataset.p]=num(t.value);save();paint();return}
 if(t.id==='b-p'){const w=document.getElementById('b-olw');if(w)w.innerHTML=olHtml();updOl();return}
 if(t.dataset.t==='pd'){ens(c);const pp=t.dataset.p,ff=t.dataset.f;(c.pdata[pp]=c.pdata[pp]||{})[ff]=NUMF.includes(ff)?num(t.value):t.value;save();paint();return}
 const f=t.dataset.f,k=t.dataset.t;if(!f)return;
 const o=k==='c'?c:({k:c.kilos,g:c.gastos,w:c.workers,b:c.abonos,f:c.fuera,y:c.pac,t:c.tratas}[k]||[]).find(x=>x.id===t.dataset.id);if(!o)return;
 o[f]=NUMF.includes(f)?num(t.value):t.value;
 if(k==='b'&&(f==='sacos'||f==='precio')&&o.sacos>0&&o.precio>0){o.amount=o.sacos*o.precio;const ai=document.querySelector('input[data-t="b"][data-id="'+o.id+'"][data-f="amount"]');if(ai)ai.value=o.amount}
 if(k==='c'&&f==='name'){o.name=t.value.trim()||o.name;const op=document.querySelector('#camp option[value="'+c.id+'"]');if(op)op.textContent=o.name}
 save();paint()});
document.addEventListener('input',e=>{if(e.target.id==='sim-r'){simP=num(e.target.value);paint()}});
document.addEventListener('visibilitychange',()=>{const o=pinGet();if(!o)return;if(document.hidden)hiddenAt=Date.now();else if(!locked&&hiddenAt&&Date.now()-hiddenAt>=(o.m||0)*60000)lockApp()});
document.addEventListener('keydown',e=>{if(!locked)return;if(/^\d$/.test(e.key)){e.preventDefault();pinPress(e.key)}else if(e.key==='Backspace'){e.preventDefault();pinBuf=pinBuf.slice(0,-1);lockDraw(pinWait())}},true);
document.addEventListener('keydown',e=>{const a=e.target.dataset&&e.target.dataset.enter;
 if(e.key==='Enter'&&a){const b=document.querySelector('[data-a="'+a+'"]');if(b)b.click()}});

document.addEventListener('toggle',e=>{if(e.target.id==='setd')setOpen=e.target.open;const k=e.target.dataset&&e.target.dataset.od;if(k){openD[k]=e.target.open;try{localStorage.setItem('det_v1',JSON.stringify(openD))}catch(x){}}},true);
/* ---- Barra de aviso (deshacer / actualizar) ---- */
let barFn=null,barT=null,deferredPrompt=null,swReg=null;
function hideBar(){const b=document.getElementById('bar');if(b)b.style.display='none';clearTimeout(barT)}
function showBar(msg,label,fn,ms){let b=document.getElementById('bar');
 if(!b){b=document.createElement('div');b.id='bar';b.setAttribute('role','status');
  b.style.cssText='position:fixed;left:50%;transform:translateX(-50%);bottom:calc(20px + env(safe-area-inset-bottom,0px));background:#26301a;color:#fff;padding:6px 6px 6px 16px;border-radius:99px;font-size:14px;z-index:9;align-items:center;gap:10px;white-space:nowrap;max-width:94vw;box-shadow:0 6px 18px rgba(0,0,0,.3)';
  b.innerHTML='<span></span><button type="button" data-a="bar" style="background:#e0b030;color:#1e3b24;border:0;border-radius:99px;padding:8px 14px;font-weight:700;font-size:14px;font-family:inherit;cursor:pointer"></button>';
  document.body.appendChild(b)}
 b.firstChild.textContent=msg;b.lastChild.textContent=label;barFn=fn;b.style.display='flex';clearTimeout(barT);if(ms)barT=setTimeout(hideBar,ms)}
function undoTo(id,json){const i=S.camps.findIndex(x=>x.id===id);if(i<0)return;S.camps[i]=JSON.parse(json);S.cur=id;save();render()}

/* ---- Instalar ---- */
const isIOS=/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const isStandalone=()=>(window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches)||navigator.standalone===true;
function installCard(){if(isStandalone())return '';
 if(deferredPrompt)return '<div class="card"><h2>📲 Instalar en el móvil</h2><p class="mu" style="margin:0 0 10px">Se abre desde su icono, a pantalla completa, y también funciona sin cobertura.</p><button class="btn" style="width:100%" data-a="install">Instalar app</button></div>';
 let off=false;try{off=!!localStorage.getItem('ios_tip')}catch(e){}
 if(isIOS&&!off)return '<div class="card"><h2>📲 Instalar en el iPhone</h2><p class="mu" style="margin:0 0 10px">En Safari pulsa <b>Compartir</b> y después <b>Añadir a pantalla de inicio</b>.</p><button class="btn o" data-a="hideios">Entendido</button></div>';
 return ''}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredPrompt=e;if(USER&&tab==='res'&&!editing())render()});
window.addEventListener('appinstalled',()=>{deferredPrompt=null;if(USER&&tab==='res'&&!editing())render()});

/* ---- Volver a sincronizar al recuperar conexión o al abrir la app ---- */
document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(swReg)swReg.update().catch(()=>{});resync()}});
window.addEventListener('online',resync);

/* ---- Service worker ---- */
if('serviceWorker' in navigator&&location.protocol!=='file:'){
 const had=!!navigator.serviceWorker.controller;let reloading=false;
 navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!had||reloading)return;reloading=true;location.reload()});
 window.addEventListener('load',()=>{navigator.serviceWorker.register('sw.js').then(reg=>{swReg=reg;
  const ask=w=>showBar('Hay una versión nueva','Actualizar',()=>w.postMessage('skip'),0);
  if(reg.waiting&&navigator.serviceWorker.controller)ask(reg.waiting);
  reg.addEventListener('updatefound',()=>{const w=reg.installing;if(w)w.addEventListener('statechange',()=>{if(w.state==='installed'&&navigator.serviceWorker.controller)ask(w)})})
 }).catch(()=>{})})}

/* ---- Precio del aceite: se lee de precios.json (lo actualiza precios.mjs cada día) ---- */
function applyPrecios(j){const key=PRECIOS.base,s=j&&j[key];
 const okp=v=>typeof v==='number'&&v>=0.5&&v<=10;
 if(!s||!okp(s.pVE)||!okp(s.pL)||(s.pV!=null&&s.pV!==0&&!okp(s.pV)))return false;
 if(j.fecha&&!/^\d{4}-\d{2}-\d{2}$/.test(String(j.fecha)))return false;
 if(j.fecha&&PRECIOS.iso&&j.fecha<PRECIOS.iso)return false;
 ['pVE','pV','pL'].forEach((k,i)=>{if(s[k]>0)PRECIOS.r[i][1]=s[k];if(s.origen&&s.origen[k])PRECIOS.r[i][2]=ss(s.origen[k],30)});
 const o=j[key==='semana'?'mes':'semana'];
 PRECIOS.fecha=ss(s.txt,30)||PRECIOS.fecha;PRECIOS.iso=j.fecha||PRECIOS.iso;PRECIOS.fuente=ss(j.fuente,40)||PRECIOS.fuente;
 PRECIOS.otro=o&&okp(o.pVE)?{txt:ss(o.txt,30),pVE:o.pVE,pV:okp(o.pV)?o.pV:0,pL:okp(o.pL)?o.pL:0}:null;return true}
function priceNote(){let h='';const o=PRECIOS.otro,f=v=>v>0?fm(v):'—';
 if(o)h+='<p class="mu" style="margin:6px 0 0">'+(PRECIOS.base==='mes'?'Última semana':'Último mes')+' ('+esc(o.txt||'')+'): extra '+f(o.pVE)+' · virgen '+f(o.pV)+' · lampante '+f(o.pL)+' €/kg</p>';
 if(PRECIOS.iso){const d=Math.round((Date.now()-Date.parse(PRECIOS.iso+'T12:00:00'))/864e5);if(d>10)h+='<p class="mu" style="margin:6px 0 0;color:var(--dg)">⚠️ Precio sin actualizar desde hace '+d+' días</p>'}
 return h}
function refreshPrices(){let ch=false;const a=[PRECIOS.r[0][1],PRECIOS.r[1][1],PRECIOS.r[2][1]];
 S.camps.forEach(c=>{if(autoOn(c)&&(c.pVE!==a[0]||c.pV!==a[1]||c.pL!==a[2])){c.pVE=a[0];c.pV=a[1];c.pL=a[2];ch=true}});
 if(ch)save(true);if(USER&&!editing())render()}
async function loadPrecios(){try{const r=await fetch('precios.json',{cache:'no-cache'});if(!r.ok)return;const j=await r.json();
 if(applyPrecios(j)){try{localStorage.setItem('precios_v1',JSON.stringify(j))}catch(e){}refreshPrices()}}catch(e){}}
function tabFromHash(){const t=location.hash.slice(1);if(t==='tra'){campoV=t;return 'abo'}return ['res','kil','jor','abo','gas','par','fue','pac','aju','cmp'].includes(t)?t:'res'}
tab=tabFromHash();
let hist=[],exitArmed=false;
function toast(m){let t=document.getElementById('toast');if(!t){t=document.createElement('div');t.id='toast';t.style.cssText='position:fixed;left:50%;transform:translateX(-50%);bottom:30px;background:#26301a;color:#fff;padding:9px 14px;border-radius:99px;font-size:14px;z-index:9;opacity:0;transition:opacity .2s;pointer-events:none';document.body.appendChild(t)}t.textContent=m;t.style.opacity=1;clearTimeout(t._h);t._h=setTimeout(()=>{t.style.opacity=0},2000)}
function go(t){if(t===tab)return;hist.push(tab);tab=t;adding=false;try{history.pushState({tab:t,n:hist.length},'','#'+t)}catch(e){}render();window.scrollTo(0,0)}
function backTab(){if(history.state&&history.state.tab===tab&&hist.length){history.back();return}if(hist.length)tab=hist.pop();else tab='res';adding=false;render();window.scrollTo(0,0)}
window.addEventListener('popstate',e=>{const s=e.state;
 if(s&&s.tab){if(s.n<hist.length)hist.length=s.n;tab=s.tab;adding=false;render();window.scrollTo(0,0);return}
 if(exitArmed){history.back();return}
 exitArmed=true;setTimeout(()=>{exitArmed=false},2000);toast('Pulsa otra vez atrás para salir');
 hist=[];tab='res';try{history.pushState({tab:'res',n:0},'','#res')}catch(err){}render()});
try{history.replaceState({base:true},'');history.pushState({tab:tab,n:0},'','#'+tab)}catch(e){}
try{applyPrecios(JSON.parse(localStorage.getItem('precios_v1')))}catch(e){}
try{GEO=cleanGeo(JSON.parse(localStorage.getItem('geo_v1')))}catch(e){}
if(pinGet())lockApp();
load();render();auth.onAuthStateChanged(u=>{authReady=true;USER=u;synced=false;render();if(u)initSync()});
loadPrecios();
loadGeo();

// Cierra el menú al tocar fuera de él.
document.addEventListener('click',e=>{document.querySelectorAll('.menu[open]').forEach(m=>{if(!m.contains(e.target))m.open=false})},true);
