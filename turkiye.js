/* Kıyı Atlası · Türkiye geneli
   İl seçimi, il bazlı OpenStreetMap verisi (kıyı çizgisi, göl, baraj, gölet, lagün, kanal, ırmak, mendirek/iskele),
   bölgeye göre türler. Ana betikten önce yüklenir; ana betiğin işlevlerini yalnızca çalışma anında kullanır. */
const TR=(()=>{
"use strict";
const V=window.TR_VERI||{iller:[],kara:[],goller:[],nehir:[]};
const SURUM=3;
function coz(s){ const o=[]; let i=0,la=0,lo=0; while(i<s.length){ for(let k=0;k<2;k++){ let sh=0,r=0,b; do{ b=s.charCodeAt(i++)-63; r|=(b&31)<<sh; sh+=5; }while(b>=32); const d=(r&1)?~(r>>1):(r>>1); if(k===0) la+=d; else lo+=d; } o.push([la/1e5,lo/1e5]); } return o; }

const DENIZ_AD={K:"Karadeniz",M:"Marmara",E:"Ege",A:"Akdeniz"};
const HAVZA_AD={marmara:"Marmara ve Trakya",karadeniz:"Karadeniz",ege:"Ege",akdeniz:"Akdeniz ve Göller Yöresi",ic:"İç Anadolu",dogu:"Doğu Anadolu",guneydogu:"Fırat–Dicle",van:"Van Gölü havzası"};
const KURATOR=[52,55,57]; // Ordu, Samsun, Sinop: elle hazırlanmış ayrıntılı veri
const IL=V.iller.map(o=>({p:o.p,ad:o.ad,d:o.d,h:o.h,b:o.b,halka:o.r.map(coz)}));
const ILP={}; IL.forEach(i=>{ ILP[i.p]=i; });
const IL_ADA={}; IL.forEach(i=>{ IL_ADA[i.ad]=i; });

// --- geometri ---
const RAD=Math.PI/180, KY=111.32;
const kx=la=>KY*Math.cos(la*RAD);
function pip(p,r){ let ic=false; const y=p[0],x=p[1]; for(let i=0,j=r.length-1;i<r.length;j=i++){ const yi=r[i][0],xi=r[i][1],yj=r[j][0],xj=r[j][1]; if(((yi>y)!==(yj>y))&&(x<(xj-xi)*(y-yi)/(yj-yi)+xi)) ic=!ic; } return ic; }
function kutuHesap(c){ const a=[90,180,-90,-180]; c.forEach(p=>{ if(p[0]<a[0])a[0]=p[0]; if(p[1]<a[1])a[1]=p[1]; if(p[0]>a[2])a[2]=p[0]; if(p[1]>a[3])a[3]=p[1]; }); return a; }
const kutuda=(p,b,pay)=>p[0]>=b[0]-pay&&p[0]<=b[2]+pay&&p[1]>=b[1]-pay&&p[1]<=b[3]+pay;
function km(a,b){ const k=kx((a[0]+b[0])/2); return Math.hypot((b[1]-a[1])*k,(b[0]-a[0])*KY); }
function cizgiUz(p,c){ const k=kx(p[0]); let en=1e9; for(let i=1;i<c.length;i++){ const ax=(c[i-1][1]-p[1])*k,ay=(c[i-1][0]-p[0])*KY,bx=(c[i][1]-p[1])*k,by=(c[i][0]-p[0])*KY, dx=bx-ax,dy=by-ay,L2=dx*dx+dy*dy||1e-12; let t=-(ax*dx+ay*dy)/L2; t=t<0?0:t>1?1:t; const d=Math.hypot(ax+t*dx,ay+t*dy); if(d<en) en=d; } return en; }
function dp(pts,tol){ // Douglas–Peucker (derece cinsinden tolerans)
  if(pts.length<3) return pts; const keep=new Uint8Array(pts.length); keep[0]=keep[pts.length-1]=1; const st=[[0,pts.length-1]]; const c=Math.cos(pts[0][0]*RAD);
  while(st.length){ const [i,j]=st.pop(); const ax=pts[i][1]*c,ay=pts[i][0],bx=pts[j][1]*c,by=pts[j][0],dx=bx-ax,dy=by-ay,L2=dx*dx+dy*dy; let mx=-1,k=-1;
    for(let m=i+1;m<j;m++){ const px=pts[m][1]*c-ax,py=pts[m][0]-ay; let d; if(!L2) d=Math.hypot(px,py); else { let t=(px*dx+py*dy)/L2; t=t<0?0:t>1?1:t; d=Math.hypot(px-t*dx,py-t*dy); } if(d>mx){mx=d;k=m;} }
    if(mx>tol){ keep[k]=1; st.push([i,k],[k,j]); } }
  const o=[]; for(let i=0;i<pts.length;i++) if(keep[i]) o.push(pts[i]); return o;
}
function alanKm2(r){ const k=kx(r[0][0]); let s=0; for(let i=0,j=r.length-1;i<r.length;j=i++) s+=(r[j][1]*k)*(r[i][0]*KY)-(r[i][1]*k)*(r[j][0]*KY); return Math.abs(s)/2; }

// --- çizgi parçası dizini (ızgara) ---
const H=0.05;
function Dizin(){ this.g=new Map(); this.cizgiler=[]; this.n=0; }
Dizin.prototype.ekle=function(c,yon){ // yon: true → OSM yönlü (deniz sağda)
  const li=this.cizgiler.length; this.cizgiler.push({c,yon});
  for(let i=1;i<c.length;i++){ const a=c[i-1],b=c[i];
    const y0=Math.floor(Math.min(a[0],b[0])/H),y1=Math.floor(Math.max(a[0],b[0])/H),x0=Math.floor(Math.min(a[1],b[1])/H),x1=Math.floor(Math.max(a[1],b[1])/H);
    for(let y=y0;y<=y1;y++) for(let x=x0;x<=x1;x++){ const k=y*10000+x; let l=this.g.get(k); if(!l) this.g.set(k,l=[]); l.push(li,i); }
    this.n++; }
};
Dizin.prototype.enYakin=function(p,maxKm){
  if(!this.n) return null; const k=kx(p[0]), cy=Math.floor(p[0]/H), cx=Math.floor(p[1]/H), hucKm=H*Math.min(k,KY);
  const rMax=Math.ceil(maxKm/hucKm)+1; let en=null, gor=new Set();
  for(let r=0;r<=rMax;r++){
    for(let y=cy-r;y<=cy+r;y++) for(let x=cx-r;x<=cx+r;x++){ if(r&&y>cy-r&&y<cy+r&&x>cx-r&&x<cx+r) continue; const l=this.g.get(y*10000+x); if(!l) continue;
      for(let q=0;q<l.length;q+=2){ const li=l[q],i=l[q+1],anah=li*1e6+i; if(gor.has(anah)) continue; gor.add(anah);
        const c=this.cizgiler[li].c, A=c[i-1],B=c[i];
        const ax=(A[1]-p[1])*k,ay=(A[0]-p[0])*KY,bx=(B[1]-p[1])*k,by=(B[0]-p[0])*KY,dx=bx-ax,dy=by-ay,L2=dx*dx+dy*dy||1e-12;
        let t=-(ax*dx+ay*dy)/L2; t=t<0?0:t>1?1:t; const d=Math.hypot(ax+t*dx,ay+t*dy);
        if(!en||d<en.d) en={d,li,i,t,ax,ay,dx,dy}; } }
    if(en&&en.d<=r*hucKm) break;
  }
  if(!en||en.d>maxKm) return null;
  const C=this.cizgiler[en.li], c=C.c, L=Math.hypot(en.dx,en.dy)||1e-9;
  let nx=en.dy/L, ny=-en.dx/L; // sağ normal
  if(C.yon){ // köşede: iki komşu parçanın normallerinin toplamı (sözde normal)
    let j=null; if(en.t<=1e-9&&en.i>1) j=en.i-1; else if(en.t>=1-1e-9&&en.i<c.length-1) j=en.i+1;
    if(j!=null){ const A=c[j-1],B=c[j]; const ex=(B[1]-A[1])*k, ey=(B[0]-A[0])*KY, M=Math.hypot(ex,ey)||1e-9; nx+=ey/M; ny+=-ex/M; const N=Math.hypot(nx,ny)||1; nx/=N; ny/=N; }
  }
  const px=en.ax+en.t*en.dx, py=en.ay+en.t*en.dy; // p'ye göre en yakın nokta (km)
  const nokta=[p[0]+py/KY,p[1]+px/k];
  // p, kıyıdan normal yönünde mi? (-px,-py): kıyıdan p'ye
  const yan=(-px)*nx+(-py)*ny;
  return {d:en.d,nokta,nx,ny,deniz:C.yon?yan>0:null};
};

// --- temel veri (Natural Earth): kara, kıyı, büyük göller, ana ırmaklar ---
const KARA=V.kara.map(s=>{ const r=coz(s); return {r,b:kutuHesap(r)}; });
const NE=new Dizin(); // kutu kenarına denk gelen yapay kenarlar hariç
(function(){ const kenar=p=>Math.abs(p[0]-35.6)<1e-4||Math.abs(p[0]-42.35)<1e-4||Math.abs(p[1]-25.6)<1e-4||Math.abs(p[1]-45)<1e-4;
  KARA.forEach(({r})=>{ let cur=[]; const kapali=r.concat([r[0]]);
    for(let i=0;i<kapali.length;i++){ const q=kapali[i]; if(cur.length&&kenar(cur[cur.length-1])&&kenar(q)){ if(cur.length>1) NE.ekle(cur,false); cur=[q]; } else cur.push(q); }
    if(cur.length>1) NE.ekle(cur,false); }); })();
const karadaNE=p=>KARA.some(k=>kutuda(p,k.b,0)&&pip(p,k.r));
const NE_GOL=V.goller.map(g=>{ const r=coz(g.r); return {ad:g.ad,tip:g.t,h:[r],b:kutuHesap(r),A:alanKm2(r),ne:true}; });
const NE_NEHIR=V.nehir.map(n=>{ const c=coz(n.c); return {ad:n.ad,tip:"river",c:[c],b:kutuHesap(c),ne:true}; });

// --- il bulma ---
function ilBul(p){ for(const i of IL){ if(!kutuda(p,i.b,.02)) continue; if(i.halka.some(r=>pip(p,r))) return i; } return null; }
function ilYakin(p,maxKm){ const a=ilBul(p); if(a) return a; let en=null,ed=maxKm||60;
  IL.forEach(i=>{ if(!kutuda(p,i.b,.8)) return; i.halka.forEach(r=>{ const d=cizgiUz(p,r.concat([r[0]])); if(d<ed){ed=d;en=i;} }); }); return en; }

// --- deniz bölgesi ---
function denizBolgesi(p){ const la=p[0],lo=p[1];
  if((lo>=30.1&&la>40.8)||(la>41.2&&lo>=27.5)) return "K";
  if(la>=40.0&&la<=41.25&&lo>=26.2&&lo<=30.1&&!(la>40.42&&lo<26.97)) return "M";
  if(lo>=29.5||(la<36.95&&lo>27.95)) return "A";
  return "E"; }

// --- seçim ---
let secim=(()=>{ try{ return (JSON.parse(localStorage.getItem("kiyi_iller")||"[]")||[]).filter(p=>ILP[p]); }catch(e){ return []; } })();
function secimKaydet(){ try{ localStorage.setItem("kiyi_iller",JSON.stringify(secim)); }catch(e){} }
function secimBolge(){
  if(!secim.length) return {tum:true,deniz:new Set("KMEA"),havza:new Set(Object.keys(HAVZA_AD))};
  const d=new Set(),h=new Set(); secim.forEach(p=>{ [...ILP[p].d].forEach(x=>d.add(x)); h.add(ILP[p].h); }); return {tum:false,deniz:d,havza:h};
}
function ilBolge(il){ return il?{tum:false,deniz:new Set([...il.d]),havza:new Set([il.h])}:secimBolge(); }
function turBolgede(t,sb){ sb=sb||secimBolge(); if(t.tatli) return !t.hv||t.hv.some(h=>sb.havza.has(h)); return !t.bl||[...t.bl].some(x=>sb.deniz.has(x)); }
function secimEtiket(){ if(!secim.length) return "Tüm Türkiye"; if(secim.length===1) return ILP[secim[0]].ad; return secim.length+" il"; }

// --- il verisi (OpenStreetMap / Overpass) ---
const SUNUCU=["https://overpass-api.de/api/interpreter","https://maps.mail.ru/osm/tools/overpass/api/interpreter","https://overpass.private.coffee/api/interpreter"];
const YUK={}; // p → {durum, veri, hata}
const OSM_KIYI=new Dizin(), KAPSAM=[]; // kıyı verisi yüklü il kutuları
const SU=[], AKAR=[], NOKTA=[];
let dbSoz=null;
function db(){ return dbSoz||(dbSoz=new Promise((ok,no)=>{ try{ const r=indexedDB.open("kiyi_tr",1); r.onupgradeneeded=()=>r.result.createObjectStore("il"); r.onsuccess=()=>ok(r.result); r.onerror=()=>no(r.error); }catch(e){ no(e); } })); }
async function dbOku(k){ try{ const d=await db(); return await new Promise(ok=>{ const q=d.transaction("il").objectStore("il").get(k); q.onsuccess=()=>ok(q.result||null); q.onerror=()=>ok(null); }); }catch(e){ return null; } }
async function dbYaz(k,v){ try{ const d=await db(); await new Promise(ok=>{ const t=d.transaction("il","readwrite"); t.objectStore("il").put(v,k); t.oncomplete=ok; t.onerror=ok; }); }catch(e){} }
function sorgu(il){
  // Alan (area) sorgusu bazı yansı sunucularda boş dönüyor; bu yüzden kutu ile alıp il sınırına göre istemcide süzüyoruz
  const b=il.b, bb=[b[0]-.03,b[1]-.03,b[2]+.03,b[3]+.03].map(v=>v.toFixed(3)).join(","), kiyi=!!il.d;
  return '[out:json][timeout:170][bbox:'+bb+'];('
    +(kiyi?'way["natural"="coastline"];nwr["man_made"~"^(breakwater|pier|groyne)$"];':'')
    +'nwr["natural"="water"];nwr["landuse"="reservoir"];way["waterway"~"^(river|canal)$"];nwr["leisure"="fishing"];);out geom qt;';
}
async function getir(q){
  let son=null;
  for(const u of SUNUCU) for(let deneme=0;deneme<2;deneme++){
    const ac=new AbortController(), zm=setTimeout(()=>ac.abort(),180000);
    try{ const r=await fetch(u,{method:"POST",body:"data="+encodeURIComponent(q),headers:{"Content-Type":"application/x-www-form-urlencoded"},signal:ac.signal});
      clearTimeout(zm); if(!r.ok){ son=new Error("Sunucu "+r.status); if([429,502,503,504].includes(r.status)&&!deneme){ await new Promise(k=>setTimeout(k,4000)); continue; } break; }
      const j=await r.json(); if(j.remark&&/runtime error|timed out|out of memory/i.test(j.remark)){ son=new Error("Sorgu zaman aşımı"); break; } return j;
    }catch(e){ clearTimeout(zm); son=e; break; }
  }
  throw son||new Error("Veri alınamadı");
}
const esitN=(a,b)=>a[0]===b[0]&&a[1]===b[1];
function halkala(parca){
  const kal=parca.filter(x=>x.length>1).map(x=>x.slice()), out=[];
  while(kal.length){ let h=kal.pop(), d=true;
    while(!esitN(h[0],h[h.length-1])&&d){ d=false;
      for(let i=0;i<kal.length;i++){ const q=kal[i], son=h[h.length-1];
        if(esitN(son,q[0])) h=h.concat(q.slice(1)); else if(esitN(son,q[q.length-1])) h=h.concat(q.slice(0,-1).reverse());
        else if(esitN(h[0],q[q.length-1])) h=q.slice(0,-1).concat(h); else if(esitN(h[0],q[0])) h=q.slice(1).reverse().concat(h); else continue;
        kal.splice(i,1); d=true; break; } }
    if(h.length>=4) out.push(h); }
  return out;
}
const geo=e=>(e.geometry||[]).filter(Boolean).map(g=>[g.lat,g.lon]);
const ISTENMEYEN=/^(river|stream|canal|ditch|drain|wastewater|fishpond|basin|lock|moat|reflecting_pool|swimming_pool|stream_pool|tidal|salt_pool|evaporator)$/;
function isle(j,il){
  const v={s:SURUM,t:Date.now(),p:il.p,kiyi:[],su:[],ak:[],nk:[]}, akar=new Map();
  const ilde=pt=>il.halka.some(r=>pip(pt,r));
  const ildeMi=g=>{ if(!g.length) return false; const adim=Math.max(1,Math.floor(g.length/12)); for(let i=0;i<g.length;i+=adim) if(ilde(g[i])) return true; return ilde(g[g.length-1]); };
  (j.elements||[]).forEach(e=>{
    const t=e.tags||{}, ad=t["name:tr"]||t.name||"";
    if(t.natural==="coastline"&&e.type==="way"){ const c=dp(geo(e),0.00006); if(c.length>1) v.kiyi.push(c); return; }
    if(t.waterway==="river"||t.waterway==="canal"){ if(e.type!=="way") return; const g=geo(e); if(!ildeMi(g)) return; const c=dp(g,0.00015); if(c.length<2) return;
      const k=t.waterway+"|"+(ad||"#"+e.id); let o=akar.get(k); if(!o){ o={ad,tip:t.waterway,c:[]}; akar.set(k,o); } o.c.push(c); return; }
    if(t.man_made||t.leisure==="fishing"){
      let k=null; if(e.type==="node") k=[e.lat,e.lon]; else { const g=geo(e); if(g.length){ const b=kutuHesap(g); k=[(b[0]+b[2])/2,(b[1]+b[3])/2]; } else if(e.bounds) k=[(e.bounds.minlat+e.bounds.maxlat)/2,(e.bounds.minlon+e.bounds.maxlon)/2]; }
      if(!k) return; if(!ilde(k)&&(t.leisure==="fishing"||ilYakin(k,8)!==il)) return; const tip=t.leisure==="fishing"?"balik":t.man_made; v.nk.push({ad,tip,k:[+k[0].toFixed(5),+k[1].toFixed(5)]}); return; }
    if(t.natural==="water"||t.landuse==="reservoir"){
      if(t.water&&ISTENMEYEN.test(t.water)) return; if(e.type==="node") return;
      let h=[];
      if(e.type==="way"){ const g=geo(e); if(g.length>=4&&esitN(g[0],g[g.length-1])) h=[g]; }
      else if(e.type==="relation"){ const dis=[],ic=[]; (e.members||[]).forEach(m=>{ if(m.type!=="way"||!m.geometry) return; (m.role==="inner"?ic:dis).push(geo(m)); }); h=halkala(dis).concat(halkala(ic)); }
      if(!h.length||!ildeMi(h[0])) return;
      const A=h.reduce((s,r)=>s+alanKm2(r),0)-0; const adli=!!ad;
      if(A<0.004&&!adli) return; // 0,4 hektardan küçük isimsiz su birikintileri
      let tip="gol"; const w=t.water||"";
      if(/baraj/i.test(ad)) tip="baraj"; else if(/gölet/i.test(ad)||w==="pond") tip="golet";
      else if(w==="reservoir"||t.landuse==="reservoir") tip=A>=1.5?"baraj":"golet"; else if(w==="lagoon") tip="lagun";
      h=h.map(r=>dp(r,0.0001)).filter(r=>r.length>=4); if(!h.length) return;
      v.su.push({ad,tip,h,A:+A.toFixed(3)});
    }
  });
  akar.forEach(o=>v.ak.push(o));
  return v;
}
async function indir(il){ return isle(await getir(sorgu(il)),il); }
function veriEkle(p,v){
  const il=ILP[p];
  if(v.kiyi.length){ v.kiyi.forEach(c=>OSM_KIYI.ekle(c,true)); KAPSAM.push([il.b[0]-.03,il.b[1]-.03,il.b[2]+.03,il.b[3]+.03]); }
  v.su.forEach(s=>SU.push(Object.assign({},s,{p,b:kutuHesap([].concat(...s.h))})));
  v.ak.forEach(a=>{ const L=a.c.reduce((s,c)=>{ let x=0; for(let i=1;i<c.length;i++) x+=km(c[i-1],c[i]); return s+x; },0); AKAR.push(Object.assign({},a,{p,L,b:kutuHesap([].concat(...a.c))})); });
  v.nk.forEach(n=>NOKTA.push(Object.assign({},n,{p})));
  katmanEkle(p,v);
}
function olay(){ window.dispatchEvent(new CustomEvent("tr-veri")); }
function ilYukle(p,zorla){
  p=+p; if(!ILP[p]||KURATOR.includes(p)) return Promise.resolve();
  const y=YUK[p]; if(y&&y.soz&&(y.durum==="yukleniyor"||(y.durum==="hazir"&&!zorla))) return y.soz;
  const kayit={durum:"yukleniyor"}; YUK[p]=kayit;
  kayit.soz=(async()=>{ olay();
    try{
      let v=zorla?null:await dbOku(p);
      if(v&&(v.s!==SURUM||(navigator.onLine&&Date.now()-v.t>120*864e5))) { if(navigator.onLine) v=null; }
      if(!v){ if(!navigator.onLine) throw new Error("Çevrimdışı"); v=await indir(ILP[p]); dbYaz(p,v); }
      if(zorla) veriSil(p);
      kayit.durum="hazir"; kayit.veri=v; veriEkle(p,v);
    }catch(e){ kayit.durum="hata"; kayit.hata=(e&&e.name==="AbortError")?"Zaman aşımı":String(e&&e.message||e); }
    olay();
  })();
  return kayit.soz;
}
function veriSil(p){ // yeniden yüklemede eskisini çıkar (kıyı dizini yeniden kurulur)
  for(const A of [SU,AKAR,NOKTA]) for(let i=A.length-1;i>=0;i--) if(A[i].p===p) A.splice(i,1);
  if(K_ILK[p]){ K_ILK[p].forEach(l=>l.remove()); delete K_ILK[p]; }
}
const yuklu=p=>KURATOR.includes(+p)||(YUK[p]&&YUK[p].durum==="hazir");
const yukleniyor=p=>YUK[p]&&YUK[p].durum==="yukleniyor";

// --- sınıflama ---
function kiyiBul(p){
  if(OSM_KIYI.n){ let kenar=0; KAPSAM.forEach(b=>{ if(!kutuda(p,b,0)) return; const k=kx(p[0]); kenar=Math.max(kenar,Math.min((p[0]-b[0])*KY,(b[2]-p[0])*KY,(p[1]-b[1])*k,(b[3]-p[1])*k)); });
    if(kenar>0){ const o=OSM_KIYI.enYakin(p,Math.min(kenar,60)); if(o&&o.d<=kenar) return Object.assign(o,{kaynak:"osm"}); } }
  const kara=karadaNE(p), n=NE.enYakin(p,300);
  if(!n) return {d:null,deniz:!kara,kaynak:"ne"};
  // NE halkalarının yönü belli değil: normal denize baksın
  const dene=[n.nokta[0]+n.ny*0.4/KY,n.nokta[1]+n.nx*0.4/kx(n.nokta[0])]; if(karadaNE(dene)){ n.nx=-n.nx; n.ny=-n.ny; }
  return Object.assign(n,{deniz:!kara,kaynak:"ne"});
}
function suBul(p){
  for(const s of SU){ if(kutuda(p,s.b,0)&&(()=>{ let ic=false; s.h.forEach(r=>{ if(pip(p,r)) ic=!ic; }); return ic; })()) return s; }
  for(const s of NE_GOL){ if(kutuda(p,s.b,0)&&pip(p,s.h[0])) return s; }
  return null;
}
function akarsuBul(p,maxKm){ let en=null,ed=maxKm;
  AKAR.forEach(a=>{ if(!kutuda(p,a.b,maxKm/80)) return; a.c.forEach(c=>{ const d=cizgiUz(p,c); if(d<ed){ed=d;en=a;} }); });
  if(!en){ const m2=Math.max(maxKm,0.6); NE_NEHIR.forEach(a=>{ if(yuklu((ilBul(a.c[0][0])||{}).p)) return; if(!kutuda(p,a.b,m2/80)) return; a.c.forEach(c=>{ const d=cizgiUz(p,c); if(d<ed&&d<m2){ed=d;en=a;} }); }); }
  return en?{ad:en.ad,tip:en.tip,d:ed,ne:!!en.ne}:null;
}
function yakinNokta(p,maxKm){ let en=null,ed=maxKm; const g=maxKm/80; NOKTA.forEach(n=>{ if(n.tip==="balik"||Math.abs(n.k[0]-p[0])>g||Math.abs(n.k[1]-p[1])>g*1.3) return; const d=km(p,n.k); if(d<ed){ed=d;en=n;} }); return en?Object.assign({d:ed},en):null; }
const SU_TIP={gol:"gol",baraj:"baraj",golet:"golet",lagun:"lagun"};
function sinifla(p){
  const il=ilYakin(p,40), tem={tr:true,il,havza:il?il.h:null};
  const s=suBul(p);
  if(s) return Object.assign(tem,{tip:SU_TIP[s.tip]||"gol",ad:s.ad||null,A:s.A,neGol:!!s.ne});
  const k=kiyiBul(p), bolge=denizBolgesi(p);
  const deniz=k.deniz===true||(k.deniz==null&&!karadaNE(p));
  if(!deniz){
    const ak=akarsuBul(p,0.12);
    if(ak&&(!ak.ne||ak.d<0.3)) return Object.assign(tem,{tip:ak.tip==="canal"?"kanal":"irmak",ad:ak.ad||null,kiyiKm:k.d,neNehir:ak.ne});
    const esik=k.kaynak==="osm"?0.05:0.3;
    if(k.d!=null&&k.d<esik&&il&&il.d) return Object.assign(tem,{tip:"deniz",kiyida:true,kiyiKm:k.d,kNokta:k.nokta,nx:k.nx,ny:k.ny,bolge,kaba:k.kaynak!=="osm"});
    return Object.assign(tem,{tip:"kara",kiyiKm:k.d,kNokta:k.nokta,disarida:!il});
  }
  const yn=yakinNokta(p,0.35), ag=akarsuBul(p,6);
  return Object.assign(tem,{tip:"deniz",kiyiKm:k.d==null?99:k.d,kNokta:k.nokta,nx:k.nx,ny:k.ny,bolge,hab:yn&&yn.tip!=="balik"?"yapay":null,
    nehirKm:ag?ag.d:null,nehir:ag&&ag.ad,kaba:k.kaynak!=="osm"});
}
function normal(p){ const k=kiyiBul(p); if(!k||k.d==null) return null; const yon=(Math.atan2(k.nx,k.ny)*180/Math.PI+360)%360; return {i:null,d:k.d,nokta:k.nokta,nx:k.nx,ny:k.ny,yon}; }

// --- harita katmanları ---
let rCanvas=null; const K_ILK={};
const SU_RENK={gol:"#0891b2",baraj:"#2563eb",golet:"#3b82f6",lagun:"#0d9488"};
const NK_AD={breakwater:"Mendirek",pier:"İskele",groyne:"Mahmuz (dalgakıran)",balik:"Balık tutma yeri"};
function rc(){ return rCanvas||(rCanvas=L.canvas({pane:"tatli",padding:.3})); }
function katmanKur(){
  if(typeof harita==="undefined"||!harita) return;
  K.trIl={ad:"İl sınırları",alt:"Seçili iller vurgulanır",renk:"#f8fafc",acik:true,grup:L.layerGroup()};
  K.trSu={ad:"Türkiye iç suları",alt:"Göl, baraj, gölet, kanal, ırmak",renk:"#0891b2",acik:true,grup:L.layerGroup()};
  K.trNokta={ad:"Mendirek ve iskeleler",alt:"Yüklenen iller · OpenStreetMap",renk:"#8b5cf6",acik:true,grup:L.layerGroup()};
  K.trSu.temel=L.layerGroup().addTo(K.trSu.grup);
  NE_GOL.forEach(g=>{ if(g.b[0]>40.9&&g.b[1]>34.1&&g.b[3]<38.2&&g.b[2]<42.2) return; L.polygon(g.h,{renderer:rc(),color:"#bfe3ff",weight:1,fillColor:SU_RENK[g.tip]||"#0891b2",fillOpacity:.55,interactive:false}).addTo(K.trSu.temel); });
  NE_NEHIR.forEach(n=>n.c.forEach(c=>L.polyline(c,{renderer:rc(),color:"#38bdf8",weight:2,opacity:.8,interactive:false}).addTo(K.trSu.temel)));
  ilSinirCiz();
}
function ilSinirCiz(){
  if(!K||!K.trIl) return; const g=K.trIl.grup; g.clearLayers(); const s=new Set(secim);
  const z=harita.getZoom(), ince=z<7;
  IL.forEach(i=>{ const sec=s.has(i.p);
    L.polygon(i.halka,{renderer:rc(),color:sec?"#14a39a":"#ffffff",weight:sec?2.4:(ince?.6:1),opacity:sec?.95:.45,dashArray:sec?null:"4 4",fill:sec,fillColor:"#14a39a",fillOpacity:.07,interactive:false}).addTo(g);
    if(sec){ const b=i.b; L.marker([(b[0]+b[2])/2,(b[1]+b[3])/2],{interactive:false,icon:L.divIcon({className:"",html:'<div class="il-etiket">'+i.ad+'</div>',iconSize:[90,16],iconAnchor:[45,8]})}).addTo(g); }
  });
}
function katmanEkle(p,v){
  if(!K||!K.trSu) return; const l=K_ILK[p]=[];
  v.su.forEach(s=>{ l.push(L.polygon(s.h,{renderer:rc(),color:"#bfe3ff",weight:1,opacity:.9,fillColor:SU_RENK[s.tip]||"#0891b2",fillOpacity:.55,fillRule:"evenodd",interactive:false}).addTo(K.trSu.grup)); });
  v.ak.forEach(a=>{ const can=a.tip==="canal"; a.c.forEach(c=>{ l.push(L.polyline(c,{renderer:rc(),color:can?"#93c5fd":"#38bdf8",weight:can?1.6:2,opacity:.9,dashArray:can?"5 3":null,interactive:false}).addTo(K.trSu.grup)); }); });
  if(v.kiyi.length&&K.kiyi) v.kiyi.forEach(c=>{ l.push(L.polyline(c,{renderer:rc(),color:"#ffffff",weight:1.4,opacity:.9,interactive:false}).addTo(K.kiyi.grup)); });
  v.nk.forEach(n=>{ const m=L.circleMarker(n.k,{renderer:rc(),radius:5,color:"#fff",weight:1.5,fillColor:n.tip==="balik"?"#16a34a":"#8b5cf6",fillOpacity:.95,bubblingMouseEvents:false});
    m.on("click",e=>{ L.DomEvent.stop(e); if(typeof haritaTik==="function") haritaTik(L.latLng(n.k[0],n.k[1]),{nokta:n}); }); l.push(m.addTo(K.trNokta.grup)); });
}

// --- bilgi ---
function ilOzet(p){
  const il=ILP[p], o={il,su:[],ak:[],nk:[],kiyiKm:0};
  if(KURATOR.includes(p)){
    o.kurator=true; return o;
  }
  const y=YUK[p]; if(!y||y.durum!=="hazir") return o; const v=y.veri;
  o.su=v.su.slice().sort((a,b)=>b.A-a.A); o.ak=AKAR.filter(a=>a.p===p).sort((a,b)=>b.L-a.L); o.nk=v.nk;
  v.kiyi.forEach(c=>{ for(let i=1;i<c.length;i++){ const m=[(c[i-1][0]+c[i][0])/2,(c[i-1][1]+c[i][1])/2]; if(il.halka.some(r=>pip(m,r))) o.kiyiKm+=km(c[i-1],c[i]); } });
  // il dışına taşan (komşu il) kıyı da sayılır: kıyıya çok yakın orta noktalar il poligonunda olmayabilir
  if(!o.kiyiKm&&v.kiyi.length) v.kiyi.forEach(c=>{ for(let i=1;i<c.length;i++) if(kutuda(c[i],il.b,0)) o.kiyiKm+=km(c[i-1],c[i]); });
  return o;
}

return {IL,ILP,IL_ADA,KURATOR,DENIZ_AD,HAVZA_AD,NE_GOL,KARA,
  ilBul,ilYakin,denizBolgesi,sinifla,normal,kiyiBul,karadaNE,suBul,
  get secim(){ return secim.slice(); }, secimAyarla(l){ secim=[...new Set(l.map(Number))].filter(p=>ILP[p]).sort((a,b)=>a-b); secimKaydet(); ilSinirCiz(); olay(); },
  secimBolge,ilBolge,turBolgede,secimEtiket,
  ilYukle,yuklu,yukleniyor,durum:p=>YUK[p]||null,ilOzet,
  katmanKur,ilSinirCiz,SU_RENK,NK_AD,NOKTA,SU,AKAR,yakinNokta,
  kutu:kutuHesap,pip,km
};
})();

/* ---------- İl seçme kutusu ve il bilgileri ---------- */
const TR_UI=(()=>{
let gorunum="sec", taslak=null, ara="";
const ILK_SIRA=TR.IL.slice().sort((a,b)=>a.ad.localeCompare(b.ad,"tr"));
const denizler=il=>[...il.d].map(x=>TR.DENIZ_AD[x]);
const ayNo=()=>{ try{ return seciliAy(); }catch(e){ return new Date().getMonth(); } };
function turCipleri(liste,ay){ return liste.length?liste.map(t=>'<span class="cip '+(t.a[ay]===2?"sicak":"")+'">'+t.ad+'</span>').join(""):'<span class="soluk kucuk">Bu ay belirgin tür yok</span>'; }
function bolgeTurleri(sb,ay,tatli){ return TURLER.filter(t=>!!t.tatli===tatli&&!t.zehir&&t.a[ay]>0&&TR.turBolgede(t,sb)).sort((a,b)=>b.a[ay]-a.a[ay]); }
function uyarilar(il){
  const n=[], d=il?il.d:"KMEA";
  if(/[AE]/.test(d)) n.push('⚠ <b>Balon balığı</b> görülür: zehirlidir, pişirmek zehri yok etmez, asla yeme. Dişleri misinayı keser, eldivenle tut.');
  if(/A/.test(d)) n.push('⚠ <b>Aslan balığı</b> (istilacı): dikenleri zehirli, eldivensiz tutma. Dikenleri ayıklanınca eti yenir.');
  if(/K/.test(d)) n.push('Kalkanda bahar yasağı ve 45 cm boy sınırı var; lüferde 20 cm, palamutta 25 cm sınırına dikkat.');
  if(!il||il.h!=="van") n.push('İç sularda genel av yasağı <b>15 Mart – 15 Haziran</b> (sazan, yayın, kızılkanat, siraz, tatlısu kefali, kadife). Doğal alabalıkta genellikle 1 Ekim – 1 Mart. İl bazında farklılık olabilir; il tarım ve orman müdürlüğüne teyit et.');
  if(!il||il.h==="van") n.push('Van Gölü havzasında <b>inci kefali</b> için ilkbahar–yaz göç döneminde uzun av yasağı uygulanır; dere ağızlarında avlanmak yasaktır.');
  return n;
}
function kutuGit(b){ if(typeof harita==="undefined"||!harita) return; harita.fitBounds([[b[0],b[1]],[b[2],b[3]]],{padding:[30,30],maxZoom:14}); if(window.matchMedia("(max-width:860px)").matches) panel(false); }
function ilKart(il){
  const ay=ayNo(), p=il.p, sb=TR.ilBolge(il), dur=TR.durum(p), kur=TR.KURATOR.includes(p);
  let h='<div class="ilk"><div class="ilk-bas"><span class="plk">'+String(p).padStart(2,"0")+'</span><b>'+esc(il.ad)+'</b>'
    +denizler(il).map(x=>'<span class="cip mavi">'+x+'</span>').join("")+'<span class="cip">'+TR.HAVZA_AD[il.h]+'</span></div>';
  if(kur){
    const ilde=x=>TR.pip(x,il.halka[0])||il.halka.some(r=>TR.pip(x,r));
    const su=SULAR.filter(s=>ilde(s.halkalar[0][0])).sort((a,b)=>(b.A||0)-(a.A||0)), nk=NOKTALAR.filter(n=>n.il===il.ad);
    h+='<div class="ilk-izgara"><div><small>Ayrıntı</small><b>El verisi</b></div><div><small>Göl / baraj</small><b>'+su.length+'</b></div><div><small>Av noktası</small><b>'+nk.length+'</b></div><div><small>Taban şeridi</small><b>Var</b></div></div>';
    if(su.length) h+='<div class="ilk-su">'+su.slice(0,8).map(s=>{ const b=TR.kutu([].concat(...s.halkalar)); return '<button data-git="'+b.join(",")+'">'+esc(s.ad||"Göl")+'</button>'; }).join("")+'</div>';
  } else if(!dur){
    h+='<div class="ilk-durum">Ayrıntılı göl, baraj, gölet, kanal'+(il.d?', kıyı ve mendirek':'')+' verisi henüz yüklenmedi. <button data-yukle="'+p+'">Yükle</button></div>';
  } else if(dur.durum==="yukleniyor"){
    h+='<div class="ilk-durum"><span class="donen"></span> OpenStreetMap verisi indiriliyor… (büyük illerde 10–60 sn)</div>';
  } else if(dur.durum==="hata"){
    h+='<div class="ilk-durum hata">Veri alınamadı ('+esc(dur.hata)+'). <button data-yukle="'+p+'">Tekrar dene</button></div>';
  } else {
    const o=TR.ilOzet(p), sayi=t=>o.su.filter(s=>s.tip===t).length;
    h+='<div class="ilk-izgara">'+(il.d?'<div><small>Kıyı</small><b>~'+fmt(o.kiyiKm)+' km</b></div>':'')
      +'<div><small>Göl / lagün</small><b>'+(sayi("gol")+sayi("lagun"))+'</b></div><div><small>Baraj</small><b>'+sayi("baraj")+'</b></div><div><small>Gölet</small><b>'+sayi("golet")+'</b></div>'
      +'<div><small>Irmak / kanal</small><b>'+o.ak.length+'</b></div>'+(il.d?'<div><small>Mendirek / iskele</small><b>'+o.nk.filter(n=>n.tip!=="balik").length+'</b></div>':'')+'</div>';
    const adli=o.su.filter(s=>s.ad).slice(0,10);
    if(adli.length) h+='<div class="bas">Büyük su alanları</div><div class="ilk-su">'+adli.map(s=>'<button data-git="'+TR.kutu([].concat(...s.h)).join(",")+'">'+esc(s.ad)+' <small>'+(s.A>=1?fmt(s.A,1)+' km²':fmt(s.A*100)+' ha')+'</small></button>').join("")+'</div>';
    const ak=o.ak.filter(a=>a.ad); const akAd=[...new Set(ak.map(a=>a.ad))].slice(0,10);
    if(akAd.length) h+='<div class="alt" style="margin-top:6px"><b>Irmak ve kanallar:</b> '+akAd.map(esc).join(", ")+'</div>';
  }
  if(il.d) h+='<div class="bas">'+AYLAR[ay]+' · denizde</div><div>'+turCipleri(bolgeTurleri({deniz:new Set([...il.d]),havza:new Set()},ay,false).slice(0,10),ay)+'</div>';
  h+='<div class="bas">'+AYLAR[ay]+' · tatlı suda</div><div>'+turCipleri(bolgeTurleri({deniz:new Set(),havza:new Set([il.h])},ay,true).slice(0,8),ay)+'</div>';
  h+='<ul class="ilk-not">'+uyarilar(il).map(x=>'<li>'+x+'</li>').join("")+'</ul>';
  h+='<div class="ilk-dugme"><button data-git="'+il.b.join(",")+'">Haritada göster</button>'+(!kur&&dur&&dur.durum==="hazir"?'<button data-yenile="'+p+'" class="ikincil">Veriyi yenile</button>':'')+'</div></div>';
  return h;
}
function turkiyeOzet(){
  const ay=ayNo(); let h='<p class="kucuk soluk" style="margin:0 0 10px">Tüm Türkiye gösteriliyor. Bir veya birkaç il seçersen o illerin göl, baraj, gölet, kanal, ırmak, kıyı ve mendirek verisi yüklenir; haritada bir yere dokunduğunda o ilin verisi de kendiliğinden gelir.</p>';
  [["K","Karadeniz"],["M","Marmara"],["E","Ege"],["A","Akdeniz"]].forEach(([k,ad])=>{
    const iller=TR.IL.filter(i=>i.d.includes(k)).map(i=>i.ad).sort((a,b)=>a.localeCompare(b,"tr"));
    h+='<div class="ilk"><div class="ilk-bas"><b>'+ad+'</b><span class="cip">'+iller.length+' il</span></div><div class="alt">'+iller.join(", ")+'</div>'
      +'<div class="bas">'+AYLAR[ay]+' ayında</div><div>'+turCipleri(bolgeTurleri({deniz:new Set([k]),havza:new Set()},ay,false).slice(0,10),ay)+'</div>'
      +(k==="A"||k==="E"?'<ul class="ilk-not"><li>'+uyarilar({d:k,h:"x"})[0]+'</li></ul>':'')
      +'<div class="ilk-dugme"><button data-bolge="'+k+'">Bu kıyının illerini seç</button></div></div>';
  });
  h+='<div class="ilk"><div class="ilk-bas"><b>İç sular</b></div><div class="ilk-su">'
    +TR.NE_GOL.filter(g=>g.ad).sort((a,b)=>b.A-a.A).slice(0,24).map(g=>'<button data-git="'+g.b.join(",")+'">'+esc(g.ad)+'</button>').join("")+'</div>'
    +'<div class="bas">'+AYLAR[ay]+' ayında</div><div>'+turCipleri(bolgeTurleri(TR.secimBolge(),ay,true).slice(0,10),ay)+'</div>'
    +'<ul class="ilk-not"><li>'+uyarilar({d:"",h:"x"}).slice(-1)[0]+'</li></ul></div>';
  return h;
}
function secHtml(){
  const q=ara.trim().toLocaleLowerCase("tr");
  const l=ILK_SIRA.filter(i=>!q||i.ad.toLocaleLowerCase("tr").includes(q)||String(i.p).padStart(2,"0")===q.padStart(2,"0"));
  return '<input id="ilp-ara" type="search" placeholder="İl ara (ad veya plaka)" value="'+esc(ara)+'" autocomplete="off">'
   +'<div class="ilp-hizli"><button data-hizli="tum" class="'+(!taslak.size?"secili":"")+'">Tüm Türkiye</button><button data-hizli="K">Karadeniz</button><button data-hizli="M">Marmara</button><button data-hizli="E">Ege</button><button data-hizli="A">Akdeniz</button></div>'
   +'<div class="ilp-liste">'+l.map(i=>'<label class="ilp-satir"><input type="checkbox" value="'+i.p+'"'+(taslak.has(i.p)?" checked":"")+'><span class="plk">'+String(i.p).padStart(2,"0")+'</span><span class="ilp-ad">'+esc(i.ad)+'</span><small>'+(i.d?denizler(i).join(" · "):"iç su")+'</small></label>').join("")+(l.length?"":'<div class="soluk kucuk" style="padding:10px">Eşleşen il yok</div>')+'</div>';
}
function ciz(){
  const p=document.getElementById("il-panel"); if(!p) return;
  p.querySelectorAll(".ilp-sekme button").forEach(b=>b.classList.toggle("secili",b.dataset.s===gorunum));
  const g=p.querySelector(".ilp-govde"), ayak=p.querySelector(".ilp-ayak");
  if(gorunum==="sec"){ g.innerHTML=secHtml(); ayak.hidden=false; ayak.querySelector("span").textContent=taslak.size?taslak.size+" il seçili":"Tüm Türkiye";
    const a=g.querySelector("#ilp-ara"); a.oninput=()=>{ ara=a.value; const s=a.selectionStart; ciz(); const b=document.getElementById("ilp-ara"); b.focus(); try{ b.setSelectionRange(s,s); }catch(e){} }; }
  else { const sc=TR.secim; g.innerHTML=sc.length?sc.map(x=>ilKart(TR.ILP[x])).join(""):turkiyeOzet(); ayak.hidden=true; }
}
function uygula(){
  TR.secimAyarla([...taslak]); etiket(); gorunum="bilgi"; ciz(); git(); yukleSirayla(TR.secim);
  try{ aktifTurlerCiz(); }catch(e){} try{ turlerCiz(); }catch(e){} try{ ntIlDoldur(); neTutulur(); }catch(e){}
}
function git(){
  if(typeof harita==="undefined"||!harita) return; const s=TR.secim;
  if(!s.length){ harita.fitBounds([[35.85,25.9],[42.1,44.8]]); return; }
  const b=[90,180,-90,-180]; s.forEach(p=>{ const k=TR.ILP[p].b; b[0]=Math.min(b[0],k[0]); b[1]=Math.min(b[1],k[1]); b[2]=Math.max(b[2],k[2]); b[3]=Math.max(b[3],k[3]); });
  harita.fitBounds([[b[0],b[1]],[b[2],b[3]]],{padding:[20,20]});
}
async function yukleSirayla(l){ for(const p of l){ if(!TR.yuklu(p)) await TR.ilYukle(p); } }
function etiket(){ const e=document.getElementById("il-etiket"); if(e) e.textContent=TR.secimEtiket(); const b=document.querySelector("#bolge-sec [data-il]"); if(b) b.classList.toggle("secili",!!TR.secim.length); }
function panel(ac){
  let p=document.getElementById("il-panel");
  if(ac===false||(ac==null&&p&&!p.hidden)){ if(p) p.hidden=true; return; }
  if(!p){
    p=document.createElement("div"); p.id="il-panel"; p.setAttribute("role","dialog"); p.setAttribute("aria-label","İl seçimi");
    p.innerHTML='<div class="ilp-bas"><b>Bölge</b><div class="seg ilp-sekme"><button data-s="sec">İl seç</button><button data-s="bilgi">Bilgi</button></div><button class="ilp-kapat" aria-label="Kapat">✕</button></div><div class="ilp-govde"></div><div class="ilp-ayak"><span></span><button class="ilp-temizle ikincil">Temizle</button><button class="ilp-uygula">Göster</button></div>';
    document.getElementById("harita").parentNode.appendChild(p); if(window.L) L.DomEvent.disableClickPropagation(p), L.DomEvent.disableScrollPropagation(p);
    p.addEventListener("click",e=>{
      const b=e.target.closest("button"); if(!b) return;
      if(b.classList.contains("ilp-kapat")) return panel(false);
      if(b.dataset.s){ gorunum=b.dataset.s; if(gorunum==="sec") taslak=new Set(TR.secim); return ciz(); }
      if(b.classList.contains("ilp-uygula")) return uygula();
      if(b.classList.contains("ilp-temizle")){ taslak.clear(); return ciz(); }
      if(b.dataset.hizli){ const k=b.dataset.hizli; if(k==="tum") taslak.clear(); else { const l=TR.IL.filter(i=>i.d.includes(k)).map(i=>i.p); const hepsi=l.every(x=>taslak.has(x)); l.forEach(x=>hepsi?taslak.delete(x):taslak.add(x)); } return ciz(); }
      if(b.dataset.bolge){ taslak=new Set(TR.IL.filter(i=>i.d.includes(b.dataset.bolge)).map(i=>i.p)); return uygula(); }
      if(b.dataset.git) return kutuGit(b.dataset.git.split(",").map(Number));
      if(b.dataset.yukle){ TR.ilYukle(+b.dataset.yukle); return; }
      if(b.dataset.yenile){ TR.ilYukle(+b.dataset.yenile,true); return; }
    });
    p.addEventListener("change",e=>{ const c=e.target; if(c.type!=="checkbox") return; const v=+c.value; c.checked?taslak.add(v):taslak.delete(v); const s=p.querySelector(".ilp-ayak span"); if(s) s.textContent=taslak.size?taslak.size+" il seçili":"Tüm Türkiye"; p.querySelectorAll("[data-hizli=tum]").forEach(x=>x.classList.toggle("secili",!taslak.size)); });
  }
  taslak=new Set(TR.secim); gorunum=ac==="bilgi"?"bilgi":(TR.secim.length?"bilgi":"sec");
  p.hidden=false; ciz();
}
window.addEventListener("tr-veri",()=>{ const p=document.getElementById("il-panel"); if(p&&!p.hidden&&gorunum==="bilgi") ciz(); });
return {panel,etiket,git,yukleSirayla,ciz};
})();
