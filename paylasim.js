/* Kıyı Atlası · Paylaşım sekmesi
   Canlı mod: Supabase (ayar.js doluysa). Deneme modu: gönderiler bu cihazda (IndexedDB). */
(function(){
"use strict";
const AYAR=window.KIYI_AYAR||{};
const CANLI=!!(AYAR.supabaseUrl&&AYAR.supabaseAnonKey);
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const ik=(id)=>'<svg class="ik"><use href="#i-'+id+'"/></svg>';
let sb=null, ben=null, benProfil=null, mod="herkes", profilId=null, hazir=false, secilenFoto=null, secilenVideo=false, onizlemeUrl=null;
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
  async hepsi(){ return await this.islem("readonly",s=>s.getAll())||[]; },
  bicim(g,havuz){ let u=null; if(g.blob){ u=URL.createObjectURL(g.blob); havuz.push(u); }
    return Object.assign({},g,{kullanici_adi:"sen",fotoUrl:u,benim:true,begeni_sayisi:g.begendim?1:0,yorum_sayisi:(g.yorumlar||[]).length,repost_sayisi:0}); },
  async listele(){ let l=await this.hepsi(); l.sort((a,b)=>b.id-a.id);
    if(mod==="kayit") l=l.filter(g=>g.kaydettim);
    urlHavuzu.splice(0).forEach(u=>URL.revokeObjectURL(u));
    return l.map(g=>this.bicim(g,urlHavuzu)); },
  async haritaListe(){ const l=(await this.hepsi()).filter(g=>g.enlem!=null);
    haritaHavuzu.splice(0).forEach(u=>URL.revokeObjectURL(u));
    return l.map(g=>this.bicim(g,haritaHavuzu)); },
  paylas(o){ return this.islem("readwrite",s=>s.put({id:Date.now(),blob:o.blob,medya_tur:o.blob?(o.video?"video":"foto"):null,metin:o.metin,tur:o.tur,enlem:o.enlem,boylam:o.boylam,olusturma:new Date().toISOString(),begendim:false,yorumlar:[]})); },
  sil(id){ return this.islem("readwrite",s=>s.delete(id)); },
  async degistir(id,f){ const l=await this.islem("readonly",s=>s.get(id)); f(l); return this.islem("readwrite",s=>s.put(l)); },
  begen(g){ return this.degistir(g.id,l=>l.begendim=!l.begendim); },
  kaydet(g){ return this.degistir(g.id,l=>l.kaydettim=!l.kaydettim); },
  duzenle(g,o){ return this.degistir(g.id,l=>{ l.metin=o.metin; l.tur=o.tur; l.duzenleme=new Date().toISOString(); }); },
  async begenenler(g){ return g.begendim?[{kullanici_adi:"sen"}]:[]; },
  async repost(){ bildir("Yeniden paylaşım, hesaplar açılınca çalışır.",1); },
  async yorumlar(g){ const l=await this.islem("readonly",s=>s.get(g.id)); return (l.yorumlar||[]).map(y=>Object.assign({},y,{kullanici_adi:"sen",benim:true})); },
  yorumEkle(g,metin){ return this.degistir(g.id,l=>{ (l.yorumlar=l.yorumlar||[]).push({id:Date.now(),metin,olusturma:new Date().toISOString()}); }); },
  yorumSil(g,y){ return this.degistir(g.id,l=>{ l.yorumlar=(l.yorumlar||[]).filter(x=>x.id!==y.id); }); }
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
  bicim(g){ return Object.assign(g,{fotoUrl:g.foto_yol?fotoUrl(g.foto_yol):null,benim:!!(ben&&g.kullanici_id===ben.id)}); },
  async akisIdler(ids){ if(!ids.length) return []; const {data,error}=await sb.from("akis").select("*").in("id",ids); if(error) throw error; return data; },
  // kişilerin gönderileri + yeniden paylaştıkları, zamana göre karışık
  async kisilerAkisi(uids){
    if(!uids.length) return [];
    const [g,r]=await Promise.all([
      sb.from("akis").select("*").in("kullanici_id",uids).order("olusturma",{ascending:false}).limit(40),
      sb.from("repostlar").select("gonderi_id,kullanici_id,olusturma").in("kullanici_id",uids).order("olusturma",{ascending:false}).limit(40)]);
    if(g.error) throw g.error;
    const rp=r.data||[], liste=g.data.map(x=>Object.assign(x,{_sira:x.olusturma}));
    if(rp.length){
      const [gon,ad]=await Promise.all([this.akisIdler([...new Set(rp.map(x=>x.gonderi_id))]),
        sb.from("profiller").select("id,kullanici_adi").in("id",[...new Set(rp.map(x=>x.kullanici_id))])]);
      const adlar=Object.fromEntries((ad.data||[]).map(p=>[p.id,p.kullanici_adi])), gm=Object.fromEntries(gon.map(x=>[x.id,x]));
      rp.forEach(x=>{ const o=gm[x.gonderi_id]; if(o) liste.push(Object.assign({},o,{_sira:x.olusturma,repost_eden:adlar[x.kullanici_id]||"?"})); });
    }
    liste.sort((a,b)=>new Date(b._sira)-new Date(a._sira));
    const gor=new Set(); return liste.filter(x=>!gor.has(x.id)&&gor.add(x.id)).slice(0,50);
  },
  async listele(){
    let data;
    if(profilId) data=await this.kisilerAkisi([profilId]);
    else if(mod==="takip"){ if(!ben) return []; const t=await sb.from("takipler").select("takip_edilen").eq("takip_eden",ben.id);
      data=await this.kisilerAkisi((t.data||[]).map(x=>x.takip_edilen)); }
    else if(mod==="benim"){ if(!ben) return []; data=await this.kisilerAkisi([ben.id]); }
    else if(mod==="kayit"){ if(!ben) return []; const k=await sb.from("kaydedilenler").select("gonderi_id").eq("kullanici_id",ben.id).order("olusturma",{ascending:false}).limit(60);
      const ids=(k.data||[]).map(x=>x.gonderi_id); const gm=Object.fromEntries((await this.akisIdler(ids)).map(x=>[x.id,x])); data=ids.map(i=>gm[i]).filter(Boolean); }
    else { const r=await sb.from("akis").select("*").order("olusturma",{ascending:false}).limit(40); if(r.error) throw r.error; data=r.data; }
    return data.map(g=>this.bicim(g));
  },
  async kaydet(g){ if(!ben) return girisIste();
    const r=g.kaydettim?await sb.from("kaydedilenler").delete().eq("kullanici_id",ben.id).eq("gonderi_id",g.id):await sb.from("kaydedilenler").insert({kullanici_id:ben.id,gonderi_id:g.id}); if(r.error) throw r.error; },
  async repost(g){ if(!ben) return girisIste(); if(g.benim) return bildir("Kendi gönderini yeniden paylaşamazsın.",1);
    const r=g.repostladim?await sb.from("repostlar").delete().eq("kullanici_id",ben.id).eq("gonderi_id",g.id):await sb.from("repostlar").insert({kullanici_id:ben.id,gonderi_id:g.id}); if(r.error) throw r.error;
    bildir(g.repostladim?"Yeniden paylaşım geri alındı.":"Takipçilerinin akışında görünecek."); },
  async duzenle(g,o){ const r=await sb.from("gonderiler").update({metin:o.metin||null,tur:o.tur,duzenleme:new Date().toISOString()}).eq("id",g.id).select("id"); if(r.error) throw r.error; if(!r.data.length) throw new Error("Yetki yok"); },
  async begenenler(g){ const b=await sb.from("begeniler").select("kullanici_id").eq("gonderi_id",g.id).limit(500); if(b.error) throw b.error;
    const ids=b.data.map(x=>x.kullanici_id); if(!ids.length) return [];
    const p=await sb.from("profiller").select("id,kullanici_adi,ad").in("id",ids); if(p.error) throw p.error; return p.data; },
  async yorumlar(g){ const {data,error}=await sb.from("yorum_akis").select("*").eq("gonderi_id",g.id).order("olusturma").limit(200); if(error) throw error;
    return data.map(y=>Object.assign(y,{benim:!!(ben&&y.kullanici_id===ben.id),silebilir:!!(ben&&(y.kullanici_id===ben.id||g.kullanici_id===ben.id))})); },
  async yorumEkle(g,metin){ if(!ben) return girisIste(); const r=await sb.from("yorumlar").insert({gonderi_id:g.id,kullanici_id:ben.id,metin}); if(r.error) throw r.error; },
  async yorumSil(g,y){ const r=await sb.from("yorumlar").delete().eq("id",y.id); if(r.error) throw r.error; },
  async yorumSikayet(y,neden){ if(!ben) return girisIste(); const r=await sb.from("sikayetler").insert({sikayet_eden:ben.id,yorum_id:y.id,neden}); if(r.error) throw r.error; },
  async haritaListe(){
    const {data,error}=await sb.from("akis").select("*").not("enlem","is",null).order("olusturma",{ascending:false}).limit(300); if(error) throw error;
    return data.map(g=>this.bicim(g));
  },
  async paylas(o){
    let yol=null;
    if(o.blob){ const uz=o.video?((o.blob.type.split("/")[1]||"mp4").replace("quicktime","mov")):"jpg"; yol=ben.id+"/"+Date.now()+"."+uz;
      const y=await sb.storage.from("fotograflar").upload(yol,o.blob,{contentType:o.blob.type||"image/jpeg"}); if(y.error) throw y.error; }
    const r=await sb.from("gonderiler").insert({kullanici_id:ben.id,metin:o.metin,tur:o.tur,foto_yol:yol,medya_tur:o.blob?(o.video?"video":"foto"):null,enlem:o.enlem,boylam:o.boylam}); if(r.error) throw r.error;
  },
  async sil(id,g){ const r=await sb.from("gonderiler").delete().eq("id",id).select("id"); if(r.error) throw r.error; if(!r.data||!r.data.length) throw new Error("Gönderi bulunamadı ya da silme yetkin yok.");
    if(g.foto_yol) await sb.storage.from("fotograflar").remove([g.foto_yol]); },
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
function girisIste(){ girisAc(ben?null:"giris"); gMesaj("Bunun için giriş yap ya da kayıt ol."); }

function hesapCiz(){
  const k=$("#p-hesap");
  const av=$("#p-yeni-avatar"); if(av) av.textContent=(CANLI&&benProfil)?benProfil.kullanici_adi[0].toUpperCase():"+";
  if(!CANLI){
    k.innerHTML='<div class="dikkat-kutu"><b>Deneme modu.</b> Gönderilerin şimdilik yalnızca bu cihazda saklanıyor, başkaları göremez. Kayıt olma ve takip, uygulama sahibi sunucuyu (Supabase) bağladığında açılır.</div>';
    return;
  }
  if(ben&&benProfil){
    k.innerHTML='<div class="p-ben"><div class="avatar">'+esc(benProfil.kullanici_adi[0].toUpperCase())+'</div><div><b>@'+esc(benProfil.kullanici_adi)+'</b><div class="soluk kucuk">'+esc(ben.email||"")+'</div></div>'
      +'<div style="margin-left:auto;display:flex;gap:6px;flex-wrap:wrap"><button id="p-profilim">Profilim</button><button id="p-cikis">Çıkış</button></div></div>';
    $("#p-cikis").onclick=async()=>{ await sb.auth.signOut(); };
    $("#p-profilim").onclick=()=>profilAc(ben.id);
    girisKapat(); return;
  }
  k.innerHTML='<div class="kart p-giris-cagri"><div><b>Topluluğa katıl</b><div class="soluk kucuk">Paylaşmak, beğenmek, yorum yapmak ve takip etmek için giriş yap.</div></div><button class="ana" id="p-giris-ac">Giriş yap / Kayıt ol</button></div>';
  $("#p-giris-ac").onclick=()=>girisAc(ben?null:"kayit");
  if(girisAcik()) girisAc(ben?null:girisTip);
}

/* ---------- açılış: giriş / kayıt ekranı ---------- */
let girisTip="kayit";
const girisAcik=()=>{ const o=$("#giris-ekran"); return !!(o&&!o.hidden); };
function girisKapat(gec){ const o=$("#giris-ekran"); if(o) o.hidden=true; document.body.classList.remove("giris-modu"); if(gec) try{ sessionStorage.setItem("kiyi_giris_gec","1"); }catch(e){} }
function gMesaj(m,hata){ const d=$("#g-mesaj"); if(!d) return bildir(m,hata); d.textContent=m; d.className="g-mesaj"+(hata?" hata":""); d.hidden=false; }
function girisAc(tip){
  if(!CANLI) return;
  if(tip) girisTip=tip;
  let o=$("#giris-ekran");
  if(!o){ o=document.createElement("div"); o.id="giris-ekran"; o.setAttribute("role","dialog"); o.setAttribute("aria-modal","true"); o.setAttribute("aria-label","Giriş yap ya da kayıt ol"); document.body.appendChild(o); }
  o.hidden=false; document.body.classList.add("giris-modu");
  const bas='<div class="g-kutu"><div class="g-logo"><svg class="ik"><use href="#i-balik"/></svg></div><h1>Kıyı Atlası</h1><p class="g-alt">Karadeniz kıyısının balıkçı topluluğu. Avını paylaş, nerede ne tutulduğunu gör, balıkçıları takip et.</p>';
  const son='<div id="g-mesaj" class="g-mesaj" hidden></div><button type="button" class="g-gec" id="g-gec">Şimdilik kayıt olmadan haritaya göz at</button></div>';
  if(ben&&!benProfil){
    o.innerHTML=bas+'<div class="g-form"><b>Son adım: kullanıcı adını seç</b><p class="soluk kucuk">3–20 karakter; küçük harf, rakam, nokta ve alt çizgi. Profilinde ve gönderilerinde görünür.</p>'
      +'<input id="g-ad-sec" placeholder="karadenizli_balikci" autocomplete="username" autocapitalize="none"><button class="ana g-ana" id="g-ad-kaydet">Devam et</button></div>'+son;
    $("#g-ad-kaydet").onclick=async()=>{ const ad=$("#g-ad-sec").value.trim().toLowerCase();
      if(!/^[a-z0-9_.]{3,20}$/.test(ad)) return gMesaj("Kullanıcı adı uygun değil: 3–20 karakter, küçük harf, rakam, nokta, alt çizgi.",1);
      const r=await sb.from("profiller").insert({id:ben.id,kullanici_adi:ad}); if(r.error) return gMesaj(r.error.code==="23505"?"Bu kullanıcı adı alınmış, başka bir tane dene.":"Kaydedilemedi: "+r.error.message,1);
      await profilYukle(); hesapCiz(); akisYenile(); bildir("Hoş geldin @"+ad+"!"); };
  } else {
    const kayit=girisTip==="kayit";
    o.innerHTML=bas+'<div class="segment iki g-sekme" id="g-sekme"><button data-g="kayit" class="'+(kayit?"secili":"")+'">Kayıt ol</button><button data-g="giris" class="'+(kayit?"":"secili")+'">Giriş yap</button></div>'
      +'<form id="g-form" class="g-form" autocomplete="on">'
      +(kayit?'<label class="lbl">Kullanıcı adı</label><input id="g-ad" autocomplete="username" autocapitalize="none" placeholder="karadenizli_balikci">':'')
      +'<label class="lbl">E-posta</label><input id="g-eposta" type="email" autocomplete="email" required>'
      +'<label class="lbl">Şifre'+(kayit?' (en az 8 karakter)':'')+'</label><input id="g-sifre" type="password" autocomplete="'+(kayit?"new-password":"current-password")+'" minlength="8" required>'
      +(kayit?'<label class="g-onay"><input type="checkbox" id="g-onay"><span><a href="kosullar.html" target="_blank">Kullanım koşullarını</a> ve <a href="gizlilik.html" target="_blank">gizlilik politikasını</a> okudum, kabul ediyorum. 15 yaşını doldurdum.</span></label>':'')
      +'<button class="ana g-ana" type="submit">'+(kayit?"Kayıt ol":"Giriş yap")+'</button>'
      +(kayit?'':'<button type="button" class="g-gec" id="g-unuttum">Şifremi unuttum</button>')+'</form>'+son;
    $("#g-sekme").onclick=e=>{ const b=e.target.closest("button"); if(b) girisAc(b.dataset.g); };
    if($("#g-unuttum")) $("#g-unuttum").onclick=async()=>{ const e=$("#g-eposta").value.trim(); if(!e) return gMesaj("Önce e-postanı yaz.",1);
      const r=await sb.auth.resetPasswordForEmail(e,{redirectTo:location.origin+location.pathname+"#paylasim"}); gMesaj(r.error?r.error.message:"Şifre sıfırlama bağlantısı e-postana gönderildi.",!!r.error); };
    $("#g-form").onsubmit=async e=>{ e.preventDefault();
      const eposta=$("#g-eposta").value.trim(), sifre=$("#g-sifre").value, btn=e.submitter||$("#g-form .g-ana");
      btn.disabled=true;
      try{
        if(kayit){
          const ad=$("#g-ad").value.trim().toLowerCase();
          if(!/^[a-z0-9_.]{3,20}$/.test(ad)) return gMesaj("Kullanıcı adı 3–20 karakter olmalı: küçük harf, rakam, nokta, alt çizgi.",1);
          if(!$("#g-onay").checked) return gMesaj("Kayıt için koşulları kabul etmelisin.",1);
          const var_=await sb.from("profiller").select("id").eq("kullanici_adi",ad).maybeSingle(); if(var_.data) return gMesaj("Bu kullanıcı adı alınmış, başka bir tane dene.",1);
          localStorage.setItem("kiyi_bekleyen_ad",ad);
          const r=await sb.auth.signUp({email:eposta,password:sifre,options:{emailRedirectTo:location.origin+location.pathname+"#paylasim"}});
          if(r.error) return gMesaj(r.error.message,1);
          if(!r.data.session){ girisAc("giris"); $("#g-eposta").value=eposta; gMesaj("Neredeyse bitti! "+eposta+" adresine bir onay bağlantısı gönderdik. Bağlantıya dokun, sonra buradan giriş yap."); }
        } else {
          const r=await sb.auth.signInWithPassword({email:eposta,password:sifre});
          if(r.error) return gMesaj(/confirm/i.test(r.error.message)?"E-postan henüz onaylanmamış. Gelen kutundaki (ya da spam klasöründeki) bağlantıya dokun.":"Giriş yapılamadı: e-posta ya da şifre hatalı.",1);
        }
      } finally { btn.disabled=false; }
    };
  }
  $("#g-gec").onclick=()=>girisKapat(true);
}

function medyaHtml(g){ if(!g.fotoUrl) return "";
  return g.medya_tur==="video"?'<video src="'+esc(g.fotoUrl)+'" controls playsinline preload="metadata"></video>':'<img src="'+esc(g.fotoUrl)+'" alt="'+esc(g.tur||"Paylaşılan fotoğraf")+'" loading="lazy">'; }
window.paylasimMedyaHtml=medyaHtml;
function gonderiHtml(g){
  const konum=g.enlem!=null?'<button class="cip p-konum" data-git="'+g.enlem+','+g.boylam+'" data-gid="'+g.id+'">'+ik("pin")+' Bu konumdaki paylaşımlar</button>':"";
  const tur=g.tur?'<span class="cip yesil">'+esc(g.tur)+'</span>':"";
  const say=n=>n?' <span>'+n+'</span>':'';
  return '<article class="kart p-gonderi" data-id="'+g.id+'">'
    +(g.repost_eden?'<div class="p-repost-bas">'+ik("repost")+' @'+esc(g.repost_eden)+' yeniden paylaştı</div>':'')
    +'<div class="p-bas"><button class="p-kisi" data-kisi="'+esc(g.kullanici_id||"")+'"><span class="avatar">'+esc((g.kullanici_adi||"?")[0].toUpperCase())+'</span><b>@'+esc(g.kullanici_adi)+'</b></button><span class="soluk kucuk">'+once(g.olusturma)+(g.duzenleme?' · düzenlendi':'')+'</span>'
    +'<button class="p-menu" data-e="menu" aria-label="Seçenekler"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></button></div>'
    +medyaHtml(g)
    +'<div class="p-govde"><div class="p-eylem">'
    +'<button class="p-begen'+(g.begendim?" aktif":"")+'" data-e="begen" aria-label="Beğen">'+ik("kalp")+' <span>'+(g.begeni_sayisi||0)+'</span></button>'
    +'<button data-e="yorum" aria-label="Yorumlar">'+ik("yorum")+say(g.yorum_sayisi)+'</button>'
    +(CANLI?'<button class="p-rp'+(g.repostladim?" aktif":"")+'" data-e="repost" aria-label="Yeniden paylaş"'+(g.benim?' disabled title="Kendi gönderin"':'')+'>'+ik("repost")+say(g.repost_sayisi)+'</button>':'')
    +'<button data-e="dis" aria-label="Dışarıda paylaş">'+ik("paylas")+'</button>'
    +'<button class="p-kaydet'+(g.kaydettim?" aktif":"")+'" data-e="kaydet" aria-label="Kaydet" style="margin-left:auto">'+ik("kaydet")+'</button></div>'
    +(g.metin?'<p'+(g.fotoUrl?'':' class="p-yalniz-yazi"')+'>'+esc(g.metin)+'</p>':"")
    +((tur||konum)?'<div class="p-eylem" style="margin-top:6px">'+tur+konum+'</div>':'')
    +'<div class="p-yorumlar" hidden></div></div></article>';
}
async function yorumlarAc(g,kutu,zorla){
  if(!kutu.hidden&&!zorla){ kutu.hidden=true; return; }
  kutu.hidden=false; kutu.innerHTML='<div class="soluk kucuk">Yorumlar yükleniyor…</div>';
  try{
    const l=await api().yorumlar(g);
    kutu.innerHTML=(l.length?l.map(y=>'<div class="p-yorum" data-yid="'+y.id+'"><b>@'+esc(y.kullanici_adi)+'</b> '+esc(y.metin)
        +' <span class="soluk kucuk">'+once(y.olusturma)+'</span>'
        +((y.benim||y.silebilir)?' <button class="p-yorum-e" data-ye="sil">Sil</button>':(CANLI?' <button class="p-yorum-e" data-ye="sikayet">Şikâyet</button>':''))+'</div>').join("")
      :'<div class="soluk kucuk">İlk yorumu sen yaz.</div>')
      +'<form class="p-yorum-yaz"><input maxlength="500" placeholder="Yorum yaz…" aria-label="Yorum"><button class="ana" type="submit">Gönder</button></form>';
    const f=kutu.querySelector("form");
    f.onsubmit=async e=>{ e.preventDefault(); const m=f.querySelector("input").value.trim(); if(!m) return;
      if(CANLI&&!ben) return girisIste();
      try{ await api().yorumEkle(g,m); g.yorum_sayisi=(g.yorum_sayisi||0)+1; sayacYaz(g); yorumlarAc(g,kutu,true); }catch(x){ bildir("Yorum gönderilemedi: "+x.message,1); } };
    kutu.querySelectorAll(".p-yorum-e").forEach(b=>b.onclick=async()=>{ const y=l.find(x=>x.id==b.closest(".p-yorum").dataset.yid);
      try{
        if(b.dataset.ye==="sil"){ await api().yorumSil(g,y); g.yorum_sayisi=Math.max(0,(g.yorum_sayisi||1)-1); sayacYaz(g); yorumlarAc(g,kutu,true); }
        else { const n=prompt("Şikâyet nedeni:",""); if(n==null) return; await canli.yorumSikayet(y,n.slice(0,300)); bildir("Teşekkürler, şikâyetin incelenecek."); }
      }catch(x){ bildir("İşlem yapılamadı: "+x.message,1); } });
  }catch(x){ kutu.innerHTML='<div class="soluk kucuk">Yorumlar yüklenemedi.</div>'; }
}
function yeniCiz(g){ $$('.p-gonderi[data-id="'+g.id+'"]').forEach(a=>{ const acik=!a.querySelector(".p-yorumlar").hidden; const d=document.createElement("div"); d.innerHTML=gonderiHtml(g); const yeni=d.firstChild; a.replaceWith(yeni); if(acik) yorumlarAc(g,yeni.querySelector(".p-yorumlar"),true); }); }
function sayacYaz(g){ $$('.p-gonderi[data-id="'+g.id+'"] [data-e="yorum"]').forEach(b=>b.innerHTML=ik("yorum")+(g.yorum_sayisi?' <span>'+g.yorum_sayisi+'</span>':'')); }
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
  const kad=p?p.kullanici_adi:"?";
  $("#p-profil-bas").innerHTML='<div class="kart p-profil"><button id="p-geri">← Akışa dön</button><div class="p-ben" style="margin-top:12px"><div class="avatar buyuk">'+esc(kad[0].toUpperCase())+'</div><div>'
    +(p&&p.ad?'<b style="font-size:16px">'+esc(p.ad)+'</b><div class="soluk">@'+esc(kad)+'</div>':'<b style="font-size:16px">@'+esc(kad)+'</b>')
    +'<div class="p-sayac"><span><b>'+s.gonderi+'</b> gönderi</span><button data-liste="takipci"><b>'+s.takipci+'</b> takipçi</button><button data-liste="takip"><b>'+s.takip+'</b> takip</button></div></div>'
    +(benim?'':'<button class="'+(takipte?"":"ana")+'" id="p-takip" style="margin-left:auto">'+(takipte?"Takibi bırak":"Takip et")+'</button>')+'</div>'
    +'<div id="p-kisi-liste"></div>'
    +(benim?'<details class="kucuk" style="margin-top:12px"><summary>Profili düzenle ve hesap ayarları</summary>'
      +'<label class="soluk" style="display:block;margin-top:8px">Görünen ad</label><div class="p-yorum-yaz"><input id="p-ad" maxlength="40" value="'+esc(p&&p.ad||"")+'" placeholder="Ör. Ahmet Yılmaz"><button id="p-ad-kaydet" class="ana">Kaydet</button></div>'
      +'<p class="soluk">Hesabını sildiğinde tüm gönderilerin, fotoğrafların, videoların, yorumların, beğenilerin ve takiplerin kalıcı olarak silinir.</p><button id="p-hesap-sil" class="tehlike">Hesabımı ve verilerimi sil</button></details>':'')+'</div>';
  $$("#p-profil-bas [data-liste]").forEach(b=>b.onclick=()=>kisiListesi(b.dataset.liste));
  if($("#p-ad-kaydet")) $("#p-ad-kaydet").onclick=async()=>{ const r=await sb.from("profiller").update({ad:$("#p-ad").value.trim()||null}).eq("id",ben.id); if(r.error) bildir(r.error.message,1); else { bildir("Profil güncellendi."); profilBasCiz(); } };
  $("#p-geri").onclick=()=>{ profilId=null; akisYenile(); };
  if($("#p-takip")) $("#p-takip").onclick=async()=>{ try{ await canli.takip(profilId,!takipte); akisYenile(); }catch(e){ bildir(e.message,1); } };
  if($("#p-hesap-sil")) $("#p-hesap-sil").onclick=async e=>{ const b=e.currentTarget;
    if(!b.dataset.onay){ b.dataset.onay=1; b.textContent="Emin misin? Geri alınamaz. Tekrar bas."; return; }
    try{ await canli.hesapSil(); profilId=null; bildir("Hesabın ve verilerin silindi."); }catch(x){ bildir("Silinemedi: "+x.message,1); } };
}
async function kisiListesi(tip){
  const k=$("#p-kisi-liste"); if(k.dataset.tip===tip&&k.innerHTML){ k.innerHTML=""; k.dataset.tip=""; return; }
  k.dataset.tip=tip; k.innerHTML='<div class="p-kisi-liste soluk kucuk">Yükleniyor…</div>';
  const [bu,o]=tip==="takipci"?["takip_edilen","takip_eden"]:["takip_eden","takip_edilen"];
  const t=await sb.from("takipler").select(o).eq(bu,profilId).limit(500); const ids=(t.data||[]).map(x=>x[o]);
  const pr=ids.length?(await sb.from("profiller").select("id,kullanici_adi,ad").in("id",ids)).data||[]:[];
  k.innerHTML='<div class="p-kisi-liste"><b class="kucuk">'+(tip==="takipci"?"Takipçiler":"Takip edilenler")+'</b>'
    +(pr.length?pr.map(x=>'<button class="p-kisi" data-kisi="'+x.id+'"><span class="avatar">'+esc(x.kullanici_adi[0].toUpperCase())+'</span>@'+esc(x.kullanici_adi)+(x.ad?' <span class="soluk" style="font-weight:400">'+esc(x.ad)+'</span>':'')+'</button>').join(""):'<span class="soluk kucuk">Henüz kimse yok.</span>')+'</div>';
  k.querySelectorAll("[data-kisi]").forEach(b=>b.onclick=()=>profilAc(b.dataset.kisi));
}
function profilAc(uid){ if(!CANLI||!uid) return; profilId=uid; $("#gorunum-paylasim").scrollTo({top:0,behavior:"smooth"}); akisYenile(); }

async function disPaylas(g){
  try{
    if(!g.fotoUrl){ const t=(g.metin||"")+" #KıyıAtlası";
      if(navigator.share) await navigator.share({text:t}); else { await navigator.clipboard.writeText(t); bildir("Yazı panoya kopyalandı."); } return; }
    const blob=await (await fetch(g.fotoUrl)).blob();
    if(g.medya_tur==="video"){ const d=new File([blob],"kiyi-atlasi."+(blob.type.split("/")[1]||"mp4"),{type:blob.type});
      if(navigator.canShare&&navigator.canShare({files:[d]})) return await navigator.share({files:[d],text:(g.metin||"")+" #KıyıAtlası"});
      const a=document.createElement("a"); a.href=URL.createObjectURL(d); a.download=d.name; a.click(); return bildir("Video indirildi; dilediğin uygulamada paylaşabilirsin."); }
    const alt="Kıyı Atlası · "+(g.tur?g.tur+" · ":"")+new Date(g.olusturma).toLocaleDateString("tr-TR");
    const son=await yaziliFoto(blob,g.metin||"",alt);
    const dosya=new File([son],"kiyi-atlasi.jpg",{type:"image/jpeg"});
    if(navigator.canShare&&navigator.canShare({files:[dosya]})) await navigator.share({files:[dosya],text:(g.metin||"")+" #KıyıAtlası"});
    else { const a=document.createElement("a"); a.href=URL.createObjectURL(son); a.download="kiyi-atlasi.jpg"; a.click(); bildir("Fotoğraf indirildi; dilediğin uygulamada paylaşabilirsin."); }
  }catch(e){ if(e.name!=="AbortError") bildir("Paylaşılamadı: "+e.message,1); }
}

function menuAc(g,btn){
  const vardi=btn.parentNode.querySelector(".p-acilir"); $$(".p-acilir").forEach(x=>x.remove()); if(vardi) return;
  const m=document.createElement("div"); m.className="p-acilir"; m.setAttribute("role","menu");
  m.innerHTML=(g.benim?'<button data-e="duzenle">✎ Düzenle</button>':'')
    +'<button data-e="begenenler">♥ Beğenenleri gör</button>'
    +(CANLI&&!g.benim?'<button data-e="profil">👤 Profili gör</button><button data-e="sikayet">⚑ Şikâyet et</button><button data-e="engelle">⊘ Kullanıcıyı engelle</button>':'')
    +(g.benim?'<button data-e="sil" class="tehlike-yazi">🗑 Sil</button>':'')
    +'<button data-e="kapat" class="soluk">Vazgeç</button>';
  btn.parentNode.appendChild(m);
  const kapat=ev=>{ if(!m.contains(ev.target)&&ev.target!==btn){ m.remove(); document.removeEventListener("click",kapat,true); } };
  setTimeout(()=>document.addEventListener("click",kapat,true),0);
  m.onclick=async e=>{ e.stopPropagation(); const b=e.target.closest("button"); const k=b&&b.dataset.e; if(!k) return;
    if(k==="sil"&&!b.dataset.onay){ b.dataset.onay="1"; b.innerHTML="Emin misin? Silmek için tekrar dokun"; b.classList.add("onay"); return; }
    m.remove(); document.removeEventListener("click",kapat,true);
    const art=btn.closest(".p-gonderi");
    try{
      if(k==="duzenle") duzenleAc(g,art);
      if(k==="begenenler") begenenleriGoster(g,art);
      if(k==="profil") profilAc(g.kullanici_id);
      if(k==="sil"){ art.style.opacity=".4"; await api().sil(g.id,g); art.remove(); sonListe=sonListe.filter(x=>x.id!==g.id); bildir("Gönderi silindi."); degisti(); }
      if(k==="sikayet"){ const n=prompt("Şikâyet nedeni (ör. uygunsuz içerik, spam, yasak av):",""); if(n==null) return; await canli.sikayet(g,n.slice(0,300)); bildir("Teşekkürler, şikâyetin incelenecek."); }
      if(k==="engelle"){ await canli.engelle(g.kullanici_id); bildir("@"+g.kullanici_adi+" engellendi. Gönderilerini artık görmeyeceksin."); akisYenile(); }
    }catch(x){ if(art) art.style.opacity=""; bildir("İşlem yapılamadı: "+x.message,1); }
  };
}
function duzenleAc(g,art){
  const govde=art.querySelector(".p-govde"); if(govde.querySelector(".p-duzenle")) return;
  const f=document.createElement("form"); f.className="p-duzenle";
  f.innerHTML='<label class="lbl">Yazı</label><textarea rows="3" maxlength="1000">'+esc(g.metin||"")+'</textarea>'
    +'<label class="lbl">Tür</label><select>'+$("#p-tur").innerHTML+'</select>'
    +'<div style="display:flex;gap:8px;margin-top:10px"><button class="ana" type="submit">Kaydet</button><button type="button" data-v>Vazgeç</button></div>';
  govde.prepend(f); const sec=f.querySelector("select"); sec.value=g.tur||""; f.querySelector("textarea").focus();
  f.querySelector("[data-v]").onclick=()=>f.remove();
  f.onsubmit=async e=>{ e.preventDefault(); const metin=f.querySelector("textarea").value.trim(), tur=sec.value||null;
    if(!metin&&!g.fotoUrl) return bildir("Fotoğrafsız gönderide yazı boş kalamaz.",1);
    try{ await api().duzenle(g,{metin,tur}); Object.assign(g,{metin,tur,duzenleme:new Date().toISOString()}); yeniCiz(g); degisti(); bildir("Gönderi güncellendi."); }
    catch(x){ bildir("Kaydedilemedi: "+x.message,1); } };
}
async function begenenleriGoster(g,art){
  const govde=art.querySelector(".p-govde"); const eski=govde.querySelector(".p-begenenler"); if(eski) return eski.remove();
  const d=document.createElement("div"); d.className="p-kisi-liste p-begenenler"; d.innerHTML='<span class="soluk kucuk">Yükleniyor…</span>'; govde.appendChild(d);
  try{
    const l=await api().begenenler(g);
    d.innerHTML='<b class="kucuk">Beğenenler ('+l.length+')</b>'+(l.length?l.map(x=>'<button class="p-kisi" data-kisi="'+esc(x.id||"")+'"><span class="avatar">'+esc(x.kullanici_adi[0].toUpperCase())+'</span>@'+esc(x.kullanici_adi)+(x.ad?' <span class="soluk" style="font-weight:400">'+esc(x.ad)+'</span>':'')+'</button>').join(""):'<span class="soluk kucuk">Henüz kimse beğenmedi.</span>');
    d.querySelectorAll("[data-kisi]").forEach(b=>b.onclick=e=>{ e.stopPropagation(); if(b.dataset.kisi) profilAc(b.dataset.kisi); });
  }catch(x){ d.innerHTML='<span class="soluk kucuk">Liste yüklenemedi.</span>'; }
}
const confirmSor=m=>window.confirm(m);

/* ---------- yeni gönderi ---------- */
function yeniKur(){
  const turSec=$("#p-tur");
  turSec.innerHTML='<option value="">Tür (isteğe bağlı)</option>'+(typeof TURLER!=="undefined"?TURLER:[]).map(t=>'<option>'+esc(t.ad)+'</option>').join("")+'<option>Manzara / bölge</option>';
  $("#p-foto-btn").onclick=()=>$("#p-foto").click();
  $("#p-yeni-ac").onclick=()=>{ const k=$("#p-yeni"); k.hidden=!k.hidden; if(!k.hidden) $("#p-metin").focus(); };
  $("#p-foto").onchange=async e=>{ const f=e.target.files[0]; if(!f) return;
    try{
      if(f.type.startsWith("video/")){
        if(f.size>50*1024*1024){ $("#p-foto").value=""; return bildir("Video en fazla 50 MB olabilir. Daha kısa bir video seç.",1); }
        const sure=await new Promise(res=>{ const v=document.createElement("video"); v.preload="metadata"; v.onloadedmetadata=()=>{ res(v.duration); URL.revokeObjectURL(v.src); }; v.onerror=()=>res(0); v.src=URL.createObjectURL(f); });
        if(sure>61){ $("#p-foto").value=""; return bildir("Video en fazla 60 saniye olabilir.",1); }
        secilenFoto=f; secilenVideo=true;
      } else { secilenFoto=await fotoHazirla(f); secilenVideo=false; }
      if(onizlemeUrl) URL.revokeObjectURL(onizlemeUrl); onizlemeUrl=URL.createObjectURL(secilenFoto);
      $("#p-onizleme").innerHTML=(secilenVideo?'<video src="'+onizlemeUrl+'" controls playsinline></video>':'<img src="'+onizlemeUrl+'" alt="Seçilen fotoğraf">')+'<button id="p-foto-kaldir" aria-label="Kaldır">✕</button>';
      $("#p-foto-kaldir").onclick=()=>{ secilenFoto=null; $("#p-onizleme").innerHTML=""; $("#p-foto").value=""; };
    }catch(x){ bildir("Dosya açılamadı.",1); } };
  $("#p-gonder").onclick=async()=>{
    if(!secilenFoto&&!$("#p-metin").value.trim()) return bildir("Bir fotoğraf ekle ya da birkaç satır yaz.",1);
    if(CANLI&&!(ben&&benProfil)) return girisIste();
    const b=$("#p-gonder"); b.disabled=true; b.textContent="Paylaşılıyor…";
    try{
      let enlem=null,boylam=null; const k=$("#p-konum").value;
      if(k==="harita"){ if(typeof analizNokta==="undefined"||!analizNokta) throw new Error("Önce haritada bir yere dokun."); [enlem,boylam]=analizNokta; }
      if(k==="gps"){ const p=await new Promise((res,rej)=>navigator.geolocation.getCurrentPosition(res,rej,{timeout:10000})); enlem=p.coords.latitude; boylam=p.coords.longitude; }
      if(enlem!=null){ enlem=Math.round(enlem*100)/100; boylam=Math.round(boylam*100)/100; } // ~1 km: tam av noktası paylaşılmaz
      await api().paylas({blob:secilenFoto,video:secilenVideo,metin:$("#p-metin").value.trim().slice(0,1000),tur:$("#p-tur").value||null,enlem,boylam});
      secilenFoto=null; secilenVideo=false; $("#p-yeni").hidden=true; $("#p-onizleme").innerHTML=""; $("#p-foto").value=""; $("#p-metin").value=""; $("#p-tur").value="";
      bildir("Paylaşıldı."); degisti(); mod="herkes"; profilId=null; sekmeIsaretle(); akisYenile();
    }catch(x){ bildir(x.code===1?"Konum izni verilmedi.":"Paylaşılamadı: "+(x.message||x),1); }
    b.disabled=false; b.innerHTML=ik("gonder")+" Paylaş";
  };
}
function sekmeIsaretle(){ $$("#p-sekme button").forEach(b=>b.classList.toggle("secili",b.dataset.m===mod)); }

/* ---------- başlat ---------- */
async function basla(){
  if(hazir) return; hazir=true;
  yeniKur();
  if(!CANLI){ $$("#p-sekme [data-m=takip], #p-sekme [data-m=benim]").forEach(b=>b.style.display="none"); $("#p-sekme").style.gridTemplateColumns="1fr 1fr"; }
  $("#p-sekme").onclick=e=>{ const b=e.target.closest("button"); if(!b) return; mod=b.dataset.m; profilId=null; sekmeIsaretle(); akisYenile(); };
  $("#p-akis").onclick=async e=>{
    const t=e.target.closest("button"); if(!t||t.closest(".p-yorumlar")) return;
    if(t.dataset.kisi) return profilAc(t.dataset.kisi);
    if(t.dataset.git){ const [la,lo]=t.dataset.git.split(",").map(Number); location.hash="#harita";
      setTimeout(()=>{ if(window.payKonumAc) window.payKonumAc(la,lo); else if(typeof harita!=="undefined"&&harita) harita.setView([la,lo],13); },150); return; }
    const art=t.closest(".p-gonderi"); if(!art) return; const g=sonListe.find(x=>x.id==art.dataset.id); if(!g) return;
    const ey=t.dataset.e;
    try{
      if(ey==="begen"){ if(CANLI&&!ben) return girisIste(); await api().begen(g); g.begendim=!g.begendim; g.begeni_sayisi=(g.begeni_sayisi||0)+(g.begendim?1:-1); yeniCiz(g); }
      if(ey==="kaydet"){ if(CANLI&&!ben) return girisIste(); await api().kaydet(g); g.kaydettim=!g.kaydettim; yeniCiz(g); bildir(g.kaydettim?"Kaydedildi. “Kaydedilenler” sekmesinde bulursun.":"Kayıtlardan çıkarıldı."); }
      if(ey==="repost"){ if(!ben) return girisIste(); await api().repost(g); g.repostladim=!g.repostladim; g.repost_sayisi=(g.repost_sayisi||0)+(g.repostladim?1:-1); yeniCiz(g); }
      if(ey==="yorum") yorumlarAc(g,art.querySelector(".p-yorumlar"));
      if(ey==="dis") disPaylas(g);
      if(ey==="menu") menuAc(g,t);
    }catch(x){ bildir("İşlem yapılamadı: "+(x.message||x),1); }
  };
  if(CANLI){
    try{
      await scriptYukle("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js");
      sb=window.supabase.createClient(AYAR.supabaseUrl,AYAR.supabaseAnonKey);
      const {data}=await sb.auth.getSession(); ben=data.session?data.session.user:null; await profilYukle();
      if(!(ben&&benProfil)){ let gec=false; try{ gec=sessionStorage.getItem("kiyi_giris_gec")==="1"; }catch(e){} if(!gec) girisAc(ben?null:"kayit"); }
      sb.auth.onAuthStateChange(async(_e,s)=>{ ben=s?s.user:null; await profilYukle(); hesapCiz(); akisYenile(); });
    }catch(e){ $("#p-hesap").innerHTML='<div class="dikkat-kutu">Sunucuya bağlanılamadı. İnternet bağlantını kontrol et.</div>'; }
  }
  hesapCiz(); akisYenile();
}
const degisti=()=>window.dispatchEvent(new Event("paylasim-degisti"));
let baslaP=null; const baslat=()=>baslaP||(baslaP=basla());
window.paylasimGoster=baslat;
if(CANLI||location.hash==="#paylasim") baslat();  // canlıda açılışta oturumu kontrol et, giriş ekranını göster
// Harita katmanı için: konumu olan gönderiler
window.paylasimHaritaVeri=async()=>{ await baslat(); const l=CANLI?(sb?await canli.haritaListe():[]):await yerel.haritaListe();
  return l.map(g=>Object.assign(g,{zaman:once(g.olusturma)})); };
window.paylasimProfilAc=uid=>{ location.hash="#paylasim"; setTimeout(()=>{ baslat().then(()=>profilAc(uid)); },150); };
})();
