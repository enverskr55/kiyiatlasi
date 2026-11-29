/* Kıyı Atlası · Paylaşım sekmesi
   Canlı mod: Supabase (ayar.js doluysa). Deneme modu: gönderiler bu cihazda (IndexedDB). */
(function(){
"use strict";
const AYAR=window.KIYI_AYAR||{};
const CANLI=!!(AYAR.supabaseUrl&&AYAR.supabaseAnonKey);
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const ik=(id)=>'<svg class="ik"><use href="#i-'+id+'"/></svg>';
let sb=null, ben=null, benProfil=null, mod="herkes", profilId=null, hazir=false, secilenFoto=null, onizlemeUrl=null;
const urlHavuzu=[], haritaHavuzu=[];

/* ---------- zaman ---------- */
function once(t){
  const s=(Date.now()-new Date(t).getTime())/1000;
  if(s<60) return "az önce"; if(s<3600) return Math.floor(s/60)+" dk önce"; if(s<86400) return Math.floor(s/3600)+" sa önce";
  if(s<604800) return Math.floor(s/86400)+" gün önce";
  return new Date(t).toLocaleDateString("tr-TR",{day:"numeric",month:"long",year:"numeric"});
}

/* ---------- fotoğraf işleme: küçült, EXIF (konum dahil) temizle ---------- */
async function fotoHazirla(dosya){
  let bmp;
  try{ bmp=await createImageBitmap(dosya,{imageOrientation:"from-image"}); }
  catch(e){ bmp=await new Promise((res,rej)=>{const i=new Image(); i.onload=()=>res(i); i.onerror=rej; i.src=URL.createObjectURL(dosya);}); }
  const w=bmp.width,h=bmp.height,k=Math.min(1,1600/Math.max(w,h));
  const c=document.createElement("canvas"); c.width=Math.round(w*k); c.height=Math.round(h*k);
  c.getContext("2d").drawImage(bmp,0,0,c.width,c.height);
  return await new Promise(r=>c.toBlob(r,"image/jpeg",0.82));
}
// Dış paylaşım için yazıyı fotoğrafın altına basar
async function yaziliFoto(blob,metin,alt){
  const bmp=await createImageBitmap(blob), c=document.createElement("canvas"); c.width=bmp.width; c.height=bmp.height;
  const x=c.getContext("2d"); x.drawImage(bmp,0,0);
  const fs=Math.max(18,Math.round(c.width/30)), pad=Math.round(fs*0.9);
  x.font="600 "+fs+"px system-ui,sans-serif";
  const satirlar=[]; let s="";
  (metin||"").split(/\s+/).forEach(k=>{ const t=s?s+" "+k:k; if(x.measureText(t).width>c.width-pad*2&&s){ satirlar.push(s); s=k; } else s=t; });
  if(s) satirlar.push(s); const gos=satirlar.slice(0,4);
  const bandH=pad*2+gos.length*fs*1.3+fs*0.9;
  const g=x.createLinearGradient(0,c.height-bandH-fs*2,0,c.height); g.addColorStop(0,"rgba(6,32,46,0)"); g.addColorStop(.35,"rgba(6,32,46,.72)"); g.addColorStop(1,"rgba(6,32,46,.9)");
  x.fillStyle=g; x.fillRect(0,c.height-bandH-fs*2,c.width,bandH+fs*2);
  x.fillStyle="#fff"; gos.forEach((t,i)=>x.fillText(t,pad,c.height-bandH+pad+fs+i*fs*1.3));
  x.font="500 "+Math.round(fs*0.62)+"px system-ui,sans-serif"; x.fillStyle="rgba(255,255,255,.8)";
  x.fillText(alt,pad,c.height-pad*0.8);
  return await new Promise(r=>c.toBlob(r,"image/jpeg",0.88));
}

/* ---------- deneme modu deposu (IndexedDB) ---------- */
const yerel={
  _db:null,
  db(){ return this._db||(this._db=new Promise((res,rej)=>{ const r=indexedDB.open("kiyi_paylasim",1);
    r.onupgradeneeded=()=>r.result.createObjectStore("gonderi",{keyPath:"id"}); r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); })); },
  async islem(tip,f){ const db=await this.db(); return new Promise((res,rej)=>{ const t=db.transaction("gonderi",tip), r=f(t.objectStore("gonderi")); t.oncomplete=()=>res(r&&r.result); t.onerror=()=>rej(t.error); }); },
  async listele(){ const l=await this.islem("readonly",s=>s.getAll())||[]; l.sort((a,b)=>b.id-a.id);
    urlHavuzu.splice(0).forEach(u=>URL.revokeObjectURL(u));
    return l.map(g=>{ let u=null; if(g.blob){ u=URL.createObjectURL(g.blob); urlHavuzu.push(u); } return Object.assign({},g,{kullanici_adi:"sen",fotoUrl:u,benim:true,begeni_sayisi:g.begendim?1:0}); }); },
  paylas(o){ return this.islem("readwrite",s=>s.put({id:Date.now(),blob:o.blob,metin:o.metin,tur:o.tur,enlem:o.enlem,boylam:o.boylam,olusturma:new Date().toISOString(),begendim:false})); },
  sil(id){ return this.islem("readwrite",s=>s.delete(id)); },
  async haritaListe(){ const l=(await this.islem("readonly",s=>s.getAll())||[]).filter(g=>g.enlem!=null);
    haritaHavuzu.splice(0).forEach(u=>URL.revokeObjectURL(u));
    return l.map(g=>{ let u=null; if(g.blob){ u=URL.createObjectURL(g.blob); haritaHavuzu.push(u); } return Object.assign({},g,{kullanici_adi:"sen",fotoUrl:u,benim:true}); }); },
  async begen(g){ const l=await this.islem("readonly",s=>s.get(g.id)); l.begendim=!l.begendim; return this.islem("readwrite",s=>s.put(l)); }
};

/* ---------- canlı mod (Supabase) ---------- */
function scriptYukle(src){ return new Promise((res,rej)=>{ const s=document.createElement("script"); s.src=src; s.onload=res; s.onerror=rej; document.head.appendChild(s); }); }
const fotoUrl=yol=>sb.storage.from("fotograflar").getPublicUrl(yol).data.publicUrl;
async function profilYukle(){
  if(!ben){ benProfil=null; return; }
  const {data}=await sb.from("profiller").select("*").eq("id",ben.id).maybeSingle();
  benProfil=data;
  if(!benProfil){ const bek=localStorage.getItem("kiyi_bekleyen_ad");
    if(bek){ const r=await sb.from("profiller").insert({id:ben.id,kullanici_adi:bek}).select().single(); if(!r.error){ benProfil=r.data; localStorage.removeItem("kiyi_bekleyen_ad"); } } }
}
const canli={
  async listele(){
    let q=sb.from("akis").select("*").order("olusturma",{ascending:false}).limit(40);
    if(profilId) q=q.eq("kullanici_id",profilId);
    else if(mod==="takip"){ if(!ben) return []; const t=await sb.from("takipler").select("takip_edilen").eq("takip_eden",ben.id);
      const ids=(t.data||[]).map(x=>x.takip_edilen); if(!ids.length) return []; q=q.in("kullanici_id",ids); }
    else if(mod==="benim"){ if(!ben) return []; q=q.eq("kullanici_id",ben.id); }
    const {data,error}=await q; if(error) throw error;
    return data.map(g=>Object.assign(g,{fotoUrl:g.foto_yol?fotoUrl(g.foto_yol):null,benim:ben&&g.kullanici_id===ben.id}));
  },
  async haritaListe(){
    const {data,error}=await sb.from("akis").select("*").not("enlem","is",null).order("olusturma",{ascending:false}).limit(300); if(error) throw error;
    return data.map(g=>Object.assign(g,{fotoUrl:g.foto_yol?fotoUrl(g.foto_yol):null,benim:ben&&g.kullanici_id===ben.id}));
  },
  async paylas(o){
    let yol=null;
    if(o.blob){ yol=ben.id+"/"+Date.now()+".jpg";
      const y=await sb.storage.from("fotograflar").upload(yol,o.blob,{contentType:"image/jpeg"}); if(y.error) throw y.error; }
    const r=await sb.from("gonderiler").insert({kullanici_id:ben.id,metin:o.metin,tur:o.tur,foto_yol:yol,enlem:o.enlem,boylam:o.boylam}); if(r.error) throw r.error;
  },
  async sil(id,g){ if(g.foto_yol) await sb.storage.from("fotograflar").remove([g.foto_yol]); const r=await sb.from("gonderiler").delete().eq("id",id); if(r.error) throw r.error; },
  async begen(g){ if(!ben) return girisIste();
    const r=g.begendim?await sb.from("begeniler").delete().eq("kullanici_id",ben.id).eq("gonderi_id",g.id):await sb.from("begeniler").insert({kullanici_id:ben.id,gonderi_id:g.id}); if(r.error) throw r.error; },
  async takipDurum(uid){ if(!ben) return false; const {count}=await sb.from("takipler").select("*",{count:"exact",head:true}).eq("takip_eden",ben.id).eq("takip_edilen",uid); return count>0; },
  async takip(uid,et){ if(!ben) return girisIste();
    const r=et?await sb.from("takipler").insert({takip_eden:ben.id,takip_edilen:uid}):await sb.from("takipler").delete().eq("takip_eden",ben.id).eq("takip_edilen",uid); if(r.error) throw r.error; },
  async sayac(uid){
    const say=async(t,k)=>(await sb.from(t).select("*",{count:"exact",head:true}).eq(k,uid)).count||0;
    return {gonderi:await say("gonderiler","kullanici_id"),takipci:await say("takipler","takip_edilen"),takip:await say("takipler","takip_eden")};
  },
  async sikayet(g,neden){ if(!ben) return girisIste(); const r=await sb.from("sikayetler").insert({sikayet_eden:ben.id,gonderi_id:g.id,neden}); if(r.error) throw r.error; },
  async engelle(uid){ if(!ben) return girisIste(); const r=await sb.from("engeller").insert({engelleyen:ben.id,engellenen:uid}); if(r.error&&r.error.code!=="23505") throw r.error; },
  async hesapSil(){
    const l=await sb.storage.from("fotograflar").list(ben.id,{limit:1000});
    if(l.data&&l.data.length) await sb.storage.from("fotograflar").remove(l.data.map(f=>ben.id+"/"+f.name));
    const r=await sb.rpc("hesabimi_sil"); if(r.error) throw r.error; await sb.auth.signOut();
  }
};
const api=()=>CANLI?canli:yerel;

/* ---------- arayüz ---------- */
function bildir(m,hata){ const d=$("#p-bildirim"); d.textContent=m; d.className="p-bildirim"+(hata?" hata":""); d.style.display=""; clearTimeout(bildir.t); bildir.t=setTimeout(()=>d.style.display="none",4000); }
function girisIste(){ $("#p-hesap").scrollIntoView({behavior:"smooth",block:"center"}); bildir("Bunun için giriş yap ya da kayıt ol."); }

function hesapCiz(){
  const k=$("#p-hesap");
  if(!CANLI){
    k.innerHTML='<div class="dikkat-kutu"><b>Deneme modu.</b> Gönderilerin şimdilik yalnızca bu cihazda saklanıyor, başkaları göremez. Kayıt olma ve takip, uygulama sahibi sunucuyu (Supabase) bağladığında açılır.</div>';
    return;
  }
  if(ben&&benProfil){
    k.innerHTML='<div class="p-ben"><div class="avatar">'+esc(benProfil.kullanici_adi[0].toUpperCase())+'</div><div><b>@'+esc(benProfil.kullanici_adi)+'</b><div class="soluk kucuk">'+esc(ben.email||"")+'</div></div>'
      +'<div style="margin-left:auto;display:flex;gap:6px;flex-wrap:wrap"><button id="p-profilim">Profilim</button><button id="p-cikis">Çıkış</button></div></div>';
    $("#p-cikis").onclick=async()=>{ await sb.auth.signOut(); };
    $("#p-profilim").onclick=()=>profilAc(ben.id);
    return;
  }
  if(ben&&!benProfil){
    k.innerHTML='<div class="kart"><b>Kullanıcı adını seç</b><p class="soluk kucuk">3–20 karakter; küçük harf, rakam, nokta ve alt çizgi.</p><div style="display:flex;gap:8px"><input id="p-ad-sec" placeholder="ornek: karadenizli_balikci" autocomplete="username"><button class="ana" id="p-ad-kaydet">Kaydet</button></div></div>';
    $("#p-ad-kaydet").onclick=async()=>{ const ad=$("#p-ad-sec").value.trim().toLowerCase();
      if(!/^[a-z0-9_.]{3,20}$/.test(ad)) return bildir("Kullanıcı adı uygun değil.",1);
      const r=await sb.from("profiller").insert({id:ben.id,kullanici_adi:ad}); if(r.error) return bildir(r.error.code==="23505"?"Bu kullanıcı adı alınmış.":"Kaydedilemedi: "+r.error.message,1);
      await profilYukle(); hesapCiz(); akisYenile(); };
    return;
  }
  k.innerHTML='<div class="kart p-giris"><div class="segment iki" id="p-g-sekme"><button data-g="giris" class="secili">Giriş yap</button><button data-g="kayit">Kayıt ol</button></div>'
    +'<form id="p-g-form" autocomplete="on"><div class="p-kayit-alan" style="display:none"><label class="lbl">Kullanıcı adı</label><input id="p-g-ad" autocomplete="username" placeholder="karadenizli_balikci"></div>'
    +'<label class="lbl">E-posta</label><input id="p-g-eposta" type="email" autocomplete="email" required>'
    +'<label class="lbl">Şifre</label><input id="p-g-sifre" type="password" autocomplete="current-password" minlength="8" required>'
    +'<label class="katman p-kayit-alan" style="display:none;margin-top:10px"><input type="checkbox" id="p-g-onay"><span class="kucuk"><a href="kosullar.html" target="_blank">Kullanım koşullarını</a> ve <a href="gizlilik.html" target="_blank">gizlilik politikasını</a> okudum, kabul ediyorum. 15 yaşını doldurdum.</span></label>'
    +'<button class="ana" type="submit" style="margin-top:12px;width:100%;justify-content:center" id="p-g-gonder">Giriş yap</button>'
    +'<button type="button" class="baglanti kucuk" id="p-g-unuttum" style="margin-top:6px">Şifremi unuttum</button></form></div>';
  let tip="giris";
  $("#p-g-sekme").onclick=e=>{ const b=e.target.closest("button"); if(!b) return; tip=b.dataset.g;
    $$("#p-g-sekme button").forEach(x=>x.classList.toggle("secili",x===b)); $$(".p-kayit-alan").forEach(x=>x.style.display=tip==="kayit"?"":"none");
    $("#p-g-gonder").textContent=tip==="kayit"?"Kayıt ol":"Giriş yap"; $("#p-g-sifre").autocomplete=tip==="kayit"?"new-password":"current-password"; };
  $("#p-g-unuttum").onclick=async()=>{ const e=$("#p-g-eposta").value.trim(); if(!e) return bildir("Önce e-postanı yaz.",1);
    const r=await sb.auth.resetPasswordForEmail(e,{redirectTo:location.origin+location.pathname+"#paylasim"}); bildir(r.error?r.error.message:"Şifre sıfırlama bağlantısı e-postana gönderildi.",!!r.error); };
  $("#p-g-form").onsubmit=async e=>{ e.preventDefault();
    const eposta=$("#p-g-eposta").value.trim(), sifre=$("#p-g-sifre").value;
    if(tip==="kayit"){
      const ad=$("#p-g-ad").value.trim().toLowerCase();
      if(!/^[a-z0-9_.]{3,20}$/.test(ad)) return bildir("Kullanıcı adı 3–20 karakter olmalı: küçük harf, rakam, nokta, alt çizgi.",1);
      if(!$("#p-g-onay").checked) return bildir("Kayıt için koşulları kabul etmelisin.",1);
      const var_=await sb.from("profiller").select("id").eq("kullanici_adi",ad).maybeSingle(); if(var_.data) return bildir("Bu kullanıcı adı alınmış.",1);
      localStorage.setItem("kiyi_bekleyen_ad",ad);
      const r=await sb.auth.signUp({email:eposta,password:sifre,options:{emailRedirectTo:location.origin+location.pathname+"#paylasim"}});
      if(r.error) return bildir(r.error.message,1);
      if(!r.data.session) bildir("E-postana onay bağlantısı gönderildi. Onayladıktan sonra giriş yap.");
    } else {
      const r=await sb.auth.signInWithPassword({email:eposta,password:sifre});
      if(r.error) return bildir("Giriş yapılamadı: e-posta ya da şifre hatalı.",1);
    }
  };
}

function gonderiHtml(g){
  const konum=g.enlem!=null?'<button class="cip p-konum" data-git="'+g.enlem+','+g.boylam+'">'+ik("pin")+' Haritada gör</button>':"";
  const tur=g.tur?'<span class="cip yesil">'+esc(g.tur)+'</span>':"";
  return '<article class="kart p-gonderi" data-id="'+g.id+'">'
    +'<header><button class="p-kisi" data-kisi="'+esc(g.kullanici_id||"")+'"><span class="avatar">'+esc((g.kullanici_adi||"?")[0].toUpperCase())+'</span><b>@'+esc(g.kullanici_adi)+'</b></button><span class="soluk kucuk">'+once(g.olusturma)+'</span>'
    +'<button class="p-menu" data-menu="'+g.id+'" aria-label="Seçenekler">⋯</button></header>'
    +(g.fotoUrl?'<img src="'+esc(g.fotoUrl)+'" alt="'+esc(g.tur||"Paylaşılan fotoğraf")+'" loading="lazy">':'')
    +'<div class="p-govde"><div class="p-eylem"><button class="p-begen'+(g.begendim?" aktif":"")+'" data-begen="'+g.id+'">'+ik("kalp")+' <span>'+(g.begeni_sayisi||0)+'</span></button>'
    +'<button data-dis="'+g.id+'">'+ik("paylas")+' Paylaş</button>'+tur+konum+'</div>'
    +(g.metin?'<p'+(g.fotoUrl?'':' class="p-yalniz-yazi"')+'>'+esc(g.metin)+'</p>':"")+'</div></article>';
}
let sonListe=[];
async function akisYenile(){
  const a=$("#p-akis"); a.innerHTML='<div class="soluk kucuk" style="padding:20px;text-align:center">Yükleniyor…</div>';
  try{
    if(profilId) await profilBasCiz(); else $("#p-profil-bas").innerHTML="";
    sonListe=await api().listele();
    a.innerHTML=sonListe.length?sonListe.map(gonderiHtml).join(""):'<div class="kart bos">'+(mod==="takip"&&!profilId?"Takip ettiğin kimsenin gönderisi yok. Herkes sekmesinden birilerini takip et.":"Henüz gönderi yok. İlk fotoğrafı sen paylaş.")+'</div>';
  }catch(e){ a.innerHTML='<div class="kart bos">Akış yüklenemedi. İnternet bağlantını kontrol et.<br><span class="soluk kucuk">'+esc(e.message||e)+'</span></div>'; }
}
async function profilBasCiz(){
  const {data:p}=await sb.from("profiller").select("*").eq("id",profilId).maybeSingle();
  const s=await canli.sayac(profilId), benim=ben&&ben.id===profilId, takipte=!benim&&await canli.takipDurum(profilId);
  $("#p-profil-bas").innerHTML='<div class="kart p-profil"><button id="p-geri">← Akışa dön</button><div class="p-ben" style="margin-top:12px"><div class="avatar buyuk">'+esc((p&&p.kullanici_adi||"?")[0].toUpperCase())+'</div><div><b>@'+esc(p?p.kullanici_adi:"?")+'</b>'
    +'<div class="p-sayac"><span><b>'+s.gonderi+'</b> gönderi</span><span><b>'+s.takipci+'</b> takipçi</span><span><b>'+s.takip+'</b> takip</span></div></div>'
    +(benim?'':'<button class="'+(takipte?"":"ana")+'" id="p-takip" style="margin-left:auto">'+(takipte?"Takibi bırak":"Takip et")+'</button>')+'</div>'
    +(benim?'<details class="kucuk" style="margin-top:12px"><summary>Hesap ayarları</summary><p class="soluk">Hesabını sildiğinde tüm gönderilerin, fotoğrafların, beğenilerin ve takiplerin kalıcı olarak silinir.</p><button id="p-hesap-sil" class="tehlike">Hesabımı ve verilerimi sil</button></details>':'')+'</div>';
  $("#p-geri").onclick=()=>{ profilId=null; akisYenile(); };
  if($("#p-takip")) $("#p-takip").onclick=async()=>{ try{ await canli.takip(profilId,!takipte); akisYenile(); }catch(e){ bildir(e.message,1); } };
  if($("#p-hesap-sil")) $("#p-hesap-sil").onclick=async e=>{ const b=e.currentTarget;
    if(!b.dataset.onay){ b.dataset.onay=1; b.textContent="Emin misin? Geri alınamaz. Tekrar bas."; return; }
    try{ await canli.hesapSil(); profilId=null; bildir("Hesabın ve verilerin silindi."); }catch(x){ bildir("Silinemedi: "+x.message,1); } };
}
function profilAc(uid){ if(!CANLI||!uid) return; profilId=uid; $("#gorunum-paylasim").scrollTo({top:0,behavior:"smooth"}); akisYenile(); }

async function disPaylas(g){
  try{
    if(!g.fotoUrl){ const t=(g.metin||"")+" #KıyıAtlası";
      if(navigator.share) await navigator.share({text:t}); else { await navigator.clipboard.writeText(t); bildir("Yazı panoya kopyalandı."); } return; }
    const blob=await (await fetch(g.fotoUrl)).blob();
    const alt="Kıyı Atlası · "+(g.tur?g.tur+" · ":"")+new Date(g.olusturma).toLocaleDateString("tr-TR");
    const son=await yaziliFoto(blob,g.metin||"",alt);
    const dosya=new File([son],"kiyi-atlasi.jpg",{type:"image/jpeg"});
    if(navigator.canShare&&navigator.canShare({files:[dosya]})) await navigator.share({files:[dosya],text:(g.metin||"")+" #KıyıAtlası"});
    else { const a=document.createElement("a"); a.href=URL.createObjectURL(son); a.download="kiyi-atlasi.jpg"; a.click(); bildir("Fotoğraf indirildi; dilediğin uygulamada paylaşabilirsin."); }
  }catch(e){ if(e.name!=="AbortError") bildir("Paylaşılamadı: "+e.message,1); }
}

function menuAc(g,btn){
  $$(".p-acilir").forEach(x=>x.remove());
  const m=document.createElement("div"); m.className="p-acilir";
  m.innerHTML=(g.benim?'<button data-e="sil">Gönderiyi sil</button>':'')
    +(CANLI&&!g.benim?'<button data-e="sikayet">Şikâyet et</button><button data-e="engelle">Kullanıcıyı engelle</button>':'')
    +'<button data-e="kapat">Vazgeç</button>';
  btn.parentNode.appendChild(m);
  m.onclick=async e=>{ const k=e.target.dataset.e; if(!k) return; m.remove();
    try{
      if(k==="sil"){ if(!confirmSor("Gönderi silinsin mi?")) return; await api().sil(g.id,g); bildir("Gönderi silindi."); akisYenile(); degisti(); }
      if(k==="sikayet"){ const n=prompt("Şikâyet nedeni (ör. uygunsuz içerik, spam, yasak av):",""); if(n==null) return; await canli.sikayet(g,n.slice(0,300)); bildir("Teşekkürler, şikâyetin incelenecek."); }
      if(k==="engelle"){ await canli.engelle(g.kullanici_id); bildir("@"+g.kullanici_adi+" engellendi. Gönderilerini artık görmeyeceksin."); akisYenile(); }
    }catch(x){ bildir("İşlem yapılamadı: "+x.message,1); }
  };
}
const confirmSor=m=>window.confirm(m);

/* ---------- yeni gönderi ---------- */
function yeniKur(){
  const turSec=$("#p-tur");
  turSec.innerHTML='<option value="">Tür (isteğe bağlı)</option>'+(typeof TURLER!=="undefined"?TURLER:[]).map(t=>'<option>'+esc(t.ad)+'</option>').join("")+'<option>Manzara / bölge</option>';
  $("#p-foto-btn").onclick=()=>$("#p-foto").click();
  $("#p-foto").onchange=async e=>{ const f=e.target.files[0]; if(!f) return;
    try{ secilenFoto=await fotoHazirla(f); if(onizlemeUrl) URL.revokeObjectURL(onizlemeUrl); onizlemeUrl=URL.createObjectURL(secilenFoto);
      $("#p-onizleme").innerHTML='<img src="'+onizlemeUrl+'" alt="Seçilen fotoğraf"><button id="p-foto-kaldir" aria-label="Fotoğrafı kaldır">✕</button>';
      $("#p-foto-kaldir").onclick=()=>{ secilenFoto=null; $("#p-onizleme").innerHTML=""; $("#p-foto").value=""; };
    }catch(x){ bildir("Fotoğraf açılamadı.",1); } };
  $("#p-gonder").onclick=async()=>{
    if(!secilenFoto&&!$("#p-metin").value.trim()) return bildir("Bir fotoğraf ekle ya da birkaç satır yaz.",1);
    if(CANLI&&!(ben&&benProfil)) return girisIste();
    const b=$("#p-gonder"); b.disabled=true; b.textContent="Paylaşılıyor…";
    try{
      let enlem=null,boylam=null; const k=$("#p-konum").value;
      if(k==="harita"){ if(typeof analizNokta==="undefined"||!analizNokta) throw new Error("Önce haritada bir yere dokun."); [enlem,boylam]=analizNokta; }
      if(k==="gps"){ const p=await new Promise((res,rej)=>navigator.geolocation.getCurrentPosition(res,rej,{timeout:10000})); enlem=p.coords.latitude; boylam=p.coords.longitude; }
      if(enlem!=null){ enlem=Math.round(enlem*100)/100; boylam=Math.round(boylam*100)/100; } // ~1 km: tam av noktası paylaşılmaz
      await api().paylas({blob:secilenFoto,metin:$("#p-metin").value.trim().slice(0,1000),tur:$("#p-tur").value||null,enlem,boylam});
      secilenFoto=null; $("#p-onizleme").innerHTML=""; $("#p-foto").value=""; $("#p-metin").value=""; $("#p-tur").value="";
      bildir("Paylaşıldı."); degisti(); mod=CANLI?"herkes":mod; profilId=null; sekmeIsaretle(); akisYenile();
    }catch(x){ bildir(x.code===1?"Konum izni verilmedi.":"Paylaşılamadı: "+(x.message||x),1); }
    b.disabled=false; b.innerHTML=ik("gonder")+" Paylaş";
  };
}
function sekmeIsaretle(){ $$("#p-sekme button").forEach(b=>b.classList.toggle("secili",b.dataset.m===mod)); }

/* ---------- başlat ---------- */
async function basla(){
  if(hazir) return; hazir=true;
  yeniKur();
  if(!CANLI){ $("#p-sekme").style.display="none"; }
  $("#p-sekme").onclick=e=>{ const b=e.target.closest("button"); if(!b) return; mod=b.dataset.m; profilId=null; sekmeIsaretle(); akisYenile(); };
  $("#p-akis").onclick=e=>{
    const t=e.target.closest("button"); if(!t) return; const id=+t.dataset.begen||+t.dataset.dis||+t.dataset.menu;
    const g=sonListe.find(x=>x.id==(t.dataset.begen||t.dataset.dis||t.dataset.menu));
    if(t.dataset.kisi) return profilAc(t.dataset.kisi);
    if(t.dataset.git){ const [la,lo]=t.dataset.git.split(",").map(Number); location.hash="#harita"; setTimeout(()=>{ if(typeof harita!=="undefined"&&harita) harita.setView([la,lo],13); if(window.payAc) window.payAc(); },150); return; }
    if(!g) return;
    if(t.dataset.begen) api().begen(g).then(akisYenile).catch(x=>bildir(x.message,1));
    if(t.dataset.dis) disPaylas(g);
    if(t.dataset.menu) menuAc(g,t);
  };
  if(CANLI){
    try{
      await scriptYukle("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js");
      sb=window.supabase.createClient(AYAR.supabaseUrl,AYAR.supabaseAnonKey);
      const {data}=await sb.auth.getSession(); ben=data.session?data.session.user:null; await profilYukle();
      sb.auth.onAuthStateChange(async(_e,s)=>{ ben=s?s.user:null; await profilYukle(); hesapCiz(); akisYenile(); });
    }catch(e){ $("#p-hesap").innerHTML='<div class="dikkat-kutu">Sunucuya bağlanılamadı. İnternet bağlantını kontrol et.</div>'; }
  }
  hesapCiz(); akisYenile();
}
const degisti=()=>window.dispatchEvent(new Event("paylasim-degisti"));
let baslaP=null; const baslat=()=>baslaP||(baslaP=basla());
window.paylasimGoster=baslat;
// Harita katmanı için: konumu olan gönderiler
window.paylasimHaritaVeri=async()=>{ await baslat(); const l=CANLI?(sb?await canli.haritaListe():[]):await yerel.haritaListe();
  return l.map(g=>Object.assign(g,{zaman:once(g.olusturma)})); };
window.paylasimProfilAc=uid=>{ location.hash="#paylasim"; setTimeout(()=>{ baslat().then(()=>profilAc(uid)); },150); };
})();
