/* Kıyı Atlası · ekler (v54)
   Telefonda alttan açılan bilgi kartı, tek dokunuşla tutuş, arama, av noktası kümeleri,
   Bugün kartı (av skoru, güneş/ay saatleri), Kurallar, av günlüğü istatistikleri,
   Denizdeyim güvenlik kartı ve sıcak noktalar katmanı.
   index.html'deki ana betikten ÖNCE yüklenir; yalnız fonksiyon tanımlar.
   Ana betik basla() sonunda ekBasla()'yı çağırır. */
"use strict";

const mobilMi=()=>window.matchMedia("(max-width:860px)").matches;
const ikiHane=n=>String(n).padStart(2,"0");
const saatYaz=d=>ikiHane(d.getHours())+":"+ikiHane(d.getMinutes());
function kmArasi(a,b){ const r=Math.PI/180, x=(b[1]-a[1])*r*Math.cos((a[0]+b[0])/2*r), y=(b[0]-a[0])*r; return Math.hypot(x,y)*6371; }
const sadeYazi=s=>String(s||"").toLocaleLowerCase("tr").replace(/[çğıöşüâîû]/g,c=>({ç:"c",ğ:"g",ı:"i",ö:"o",ş:"s",ü:"u",â:"a",î:"i",û:"u"}[c]));

function ekBasla(){
  if(window.L&&harita){
    if(mobilMi()) L.Popup.prototype.options.autoPan=false; // kart alttan açılır; harita kendiliğinden kaymasın
    altKartKur(); isiKur(); favKur(); olcumKur(); ruzgarOkKur(); katmanListesi();
    ["mobil-konum","konum-btn"].forEach(id=>{ const e=document.getElementById(id); if(e) e.addEventListener("click",pusulaBaslat); });
    setInterval(()=>{ if(PUSULA.acik) pusulaCiz(); },1000);
  }
  const b=document.getElementById("hizli-tutus"); if(b) b.addEventListener("click",hizliTutus);
  const y=document.getElementById("f-yer-degis"); if(y) y.addEventListener("click",()=>{ document.getElementById("modal-tutus").classList.remove("acik"); secimModuAc(); });
  const a=document.getElementById("ara-ac"); if(a) a.addEventListener("click",araAc);
  denizdeyimDenetle(); setInterval(denizdeyimDenetle,60000);
}

/* ============ Alttan açılan bilgi kartı (telefonda harita açılır pencereleri yerine) ============ */
const AK={el:null,govde:null,popup:null};
function altKartKur(){
  const d=document.createElement("div"); d.id="alt-kart"; d.className="alt-kart"; d.hidden=true;
  d.setAttribute("role","dialog"); d.setAttribute("aria-label","Nokta bilgisi");
  d.innerHTML='<div class="ak-tutamak" title="Büyüt / küçült"><i></i></div><button type="button" class="ak-kapat" aria-label="Kartı kapat">✕</button><div class="ak-govde"></div>';
  document.getElementById("gorunum-harita").appendChild(d); AK.el=d; AK.govde=d.querySelector(".ak-govde");
  L.DomEvent.disableClickPropagation(d); L.DomEvent.disableScrollPropagation(d);
  d.querySelector(".ak-kapat").addEventListener("click",()=>harita.closePopup());
  // tutamaktan aşağı çek: kapat · yukarı çek ya da dokun: büyüt/küçült
  const t=d.querySelector(".ak-tutamak"); let y0=null,dy=0;
  t.addEventListener("touchstart",e=>{ y0=e.touches[0].clientY; dy=0; d.style.transition="none"; },{passive:true});
  t.addEventListener("touchmove",e=>{ if(y0==null) return; dy=e.touches[0].clientY-y0; if(dy>0) d.style.transform="translateY("+dy+"px)"; },{passive:true});
  t.addEventListener("touchend",()=>{ d.style.transition=""; d.style.transform=""; if(dy>70) harita.closePopup(); else if(dy<-30) d.classList.add("buyuk"); else if(Math.abs(dy)<6) d.classList.toggle("buyuk"); y0=null; });
  t.addEventListener("click",e=>{ if(e.pointerType==="mouse") d.classList.toggle("buyuk"); });
  harita.on("popupopen",e=>{
    if(!mobilMi()) return;
    const p=e.popup, c=p._contentNode; if(!c||!p._container) return;
    AK.popup=p; AK.govde.innerHTML=""; AK.govde.appendChild(c); p._container.style.display="none";
    d.className="alt-kart "+(p.options.className||""); d.hidden=false; AK.govde.scrollTop=0; document.body.classList.add("kart-acik");
    requestAnimationFrame(()=>d.classList.add("acik"));
    // dokunulan nokta kartın altında kalmasın
    setTimeout(()=>{ if(AK.popup!==p) return; const pt=harita.latLngToContainerPoint(p.getLatLng()), h=harita.getSize().y, kh=d.offsetHeight;
      if(pt.y>h-kh-24) harita.panBy([0,pt.y-(h-kh)/2],{animate:true}); },80);
  });
  harita.on("popupclose",e=>{
    if(AK.popup!==e.popup) return; AK.popup=null; d.classList.remove("acik","buyuk");
    setTimeout(()=>{ if(!AK.popup){ d.hidden=true; AK.govde.innerHTML=""; document.body.classList.remove("kart-acik"); } },220);
  });
  window.addEventListener("hashchange",()=>{ if(AK.popup&&location.hash&&location.hash!=="#harita") harita.closePopup(); });
}

/* ============ Tek dokunuşla tutuş: bulunduğun yer + o anki hava ============ */
function hizliTutus(){
  const b=document.getElementById("hizli-tutus");
  const haritadan=m=>{ haritaNotu(m||"Konum alınamadı. Tutuş yerini haritada seç."); secimModuAc(); };
  if(!navigator.geolocation) return haritadan();
  b&&b.classList.add("bekliyor");
  navigator.geolocation.getCurrentPosition(p=>{
    b&&b.classList.remove("bekliyor");
    secilenKonum=[+p.coords.latitude.toFixed(5),+p.coords.longitude.toFixed(5)];
    tutusModalAc();
    document.getElementById("tutus-konum").textContent=secilenKonum[0]+", "+secilenKonum[1]+" · bulunduğun yer (±"+Math.round(p.coords.accuracy)+" m)";
  },e=>{ b&&b.classList.remove("bekliyor"); haritadan(e&&e.code===1?"Konum izni yok. Tutuş yerini haritada seç.":null); },
  {enableHighAccuracy:true,timeout:10000,maximumAge:60000});
}
// Kayda eklenen hava özeti (yakındaki canlı veri varsa)
function havaAnlik(k){
  if(!sonHava||!sonHava.f||!k||kmArasi(sonHava.yer.k,k)>30) return null;
  const c=sonHava.f.current, mc=sonHava.m&&sonHava.m.current||{}, ay=ayEvresi(Date.now());
  return {r:Math.round(c.wind_speed_10m),y:yonAdi(c.wind_direction_10m),d:mc.wave_height!=null?+mc.wave_height.toFixed(1):null,b:Math.round(c.pressure_msl),ay:ay.ad.split(" (")[0]};
}

/* ============ Arama: il, av noktası, göl/baraj, balık türü ============ */
function araAc(){
  let p=document.getElementById("ara-panel");
  if(!p){
    p=document.createElement("div"); p.id="ara-panel"; p.className="ara-panel"; p.setAttribute("role","dialog"); p.setAttribute("aria-label","Ara");
    p.innerHTML='<div class="ara-ust"><svg class="ik"><use href="#i-ara"/></svg><input type="search" id="ara-kutu" placeholder="İl, nokta, göl ya da balık ara" autocomplete="off" enterkeyhint="search"><button type="button" class="ara-kapat">Vazgeç</button></div><div class="ara-sonuc" id="ara-sonuc"></div>';
    document.body.appendChild(p);
    const k=p.querySelector("input"); let zt=null;
    k.addEventListener("input",()=>{ clearTimeout(zt); zt=setTimeout(()=>araSonuc(k.value),120); });
    k.addEventListener("keydown",e=>{ if(e.key==="Enter"){ const ilk=p.querySelector(".ara-oge"); if(ilk) ilk.click(); } if(e.key==="Escape") araKapat(); });
    p.querySelector(".ara-kapat").addEventListener("click",araKapat);
    p.addEventListener("click",e=>{ const o=e.target.closest(".ara-oge"); if(o) araSec(o.dataset.tip,o.dataset.i); });
  }
  p.hidden=false; document.body.classList.add("ara-modu");
  const k=p.querySelector("input"); k.value=""; araSonuc(""); setTimeout(()=>k.focus(),30);
}
function araKapat(){ const p=document.getElementById("ara-panel"); if(p) p.hidden=true; document.body.classList.remove("ara-modu"); }
let ARA=[];
function araSonuc(q){
  const s=sadeYazi(q.trim()), kutu=document.getElementById("ara-sonuc");
  if(s.length<2){ const fl=favoriler(); ARA=fl.map(f=>({tip:"fav",ad:f.ad,alt:"★ Favori nokta",o:f}));
    kutu.innerHTML=(fl.length?'<p class="ara-bas">★ Favori noktalarım</p>'+ARA.map((r,i)=>'<button type="button" class="ara-oge" data-tip="fav" data-i="'+i+'"><b>'+esc(r.ad)+'</b><small>'+r.alt+'</small></button>').join(""):'')
      +'<p class="ara-ipucu">En az iki harf yaz. Örnek: <b>Sinop</b>, <b>Kurupelit</b>, <b>Altınkaya</b>, <b>levrek</b>.</p>'; return; }
  const eslesir=a=>sadeYazi(a).includes(s), once=(a)=>sadeYazi(a).startsWith(s)?0:1;
  const iller=TR.IL.filter(i=>eslesir(i.ad)).sort((a,b)=>once(a.ad)-once(b.ad)).slice(0,5).map(i=>({tip:"il",ad:i.ad,alt:"İl · haritada göster ve seç",o:i}));
  const nk=NOKTALAR.filter(n=>eslesir(n.ad)).slice(0,6).map(n=>({tip:"nokta",ad:n.ad,alt:n.il+" · "+(n.tatli?"tatlı su noktası":"av noktası"),o:n}));
  const trn=(TR.NOKTA||[]).filter(n=>n.ad&&eslesir(n.ad)).slice(0,6).map(n=>({tip:"trnokta",ad:n.ad,alt:(TR.NK_AD[n.tip]||"Nokta")+(n.p&&TR.ILP[n.p]?" · "+TR.ILP[n.p].ad:""),o:n}));
  const su=SULAR.filter(x=>x.ad&&eslesir(x.ad)).slice(0,4).map(x=>({tip:"su",ad:x.ad,alt:"Göl / baraj · Sinop–Ordu",o:x}));
  const tur=TURLER.filter(t=>eslesir(t.ad)||eslesir(t.latin)).slice(0,6).map(t=>({tip:"tur",ad:t.ad,alt:t.latin+(t.tatli?" · tatlı su":" · deniz"),o:t}));
  ARA=iller.concat(nk,trn,su,tur);
  const grup=(ad,l)=>l.length?'<p class="ara-bas">'+ad+'</p>'+l.map(r=>'<button type="button" class="ara-oge" data-tip="'+r.tip+'" data-i="'+ARA.indexOf(r)+'"><b>'+esc(r.ad)+'</b><small>'+esc(r.alt)+'</small></button>').join(""):"";
  kutu.innerHTML=ARA.length?grup("İller",iller)+grup("Av noktaları",nk.concat(trn))+grup("Göller ve barajlar",su)+grup("Balık türleri",tur)
    :'<p class="ara-ipucu">“'+esc(q)+'” için sonuç yok. Ayrıntılı noktalar yalnız yüklenmiş illerde aranır; önce haritadan il seç.</p>';
}
function araSec(tip,i){
  const r=ARA[+i]; if(!r) return; araKapat();
  if(tip==="tur"){ turFiltre="hepsi"; turTumu=true; location.hash="#turler"; turlerCiz();
    setTimeout(()=>{ const k=document.querySelector('.tur-kart[data-tur="'+r.o.id+'"]'); if(k){ k.scrollIntoView({behavior:"smooth",block:"center"}); k.classList.add("vurgula"); setTimeout(()=>k.classList.remove("vurgula"),2200); } },250); return; }
  location.hash="#harita";
  setTimeout(()=>{ if(!harita) return; harita.invalidateSize();
    if(tip==="il"){ const il=r.o; if(!TR.secim.includes(il.p)){ TR.secimAyarla(TR.secim.concat([il.p])); TR_UI.etiket(); TR_UI.yukleSirayla(TR.secim); try{ aktifTurlerCiz(); ntIlDoldur(); }catch(e){} cizildi.delete("turler"); cizildi.delete("ne-tutulur"); }
      harita.fitBounds([[il.b[0],il.b[1]],[il.b[2],il.b[3]]],{padding:[20,20]}); return; }
    if(tip==="su"){ const b=L.latLngBounds([].concat(...r.o.halkalar)); harita.fitBounds(b,{padding:[30,30],maxZoom:14}); return; }
    if(tip==="nokta"&&!TR.gorunur(IL_NO[r.o.il])){ TR.secimAyarla(TR.secim.concat([IL_NO[r.o.il]])); TR_UI.etiket(); TR_UI.yukleSirayla(TR.secim); kurGorunurluk(); cizildi.delete("turler"); cizildi.delete("ne-tutulur"); }
    const k=tip==="nokta"?(r.o.kGercek||r.o.k):r.o.k;
    if(tip==="fav"){ harita.setView(k,16); return; }
    harita.setView(k,15);
    if(tip==="trnokta") setTimeout(()=>haritaTik(L.latLng(k[0],k[1]),{nokta:r.o}),350);
    else setTimeout(()=>{ const m=isaretBul(k); if(m) m.openPopup(); else haritaNotu(r.o.ad); },350);
  },150);
}
function isaretBul(k){ let bul=null; const gez=g=>g.eachLayer(l=>{ if(bul) return; if(l.getLatLng){ const p=l.getLatLng(); if(Math.abs(p.lat-k[0])<1e-6&&Math.abs(p.lng-k[1])<1e-6) bul=l; } else if(l.eachLayer) gez(l); });
  [K.noktalar,K.tatliNokta].forEach(o=>{ if(o&&harita.hasLayer(o.grup)) gez(o.grup); }); return bul; }

/* ============ Sıcak noktalarım: av günlüğündeki tutuşların yoğunluğu (yalnız bu cihazda) ============ */
function isiKur(){
  K.isi={ad:"Sıcak noktalarım",alt:"Av günlüğündeki tutuşlarının yoğunluğu (yalnız sende)",renk:"#ff6b4a",acik:false,grup:L.layerGroup()};
  isiCiz(); katmanListesi();
}
function isiCiz(){
  if(!K.isi) return; K.isi.grup.clearLayers();
  gunluk.forEach(k=>{ if(!k.k) return; const a=Math.max(1,+k.adet||1);
    L.circle(k.k,{radius:320,stroke:false,fillColor:"#ff6b4a",fillOpacity:Math.min(.45,.12+.05*a),interactive:false}).addTo(K.isi.grup);
    L.circle(k.k,{radius:110,stroke:false,fillColor:"#e0402a",fillOpacity:Math.min(.6,.2+.06*a),interactive:false}).addTo(K.isi.grup); });
}
function isiGoster(){ if(!K.isi) return; K.isi.acik=true; katmanListesi(); location.hash="#harita";
  setTimeout(()=>{ const l=gunluk.filter(k=>k.k); if(l.length) harita.fitBounds(L.latLngBounds(l.map(k=>k.k)).pad(.3),{maxZoom:13}); },150); }

/* ============ Güneş ve ay (yaklaşık; ±10 dk) ============ */
function ayKonumu(t,la,lo){
  const r=Math.PI/180, d=t/864e5+2440587.5-2451545.0;
  const L0=(218.316+13.176396*d)*r, M=(134.963+13.064993*d)*r, F=(93.272+13.229350*d)*r;
  const boy=L0+6.289*r*Math.sin(M), en=5.128*r*Math.sin(F), e=23.4397*r;
  const ra=Math.atan2(Math.sin(boy)*Math.cos(e)-Math.tan(en)*Math.sin(e),Math.cos(boy));
  const dec=Math.asin(Math.sin(en)*Math.cos(e)+Math.cos(en)*Math.sin(e)*Math.sin(boy));
  const H=(280.16+360.9856235*d)*r+lo*r-ra, f=la*r;
  return Math.asin(Math.sin(f)*Math.sin(dec)+Math.cos(f)*Math.cos(dec)*Math.cos(H))/r; // yükseklik (derece)
}
// Ay doğuş/batış ve tepe/dip geçişleri; güçlü saatler (solunar halk takvimi) bunlardan çıkar
function aySaatleri(bas,bit,la,lo){
  const adim=10*6e4, olay=[]; let a0=ayKonumu(bas-adim,la,lo), a1=ayKonumu(bas,la,lo);
  for(let t=bas;t<=bit;t+=adim){ const a2=ayKonumu(t+adim,la,lo);
    if(a0<0.13&&a1>=0.13) olay.push({tip:"dogus",t}); if(a0>=0.13&&a1<0.13) olay.push({tip:"batis",t});
    if(a1>a0&&a1>=a2) olay.push({tip:"tepe",t}); if(a1<a0&&a1<=a2) olay.push({tip:"dip",t});
    a0=a1; a1=a2; }
  return olay;
}

/* ============ Av skoru: saat saat 1–5 ============ */
const SKOR_AD=["","Zayıf","Vasat","Orta","İyi","Çok iyi"];
const BUGUN_TUR_ANAHTAR="kiyi_bugun_tur";
const bugunTur=()=>{ const id=depoOku(BUGUN_TUR_ANAHTAR,""); return id?turBul(id):null; };
// Saat saat skor: varsayılan 24 saat; 7 günlük plan için gunSay=7. tur verilirse o türün mevsimi, saat ve dalga tercihi eklenir.
function saatlikSkor(tur,gunSay){
  if(!sonHava||!sonHava.f||!sonHava.f.hourly) return null;
  gunSay=gunSay||1;
  const f=sonHava.f, h=f.hourly, m=sonHava.m&&sonHava.m.hourly, [la,lo]=sonHava.yer.k, icSu=!!sonHava.icSu;
  const simdi=f.current.time.slice(0,13)+":00", i0=Math.max(0,h.time.indexOf(simdi));
  const gun={}; (f.daily&&f.daily.time||[]).forEach((g,i)=>gun[g]={dog:new Date(f.daily.sunrise[i]).getTime(),bat:new Date(f.daily.sunset[i]).getTime()});
  const son=Math.min(h.time.length,i0+24*gunSay);
  const bas=new Date(h.time[i0]).getTime(), bit=new Date(h.time[son-1]).getTime()+36e5, olay=aySaatleri(bas-2*36e5,bit+2*36e5,la,lo);
  const evre=ayEvresi(Date.now());
  const dalgaAl=ts=>{ if(!m||!m.time) return null; const j=m.time.indexOf(ts); return j>=0?m.wave_height[j]:null; };
  const l=[];
  for(let i=i0;i<son;i++){
    const ts=h.time[i], t=new Date(ts).getTime(), g=gun[ts.slice(0,10)], ay=new Date(t).getMonth();
    const w=h.wind_speed_10m[i], gu=h.wind_gusts_10m?h.wind_gusts_10m[i]:null, pr=h.precipitation?h.precipitation[i]:0;
    const dp=(h.pressure_msl[i]!=null&&h.pressure_msl[i-3]!=null)?h.pressure_msl[i]-h.pressure_msl[i-3]:null, dl=icSu?null:dalgaAl(ts);
    let s=2; const n=[]; let tehlike=null, dilim="gece"; // sakin, sıradan bir saat ≈ 3 (Orta)
    if(g){ const o=t+18e5, sd=Math.abs(o-g.dog), sb=Math.abs(o-g.bat);
      if(Math.min(sd,sb)<=90*6e4){ s+=1; dilim=sd<=sb?"safak":"aksam"; n.push([1,dilim==="safak"?"Şafak saatleri":"Gün batımı saatleri"]); }
      else if(o>g.dog&&o<g.bat){ dilim="gunduz"; const sa=new Date(t).getHours(); if(sa>=11&&sa<=15){ s-=.25; n.push([-1,"Öğle saatleri, balık derinde"]); } } }
    if(w!=null){ if(w<20){ s+=.5; n.push([1,"Rüzgâr hafif ("+Math.round(w)+" km/sa)"]); } else if(w>=40){ s-=2; n.push([-1,"Rüzgâr çok sert ("+Math.round(w)+" km/sa)"]); } else if(w>=30){ s-=1; n.push([-1,"Rüzgâr sert ("+Math.round(w)+" km/sa)"]); } }
    if(gu!=null&&gu>=50){ s-=1.5; tehlike="Sert hamle "+Math.round(gu)+" km/sa"; }
    if(dl!=null){ if(dl>=1.5){ s-=1.5; tehlike=tehlike||"Dalga "+fmt(dl,1)+" m"; } else if(dl>=1){ s-=.5; n.push([-1,"Dalga yüksekçe ("+fmt(dl,1)+" m)"]); } else if(dl>=.3){ s+=.5; n.push([1,"Hafif dalga, su hareketli ("+fmt(dl,1)+" m)"]); } }
    if(dp!=null){ if(dp<=-1){ s+=.5; n.push([1,"Basınç düşüyor: cephe öncesi hareket"]); } else if(dp>=1.5){ s+=.25; n.push([1,"Basınç yükseliyor: deniz yatışıyor"]); } }
    if(pr>=2){ s-=.5; n.push([-1,"Kuvvetli yağış"]); }
    const o2=t+18e5, buyuk=olay.some(o=>(o.tip==="tepe"||o.tip==="dip")&&Math.abs(o.t-o2)<=60*6e4), kucuk=olay.some(o=>(o.tip==="dogus"||o.tip==="batis")&&Math.abs(o.t-o2)<=30*6e4);
    if(buyuk){ s+=.75; n.push([1,"Ayın güçlü saati (solunar)"]); } else if(kucuk){ s+=.4; n.push([1,"Ayın ikincil saati (solunar)"]); }
    if(/Yeni ay|Dolunay/.test(ayEvresi(t).ad)) s+=.25;
    let sinir=5;
    if(tur){ // türe özel: mevsim, uygun su, saat ve dalga tercihi
      const ms=tur.a[ay];
      if(!ms){ sinir=1.5; n.push([-1,tur.ad+": mevsimi değil"]); } else if(ms===2){ s+=.5; n.push([1,tur.ad+": tam mevsimi"]); } else s-=.25;
      if(!!tur.tatli!==icSu){ sinir=Math.min(sinir,1.5); n.push([-1,tur.tatli?"Bu tür tatlı su türü, nokta deniz":"Bu tür deniz türü, nokta iç su"]); }
      const ts2=(tur.saat||{})[dilim]; if(ts2!=null){ s+=(ts2-1)*.5; if(ts2===2) n.push([1,tur.ad+" bu saatleri sever"]); if(ts2===0) n.push([-1,tur.ad+" bu saatlerde az yem alır"]); }
      if(dl!=null&&tur.dalga){ const dv=tur.dalga[dl<.4?"sakin":dl<1.2?"orta":"dalgali"]||0; s+=dv*.3; if(dv>=2) n.push([1,"Deniz durumu "+tur.ad+" için ideal"]); if(dv<0) n.push([-1,"Deniz durumu "+tur.ad+" için dezavantaj"]); }
    }
    s=Math.max(1,Math.min(sinir,5,s)); if(tehlike) s=Math.min(s,1.5);
    l.push({ts,t,saat:ts.slice(11,16),gun:ts.slice(0,10),s:Math.round(s*2)/2,n,tehlike,w,gu,dl});
  }
  return {l:l.slice(0,24),hepsi:l,olay,evre,gun,icSu,tur};
}
function enIyiPencere(l){ let en=null; for(let i=0;i+1<l.length;i++){ if(l[i].tehlike||l[i+1].tehlike) continue; const o=(l[i].s+l[i+1].s)/2; if(!en||o>en.o) en={i,o}; } return en; }
const GUN_KISA=["Paz","Pzt","Sal","Çar","Per","Cum","Cmt"];
// 7 günlük plan: her gün için gündüz ve alacakaranlık saatlerinden en iyi iki saatlik pencere
function haftaKart(sk){
  const gunler={}; sk.hepsi.forEach(x=>{ (gunler[x.gun]=gunler[x.gun]||[]).push(x); });
  const bugun=sk.hepsi[0].gun, satirlar=Object.entries(gunler).slice(0,7).map(([g,l])=>{
    const en=enIyiPencere(l), d=new Date(g+"T12:00"), ad=g===bugun?"Bugün":GUN_KISA[d.getDay()]+" "+d.getDate()+" "+AY_KISA[d.getMonth()];
    const tehlikeli=l.filter(x=>x.tehlike).length, puan=en?Math.round(en.o):1, wMax=Math.max(...l.map(x=>x.w||0)), dMax=Math.max(...l.map(x=>x.dl||0));
    return '<div class="hafta-satir'+(g===bugun?" bugun":"")+'"><b class="hs-gun">'+ad+'</b>'
      +'<span class="hs-nokta" aria-label="skor '+puan+' / 5">'+[1,2,3,4,5].map(i=>'<i class="'+(i<=puan?"dolu":"")+'"></i>').join("")+'</span>'
      +'<span class="hs-bilgi">'+(en?'<b>'+l[en.i].saat+'–'+(l[en.i+2]?l[en.i+2].saat:ikiHane((+l[en.i].saat.slice(0,2)+2)%24)+":00")+'</b> · '+SKOR_AD[puan]:'<b>Güvenli saat yok</b>')
      +'<small>Rüzgâr en çok '+Math.round(wMax)+' km/sa'+(sk.icSu?'':' · dalga en çok '+fmt(dMax,1)+' m')+(tehlikeli?' · <span class="hs-uyari">⚠ '+tehlikeli+' saat tehlikeli</span>':'')+'</small></span></div>';
  }).join("");
  return '<div class="kart hafta-kart"><div class="saat-bas"><small>7 günlük plan · her günün en iyi iki saati</small></div>'+satirlar
    +'<p class="soluk kucuk" style="margin:8px 0 0">İleriki günlerin tahmini daha belirsizdir; çıkmadan önce yeniden bak.</p></div>';
}

// Bugün kartındaki bir hata hava paneline ya da Ne tutulur'a sıçramasın
function bugunCiz(){ try{ bugunCizIc(); }catch(e){ console.error("Bugün kartı",e); const k=document.getElementById("bugun-alan"); if(k) k.innerHTML='<div class="kart bugun-yok">Bugün kartı gösterilemedi. Sayfayı yenile.</div>'; } }
function bugunCizIc(){
  const kok=document.getElementById("bugun-alan"); if(!kok) return;
  const yer=sonHava?sonHava.yer:havaYer, tur=bugunTur(), sk=saatlikSkor(tur,7);
  let h='<div class="bugun-ust"><div><h2>Bugün</h2><p class="soluk">📍 <b>'+esc(yer.ad)+'</b> · haritada başka bir yere dokununca bu kart o noktaya göre güncellenir.</p></div>'
    +'<div class="bugun-dugme"><select id="bugun-tur" aria-label="Skoru hangi balık için hesaplayayım?"><option value="">Tüm balıklar (genel skor)</option>'
    +TURLER.filter(t=>!t.zehir).slice().sort((a,b)=>a.ad.localeCompare(b.ad,"tr")).map(t=>'<option value="'+t.id+'"'+(tur&&tur.id===t.id?' selected':'')+'>'+esc(t.ad)+(t.tatli?' (tatlı su)':'')+'</option>').join("")+'</select>'
    +'<button type="button" id="bugun-konum">'+ik("hedef")+'Konumumu kullan</button></div></div>';
  if(!sk||!sk.l.length){
    h+='<div class="kart bugun-yok">'+(navigator.onLine?'Hava verisi yükleniyor ya da alınamadı.':'İnternet yok; av skoru için canlı hava verisi gerekir.')+' <button type="button" id="bugun-yenile">'+ik("yenile")+'Yenile</button></div>';
  } else {
    const su=sk.l[0], en=enIyiPencere(sk.l), puan=Math.round(su.s);
    const nedenler=su.n.slice().sort((a,b)=>b[0]-a[0]).slice(0,4);
    h+='<div class="bugun-izgara">'
      +'<div class="kart skor-kart'+(su.tehlike?" tehlikeli":"")+'"><small>'+(tur?'Şu an '+esc(tur.ad)+' skoru':'Şu an av skoru')+'</small><div class="skor"><b>'+fmt(su.s,su.s%1?1:0)+'</b><span>/ 5</span></div>'
      +'<div class="skor-ad">'+SKOR_AD[puan]+'</div><p class="skor-acikla">Bu noktada şu an '+(tur?esc(tur.ad)+' tutmak':'balık tutmak')+' için koşullar ne kadar uygun: 1 kötü, 3 orta, 5 çok iyi.</p><div class="skor-nokta" aria-hidden="true">'+[1,2,3,4,5].map(i=>'<i class="'+(i<=puan?"dolu":"")+'"></i>').join("")+'</div>'
      +(su.tehlike?'<div class="tehlike-not">'+ik("uyari")+' <b>Güvenli değil:</b> '+esc(su.tehlike)+'. Mendirek, kayalık ve tekneden uzak dur.</div>':'')
      +'<ul class="neden">'+nedenler.map(([y,t])=>'<li>'+ik(y>0?"tamam":"uyari")+esc(t)+'</li>').join("")+'</ul>'
      +'<details class="skor-hesap"><summary>Nasıl hesaplanır?</summary><p style="margin:6px 0 0">Her saat 2 puanla başlar, koşullara göre artar ya da azalır (en az 1, en çok 5):</p><ul>'
      +'<li>Şafak ya da gün batımına 1,5 saatten yakın: <b>+1</b> · öğle saatleri: <b>−0,25</b></li>'
      +'<li>Rüzgâr 20 km/sa altı: <b>+0,5</b> · 30–40: <b>−1</b> · 40 üstü: <b>−2</b></li>'
      +'<li>Dalga 0,3–1 m (su hareketli): <b>+0,5</b> · 1–1,5 m: <b>−0,5</b></li>'
      +'<li>Basınç düşüyor (cephe öncesi): <b>+0,5</b> · hızla yükseliyor: <b>+0,25</b></li>'
      +'<li>Ayın güçlü saati: <b>+0,75</b> · ikincil saati: <b>+0,4</b> · yeni ay ya da dolunay: <b>+0,25</b></li>'
      +'<li>Kuvvetli yağış: <b>−0,5</b></li>'
      +'<li>Tür seçiliyse: tam mevsimi <b>+0,5</b>, mevsimi değilse ya da su uygun değilse skor en fazla 1,5; türün sevdiği saatler ve deniz durumu <b>±0,5</b></li>'
      +'<li>Dalga 1,5 m ya da hamle 50 km/sa üstü: skor en fazla 1,5 ve kırmızı uyarı</li></ul></details></div>'
      +'<div class="kart saat-kart"><div class="saat-bas"><small>Önümüzdeki 24 saat · her sütun bir saatin skoru</small>'+(en?'<b>En iyi: '+sk.l[en.i].saat+'–'+(sk.l[en.i+2]?sk.l[en.i+2].saat:ikiHane((+sk.l[en.i].saat.slice(0,2)+2)%24)+":00")+'</b>':'<b>Güvenli pencere yok</b>')+'</div>'
      +skorGrafik(sk.l,en)+'<div class="saat-oku" id="saat-oku">Bir saate dokun: o saatin skoru ve nedeni burada görünür.</div>'
      +'<details class="tablo-ac"><summary>Saat saat tablo</summary><table class="tablo"><tr><th>Saat</th><th>Skor</th><th>Rüzgâr</th><th>Dalga</th></tr>'
      +sk.l.map(x=>'<tr><td>'+x.saat+'</td><td>'+fmt(x.s,x.s%1?1:0)+(x.tehlike?' ⚠':'')+'</td><td>'+(x.w!=null?Math.round(x.w)+' km/sa':'—')+'</td><td>'+(x.dl!=null?fmt(x.dl,1)+' m':'—')+'</td></tr>').join("")+'</table></details></div>'
      +gunesAyKart(sk)+haftaKart(sk)
      +'</div>'
      +'<p class="soluk kucuk">Skor bir öneridir: ışık, rüzgâr, dalga, basınç eğilimi ve ayın konumundan hesaplanır. Ayın “güçlü saatleri” balıkçılar arasında yaygın solunar takvimine dayanır, bilimsel kesinliği yoktur. Resmî uyarılar için MGM’yi takip et.</p>';
  }
  h+=denizdeyimHtml();
  kok.innerHTML=h;
  const kb=document.getElementById("bugun-konum"); if(kb) kb.onclick=bugunKonum;
  const ts=document.getElementById("bugun-tur"); if(ts) ts.onchange=()=>{ depoYaz(BUGUN_TUR_ANAHTAR,ts.value); bugunCiz(); };
  const yb=document.getElementById("bugun-yenile"); if(yb) yb.onclick=()=>havaGetir();
  const g=kok.querySelector(".skor-grafik"); if(g&&sk) g.addEventListener("click",e=>{ const r=e.target.closest("[data-i]"); if(!r) return; saatOku(sk.l[+r.dataset.i]);
    g.querySelectorAll(".sec").forEach(x=>x.classList.remove("sec")); const b=g.querySelector('path.cubuk[data-i="'+r.dataset.i+'"]'); if(b) b.classList.add("sec"); });
  denizdeyimBagla();
}
function saatOku(x){ const o=document.getElementById("saat-oku"); if(!o||!x) return;
  o.innerHTML='<b>'+x.saat+' · skor '+fmt(x.s,x.s%1?1:0)+' ('+SKOR_AD[Math.round(x.s)]+')</b> · '+(x.tehlike?'⚠ '+esc(x.tehlike)+' · ':'')+(x.n.length?esc(x.n.map(a=>a[1]).join(" · ")):"belirgin etken yok"); }
// Sütun: üstü 3px yuvarlak, tabanı düz (taban çizgisine oturur)
function sutun(x,y,w,h,r){ r=Math.min(r,h,w/2); return "M"+x+" "+(y+h)+"V"+(y+r)+"Q"+x+" "+y+" "+(x+r)+" "+y+"H"+(x+w-r)+"Q"+(x+w)+" "+y+" "+(x+w)+" "+(y+r)+"V"+(y+h)+"Z"; }
function skorGrafik(l,en){
  const W=24*16, H=104, alt=18, ust=8, yuk=H-alt-ust, iyi=en?[en.i,en.i+1]:[];
  let s='<svg class="skor-grafik" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Saat saat av skoru, 1 ile 5 arası"><line class="eksen" x1="0" x2="'+W+'" y1="'+(H-alt)+'" y2="'+(H-alt)+'"/>';
  l.forEach((x,i)=>{ const bh=Math.max(4,(x.s/5)*yuk), xx=i*16+2, yy=H-alt-bh, sinif=x.tehlike?"tehlike":iyi.includes(i)?"iyi":"";
    s+='<path class="cubuk '+sinif+'" data-i="'+i+'" d="'+sutun(xx,yy,12,bh,3)+'"><title>'+x.saat+' · skor '+fmt(x.s,x.s%1?1:0)+(x.tehlike?' · '+x.tehlike:'')+'</title></path>'
      +'<rect class="vur" data-i="'+i+'" x="'+(i*16)+'" y="0" width="16" height="'+(H-alt)+'"/>';
    if(i%3===0) s+='<text x="'+(xx+6)+'" y="'+(H-4)+'" text-anchor="middle">'+(i===0?"şimdi":x.saat.slice(0,2))+'</text>'; });
  return s+'</svg>';
}
function gunesAyKart(sk){
  const g=sk.gun[sk.l[0].ts.slice(0,10)], olay=sk.olay.filter(o=>o.t>=sk.l[0].t-36e5&&o.t<=sk.l[0].t+24*36e5);
  const ilk=tip=>{ const o=olay.find(x=>x.tip===tip); return o?saatYaz(new Date(o.t)):"—"; };
  const guclu=olay.filter(o=>o.tip==="tepe"||o.tip==="dip").map(o=>saatYaz(new Date(o.t-36e5))+"–"+saatYaz(new Date(o.t+36e5)));
  return '<div class="kart gunes-ay"><div class="ga-izgara">'
    +'<div>'+ik("gunes")+'<small>Gün doğumu</small><b>'+(g?saatYaz(new Date(g.dog)):"—")+'</b></div>'
    +'<div>'+ik("gunes")+'<small>Gün batımı</small><b>'+(g?saatYaz(new Date(g.bat)):"—")+'</b></div>'
    +'<div>'+ik("ay")+'<small>Ay evresi</small><b>'+esc(sk.evre.ad.split(" (")[0])+'</b><i>%'+sk.evre.yuzde+' aydınlık</i></div>'
    +'<div>'+ik("ay")+'<small>Ay doğuşu / batışı</small><b>'+ilk("dogus")+' / '+ilk("batis")+'</b></div>'
    +'</div>'+(guclu.length?'<p class="kucuk" style="margin:10px 0 0"><b>Ayın güçlü saatleri:</b> '+guclu.join(" · ")+'</p>':'')+'</div>';
}
function bugunKonum(){
  const b=document.getElementById("bugun-konum"); if(!navigator.geolocation) return haritaNotu("Bu tarayıcı konum desteklemiyor.");
  b&&(b.disabled=true);
  navigator.geolocation.getCurrentPosition(p=>{ havaNoktaSec({ad:"Bulunduğun yer",k:[+p.coords.latitude.toFixed(5),+p.coords.longitude.toFixed(5)]}); },
    e=>{ b&&(b.disabled=false); tgUyari(e.code===1?"Konum izni verilmedi. Telefon ayarlarından konum izni ver.":"Konum alınamadı. GPS açık mı?"); },
    {enableHighAccuracy:false,timeout:10000,maximumAge:300000});
}

/* ============ Denizdeyim: dönüş saatini yakınına bildir ============ */
const DZ_ANAHTAR="kiyi_denizdeyim_v1";
function denizdeyimHtml(){
  const d=depoOku(DZ_ANAHTAR,null), varsay=new Date(Date.now()+3*36e5);
  const durum=d?(Date.now()>d.donus?'<div class="dz-gec">'+ik("uyari")+'<span><b>Dönüş saatin ('+saatYaz(new Date(d.donus))+') geçti.</b> Döndüysen “Döndüm”e bas ve yakınına haber ver.</span></div>'
    :'<div class="dz-aktif">'+ik("tamam")+'<span>Dönüş saatin <b>'+saatYaz(new Date(d.donus))+'</b> olarak paylaşıldı'+(d.not?' · '+esc(d.not):'')+'. Kalan: <b>'+kalanYaz(d.donus-Date.now())+'</b></span></div>'):"";
  return '<div class="kart dz-kart" id="denizdeyim"><div class="dz-bas">'+ik("dalga")+'<div><b>Denizdeyim</b><small>Avlanmaya çıkmadan önce dönüş saatini bir yakınına bildir.</small></div></div>'
    +durum
    +'<div class="dz-form"><label><span class="lbl">Dönüş saati</span><input type="time" id="dz-saat" value="'+(d?saatYaz(new Date(d.donus)):saatYaz(varsay))+'"></label>'
    +'<label><span class="lbl">Nereye / kiminle</span><input type="text" id="dz-not" maxlength="80" placeholder="ör. Kurupelit mendireği, Ali ile" value="'+esc(d&&d.not||"")+'"></label></div>'
    +'<div class="dz-dugme"><button type="button" class="ana" id="dz-paylas">'+ik("paylas")+'Konumumla paylaş</button>'
    +(d?'<button type="button" id="dz-dondum">'+ik("tamam")+'Döndüm</button>':'')
    +'<a class="acil" href="tel:112">'+ik("uyari")+'112 Acil</a></div>'
    +'<p class="soluk kucuk" style="margin:10px 0 0">Uygulama kapalıyken kendiliğinden kimseye haber veremez; bu yüzden mesajı sen gönderirsin. Açıkken dönüş saatin geçince seni uyarır. Telsizin varsa acil durumda VHF 16. kanalı kullan.</p></div>';
}
function kalanYaz(ms){ const dk=Math.max(0,Math.round(ms/6e4)); return dk>=60?Math.floor(dk/60)+" sa "+(dk%60)+" dk":dk+" dk"; }
function denizdeyimBagla(){
  const p=document.getElementById("dz-paylas"); if(p) p.onclick=denizdeyimPaylas;
  const d=document.getElementById("dz-dondum"); if(d) d.onclick=()=>{ try{ localStorage.removeItem(DZ_ANAHTAR); }catch(e){} bugunCiz(); tgUyari("Hoş geldin! Yakınına döndüğünü haber vermeyi unutma."); };
}
function denizdeyimPaylas(){
  const sa=(document.getElementById("dz-saat").value||"").split(":"), not=(document.getElementById("dz-not").value||"").trim();
  if(sa.length<2) return tgUyari("Dönüş saatini seç.");
  const donus=new Date(); donus.setHours(+sa[0],+sa[1],0,0); if(donus.getTime()<Date.now()-5*6e4) donus.setDate(donus.getDate()+1);
  const gonder=k=>{
    const link=k?"https://www.openstreetmap.org/?mlat="+k[0].toFixed(5)+"&mlon="+k[1].toFixed(5)+"#map=15/"+k[0].toFixed(5)+"/"+k[1].toFixed(5):"";
    const metin="Avdayım"+(not?" ("+not+")":"")+". Dönüş saatim: "+saatYaz(donus)+(donus.getDate()!==new Date().getDate()?" (yarın)":"")+"."
      +(k?"\nKonumum ("+saatYaz(new Date())+"): "+link:"")+"\nBu saatte haber vermezsem beni ara; ulaşamazsan 112'yi ara.\n— Kıyı Atlası";
    depoYaz(DZ_ANAHTAR,{donus:donus.getTime(),not,k:k||null,uyarildi:false});
    if(navigator.share) navigator.share({text:metin}).catch(()=>{}); else window.open("https://wa.me/?text="+encodeURIComponent(metin),"_blank","noopener");
    if("Notification" in window&&Notification.permission==="default") try{ Notification.requestPermission(); }catch(e){}
    bugunCiz();
  };
  if(!navigator.geolocation) return gonder(sonHava?sonHava.yer.k:null);
  navigator.geolocation.getCurrentPosition(p=>gonder([p.coords.latitude,p.coords.longitude]),()=>gonder(null),{enableHighAccuracy:true,timeout:8000,maximumAge:120000});
}
function denizdeyimDenetle(){
  const d=depoOku(DZ_ANAHTAR,null); if(!d) return;
  if(Date.now()>d.donus&&!d.uyarildi){
    d.uyarildi=true; depoYaz(DZ_ANAHTAR,d);
    const m="Dönüş saatin ("+saatYaz(new Date(d.donus))+") geçti. Döndüysen yakınına haber ver.";
    tgUyari(m); try{ navigator.vibrate&&navigator.vibrate([300,120,300]); }catch(e){}
    if("Notification" in window&&Notification.permission==="granted"&&navigator.serviceWorker) navigator.serviceWorker.ready.then(r=>r.showNotification("Kıyı Atlası · Denizdeyim",{body:m,tag:"denizdeyim",icon:"icon-192.png",data:{url:"#ne-tutulur"}})).catch(()=>{});
  }
  if(location.hash==="#ne-tutulur"&&document.getElementById("denizdeyim")&&!document.activeElement.closest?.("#denizdeyim")) bugunCiz();
}

/* ============ Kurallar ============ */
function kurallarCiz(){
  const kok=document.getElementById("kurallar-alan"); if(!kok) return;
  const ay=bugunAy, yasakli=TURLER.filter(t=>t.yasakNot||/yasa[kğ]|boy sınır|asgari boy/i.test(t.not)), zehirli=TURLER.filter(t=>t.zehir);
  const genel=document.getElementById("r-kural"), genelUl=genel&&genel.nextElementSibling&&genel.nextElementSibling.tagName==="UL"?genel.nextElementSibling.innerHTML:"";
  kok.innerHTML=
    '<div class="kart'+(icSuYasak(ay)?" kural-uyari":"")+'"><h3 style="margin-top:0">'+AYLAR[ay]+' ayında</h3><p style="margin:0">'
      +(icSuYasak(ay)?ik("uyari")+' <b>İç sularda genel av yasağı dönemindeyiz</b> (genel: 15 Mart – 15 Haziran; il bazında değişebilir). Sazan, yayın, kızılkanat, siraz ve tatlısu kefali bu dönemde avlanmaz. İl müdürlüğünün duyurusuna bak.'
        :'İç sularda genel üreme dönemi yasağı şu an yok (genel: 15 Mart – 15 Haziran). Tür bazındaki yasakları aşağıdan kontrol et.')+'</p></div>'
    +'<div class="kart"><h3 style="margin-top:0">Bu balık tutulabilir mi?</h3><select id="kural-tur" aria-label="Balık türü seç"><option value="">Tür seç…</option>'
      +TURLER.slice().sort((a,b)=>a.ad.localeCompare(b.ad,"tr")).map(t=>'<option value="'+t.id+'">'+esc(t.ad)+'</option>').join("")+'</select><div id="kural-sonuc"></div></div>'
    +'<h3>Yasak dönemi ya da boy sınırı notu olan türler</h3><div class="kural-liste">'
      +yasakli.map(t=>'<div class="kart kural-oge"><b>'+esc(t.ad)+'</b>'+(t.tatli?' <span class="cip mavi">tatlı su</span>':' <span class="cip">deniz</span>')+'<p>'+esc(t.not)+'</p></div>').join("")+'</div>'
    +'<h3>Zehirli ve istilacı türler</h3><div class="kural-liste">'
      +zehirli.map(t=>'<div class="kart kural-oge zehir"><b>'+ik("uyari")+' '+esc(t.ad)+'</b><p>'+esc(t.not)+'</p></div>').join("")+'</div>'
    +(genelUl?'<h3>Genel kurallar ve güvenlik</h3><div class="kart"><ul class="kural-genel">'+genelUl+'</ul></div>':'')
    +'<p class="soluk kucuk">Kaynak ve güncel tebliğ: <a href="https://www.tarimorman.gov.tr/BSGM" target="_blank" rel="noopener">Tarım ve Orman Bakanlığı · Balıkçılık ve Su Ürünleri Genel Müdürlüğü</a>. Bu sayfa hukuki bilgi değildir; çelişki olursa tebliğ geçerlidir.</p>';
  document.getElementById("kural-tur").addEventListener("change",e=>kuralTur(e.target.value));
}
function kuralTur(id){
  const o=document.getElementById("kural-sonuc"), t=turBul(id); if(!t){ o.innerHTML=""; return; }
  const ay=bugunAy, m=t.a[ay], sat=[];
  if(t.zehir) sat.push(["uyari","<b>Zehirli / istilacı.</b> "+esc(t.not)]);
  if(t.tatli&&icSuYasak(ay)) sat.push(["uyari","<b>Şu an iç sularda genel üreme dönemi yasağı var</b> (genel: 15 Mart – 15 Haziran). Bu türün ve ilin tarihini il müdürlüğünden kontrol et."]);
  if(t.yasakNot||/yasa[kğ]|boy|cm/i.test(t.not)) sat.push(["uyari","<b>Kural notu:</b> "+esc(t.not)]);
  sat.push([m?"tamam":"bilgi",AYLAR[ay]+" ayında "+(m===2?"tam mevsimi (bol)":m===1?"mevsiminde (var)":"mevsimi değil (nadir)")+"."]);
  if(!t.zehir&&!t.yasakNot&&!/yasa[kğ]|boy|cm/i.test(t.not)) sat.push(["bilgi","Uygulamada bu tür için özel yasak notu yok. Asgari boy ve günlük miktar için yine de güncel tebliğe bak."]);
  o.innerHTML='<ul class="neden kural-cevap">'+sat.map(([i,x])=>'<li>'+ik(i)+'<span>'+x+'</span></li>').join("")+'</ul>';
}

/* ============ Av günlüğü istatistikleri ============ */
function istatistikCiz(){
  favListeCiz();
  const kok=document.getElementById("g-analiz"); if(!kok) return; isiCiz();
  if(gunluk.length<2){ kok.innerHTML=gunluk.length?'<p class="soluk kucuk">Bir tutuş daha kaydedince en verimli ayların ve koşulların burada görünür.</p>':''; return; }
  const ay=Array(12).fill(0); gunluk.forEach(k=>{ const a=+String(k.tarih||"").slice(5,7)-1; if(a>=0&&a<12) ay[a]+=(+k.adet||1); });
  const say=f=>{ const o={}; gunluk.forEach(k=>{ const v=f(k); if(v) o[v]=(o[v]||0)+(+k.adet||1); }); return Object.entries(o).sort((a,b)=>b[1]-a[1]); };
  const dilim=k=>{ if(!k.saat) return null; const s=+k.saat.slice(0,2); return s<5?"Gece":s<9?"Sabah erken":s<17?"Gündüz":s<21?"Akşam":"Gece"; };
  const suAd={berrak:"Berrak su",bulanik:"Hafif bulanık su",cok:"Çamurlu su"};
  const satir=(baslik,l,ad)=>l.length?'<div><small>'+baslik+'</small><b>'+esc(ad(l[0][0]))+'</b><i>'+l[0][1]+' balık</i></div>':"";
  const sDilim=say(dilim), sSu=say(k=>k.su), sAy=say(k=>k.hava&&k.hava.ay), sTakim=say(k=>k.takim);
  kok.innerHTML='<div class="kart g-analiz"><h3 style="margin-top:0">Senin verimli koşulların</h3><div class="ga-izgara">'
    +satir("En iyi saat dilimi",sDilim,x=>x)+satir("En iyi su",sSu,x=>suAd[x]||x)+satir("En iyi ay evresi",sAy,x=>x)+satir("En iyi takım",sTakim,x=>TAKIMLAR[x]?TAKIMLAR[x].kisa:x)
    +'</div>'+(!sDilim.length?'<p class="soluk kucuk">Yeni kayıtlarda saat ve hava özeti de saklanır; saat dilimi ve ay evresi istatistiği onlardan çıkar.</p>':'')
    +'<div class="ay-bas"><small>Aylara göre tutulan balık</small></div>'+ayGrafik(ay)
    +'<details class="tablo-ac"><summary>Tablo olarak gör</summary><table class="tablo"><tr><th>Ay</th><th>Balık</th></tr>'+ay.map((v,i)=>v?'<tr><td>'+AYLAR[i]+'</td><td>'+v+'</td></tr>':'').join("")+'</table></details>'
    +'<button type="button" id="isi-goster" style="margin-top:12px">'+ik("harita")+'Sıcak noktalarımı haritada göster</button></div>';
  document.getElementById("isi-goster").onclick=isiGoster;
}
function ayGrafik(ay){
  const W=12*26, H=96, alt=18, ust=14, yuk=H-alt-ust, mx=Math.max(1,...ay), enI=ay.indexOf(Math.max(...ay));
  let s='<svg class="ay-grafik" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Aylara göre tutulan balık sayısı"><line class="eksen" x1="0" x2="'+W+'" y1="'+(H-alt)+'" y2="'+(H-alt)+'"/>';
  ay.forEach((v,i)=>{ const bh=v?Math.max(4,v/mx*yuk):0, x=i*26+4, y=H-alt-bh;
    if(v) s+='<path class="cubuk'+(i===enI?" iyi":"")+'" d="'+sutun(x,y,18,bh,3)+'"><title>'+AYLAR[i]+': '+v+' balık</title></path>';
    if(i===enI&&v) s+='<text class="deger" x="'+(x+9)+'" y="'+(y-4)+'" text-anchor="middle">'+v+'</text>';
    s+='<text x="'+(x+9)+'" y="'+(H-4)+'" text-anchor="middle"'+(i===bugunAy?' class="bu"':'')+'>'+AY_KISA[i].slice(0,1)+'</text>'; });
  return s+'</svg>';
}

/* ============ Yol tarifi: noktaya telefonun navigasyon uygulamasıyla git ============ */
// Yalnız dış uygulamayı açan bağlantılar; harita karosu ya da ücretli API kullanılmaz.
const YOL_ANAHTAR="kiyi_yol_uygulama";
const yolIos=()=>/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
const yolAndroid=()=>/Android/i.test(navigator.userAgent);
function yolTarifiHtml(k,ad){
  if(!k||k[0]==null||k[1]==null||isNaN(+k[0])||isNaN(+k[1])) return "";
  const la=(+k[0]).toFixed(5), lo=(+k[1]).toFixed(5);
  return '<div class="nokta-eylem"><button type="button" class="yol-btn" data-yol="'+la+','+lo+'" data-ad="'+esc(ad||"")+'">'+ik("yol")+'Yol tarifi</button>'+favDugme(la,lo,ad)+'</div>';
}
function yolBaglantilari(la,lo,ad){
  const l=[
    {id:"google",ad:"Google Haritalar",url:"https://www.google.com/maps/dir/?api=1&destination="+la+","+lo+"&travelmode=driving"},
    {id:"yandex",ad:"Yandex Haritalar",url:"https://yandex.com.tr/harita/?rtext=~"+la+"%2C"+lo+"&rtt=auto"},
    {id:"waze",ad:"Waze",url:"https://waze.com/ul?ll="+la+"%2C"+lo+"&navigate=yes"}];
  if(yolIos()) l.splice(1,0,{id:"apple",ad:"Apple Haritalar",url:"https://maps.apple.com/?daddr="+la+","+lo+"&dirflg=d"});
  if(yolAndroid()) l.push({id:"geo",ad:"Telefondaki başka uygulama",url:"geo:"+la+","+lo+"?q="+la+","+lo+"("+encodeURIComponent(ad||"Balık noktası")+")",ayni:true});
  const son=depoOku(YOL_ANAHTAR,null), i=l.findIndex(x=>x.id===son);
  if(i>0) l.unshift(l.splice(i,1)[0]);
  return {l,son};
}
function yolSec(la,lo,ad){
  const {l,son}=yolBaglantilari(la,lo,ad);
  let m=document.getElementById("yol-modal"); if(m) m.remove();
  m=document.createElement("div"); m.id="yol-modal"; m.className="modal-arka";
  m.innerHTML='<div class="modal-kutu" role="dialog" aria-label="Yol tarifi"><div class="yol-bas">'+ik("yol")+'<b>Yol tarifi</b><button type="button" class="ny-kapat" aria-label="Kapat">✕</button></div>'
    +'<p class="soluk kucuk" style="margin:6px 0 0">📍 '+esc(ad||"Seçilen nokta")+' · <span class="mono">'+la+', '+lo+'</span></p>'
    +'<div class="yol-liste">'+l.map(x=>'<a href="'+esc(x.url)+'" data-uyg="'+x.id+'"'+(x.ayni?'':' target="_blank" rel="noopener"')+(x.id===son?' class="son"':'')+'>'+ik("yol")+esc(x.ad)+(x.id===son?'<small>son kullandığın</small>':'')+'</a>').join("")
    +'<button type="button" data-kopya>'+ik("pin")+'Koordinatı kopyala<small>'+la+', '+lo+'</small></button></div>'
    +'<p class="soluk kucuk" style="margin:0">Yol, araçla gidilebilen en yakın yere kadar çizilir; kıyıya son kısmı yürüyerek in. Liman sahalarına ve özel alanlara izinsiz girme.</p></div>';
  document.body.appendChild(m);
  const kapat=()=>m.remove();
  m.addEventListener("click",e=>{
    if(e.target===m||e.target.closest(".ny-kapat")) return kapat();
    const a=e.target.closest("a[data-uyg]"); if(a){ depoYaz(YOL_ANAHTAR,a.dataset.uyg); setTimeout(kapat,300); return; }
    if(e.target.closest("[data-kopya]")){ const t=la+", "+lo;
      (navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(()=>tgUyari("Koordinat kopyalandı: "+t),()=>tgUyari(t)); kapat(); }
  });
}
document.addEventListener("click",e=>{ const b=e.target.closest("[data-yol]"); if(!b) return;
  e.preventDefault(); const [la,lo]=b.dataset.yol.split(","); yolSec(la,lo,b.dataset.ad); });

/* ============ Favori noktalar (yalnız bu cihazda) ============ */
const FAV_ANAHTAR="kiyi_favoriler";
const favoriler=()=>depoOku(FAV_ANAHTAR,[]);
const favBul=(la,lo)=>favoriler().findIndex(f=>Math.abs(f.k[0]-la)<2e-4&&Math.abs(f.k[1]-lo)<2e-4);
function favDugme(la,lo,ad){ const var_=favBul(+la,+lo)>=0;
  return '<button type="button" class="fav-btn'+(var_?' secili':'')+'" data-fav="'+la+','+lo+'" data-ad="'+esc(ad||"")+'" aria-pressed="'+var_+'">'+(var_?'★ Favoride':'☆ Favori')+'</button>'; }
function favDegis(la,lo,ad){
  const l=favoriler(), i=favBul(la,lo);
  if(i>=0){ l.splice(i,1); tgUyari("Favorilerden çıkarıldı."); }
  else { l.unshift({k:[+la,+lo],ad:ad||"Favori nokta",t:Date.now()}); tgUyari("★ Favorilere eklendi. Av günlüğünde ve aramada bulursun."); }
  depoYaz(FAV_ANAHTAR,l.slice(0,200)); favCiz(); favListeCiz();
  document.querySelectorAll('[data-fav="'+la+','+lo+'"]').forEach(b=>{ const v=i<0; b.classList.toggle("secili",v); b.setAttribute("aria-pressed",v); b.textContent=v?"★ Favoride":"☆ Favori"; });
}
document.addEventListener("click",e=>{ const b=e.target.closest("[data-fav]"); if(!b) return; e.preventDefault(); const [la,lo]=b.dataset.fav.split(","); favDegis(la,lo,b.dataset.ad); });
function favKur(){ K.favori={ad:"Favori noktalarım",alt:"★ ile kaydettiğin yerler",renk:"#f5b301",acik:true,grup:L.layerGroup()}; favCiz(); }
function favCiz(){ if(!K.favori) return; K.favori.grup.clearLayers();
  favoriler().forEach(f=>L.marker(f.k,{zIndexOffset:400,title:f.ad,icon:L.divIcon({className:"",html:'<div class="fav-pin">★</div>',iconSize:[28,28],iconAnchor:[14,14]})})
    .bindPopup(()=>'<div class="pp"><div class="soluk kucuk">★ Favori noktam</div><h4>'+esc(f.ad)+'</h4><div class="alt mono">'+f.k[0].toFixed(4)+', '+f.k[1].toFixed(4)+'</div>'+yolTarifiHtml(f.k,f.ad)+'</div>',{maxWidth:280}).addTo(K.favori.grup)); }
function favListeCiz(){ const k=document.getElementById("fav-liste"); if(!k) return; const l=favoriler();
  k.innerHTML=l.length?'<div class="kart fav-kart"><h3 style="margin-top:0">★ Favori noktalarım</h3>'+l.map(f=>'<div class="fav-satir"><button type="button" class="baglanti fav-git" data-fav-git="'+f.k.join(",")+'">'+esc(f.ad)+'</button>'+yolTarifiHtml(f.k,f.ad).replace('class="yol-btn"','class="yol-btn kucuk-yol"')+'</div>').join("")+'</div>':''; }
document.addEventListener("click",e=>{ const b=e.target.closest("[data-fav-git]"); if(!b) return; const k=b.dataset.favGit.split(",").map(Number); location.hash="#harita"; setTimeout(()=>{ harita.setView(k,15); },150); });

/* ============ Mesafe ölçme: haritada sırayla dokun, mesafe yazılır ============ */
const OLCUM={aktif:false,noktalar:[],grup:null,panel:null};
function olcumKur(){
  OLCUM.grup=L.layerGroup().addTo(harita);
  const D=L.Control.extend({options:{position:"bottomright"},onAdd(){ const d=L.DomUtil.create("div","leaflet-bar olcum-kontrol");
    d.innerHTML='<a href="#" role="button" title="Mesafe ölç" aria-label="Mesafe ölç">'+ik("cetvel")+'</a>'; L.DomEvent.disableClickPropagation(d);
    d.querySelector("a").addEventListener("click",ev=>{ ev.preventDefault(); OLCUM.aktif?olcumBitir():olcumBasla(); }); return d; }});
  new D().addTo(harita);
}
function olcumBasla(){ harita.closePopup(); OLCUM.aktif=true; OLCUM.noktalar=[]; OLCUM.grup.clearLayers(); harita.getContainer().classList.add("olcum-modu");
  document.querySelector(".olcum-kontrol").classList.add("acik");
  let p=document.getElementById("olcum-panel"); if(!p){ p=document.createElement("div"); p.id="olcum-panel"; p.className="olcum-panel"; document.getElementById("gorunum-harita").appendChild(p); L.DomEvent.disableClickPropagation(p); }
  p.hidden=false; olcumYaz(); }
function olcumBitir(){ OLCUM.aktif=false; OLCUM.noktalar=[]; OLCUM.grup.clearLayers(); harita.getContainer().classList.remove("olcum-modu");
  const k=document.querySelector(".olcum-kontrol"); if(k) k.classList.remove("acik"); const p=document.getElementById("olcum-panel"); if(p) p.hidden=true; }
const mesafeYaz=m=>m<1000?Math.round(m)+" m":fmt(m/1000,m<10000?2:1)+" km";
function olcumYaz(){
  const p=document.getElementById("olcum-panel"), n=OLCUM.noktalar; let top=0; for(let i=1;i<n.length;i++) top+=harita.distance(n[i-1],n[i]);
  p.innerHTML='<div class="op-bilgi">'+ik("cetvel")+'<span>'+(n.length<2?'<b>Mesafe ölç:</b> haritada '+(n.length?'ikinci':'ilk')+' noktaya dokun':'<b>'+mesafeYaz(top)+'</b>'+(n.length>2?' · '+(n.length-1)+' parça':'')+(top>=1852?' · '+fmt(top/1852,1)+' deniz mili':''))+'</span></div>'
    +'<div class="op-dugme">'+(n.length?'<button type="button" data-op="geri">Geri al</button>':'')+'<button type="button" class="ana" data-op="bitir">Bitir</button></div>';
  p.querySelector('[data-op=bitir]').onclick=olcumBitir; const g=p.querySelector('[data-op=geri]'); if(g) g.onclick=()=>{ OLCUM.noktalar.pop(); olcumCiz(); };
}
function olcumCiz(){ OLCUM.grup.clearLayers(); const n=OLCUM.noktalar;
  if(n.length>1){ L.polyline(n,{color:"#0a2236",weight:6,opacity:.55,interactive:false}).addTo(OLCUM.grup); L.polyline(n,{color:"#fff",weight:3,dashArray:"8 6",interactive:false}).addTo(OLCUM.grup); }
  let top=0; n.forEach((k,i)=>{ if(i) top+=harita.distance(n[i-1],k);
    L.marker(k,{interactive:false,icon:L.divIcon({className:"",html:'<div class="olcum-nokta"></div>'+(i?'<div class="olcum-etiket">'+mesafeYaz(top)+'</div>':''),iconSize:[14,14],iconAnchor:[7,7]})}).addTo(OLCUM.grup); });
  olcumYaz(); }
function olcumTik(ll){ if(!OLCUM.aktif) return false; OLCUM.noktalar.push(L.latLng(ll.lat,ll.lng)); olcumCiz(); return true; }

/* ============ Konumumda yön oku (pusula) ============ */
const PUSULA={acik:false,yon:null};
function pusulaBaslat(){
  if(PUSULA.acik||!("DeviceOrientationEvent" in window)) return;
  const dinle=()=>{ PUSULA.acik=true;
    const al=e=>{ let y=null; if(e.webkitCompassHeading!=null) y=e.webkitCompassHeading; else if(e.absolute&&e.alpha!=null) y=360-e.alpha; if(y==null) return; PUSULA.yon=y; pusulaCiz(); };
    if("ondeviceorientationabsolute" in window) window.addEventListener("deviceorientationabsolute",al); else window.addEventListener("deviceorientation",al); };
  // iPhone izin ister; izin sorulabilen her tarayıcıda sor, ama dinlemeyi her durumda başlat (izin yoksa olay gelmez, zarar da yok)
  if(typeof DeviceOrientationEvent.requestPermission==="function") DeviceOrientationEvent.requestPermission().catch(()=>{});
  dinle();
}
let pusulaZ=0;
function pusulaCiz(){ if(!konumIsaret||PUSULA.yon==null) return; const now=performance.now(); if(now-pusulaZ<80) return; pusulaZ=now;
  const el=konumIsaret.getElement(); if(!el) return; let ok=el.querySelector(".yon-ok"); if(!ok){ ok=document.createElement("i"); ok.className="yon-ok"; el.appendChild(ok); }
  const b=harita.getBearing?harita.getBearing():0; ok.style.transform="rotate("+((PUSULA.yon-b+360)%360)+"deg)"; }

/* ============ Rüzgâr okları: görünen bölgede 5×5 noktada anlık rüzgâr (Open-Meteo) ============ */
const ROK={zt:null,son:null,istek:0};
function ruzgarOkKur(){
  K.ruzgarOk={ad:"Rüzgâr okları",alt:"Görünen bölgede anlık rüzgâr yönü ve hızı",renk:"#2470c9",acik:false,cevrimici:true,grup:L.layerGroup()};
  K.ruzgarOk.grup.on("add",ruzgarOkGetir);
  harita.on("moveend",()=>{ if(!harita.hasLayer(K.ruzgarOk.grup)) return; clearTimeout(ROK.zt); ROK.zt=setTimeout(ruzgarOkGetir,500); });
}
async function ruzgarOkGetir(){
  const b=harita.getBounds(), z=harita.getZoom(), anahtar=b.toBBoxString()+z;
  if(ROK.son&&ROK.son.anahtar===anahtar) return;
  const la=[], lo=[]; for(let i=0;i<5;i++) for(let j=0;j<5;j++){ la.push((b.getSouth()+(i+.5)*(b.getNorth()-b.getSouth())/5).toFixed(3)); lo.push((b.getWest()+(j+.5)*(b.getEast()-b.getWest())/5).toFixed(3)); }
  const no=++ROK.istek;
  try{
    const r=await fetch("https://api.open-meteo.com/v1/forecast?latitude="+la.join(",")+"&longitude="+lo.join(",")+"&current=wind_speed_10m,wind_direction_10m,wind_gusts_10m&wind_speed_unit=kmh&timezone=Europe%2FIstanbul");
    if(!r.ok) throw 0; let j=await r.json(); if(!Array.isArray(j)) j=[j]; if(no!==ROK.istek) return;
    ROK.son={anahtar}; K.ruzgarOk.grup.clearLayers();
    j.forEach((x,i)=>{ const c=x.current||{}; if(c.wind_speed_10m==null) return; const h=c.wind_speed_10m, renk=h<12?"#2e9e5b":h<25?"#2470c9":h<40?"#d97706":"#c62828";
      L.marker([+la[i],+lo[i]],{interactive:false,icon:L.divIcon({className:"",iconSize:[46,46],iconAnchor:[23,23],
        html:'<div class="rok" style="--renk:'+renk+'"><svg viewBox="0 0 24 24" style="transform:rotate('+((c.wind_direction_10m+180)%360)+'deg)"><path d="M12 3v15M6 12l6 7 6-7"/></svg><b>'+Math.round(h)+'</b></div>'})}).addTo(K.ruzgarOk.grup); });
  }catch(e){ if(no===ROK.istek) haritaNotu("Rüzgâr verisi alınamadı."); }
}
