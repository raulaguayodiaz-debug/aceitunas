/* Sustituye a Firebase: misma forma de uso para app.js, pero contra la API de Cloudflare. */
(()=>{const K='cf_user';let user=null,cb=()=>{};
try{user=JSON.parse(localStorage.getItem(K))}catch(e){}
const setUser=u=>{user=u;try{u?localStorage.setItem(K,JSON.stringify(u)):localStorage.removeItem(K)}catch(e){}cb(u)};
const fail=code=>Object.assign(new Error(code),{code});
async function api(path,method='GET',body){let r;
 try{r=await fetch('api/'+path,{method,body,cache:'no-store',headers:body?{'content-type':'application/json'}:{}})}catch(e){throw fail('unavailable')}
 if(r.status===401&&path!=='login'){setUser(null);throw fail('unauthenticated')}
 if(!r.ok)throw fail(r.status===429?'auth/too-many-requests':r.status===401?'auth/invalid-credential':'error-'+r.status);
 return r.json()}
const auth={onAuthStateChanged(f){cb=f;setTimeout(()=>f(user))},
 async signInWithEmailAndPassword(email,password){try{setUser(await api('login','POST',JSON.stringify({email,password})))}catch(e){if(e.code==='unavailable')e.code='auth/network-request-failed';throw e}},
 async signOut(){try{await api('logout','POST')}catch(e){}setUser(null)}};
const campanas={async get(){const l=await api('campanas');return{metadata:{fromCache:false},docs:l.map(d=>({data:()=>d}))}},
 doc:id=>({set:d=>api('campanas/'+id,'PUT',JSON.stringify(d)),delete:()=>api('campanas/'+id,'DELETE')})};
window.FIREBASE_CONFIG={apiKey:'cloudflare'};
window.firebase={initializeApp(){},auth:()=>auth,firestore:()=>({collection:()=>({doc:()=>({collection:()=>campanas})})})};
})();
