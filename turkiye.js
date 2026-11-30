/* Kıyı Atlası · Türkiye geneli
   İl seçimi, il bazlı OpenStreetMap verisi (kıyı çizgisi, göl, baraj, gölet, lagün, kanal, ırmak, mendirek/iskele),
   bölgeye göre türler. Ana betikten önce yüklenir; ana betiğin işlevlerini yalnızca çalışma anında kullanır. */
const TR=(()=>{
"use strict";
const V=window.TR_VERI||{iller:[],kara:[],goller:[],nehir:[]};
const SURUM=4;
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
const tumSecili=()=>secim.length===IL.length;
function secimBolge(){
  if(!secim.length||tumSecili()) return {tum:true,deniz:new Set("KMEA"),havza:new Set(Object.keys(HAVZA_AD))};
  const d=new Set(),h=new Set(); secim.forEach(p=>{ [...ILP[p].d].forEach(x=>d.add(x)); h.add(ILP[p].h); }); return {tum:false,deniz:d,havza:h};
}
function ilBolge(il){ return il?{tum:false,deniz:new Set([...il.d]),havza:new Set([il.h])}:secimBolge(); }
function turBolgede(t,sb){ sb=sb||secimBolge(); if(t.tatli) return !t.hv||t.hv.some(h=>sb.havza.has(h)); return !t.bl||[...t.bl].some(x=>sb.deniz.has(x)); }
function secimEtiket(){ if(!secim.length) return "İl seç"; if(tumSecili()) return "Tüm Türkiye"; if(secim.length===1) return ILP[secim[0]].ad; return secim.length+" il"; }

// --- il verisi (OpenStreetMap / Overpass) ---
const SUNUCU=["https://overpass-api.de/api/interpreter","https://maps.mail.ru/osm/tools/overpass/api/interpreter"];
const YUK={}; // p → {durum, veri, hata}
let OSM_KIYI=new Dizin(), KAPSAM=[]; // kıyı verisi yüklü il kutuları
const SU=[], AKAR=[], NOKTA=[];
let dbSoz=null;
function db(){ return dbSoz||(dbSoz=new Promise((ok,no)=>{ try{ const r=indexedDB.open("kiyi_tr",1); r.onupgradeneeded=()=>r.result.createObjectStore("il"); r.onsuccess=()=>ok(r.result); r.onerror=()=>no(r.error); }catch(e){ no(e); } })); }
async function dbOku(k){ try{ const d=await db(); return await new Promise(ok=>{ const q=d.transaction("il").objectStore("il").get(k); q.onsuccess=()=>ok(q.result||null); q.onerror=()=>ok(null); }); }catch(e){ return null; } }
async function dbYaz(k,v){ try{ const d=await db(); await new Promise(ok=>{ const t=d.transaction("il","readwrite"); t.objectStore("il").put(v,k); t.oncomplete=ok; t.onerror=ok; }); }catch(e){} }
function sorgu(il){
  // Alan (area) sorgusu bazı yansı sunucularda boş dönüyor; bu yüzden kutu ile alıp il sınırına göre istemcide süzüyoruz
  const b=il.b, bb=[b[0]-.03,b[1]-.03,b[2]+.03,b[3]+.03].map(v=>v.toFixed(3)).join(","), kiyi=!!il.d;
  return '[out:json][timeout:170][bbox:'+bb+'];('
    +(kiyi?'way["natural"="coastline"];nwr["man_made"~"^(breakwater|pier|groyne)$"];nwr["leisure"="marina"];nwr["harbour"];node["natural"="cape"];':'')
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
    if(/^(breakwater|pier|groyne)$/.test(t.man_made||"")||t.leisure==="fishing"||t.leisure==="marina"||t.harbour||t.natural==="cape"){
      let k=null; if(e.type==="node") k=[e.lat,e.lon]; else { const g=geo(e); if(g.length){ const b=kutuHesap(g); k=[(b[0]+b[2])/2,(b[1]+b[3])/2]; } else if(e.bounds) k=[(e.bounds.minlat+e.bounds.maxlat)/2,(e.bounds.minlon+e.bounds.maxlon)/2]; }
      if(!k) return; if(!ilde(k)&&(t.leisure==="fishing"||ilYakin(k,8)!==il)) return; const tip=t.leisure==="fishing"?"balik":t.leisure==="marina"?"marina":t.natural==="cape"?"burun":t.harbour?"liman":t.man_made; v.nk.push({ad,tip,k:[+k[0].toFixed(5),+k[1].toFixed(5)]}); return; }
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
  noktaTuret(v,il,ilde);
  return v;
}
// OSM'de işaretli yerlere ek olarak her ilde balık tutulabilecek yerleri türet:
// göl/baraj/gölet kıyıları, ırmak ve kanal kıyıları, ırmak ağızları
function noktaTuret(v,il,ilde){
  const yeni=[], hepsi=()=>v.nk.concat(yeni);
  const ekle=(ad,tip,k,oz)=>{ if(!k||!ilde(k)) return false; k=[+k[0].toFixed(5),+k[1].toFixed(5)];
    if(hepsi().some(n=>km(n.k,k)<(oz?0.12:0.35))) return false; yeni.push({ad,tip,k,tr:1}); return true; };
  const icNokta=(h,q)=>{ // kıyı köşesini su içine 30-60 m kaydır
    for(const m of [0.0004,0.0008]) for(let a=0;a<8;a++){ const c=[q[0]+Math.sin(a*Math.PI/4)*m,q[1]+Math.cos(a*Math.PI/4)*m*1.3];
      let ic=false; h.forEach(r=>{ if(pip(c,r)) ic=!ic; }); if(ic) return c; } return null; };
  v.su.slice().sort((a,b)=>b.A-a.A).forEach(s=>{
    if(s.A<0.03&&!s.ad) return; const r=s.h[0], n=s.A>=5?4:s.A>=1?3:s.A>=0.2?2:1, tip=s.tip+"_kiyi";
    for(let i=0;i<n;i++){ const q=r[Math.floor((i+0.5)*r.length/n)%r.length]; ekle(s.ad,tip,icNokta(s.h,q)); }
  });
  let kd=null; if(v.kiyi.length){ kd=new Dizin(); v.kiyi.forEach(c=>kd.ekle(c,true)); }
  v.ak.forEach(a=>{
    const L=a.c.reduce((s,c)=>{ for(let i=1;i<c.length;i++) s+=km(c[i-1],c[i]); return s; },0);
    if(kd) a.c.forEach(c=>[c[0],c[c.length-1]].forEach(u=>{ const o=kd.enYakin(u,0.5); if(o&&o.d<0.5) ekle(a.ad?a.ad+" ağzı":null,"agiz",u,1); }));
    if(!(a.ad&&L>=2)&&L<15) return;
    const tip=a.tip==="canal"?"kanal":"irmak", n=Math.min(4,Math.max(1,Math.round(L/25)));
    const uzun=a.c.slice().sort((x,y)=>y.length-x.length);
    for(let i=0;i<n;i++){ const c=uzun[i%uzun.length]; ekle(a.ad,tip,c[Math.floor((i+1)*c.length/(n+1))%c.length]); }
  });
  v.nk=v.nk.concat(yeni);
}
async function indir(il){ return isle(await getir(sorgu(il)),il); }
function veriEkle(p,v){
  const il=ILP[p];
  if(v.kiyi.length){ v.kiyi.forEach(c=>OSM_KIYI.ekle(c,true)); KAPSAM.push([il.b[0]-.03,il.b[1]-.03,il.b[2]+.03,il.b[3]+.03]); }
  v.su.forEach(s=>SU.push(Object.assign({},s,{p,b:kutuHesap([].concat(...s.h))})));
  v.ak.forEach(a=>{ const L=a.c.reduce((s,c)=>{ let x=0; for(let i=1;i<c.length;i++) x+=km(c[i-1],c[i]); return s+x; },0); AKAR.push(Object.assign({},a,{p,L,b:kutuHesap([].concat(...a.c))})); });
  v.nk=v.nk.filter(n=>NK_AD[n.tip]); v.nk.forEach(n=>NOKTA.push(Object.assign({},n,{p})));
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
      if(!secim.includes(p)){ if(YUK[p]===kayit) delete YUK[p]; olay(); return; }
      kayit.durum="hazir"; kayit.veri=v; veriEkle(p,v);
    }catch(e){ kayit.durum="hata"; kayit.hata=(e&&e.name==="AbortError")?"Zaman aşımı":String(e&&e.message||e); }
    olay();
  })();
  return kayit.soz;
}
function veriSil(p){ // yeniden yüklemede eskisini çıkar (kıyı dizini yeniden kurulur)
  for(const A of [SU,AKAR,NOKTA]) for(let i=A.length-1;i>=0;i--) if(A[i].p===p) A.splice(i,1);
  if(K_ILK[p]){ K_ILK[p].forEach(([l,g])=>{ g.removeLayer(l); const i=KIYI_L.indexOf(l); if(i>=0) KIYI_L.splice(i,1); }); delete K_ILK[p]; }
  for(let i=NK_M.length-1;i>=0;i--) if(NK_M[i].p===p){ if(K.trNokta) K.trNokta.grup.removeLayer(NK_M[i].m); NK_M.splice(i,1); }
}
// Seçimden çıkan illerin verisi bellekten atılır (cihazdaki kayıt kalır, tekrar seçilince hemen gelir)
function bosalt(){
  let degisti=false;
  Object.keys(YUK).forEach(k=>{ const p=+k; if(secim.includes(p)) return; const y=YUK[p]; if(y.durum==="yukleniyor") return; veriSil(p); delete YUK[p]; degisti=true; });
  if(!degisti) return; OSM_KIYI=new Dizin(); KAPSAM.length=0;
  Object.keys(YUK).forEach(k=>{ const y=YUK[k]; if(y.durum!=="hazir"||!y.veri.kiyi.length) return; const il=ILP[k]; y.veri.kiyi.forEach(c=>OSM_KIYI.ekle(c,true)); KAPSAM.push([il.b[0]-.03,il.b[1]-.03,il.b[2]+.03,il.b[3]+.03]); });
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
const YAPAY=new Set(["breakwater","pier","groyne","marina","liman"]);
function yakinNokta(p,maxKm){ let en=null,ed=maxKm; const g=maxKm/80; NOKTA.forEach(n=>{ if(!YAPAY.has(n.tip)||Math.abs(n.k[0]-p[0])>g||Math.abs(n.k[1]-p[1])>g*1.3) return; const d=km(p,n.k); if(d<ed){ed=d;en=n;} }); return en?Object.assign({d:ed},en):null; }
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
  return Object.assign(tem,{tip:"deniz",kiyiKm:k.d==null?99:k.d,kNokta:k.nokta,nx:k.nx,ny:k.ny,bolge,hab:yn?"yapay":null,
    nehirKm:ag?ag.d:null,nehir:ag&&ag.ad,kaba:k.kaynak!=="osm"});
}
function normal(p){ const k=kiyiBul(p); if(!k||k.d==null) return null; const yon=(Math.atan2(k.nx,k.ny)*180/Math.PI+360)%360; return {i:null,d:k.d,nokta:k.nokta,nx:k.nx,ny:k.ny,yon}; }

// --- harita katmanları ---
let rCanvas=null; const K_ILK={};
const SU_RENK={gol:"#0891b2",baraj:"#2563eb",golet:"#3b82f6",lagun:"#0d9488"};
const NK_AD={breakwater:"Mendirek",pier:"İskele",groyne:"Mahmuz (dalgakıran)",balik:"Balık tutma yeri",marina:"Marina",liman:"Liman",burun:"Burun",
  gol_kiyi:"Göl kıyısı",baraj_kiyi:"Baraj gölü kıyısı",golet_kiyi:"Gölet kıyısı",lagun_kiyi:"Lagün kıyısı",irmak:"Irmak kıyısı",kanal:"Kanal kıyısı",agiz:"Irmak ağzı"};
const NK_TATLI=new Set(["gol_kiyi","baraj_kiyi","golet_kiyi","lagun_kiyi","irmak","kanal"]);
const nkRenk=t=>t==="balik"?"#16a34a":t==="agiz"?"#b7791f":NK_TATLI.has(t)?"#2563eb":"#0a8294";
const NK_ONCELIK={balik:0,agiz:1,baraj_kiyi:2,gol_kiyi:2,burun:3,breakwater:3,marina:4,liman:4,pier:4,irmak:5,lagun_kiyi:5,golet_kiyi:6,kanal:6,groyne:7};
function rc(){ return rCanvas||(rCanvas=L.canvas({pane:"tatli",padding:.3})); }
// --- Kıyı çizgisi: deniz tarafında yumuşak parıltı + koyu hale + ince açık çizgi; kalınlık yakınlığa göre ---
let rKiyi=null; const KIYI_L=[];
function rk(){ return rKiyi||(rKiyi=L.canvas({pane:"kiyicizgi",padding:.4,tolerance:0})); }
function kiyiAgirlik(z){ return z<=7?[0,1.6,.7]:z<=9?[3,2.4,1]:z<=11?[6,3,1.25]:z<=13?[9,3.6,1.5]:[13,4.4,1.9]; }
function kiyiKatman(c){
  const [g,h,l]=kiyiAgirlik(typeof harita!=="undefined"&&harita?harita.getZoom():9), o={renderer:rk(),interactive:false,lineCap:"round",lineJoin:"round",smoothFactor:.6};
  const a=[L.polyline(c,Object.assign({color:"#7dd3fc",weight:g,opacity:g?.16:0},o)),
           L.polyline(c,Object.assign({color:"#04121c",weight:h,opacity:.6},o)),
           L.polyline(c,Object.assign({color:"#f1f9fc",weight:l,opacity:.97},o))];
  a.forEach((x,i)=>{ x._kk=i; KIYI_L.push(x); }); return a;
}
function kiyiStil(){ if(typeof harita==="undefined"||!harita) return; const w=kiyiAgirlik(harita.getZoom());
  for(const x of KIYI_L) if(x._map) x.setStyle({weight:w[x._kk],opacity:x._kk===0?(w[0]?.16:0):x._kk===1?.6:.97}); }
// OSM kıyı yolları uç uca bağlı küçük parçalar: tek çizgide birleştir (eklem yerlerinde kesik ve düğüm görünmesin)
function kiyiBirlestir(cz){
  const ak=x=>x[0].toFixed(6)+","+x[1].toFixed(6), bas=new Map(), kul=new Set(), out=[];
  cz.forEach((c,i)=>{ if(c.length>1) bas.set(ak(c[0]),i); });
  cz.forEach((c,i)=>{ if(kul.has(i)||c.length<2) return; kul.add(i); let h=c.slice(), j;
    while((j=bas.get(ak(h[h.length-1])))!=null&&!kul.has(j)){ kul.add(j); h=h.concat(cz[j].slice(1)); }
    out.push(h); });
  return out;
}
function katmanKur(){
  if(typeof harita==="undefined"||!harita) return;
  K.trIl={ad:"İl sınırları",alt:"Seçili iller vurgulanır",renk:"#f8fafc",acik:true,grup:L.layerGroup()};
  K.trSu={ad:"Türkiye iç suları",alt:"Göl, baraj, gölet, kanal, ırmak",renk:"#0891b2",acik:true,grup:L.layerGroup()};
  K.trNokta={ad:"Balık tutma noktaları",alt:"Seçili il · deniz, göl, baraj, ırmak",renk:"#0a8294",acik:true,grup:L.layerGroup()};
  K.trSu.temel=L.layerGroup().addTo(K.trSu.grup);
  NE_GOL.forEach(g=>{ if(g.b[0]>40.9&&g.b[1]>34.1&&g.b[3]<38.2&&g.b[2]<42.2) return; L.polygon(g.h,{renderer:rc(),color:"#bfe3ff",weight:1,fillColor:SU_RENK[g.tip]||"#0891b2",fillOpacity:.55,interactive:false}).addTo(K.trSu.temel); });
  NE_NEHIR.forEach(n=>n.c.forEach(c=>L.polyline(c,{renderer:rc(),color:"#38bdf8",weight:2,opacity:.8,interactive:false}).addTo(K.trSu.temel)));
  ilSinirCiz(); setTimeout(gorunurlukGuncelle,0);
}
function ilSinirCiz(){
  if(!K||!K.trIl) return; const g=K.trIl.grup; g.clearLayers();
  secim.forEach(p=>{ const i=ILP[p]; L.polygon(i.halka,{renderer:rc(),color:"#2dd4bf",weight:1.4,opacity:.75,dashArray:"6 5",fill:false,interactive:false}).addTo(g); });
}
// Yalnızca seçili illerin verisi görünür; seçim yoksa hiçbir ilin verisi görünmez (yalnız genel su katmanı)
const gorunur=p=>secim.includes(+p);
const TUM_ZOOM=9; // Tüm Türkiye seçiliyken illerin ayrıntılı verisi bu yakınlıktan itibaren, yalnız ekrandaki iller için indirilir
const kurGizli=()=>!secim.some(p=>KURATOR.includes(p));
function gorunurlukGuncelle(){
  if(!K||!K.trSu) return;
  Object.keys(K_ILK).forEach(p=>{ const v=gorunur(p); K_ILK[p].forEach(([l,g])=>{ if(v) g.addLayer(l); else g.removeLayer(l); }); });
  const temel=!secim.length||(tumSecili()&&typeof harita!=="undefined"&&harita&&harita.getZoom()<TUM_ZOOM);
  if(temel) K.trSu.grup.addLayer(K.trSu.temel); else K.trSu.grup.removeLayer(K.trSu.temel);
  if(K.kiyi&&K.kiyi.kur){ if(kurGizli()) K.kiyi.grup.removeLayer(K.kiyi.kur); else K.kiyi.grup.addLayer(K.kiyi.kur); }
  if(typeof katmanListesi==="function") try{ katmanListesi(); }catch(e){}
  zoomUygula();
}
// Kıyı verisi il kutusundan geldiği için komşu il ve adaları da içerir; haritada yalnızca ilin kendi sahil şeridi çizilir
function ilKiyisi(il,cizgiler){
  const halkalar=il.halka.map(r=>r.concat([r[0]]));
  const icinde=q=>{ if(!kutuda(q,il.b,.03)) return false; if(il.halka.some(r=>pip(q,r))) return true; return halkalar.some(r=>cizgiUz(q,r)<1.5); };
  const out=[];
  cizgiler.forEach(c=>{ let cur=[]; c.forEach(q=>{ if(icinde(q)) cur.push(q); else { if(cur.length>1) out.push(cur); cur=[]; } }); if(cur.length>1) out.push(cur); });
  return out;
}
// Noktalar her yakınlıkta görünür; üst üste binmesin diye ekranda ~34 px'e bir nokta (önemliler önce)
const NK_M=[]; let zt=null;
function zoomUygula(){ clearTimeout(zt); zt=setTimeout(noktaSeyrelt,60); }
function noktaSeyrelt(){
  if(typeof harita==="undefined"||!harita||!K.trNokta) return; const g=K.trNokta.grup;
  if(!K.trNokta.acik){ g.clearLayers(); return; }
  const z=harita.getZoom(), hucre=z>=14?0:z>=12?22:34, dolu=new Set(), b=harita.getBounds().pad(.3);
  NK_M.forEach(o=>{ let goster=gorunur(o.p)&&b.contains(o.m.getLatLng());
    if(goster&&hucre){ const pt=harita.project(o.m.getLatLng(),z), a=Math.floor(pt.x/hucre)+":"+Math.floor(pt.y/hucre); if(dolu.has(a)) goster=false; else dolu.add(a); }
    if(goster) g.addLayer(o.m); else g.removeLayer(o.m); });
}
function noktaIkon(t){ return L.divIcon({className:"",html:'<div class="pin pin-k" style="background:'+nkRenk(t)+'"><svg viewBox="0 0 24 24"><use href="#i-olta"/></svg></div>',iconSize:[24,24],iconAnchor:[12,24]}); }
function katmanEkle(p,v){
  if(!K||!K.trSu) return; const l=K_ILK[p]=[], vis=gorunur(p);
  const ekle=(lay,g)=>{ l.push([lay,g]); if(vis) g.addLayer(lay); };
  v.su.forEach(s=>ekle(L.polygon(s.h,{renderer:rc(),color:"#bfe3ff",weight:1,opacity:.9,fillColor:SU_RENK[s.tip]||"#0891b2",fillOpacity:.55,fillRule:"evenodd",interactive:false}),K.trSu.grup));
  v.ak.forEach(a=>{ const can=a.tip==="canal"; a.c.forEach(c=>ekle(L.polyline(c,{renderer:rc(),color:can?"#93c5fd":"#38bdf8",weight:can?1.6:2,opacity:.9,dashArray:can?"5 3":null,interactive:false}),K.trSu.grup)); });
  if(v.kiyi.length&&K.kiyi) ilKiyisi(ILP[p],kiyiBirlestir(v.kiyi)).forEach(c=>kiyiKatman(c).forEach(x=>ekle(x,K.kiyi.grup)));
  v.nk.forEach(n=>{ const m=L.marker(n.k,{icon:noktaIkon(n.tip),bubblingMouseEvents:false,title:(n.ad||NK_AD[n.tip]||"")});
    m.on("click",e=>{ L.DomEvent.stop(e); if(typeof haritaTik==="function") haritaTik(L.latLng(n.k[0],n.k[1]),{nokta:n}); }); NK_M.push({m,p,n,pr:(NK_ONCELIK[n.tip]!=null?NK_ONCELIK[n.tip]:8)-(n.ad?.5:0)}); });
  NK_M.sort((a,b)=>a.pr-b.pr); zoomUygula();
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

// Sinop–Samsun–Ordu ayrıntılı verisi için: nokta hangi ile ait (yalnız bu üç il arasında)
const kurOn=new Map();
function kurIl(q,maxKm){ const a=(+q[0]).toFixed(3)+","+(+q[1]).toFixed(3); if(kurOn.has(a)) return kurOn.get(a);
  let en=null,ed=maxKm||25; for(const p of KURATOR){ const i=ILP[p]; if(i.halka.some(r=>pip(q,r))){ en=p; break; } }
  if(en==null) for(const p of KURATOR){ ILP[p].halka.forEach(r=>{ if(!kutuda(q,ILP[p].b,.4)) return; const d=cizgiUz(q,r.concat([r[0]])); if(d<ed){ed=d;en=p;} }); }
  kurOn.set(a,en); return en; }
function kurParcala(c,maxKm){ const o={}; let cur=[],cp;
  c.forEach(q=>{ const p=kurIl(q,maxKm); if(p!==cp){ if(cur.length>1&&cp!=null) (o[cp]=o[cp]||[]).push(cur); cur=cur.length&&p!=null&&cp!=null?[cur[cur.length-1]]:[]; cp=p; } cur.push(q); });
  if(cur&&cur.length>1&&cp!=null) (o[cp]=o[cp]||[]).push(cur); return o; }

return {IL,ILP,kurIl,kurParcala,gorunur,NK_TATLI,kiyiKatman,kiyiStil,kiyiBirlestir,IL_ADA,KURATOR,DENIZ_AD,HAVZA_AD,NE_GOL,KARA,
  ilBul,ilYakin,denizBolgesi,sinifla,normal,kiyiBul,karadaNE,suBul,
  get secim(){ return secim.slice(); }, secimAyarla(l){ secim=[...new Set(l.map(Number))].filter(p=>ILP[p]).sort((a,b)=>a-b); secimKaydet(); bosalt(); ilSinirCiz(); gorunurlukGuncelle(); olay(); },
  secimBolge,ilBolge,turBolgede,secimEtiket,tumSecili,TUM_ZOOM,
  ilYukle,yuklu,yukleniyor,durum:p=>YUK[p]||null,ilOzet,
  katmanKur,ilSinirCiz,gorunurlukGuncelle,zoomUygula,kurGizli,SU_RENK,NK_AD,NOKTA,SU,AKAR,yakinNokta,
  kutu:kutuHesap,pip,km
};
})();

/* ---------- İl seçme kutusu (sade: yalnızca il adları) ---------- */
const TR_UI=(()=>{
let taslak=new Set(), ara="";
const SIRA=TR.IL.slice().sort((a,b)=>a.ad.localeCompare(b.ad,"tr"));
// Bulunduğun il listenin başında (konum izni varsa panel açılınca alınır, son il cihazda saklanır)
let konumIl=(()=>{ try{ const v=+localStorage.getItem("kiyi_konum_il"); return TR.ILP[v]?v:null; }catch(e){ return null; } })();
function konumIlBul(){
  if(!navigator.geolocation) return;
  const al=()=>navigator.geolocation.getCurrentPosition(x=>{ const il=TR.ilYakin([x.coords.latitude,x.coords.longitude],30); if(!il||il.p===konumIl) return;
    konumIl=il.p; try{ localStorage.setItem("kiyi_konum_il",String(il.p)); }catch(e){} ciz(); },()=>{},{maximumAge:15*6e4,timeout:8000});
  if(navigator.permissions&&navigator.permissions.query) navigator.permissions.query({name:"geolocation"}).then(d=>{ if(d.state!=="denied") al(); },al); else al();
}
function satir(i,konum){
  const d=TR.durum(i.p), hata=taslak.has(i.p)&&d&&d.durum==="hata";
  return '<label class="ilp-satir'+(konum?' ilp-konum':'')+'"><input type="checkbox" value="'+i.p+'"'+(taslak.has(i.p)?" checked":"")+'><span class="ilp-ad">'+esc(i.ad)+'</span>'
    +(konum?'<small>📍 Bulunduğun il</small>':'')+(hata?'<button class="ilp-tekrar" data-yukle="'+i.p+'">⚠ Tekrar dene</button>':'')+'</label>';
}
function liste(){
  const q=ara.trim().toLocaleLowerCase("tr");
  const l=SIRA.filter(i=>!q||i.ad.toLocaleLowerCase("tr").includes(q)), ki=konumIl!=null?l.find(i=>i.p===konumIl):null;
  return (ki?satir(ki,true):'')+liste2(q,ki?l.filter(i=>i!==ki):l,!l.length);
}
function liste2(q,l,bos){
  return (q?'':'<label class="ilp-satir"><input type="checkbox" data-tum'+(taslak.size===TR.IL.length?" checked":"")+'><span class="ilp-ad"><b>Tüm Türkiye</b></span></label>')
    +l.map(i=>satir(i,false)).join("")
    +(!bos?"":'<div class="soluk kucuk" style="padding:10px">Eşleşen il yok</div>');
}
function ciz(){ const p=document.getElementById("il-panel"); if(!p) return; p.querySelector(".ilp-liste").innerHTML=liste(); }
function uygula(){ TR.secimAyarla([...taslak]); etiket(); panel(false); git(); yukleSirayla(TR.secim);
  try{ aktifTurlerCiz(); }catch(e){} try{ turlerCiz(); }catch(e){} try{ ntIlDoldur(); neTutulur(); }catch(e){} }
function git(){
  if(typeof harita==="undefined"||!harita) return; const s=TR.secim;
  harita.invalidateSize(); const bo=harita.getSize(); if(bo.x<50||bo.y<50){ setTimeout(git,250); return; }
  if(!s.length){ harita.fitBounds([[35.85,25.9],[42.1,44.8]]); return; }
  const b=[90,180,-90,-180]; s.forEach(p=>{ const k=TR.ILP[p].b; b[0]=Math.min(b[0],k[0]); b[1]=Math.min(b[1],k[1]); b[2]=Math.max(b[2],k[2]); b[3]=Math.max(b[3],k[3]); });
  harita.fitBounds([[b[0],b[1]],[b[2],b[3]]],{padding:[20,20]});
}
// 81 ilin hepsi birden indirilmez: Tüm Türkiye seçiliyken yalnız ekrandaki iller, il ölçeğine yaklaşınca yüklenir
let tumDinle=false;
function gorunenYukle(){
  if(!TR.tumSecili()||typeof harita==="undefined"||!harita) return;
  TR.gorunurlukGuncelle(); if(harita.getZoom()<TR.TUM_ZOOM) return;
  const b=harita.getBounds(), l=TR.IL.filter(i=>{ const k=i.b, d=TR.durum(i.p); return !TR.yuklu(i.p)&&!(d&&d.durum==="hata")&&b.intersects([[k[0],k[1]],[k[2],k[3]]]); }).map(i=>i.p);
  if(l.length) yukleSirayla(l,true);
}
async function yukleSirayla(l,ekran){
  if(!ekran&&TR.tumSecili()){ if(!tumDinle&&typeof harita!=="undefined"&&harita){ tumDinle=true; harita.on("moveend",gorunenYukle); } return gorunenYukle(); }
  for(const p of l){ if(TR.secim.includes(p)&&!TR.yuklu(p)) await TR.ilYukle(p); } }
function etiket(){
  const e=document.getElementById("il-etiket"); const sc=TR.secim;
  const yuk=sc.some(p=>TR.yukleniyor(p)), hata=sc.some(p=>{ const d=TR.durum(p); return d&&d.durum==="hata"; });
  if(e) e.innerHTML=(yuk?'<span class="donen"></span> ':hata?'⚠ ':'')+esc(TR.secimEtiket());
  const b=document.querySelector("#bolge-sec [data-il]"); if(b){ b.classList.toggle("secili",!!sc.length); b.title=hata?"Bir ilin verisi alınamadı; tekrar denemek için aç":"İl seç"; }
}
function panel(ac){
  let p=document.getElementById("il-panel");
  if(ac===false||(ac==null&&p&&!p.hidden)){ if(p) p.hidden=true; return; }
  if(!p){
    p=document.createElement("div"); p.id="il-panel"; p.setAttribute("role","dialog"); p.setAttribute("aria-label","İl seç");
    p.innerHTML='<div class="ilp-bas"><b>İl seç</b><button class="ilp-kapat" aria-label="Kapat">✕</button></div><div class="ilp-govde"><input id="ilp-ara" type="search" placeholder="İl ara" autocomplete="off"><div class="ilp-liste"></div></div><div class="ilp-ayak"><button class="ilp-temizle ikincil">Temizle</button><button class="ilp-uygula">Göster</button></div>';
    document.getElementById("harita").parentNode.appendChild(p); if(window.L){ L.DomEvent.disableClickPropagation(p); L.DomEvent.disableScrollPropagation(p); }
    p.querySelector("#ilp-ara").addEventListener("input",e=>{ ara=e.target.value; ciz(); });
    p.addEventListener("click",e=>{ const b=e.target.closest("button"); if(!b) return;
      if(b.classList.contains("ilp-kapat")) return panel(false);
      if(b.classList.contains("ilp-uygula")) return uygula();
      if(b.classList.contains("ilp-temizle")){ taslak.clear(); return ciz(); }
      if(b.dataset.yukle){ e.preventDefault(); TR.ilYukle(+b.dataset.yukle,true); } });
    p.addEventListener("change",e=>{ const c=e.target; if(c.type!=="checkbox") return;
      if(c.dataset.tum!=null){ taslak=c.checked?new Set(TR.IL.map(i=>i.p)):new Set(); return ciz(); }
      const v=+c.value; c.checked?taslak.add(v):taslak.delete(v); const t=p.querySelector("[data-tum]"); if(t) t.checked=taslak.size===TR.IL.length; });
  }
  taslak=new Set(TR.secim); ara=""; p.querySelector("#ilp-ara").value=""; p.hidden=false; ciz(); konumIlBul();
}
window.addEventListener("tr-veri",()=>{ etiket(); const p=document.getElementById("il-panel"); if(p&&!p.hidden) ciz(); });
return {panel,etiket,git,yukleSirayla};
})();
