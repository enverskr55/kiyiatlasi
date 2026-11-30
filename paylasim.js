/* Kıyı Atlası · Paylaşım sekmesi
   Canlı mod: Supabase (ayar.js doluysa). Deneme modu: gönderiler bu cihazda (IndexedDB). */
(function(){
"use strict";
const AYAR=window.KIYI_AYAR||{};
const CANLI=!!(AYAR.supabaseUrl&&AYAR.supabaseAnonKey);
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const avatarUrl=yol=>(yol&&sb)?sb.storage.from("fotograflar").getPublicUrl(yol).data.publicUrl:null;
const avatarHtml=(ad,yol,cls)=>'<span class="avatar'+(cls?" "+cls:"")+'">'+(avatarUrl(yol)?'<img src="'+esc(avatarUrl(yol))+'" alt="" loading="lazy">':esc(((ad||"?")[0]||"?").toUpperCase()))+'</span>';
const ik=(id)=>'<svg class="ik"><use href="#i-'+id+'"/></svg>';
let profilHedef=null, hedefGonderi=null, hedefYorum=false, prListe=[], prSekme="gonderi";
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
  if(!ben){ benProfil=null; profilHaber(); return; }
  const {data}=await sb.from("profiller").select("*").eq("id",ben.id).maybeSingle();
  benProfil=data;
  if(!benProfil){ const bek=localStorage.getItem("kiyi_bekleyen_ad");
    if(bek){ const r=await sb.from("profiller").insert({id:ben.id,kullanici_adi:bek}).select().single(); if(!r.error){ benProfil=r.data; localStorage.removeItem("kiyi_bekleyen_ad"); } } }
  profilHaber();
}
// Av günlüğündeki karşılama gibi yerler için kullanıcı adını duyur
function profilHaber(){ window.kiyiKullaniciAdi=ben&&benProfil?benProfil.kullanici_adi:null; window.dispatchEvent(new Event("kiyi-profil")); }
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
      const y=await sb.storage.from("fotograflar").upload(yol,o.blob,{contentType:o.blob.type||"image/jpeg",cacheControl:"31536000"}); if(y.error) throw y.error; }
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
    k.innerHTML=""; girisKapat(); bekleyenProfilAc(); return;
    k.innerHTML='<div class="p-ben"><div class="avatar">'+esc(benProfil.kullanici_adi[0].toUpperCase())+'</div><div><b>@'+esc(benProfil.kullanici_adi)+'</b><div class="soluk kucuk">'+esc(ben.email||"")+'</div></div>'
      +'<div style="margin-left:auto;display:flex;gap:6px;flex-wrap:wrap"><button id="p-profilim">Profilim</button><button id="p-cikis">Çıkış</button></div></div>';
    $("#p-cikis").onclick=async()=>{ await pushKapat(); await sb.auth.signOut(); };
    $("#p-profilim").onclick=()=>{ profilHedef=null; location.hash="#profil"; };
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
  return g.medya_tur==="video"?'<video src="'+esc(g.fotoUrl)+'" controls playsinline preload="none"></video>':'<img src="'+esc(g.fotoUrl)+'" alt="'+esc(g.tur||"Paylaşılan fotoğraf")+'" loading="lazy">'; }
window.paylasimMedyaHtml=medyaHtml;
function gonderiHtml(g){
  const konum=g.enlem!=null?'<button class="cip p-konum" data-git="'+g.enlem+','+g.boylam+'" data-gid="'+g.id+'">'+ik("pin")+' Bu konumdaki paylaşımlar</button>':"";
  const tur=g.tur?'<span class="cip yesil">'+esc(g.tur)+'</span>':"";
  const say=n=>n?' <span>'+n+'</span>':'';
  return '<article class="kart p-gonderi" data-id="'+g.id+'">'
    +(g.repost_eden?'<div class="p-repost-bas">'+ik("repost")+' @'+esc(g.repost_eden)+' yeniden paylaştı</div>':'')
    +'<div class="p-bas"><button class="p-kisi" data-kisi="'+esc(g.kullanici_id||"")+'">'+avatarHtml(g.kullanici_adi,g.avatar_yol)+'<b>@'+esc(g.kullanici_adi)+'</b></button><span class="soluk kucuk">'+once(g.olusturma)+(g.duzenleme?' · düzenlendi':'')+'</span>'
    +'<button class="p-menu" data-e="menu" aria-label="Seçenekler"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></button></div>'
    +medyaHtml(g)
    +'<div class="p-govde"><div class="p-eylem">'
    +'<button class="p-begen'+(g.begendim?" aktif":"")+'" data-e="begen" aria-label="Beğen">'+ik("kalp")+' <span>'+(g.begeni_sayisi||0)+'</span></button>'
    +'<button data-e="yorum" aria-label="Yorumlar">'+ik("yorum")+say(g.yorum_sayisi)+'</button>'
    +(CANLI?'<button data-e="ilet" aria-label="Mesajla ilet" title="Mesajla ilet">'+ik("ilet")+'</button>':'')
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
    sonListe=await api().listele();
    a.innerHTML=sonListe.length?sonListe.map(gonderiHtml).join(""):'<div class="kart bos">'+(mod==="takip"&&!profilId?"Takip ettiğin kimsenin gönderisi yok. Herkes sekmesinden birilerini takip et.":"Henüz gönderi yok. İlk fotoğrafı sen paylaş.")+'</div>';
  }catch(e){ a.innerHTML='<div class="kart bos">Akış yüklenemedi. İnternet bağlantını kontrol et.<br><span class="soluk kucuk">'+esc(e.message||e)+'</span></div>'; }
}
function profilAc(uid,gonderiId){ if(!CANLI||!uid) return; profilHedef=uid; hedefGonderi=gonderiId||null; if(location.hash==="#profil") profilSayfa(); else location.hash="#profil"; }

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
  $("#p-yeni-ac").onclick=()=>{ if(CANLI&&!(ben&&benProfil)) return girisIste(); const k=$("#p-yeni"); k.hidden=!k.hidden; if(!k.hidden){ window.scrollTo({top:0,behavior:"smooth"}); $("#p-metin").focus(); } };
  $("#p-yeni-kapat").onclick=()=>{ $("#p-yeni").hidden=true; };
  aramaKur();
  $("#p-foto").onchange=async e=>{ const f=e.target.files[0]; if(!f) return;
    try{
      if(f.type.startsWith("video/")){
        if(f.size>20*1024*1024){ $("#p-foto").value=""; return bildir("Video en fazla 20 MB olabilir. Daha kısa bir video seç ya da kamerayı daha düşük çözünürlüğe (720p) al.",1); }
        const sure=await new Promise(res=>{ const v=document.createElement("video"); v.preload="metadata"; v.onloadedmetadata=()=>{ res(v.duration); URL.revokeObjectURL(v.src); }; v.onerror=()=>res(0); v.src=URL.createObjectURL(f); });
        if(sure>31){ $("#p-foto").value=""; return bildir("Video en fazla 30 saniye olabilir.",1); }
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
      if(k==="gunluk"&&taslakKonum) [enlem,boylam]=taslakKonum;
      if(k==="gps"){ const p=await new Promise((res,rej)=>navigator.geolocation.getCurrentPosition(res,rej,{timeout:10000})); enlem=p.coords.latitude; boylam=p.coords.longitude; }
      if(enlem!=null){ enlem=Math.round(enlem*100)/100; boylam=Math.round(boylam*100)/100; } // ~1 km: tam av noktası paylaşılmaz
      await api().paylas({blob:secilenFoto,video:secilenVideo,metin:$("#p-metin").value.trim().slice(0,1000),tur:$("#p-tur").value||null,enlem,boylam});
      secilenFoto=null; secilenVideo=false; $("#p-yeni").hidden=true; $("#p-onizleme").innerHTML=""; $("#p-foto").value=""; $("#p-metin").value=""; $("#p-tur").value="";
      taslakKonum=null; $('#p-konum option[value="gunluk"]').hidden=true; $("#p-konum").value="";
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
  $("#p-akis").onclick=akisTik; $("#pr-akis").onclick=akisTik;
  return baslaDevam();
}
async function akisTik(e){ {
    const t=e.target.closest("button"); if(!t||t.closest(".p-yorumlar")) return;
    if(t.dataset.kisi) return profilAc(t.dataset.kisi);
    if(t.dataset.git){ const [la,lo]=t.dataset.git.split(",").map(Number); location.hash="#harita";
      setTimeout(()=>{ if(window.payKonumAc) window.payKonumAc(la,lo); else if(typeof harita!=="undefined"&&harita) harita.setView([la,lo],13); },150); return; }
    const art=t.closest(".p-gonderi"); if(!art) return; const g=sonListe.find(x=>x.id==art.dataset.id)||prListe.find(x=>x.id==art.dataset.id); if(!g) return;
    const ey=t.dataset.e;
    try{
      if(ey==="begen"){ if(CANLI&&!ben) return girisIste(); await api().begen(g); g.begendim=!g.begendim; g.begeni_sayisi=(g.begeni_sayisi||0)+(g.begendim?1:-1); yeniCiz(g); }
      if(ey==="kaydet"){ if(CANLI&&!ben) return girisIste(); await api().kaydet(g); g.kaydettim=!g.kaydettim; yeniCiz(g); bildir(g.kaydettim?"Kaydedildi. “Kaydedilenler” sekmesinde bulursun.":"Kayıtlardan çıkarıldı."); }
      if(ey==="repost"){ if(!ben) return girisIste(); await api().repost(g); g.repostladim=!g.repostladim; g.repost_sayisi=(g.repost_sayisi||0)+(g.repostladim?1:-1); yeniCiz(g); }
      if(ey==="yorum") yorumlarAc(g,art.querySelector(".p-yorumlar"));
      if(ey==="dis") disPaylas(g);
      if(ey==="menu") menuAc(g,t);
      if(ey==="ilet"){ if(!ben) return girisIste(); iletAc(g); }
    }catch(x){ bildir("İşlem yapılamadı: "+(x.message||x),1); }
  }
}
async function baslaDevam(){
  if(CANLI){
    try{
      await scriptYukle("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.85.0/dist/umd/supabase.min.js");
      sb=window.supabase.createClient(AYAR.supabaseUrl,AYAR.supabaseAnonKey);
      const {data}=await sb.auth.getSession(); ben=data.session?data.session.user:null; await profilYukle();
      if(!(ben&&benProfil)){ let gec=false; try{ gec=sessionStorage.getItem("kiyi_giris_gec")==="1"; }catch(e){} if(!gec) girisAc(ben?null:"kayit"); }
      sb.auth.onAuthStateChange(async(_e,s)=>{ const once_=ben&&ben.id; ben=s?s.user:null; await profilYukle(); hesapCiz(); akisYenile(); rozetGuncelle(); planCiz(); if((ben&&ben.id)!==once_){ sosyalYenile(); if(ben){ ckBaslat(); pushKaydet().catch(()=>{}); } else ckDurdur(false); window.dispatchEvent(new Event("canli-degisti")); } });
      if(ben) ckBaslat();
      rozetGuncelle(); setInterval(()=>{ if(document.visibilityState==="visible") rozetGuncelle(); },20000);
      document.addEventListener("visibilitychange",()=>{ if(document.visibilityState==="visible") rozetGuncelle(); });
    }catch(e){ $("#p-hesap").innerHTML='<div class="dikkat-kutu">Sunucuya bağlanılamadı. İnternet bağlantını kontrol et.</div>'; }
  }
  hesapCiz(); akisYenile(); planCiz();
}
/* =================== PROFİL SAYFASI =================== */
function gerekliGiris(alan,baslik,metin){
  alan.innerHTML='<div class="kart pr-kart"><div class="pr-avatar">'+ik("kisi").replace('class="ik"','class="ik" style="width:44px;height:44px;stroke:#fff;margin-top:26px"')+'</div><p class="pr-ad">'+baslik+'</p><p class="soluk">'+metin+'</p><button class="ana" data-giris>Giriş yap / Kayıt ol</button></div>';
  alan.querySelector("[data-giris]").onclick=()=>girisAc(ben?null:"kayit");
}
async function profilSayfa(){
  await baslat();
  const alan=$("#pr-alan"), ak=$("#pr-akis");
  if(!CANLI){ alan.innerHTML='<div class="kart">Profiller, hesaplar açılınca çalışır.</div>'; ak.innerHTML=""; return; }
  const uid=profilHedef||(ben&&ben.id);
  if(!uid){ ak.innerHTML=""; return gerekliGiris(alan,"Profilin burada görünecek","Giriş yap ya da kayıt ol; profil fotoğrafı ekle, kendini tanıt, gönderilerini burada topla."); }
  if(ben&&uid===ben.id&&!benProfil){ ak.innerHTML=""; return gerekliGiris(alan,"Son adım","Kullanıcı adını seçerek profilini tamamla."); }
  alan.innerHTML='<div class="kart pr-kart soluk">Yükleniyor…</div>';
  const {data:p}=await sb.from("profiller").select("*").eq("id",uid).maybeSingle();
  if(!p){ alan.innerHTML='<div class="kart pr-kart">Bu profil bulunamadı.</div>'; ak.innerHTML=""; return; }
  const benim=!!(ben&&ben.id===uid), s=await canli.sayac(uid), takipte=!benim&&ben?await canli.takipDurum(uid):false;
  const av=avatarUrl(p.avatar_yol);
  alan.innerHTML=(!ben?'<div class="katil-bant"><div><b>Kıyı Atlası’na hoş geldin</b><small>@'+esc(p.kullanici_adi)+' seni bekliyor. Ücretsiz kayıt ol, takip et.</small></div><button data-giris>Kayıt ol</button></div>':'')
    +'<div class="kart pr-kart"><div class="pr-ust">'
    +(profilHedef&&!benim&&ben?'<button id="pr-geri" style="margin-right:auto;width:auto;padding:0 10px" aria-label="Profilime dön">← Profilim</button>':'')
    +'<button id="pr-paylas" title="Profili paylaş" aria-label="Profili paylaş">'+ik("qr")+'</button>'
    +(benim?'<a href="#ayarlar" title="Ayarlar" aria-label="Ayarlar">'+ik("ayar")+'</a>':'')+'</div>'
    +'<div class="pr-avatar">'+(av?'<img src="'+esc(av)+'" alt="Profil fotoğrafı">':esc(p.kullanici_adi[0].toUpperCase()))+'</div>'
    +'<p class="pr-ad">'+esc(p.ad||("@"+p.kullanici_adi))+'</p>'+(p.ad?'<p class="pr-kadi">@'+esc(p.kullanici_adi)+'</p>':'')
    +(p.biyografi?'<p class="pr-bio">'+esc(p.biyografi)+'</p>':(benim?'<p class="pr-bio soluk">Kendini tanıtan kısa bir yazı ekle.</p>':''))
    +'<div class="pr-sayac"><button disabled><b>'+s.gonderi+'</b>gönderi</button><button data-liste="takipci"><b>'+s.takipci+'</b>takipçi</button><button data-liste="takip"><b>'+s.takip+'</b>takip</button></div>'
    +'<div class="pr-eylem">'+(benim
      ?'<button class="ana" id="pr-duzenle-ac">Profili düzenle</button><button id="pr-paylas2">'+ik("qr")+' Profili paylaş</button>'
      :(ben?'<button class="'+(takipte?"":"ana")+'" id="pr-takip">'+(takipte?"Takibi bırak":"Takip et")+'</button><button id="pr-mesaj">'+ik("mesaj")+' Mesaj</button><button id="pr-diger" aria-label="Şikâyet et / engelle">⋯</button>'
        :'<button class="ana" data-giris>Takip etmek için kayıt ol</button>'))+'</div>'
    +'<div id="pr-kisi-liste"></div>'
    +(benim?'<div class="pr-duzen" id="pr-duzen" hidden>'
      +'<div class="pr-foto-sec"><div class="pr-avatar" style="width:64px;height:64px;line-height:64px;font-size:26px;margin:0" id="pr-foto-on">'+(av?'<img src="'+esc(av)+'" alt="">':esc(p.kullanici_adi[0].toUpperCase()))+'</div>'
      +'<div><button id="pr-foto-btn">'+ik("kamera")+' Fotoğraf seç</button>'+(av?' <button class="baglanti kucuk" id="pr-foto-kaldir">Kaldır</button>':'')+'<input type="file" id="pr-foto" accept="image/*" hidden></div></div>'
      +'<label class="lbl">Görünen ad</label><input type="text" id="pr-ad" maxlength="40" value="'+esc(p.ad||"")+'" placeholder="Ör. Ahmet Yılmaz">'
      +'<label class="lbl">Biyografi <span class="soluk" id="pr-bio-say"></span></label><textarea id="pr-bio" rows="3" maxlength="200" placeholder="Ör. Samsun · Kıyıdan levrek ve lüfer · LRF sever">'+esc(p.biyografi||"")+'</textarea>'
      +'<div style="display:flex;gap:8px;margin-top:10px"><button class="ana" id="pr-kaydet">Kaydet</button><button id="pr-vazgec">Vazgeç</button></div>'
      +'<p class="soluk kucuk" style="margin:10px 0 0">Kullanıcı adı, şifre, tema ve konum paylaşımı için sağ üstteki ⚙ Ayarlar’a gir.</p>'
      +'</div>':'')
    +'</div>';
  alan.querySelectorAll("[data-giris]").forEach(b=>b.onclick=()=>{ try{ localStorage.setItem("kiyi_bekleyen_profil",uid); }catch(e){} girisAc("kayit"); });
  $$("#pr-alan [data-liste]").forEach(b=>b.onclick=()=>kisiListesi(uid,b.dataset.liste));
  $("#pr-paylas").onclick=()=>profilPaylas(p); if($("#pr-paylas2")) $("#pr-paylas2").onclick=()=>profilPaylas(p);
  if($("#pr-geri")) $("#pr-geri").onclick=()=>{ profilHedef=null; profilSayfa(); };
  if($("#pr-takip")) $("#pr-takip").onclick=async()=>{ try{ await canli.takip(uid,!takipte); profilSayfa(); }catch(e){ bildir(e.message,1); } };
  if($("#pr-mesaj")) $("#pr-mesaj").onclick=()=>sohbetAc(uid);
  if($("#pr-diger")) $("#pr-diger").onclick=async()=>{ const n=prompt("Bu kullanıcıyı şikâyet etmek için nedenini yaz (boş bırakıp Tamam dersen yalnızca engellenir):",""); if(n==null) return;
    try{ if(n.trim()) await sb.from("sikayetler").insert({sikayet_eden:ben.id,kullanici_id:uid,neden:n.slice(0,300)}); await canli.engelle(uid); bildir("@"+p.kullanici_adi+" engellendi"+(n.trim()?" ve şikâyetin alındı.":".")); profilHedef=null; profilSayfa(); }catch(e){ bildir(e.message,1); } };
  if(benim){
    $("#pr-duzenle-ac").onclick=()=>{ const d=$("#pr-duzen"); d.hidden=!d.hidden; };
    $("#pr-vazgec").onclick=()=>{ $("#pr-duzen").hidden=true; };
    const bioSay=()=>$("#pr-bio-say").textContent=$("#pr-bio").value.length+"/200"; $("#pr-bio").oninput=bioSay; bioSay();
    let yeniFoto=null, kaldir=false;
    $("#pr-foto-btn").onclick=()=>$("#pr-foto").click();
    if($("#pr-foto-kaldir")) $("#pr-foto-kaldir").onclick=()=>{ kaldir=true; yeniFoto=null; $("#pr-foto-on").textContent=p.kullanici_adi[0].toUpperCase(); };
    $("#pr-foto").onchange=async e=>{ const f=e.target.files[0]; if(!f) return; try{ yeniFoto=await kareFoto(f); kaldir=false; $("#pr-foto-on").innerHTML='<img src="'+URL.createObjectURL(yeniFoto)+'" alt="">'; }catch(x){ bildir("Fotoğraf açılamadı.",1); } };
    $("#pr-kaydet").onclick=async e=>{ const b=e.currentTarget; b.disabled=true;
      try{
        const g={ad:$("#pr-ad").value.trim()||null,biyografi:$("#pr-bio").value.trim()||null};
        if(yeniFoto){ const yol=ben.id+"/avatar-"+Date.now()+".jpg"; const u=await sb.storage.from("fotograflar").upload(yol,yeniFoto,{contentType:"image/jpeg",cacheControl:"31536000"}); if(u.error) throw u.error; g.avatar_yol=yol; }
        if(kaldir) g.avatar_yol=null;
        const r=await sb.from("profiller").update(g).eq("id",ben.id).select("id"); if(r.error) throw r.error;
        if(("avatar_yol" in g)&&p.avatar_yol) await sb.storage.from("fotograflar").remove([p.avatar_yol]);
        await profilYukle(); hesapCiz(); bildir("Profil güncellendi."); profilSayfa();
      }catch(x){ bildir("Kaydedilemedi: "+x.message,1); b.disabled=false; } };
  }
  // gönderiler / kaydedilenler
  const baslik=benim?'<div class="pr-sekme" id="pr-sekme"><button data-ps="gonderi" class="'+(prSekme==="gonderi"?"secili":"")+'">Gönderilerin</button><button data-ps="kayit" class="'+(prSekme==="kayit"?"secili":"")+'">Kaydedilenler</button></div>':'<h3 style="margin:18px 4px 10px">Gönderileri</h3>';
  ak.innerHTML=baslik+'<div class="soluk kucuk" style="padding:0 4px">Yükleniyor…</div>';
  if(benim) ak.querySelector("#pr-sekme").onclick=e=>{ const b=e.target.closest("[data-ps]"); if(!b) return; prSekme=b.dataset.ps; profilSayfa(); };
  try{
    if(benim&&prSekme==="kayit"){ const k=await sb.from("kaydedilenler").select("gonderi_id").eq("kullanici_id",ben.id).order("olusturma",{ascending:false}).limit(60);
      const ids=(k.data||[]).map(x=>x.gonderi_id); const gm=Object.fromEntries((await canli.akisIdler(ids)).map(x=>[x.id,x])); prListe=ids.map(i=>gm[i]).filter(Boolean).map(g=>canli.bicim(g)); }
    else prListe=(await canli.kisilerAkisi([uid])).map(g=>canli.bicim(g));
    const bos=benim?(prSekme==="kayit"?"Kaydettiğin gönderi yok. Beğendiğin gönderilerdeki 🔖 ile kaydet.":"Henüz gönderin yok. Akış’taki + düğmesiyle ya da Av günlüğünden ilk avını paylaş."):"Henüz gönderi yok.";
    ak.innerHTML=baslik+(prListe.length?prListe.map(gonderiHtml).join(""):'<div class="kart bos">'+bos+'</div>');
    if(benim) ak.querySelector("#pr-sekme").onclick=e=>{ const b=e.target.closest("[data-ps]"); if(!b) return; prSekme=b.dataset.ps; profilSayfa(); };
    if(hedefGonderi){ const a=ak.querySelector('.p-gonderi[data-id="'+hedefGonderi+'"]'); if(a){ setTimeout(()=>a.scrollIntoView({behavior:"smooth",block:"start"}),100); a.classList.add("vurgulu"); if(hedefYorum){ const g=prListe.find(x=>x.id==hedefGonderi); if(g) yorumlarAc(g,a.querySelector(".p-yorumlar")); } } hedefGonderi=null; hedefYorum=false; }
  }catch(e){ ak.innerHTML=baslik+'<div class="kart bos">Gönderiler yüklenemedi.</div>'; }
}
async function kareFoto(dosya){
  let bmp; try{ bmp=await createImageBitmap(dosya,{imageOrientation:"from-image"}); }catch(e){ bmp=await new Promise((res,rej)=>{const i=new Image(); i.onload=()=>res(i); i.onerror=rej; i.src=URL.createObjectURL(dosya);}); }
  const k=Math.min(bmp.width,bmp.height), c=document.createElement("canvas"); c.width=c.height=400;
  c.getContext("2d").drawImage(bmp,(bmp.width-k)/2,(bmp.height-k)/2,k,k,0,0,400,400);
  return await new Promise(r=>c.toBlob(r,"image/jpeg",0.85));
}
async function kisiListesi(uid,tip){
  const k=$("#pr-kisi-liste"); if(k.dataset.tip===tip&&k.innerHTML){ k.innerHTML=""; k.dataset.tip=""; return; }
  k.dataset.tip=tip; k.innerHTML='<div class="p-kisi-liste soluk kucuk">Yükleniyor…</div>';
  const [bu,o]=tip==="takipci"?["takip_edilen","takip_eden"]:["takip_eden","takip_edilen"];
  const t=await sb.from("takipler").select(o).eq(bu,uid).limit(500); const ids=(t.data||[]).map(x=>x[o]);
  const pr=ids.length?(await sb.from("profiller").select("id,kullanici_adi,ad,avatar_yol").in("id",ids)).data||[]:[];
  k.innerHTML='<div class="p-kisi-liste" style="text-align:left"><b class="kucuk">'+(tip==="takipci"?"Takipçiler":"Takip edilenler")+'</b>'
    +(pr.length?pr.map(x=>'<button class="p-kisi" data-kisi="'+x.id+'">'+avatarHtml(x.kullanici_adi,x.avatar_yol)+'@'+esc(x.kullanici_adi)+(x.ad?' <span class="soluk" style="font-weight:400">'+esc(x.ad)+'</span>':'')+'</button>').join(""):'<span class="soluk kucuk">Henüz kimse yok.</span>')+'</div>';
  k.querySelectorAll("[data-kisi]").forEach(b=>b.onclick=()=>profilAc(b.dataset.kisi));
}

/* =================== BİLDİRİMLER =================== */
async function rozetGuncelle(){
  if(!CANLI||!sb) return;
  const yaz=(id,n)=>{ const b=document.querySelector("#"+id+" .rozet"); if(!b) return; b.hidden=!n; b.textContent=n>99?"99+":n; };
  if(!ben){ yaz("ust-bildirim",0); yaz("ust-mesaj",0); return; }
  const [b,m]=await Promise.all([
    sb.from("bildirimler").select("*",{count:"exact",head:true}).eq("alici_id",ben.id).eq("okundu",false),
    sb.from("mesajlar").select("*",{count:"exact",head:true}).eq("alici_id",ben.id).eq("okundu",false)]);
  const nb=b.count||0, nm=m.count||0; yaz("ust-bildirim",nb); yaz("ust-mesaj",nm);
  // ilk sayımdan sonra artış varsa: ses + titreşim + kısa bildirim
  if(rozetSon&&rozetSon.id===ben.id&&(nb>rozetSon.b||nm>rozetSon.m)){
    let m_="";
    if(nm>rozetSon.m) m_="Yeni mesajın var";
    else { const {data:son}=await sb.from("bildirim_akis").select("tur,yapan_adi").eq("alici_id",ben.id).eq("okundu",false).order("olusturma",{ascending:false}).limit(1);
      const x=son&&son[0]; m_=x?"@"+x.yapan_adi+" "+((BD_METIN[x.tur]||[])[3]||"bildirim gönderdi"):"Yeni bildirimin var"; }
    bildirimUyar(m_,nm>rozetSon.m?"mesaj":"bildirim");
  }
  rozetSon={id:ben.id,b:nb,m:nm};
}
let rozetSon=null, sesBag=null;
/* ---------- Telefon bildirimleri (web push): uygulama kapalıyken de ekrana düşer ---------- */
const VAPID_ACIK="BJHzxSxUz5314sTEXsUX-BhkRYoZpor3RE2CoGSP6Fbx1bvo1h6HNO4Kaqur5RwfyukmjRkQ4Ys3EZHXoT3Xm78";
const pushVar=()=>"serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window;
const ios=()=>/iphone|ipad|ipod/i.test(navigator.userAgent), kurulu=()=>matchMedia("(display-mode: standalone)").matches||navigator.standalone;
function b64ToU8(s){ s=s.replace(/-/g,"+").replace(/_/g,"/"); const p=atob(s+"=".repeat((4-s.length%4)%4)); return Uint8Array.from(p,c=>c.charCodeAt(0)); }
function pushDurum(){ if(!pushVar()) return ios()&&!kurulu()?"ios":"yok"; return Notification.permission; } // granted | denied | default | yok | ios
async function pushKaydet(){
  if(!ben||!sb||!pushVar()||Notification.permission!=="granted") return false;
  const reg=await navigator.serviceWorker.ready; let ab=await reg.pushManager.getSubscription();
  if(!ab) ab=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64ToU8(VAPID_ACIK)});
  const j=ab.toJSON(); const r=await sb.from("push_abonelikleri").upsert({kullanici_id:ben.id,endpoint:j.endpoint,p256dh:j.keys.p256dh,auth:j.keys.auth},{onConflict:"kullanici_id,endpoint"});
  if(r.error) throw r.error; return true;
}
async function pushAc(){ // yalnız dokunuşla çağrılmalı
  const d=pushDurum();
  if(d==="ios"){ bildir("iPhone'da bildirim için uygulamayı ana ekrandan açman gerekiyor (Safari › Paylaş › Ana Ekrana Ekle).",1); return false; }
  if(d==="yok"){ bildir("Bu tarayıcı telefon bildirimlerini desteklemiyor.",1); return false; }
  const izin=d==="granted"?"granted":await Notification.requestPermission();
  if(izin!=="granted"){ bildir("Bildirim izni verilmedi. Telefon ayarlarından bu uygulamaya bildirim izni verebilirsin.",1); return false; }
  try{ await pushKaydet(); bildir("Telefon bildirimleri açık. Mesaj, beğeni ve yorumlar ekranına düşecek."); return true; }
  catch(e){ bildir("Bildirim kaydı yapılamadı: "+(e.message||e),1); return false; }
}
async function pushKapat(){ // çıkışta: bu cihazın kaydını sil
  try{ if(!pushVar()||!ben||!sb) return; const reg=await navigator.serviceWorker.getRegistration(); const ab=reg&&await reg.pushManager.getSubscription();
    if(ab) await sb.from("push_abonelikleri").delete().eq("kullanici_id",ben.id).eq("endpoint",ab.endpoint); }catch(e){} }
function pushKarti(){ const d=pushDurum(); if(!ben||d==="granted"||d==="denied"||d==="yok") return "";
  return '<div class="kart push-kart"><b>🔔 Telefon bildirimleri</b><p class="kucuk" style="margin:4px 0 8px">Mesaj, beğeni ve yorum gelince uygulama kapalıyken de telefonuna sesli bildirim düşsün.</p>'
    +(d==="ios"?'<p class="kucuk soluk">iPhone: önce Safari › Paylaş › <b>Ana Ekrana Ekle</b>, sonra uygulamayı ana ekrandan aç.</p>':'<button class="ana" data-push-ac>Bildirimleri aç</button>')+'</div>'; }
document.addEventListener("click",async e=>{ const b=e.target.closest("[data-push-ac]"); if(!b) return; b.disabled=true; const ok=await pushAc(); b.disabled=false; if(ok){ const k=b.closest(".push-kart"); if(k) k.remove(); if(location.hash==="#ayarlar") ayarlarSayfa(); } });
const sesAcik=()=>{ try{ return localStorage.getItem("kiyi_ses")!=="0"; }catch(e){ return true; } };
// Tarayıcılar sesi ancak kullanıcı bir yere dokunduktan sonra çalar: ilk dokunuşta ses bağlamını hazırla
["pointerdown","keydown"].forEach(t=>document.addEventListener(t,()=>{ try{ if(!sesBag) sesBag=new (window.AudioContext||window.webkitAudioContext)(); if(sesBag.state==="suspended") sesBag.resume(); }catch(e){} },{passive:true}));
function sesCal(tur){
  if(!sesAcik()||!sesBag) return; try{ const t0=sesBag.currentTime;
    (tur==="mesaj"?[[880,0],[1175,.13]]:[[660,0],[990,.12],[1320,.24]]).forEach(([f,d])=>{ const o=sesBag.createOscillator(), g=sesBag.createGain();
      o.type="sine"; o.frequency.value=f; g.gain.setValueAtTime(0.0001,t0+d); g.gain.exponentialRampToValueAtTime(0.22,t0+d+0.02); g.gain.exponentialRampToValueAtTime(0.0001,t0+d+0.22);
      o.connect(g).connect(sesBag.destination); o.start(t0+d); o.stop(t0+d+0.25); }); }catch(e){} }
function bildirimUyar(metin,tur){
  sesCal(tur); try{ if(sesAcik()&&navigator.vibrate) navigator.vibrate(tur==="mesaj"?[80,60,80]:120); }catch(e){}
  const h=tur==="mesaj"?"#mesajlar":"#bildirimler"; if(location.hash===h) return;
  bildir(metin+" · görmek için dokun"); const d=$("#p-bildirim"); if(d){ d.style.cursor="pointer"; d.onclick=()=>{ location.hash=h; d.style.display="none"; d.onclick=null; }; }
}
const BD_METIN={begeni:["♥","#fdecef","#e11d48","gönderini beğendi"],takip:["＋","#e7f8f5","#086e7e","seni takip etmeye başladı"],yorum:["💬","#eef4fb","#2470c9","gönderine yorum yaptı"],repost:["⟳","#effcf9","#086e7e","gönderini yeniden paylaştı"],plan:["📅","#fff4e0","#9a4a00","av planına katıldı"]};
async function bildirimSayfa(){
  await baslat(); const alan=$("#bd-liste");
  if(!CANLI) { alan.innerHTML='<div class="kart">Bildirimler, hesaplar açılınca çalışır.</div>'; return; }
  if(!ben) return gerekliGiris(alan,"Bildirimler","Gönderilerini beğenen, yorum yapan ve seni takip edenleri burada görmek için giriş yap.");
  alan.innerHTML='<div class="soluk kucuk">Yükleniyor…</div>';
  const {data,error}=await sb.from("bildirim_akis").select("*").eq("alici_id",ben.id).order("olusturma",{ascending:false}).limit(80);
  if(error){ alan.innerHTML='<div class="kart bos">Bildirimler yüklenemedi.</div>'; return; }
  alan.innerHTML=pushKarti()+(data.length?data.map(b=>{ const [s,bg,renk,yazi]=BD_METIN[b.tur]||["•","#eee","#333",""];
      const kucuk=b.foto_yol&&b.medya_tur!=="video"?'<img class="bd-kucuk" src="'+esc(fotoUrl(b.foto_yol))+'" alt="">':'';
      return '<div class="bd-oge'+(b.okundu?"":" yeni")+'" data-tur="'+b.tur+'" data-yapan="'+b.yapan_id+'" data-gid="'+(b.gonderi_id||"")+'" data-plan="'+(b.plan_id||"")+'">'+avatarHtml(b.yapan_adi,b.yapan_avatar)
        +'<div class="bd-metin"><span class="bd-ikon" style="background:'+bg+';color:'+renk+'">'+s+'</span><b>@'+esc(b.yapan_adi)+'</b> '+yazi
        +(b.plan_baslik?' <span class="soluk">· '+esc(b.plan_baslik)+'</span>':'')+(b.yorum_ozet?': <span class="soluk">“'+esc(b.yorum_ozet)+'”</span>':(b.gonderi_ozet&&b.tur!=="takip"?' <span class="soluk">· '+esc(b.gonderi_ozet)+'</span>':''))
        +'<div class="soluk kucuk">'+once(b.olusturma)+'</div></div>'+kucuk+'</div>'; }).join("")
    :'<div class="kart bos">Henüz bildirimin yok. Gönderilerin beğenildiğinde, yorum aldığında, biri seni takip ettiğinde ya da av planına katıldığında burada görünecek.</div>');
  alan.querySelectorAll(".bd-oge").forEach(o=>o.onclick=e=>{
    if(o.dataset.tur==="plan"&&o.dataset.plan&&!e.target.closest(".avatar")){ PL.odak=+o.dataset.plan; location.hash="#ne-tutulur"; return setTimeout(planCiz,200); }
    if(e.target.closest(".avatar")||o.dataset.tur==="takip"||!o.dataset.gid) return profilAc(o.dataset.yapan);
    hedefYorum=o.dataset.tur==="yorum"; profilAc(ben.id,+o.dataset.gid); });
  if(data.some(b=>!b.okundu)){ await sb.from("bildirimler").update({okundu:true}).eq("alici_id",ben.id).eq("okundu",false); rozetGuncelle(); }
}

/* =================== MESAJLAR =================== */
let msKisi=null, msZamanlayici=null, msSon=0;
function sohbetAc(uid){ msKisi=uid; if(location.hash==="#mesajlar") msSayfa(); else location.hash="#mesajlar"; }
async function msSayfa(){
  await baslat(); clearInterval(msZamanlayici); const alan=$("#ms-alan");
  if(!CANLI){ alan.innerHTML='<div class="kart">Mesajlar, hesaplar açılınca çalışır.</div>'; return; }
  if(!ben) return gerekliGiris(alan,"Mesajlar","Diğer balıkçılarla mesajlaşmak ve gönderi iletmek için giriş yap.");
  if(msKisi) return sohbetCiz();
  alan.innerHTML='<div class="sayfa-bas" style="display:flex;align-items:center;gap:10px"><h2 style="margin:0">Mesajlar</h2><button class="ana" id="ms-yeni" style="margin-left:auto">'+ik("arti")+' Yeni mesaj</button></div>'+pushKarti()+'<div id="ms-liste" class="soluk kucuk">Yükleniyor…</div>';
  $("#ms-yeni").onclick=()=>kisiSecAc({baslik:"Yeni mesaj",tek:true,tamam:ids=>sohbetAc(ids[0])});
  const {data,error}=await sb.from("mesajlar").select("*").or("gonderen_id.eq."+ben.id+",alici_id.eq."+ben.id).order("olusturma",{ascending:false}).limit(400);
  if(error){ $("#ms-liste").innerHTML='<div class="kart bos">Mesajlar yüklenemedi.</div>'; return; }
  const gr=new Map(); data.forEach(m=>{ const o=m.gonderen_id===ben.id?m.alici_id:m.gonderen_id; if(!gr.has(o)) gr.set(o,{son:m,okunmamis:0}); if(m.alici_id===ben.id&&!m.okundu) gr.get(o).okunmamis++; });
  const ids=[...gr.keys()]; const pr=ids.length?Object.fromEntries(((await sb.from("profiller").select("id,kullanici_adi,ad,avatar_yol").in("id",ids)).data||[]).map(x=>[x.id,x])):{};
  $("#ms-liste").className=""; $("#ms-liste").innerHTML=ids.length?ids.filter(i=>pr[i]).map(i=>{ const g=gr.get(i), p=pr[i], m=g.son;
      const oz=(m.gonderen_id===ben.id?"Sen: ":"")+(m.metin||"📷 Gönderi iletti");
      return '<button class="ms-sohbet'+(g.okunmamis?" yeni":"")+'" data-kisi="'+i+'">'+avatarHtml(p.kullanici_adi,p.avatar_yol)+'<div class="ms-ozet"><b>'+esc(p.ad||"@"+p.kullanici_adi)+'</b><div>'+esc(oz)+'</div></div><span class="soluk kucuk">'+once(m.olusturma)+(g.okunmamis?' <b class="rozet" style="position:static;border:none;display:inline-block">'+g.okunmamis+'</b>':'')+'</span></button>'; }).join("")
    :'<div class="kart bos">Henüz mesajın yok. “Yeni mesaj” ile bir balıkçıya yaz ya da bir gönderideki '+ik("ilet")+' düğmesiyle gönderi ilet.</div>';
  $$("#ms-liste [data-kisi]").forEach(b=>b.onclick=()=>sohbetAc(b.dataset.kisi));
}
async function sohbetCiz(){
  const alan=$("#ms-alan"), uid=msKisi;
  const {data:p}=await sb.from("profiller").select("id,kullanici_adi,ad,avatar_yol").eq("id",uid).maybeSingle();
  if(!p){ msKisi=null; return msSayfa(); }
  alan.innerHTML='<div class="ms-ust"><button class="baglanti" id="ms-geri" aria-label="Geri">←</button><button class="p-kisi" data-kisi="'+uid+'">'+avatarHtml(p.kullanici_adi,p.avatar_yol)+'<b>'+esc(p.ad||"@"+p.kullanici_adi)+'</b></button><button class="p-menu" id="ms-menu" style="margin-left:auto" aria-label="Seçenekler">⋯</button></div>'
    +'<div class="ms-akis" id="ms-akis"><div class="soluk kucuk">Yükleniyor…</div></div>'
    +'<form class="ms-yaz" id="ms-form"><input id="ms-girdi" maxlength="1000" placeholder="Mesaj yaz…" autocomplete="off" aria-label="Mesaj"><button class="ana" type="submit">'+ik("gonder")+'</button></form>';
  $("#ms-geri").onclick=()=>{ msKisi=null; msSayfa(); };
  $(".ms-ust .p-kisi").onclick=()=>profilAc(uid);
  $("#ms-menu").onclick=async()=>{ const n=prompt("@"+p.kullanici_adi+" kullanıcısını şikâyet et ve engelle. Neden? (İptal ile vazgeç)",""); if(n==null) return;
    try{ await sb.from("sikayetler").insert({sikayet_eden:ben.id,kullanici_id:uid,neden:("Mesaj: "+n).slice(0,300)}); await canli.engelle(uid); bildir("Engellendi, şikâyetin alındı."); msKisi=null; msSayfa(); }catch(e){ bildir(e.message,1); } };
  $("#ms-form").onsubmit=async e=>{ e.preventDefault(); const i=$("#ms-girdi"), m=i.value.trim(); if(!m) return; i.value="";
    const r=await sb.from("mesajlar").insert({gonderen_id:ben.id,alici_id:uid,metin:m}); if(r.error){ i.value=m; return bildir(r.error.code==="42501"?"Bu kişiye mesaj gönderilemiyor.":"Gönderilemedi: "+r.error.message,1); } mesajlariYukle(true); };
  msSon=0; await mesajlariYukle(true);
  msZamanlayici=setInterval(()=>{ if(document.visibilityState==="visible"&&location.hash==="#mesajlar"&&msKisi===uid) mesajlariYukle(false); },4000);
}
async function mesajlariYukle(kaydir){
  const uid=msKisi; if(!uid) return;
  const {data,error}=await sb.from("mesajlar").select("*").or("and(gonderen_id.eq."+ben.id+",alici_id.eq."+uid+"),and(gonderen_id.eq."+uid+",alici_id.eq."+ben.id+")").order("olusturma",{ascending:true}).limit(300);
  if(error||uid!==msKisi) return;
  const son=data.length?data[data.length-1].id:0; if(!kaydir&&son===msSon) return; msSon=son;
  const gids=[...new Set(data.filter(m=>m.gonderi_id).map(m=>m.gonderi_id))];
  const gm=gids.length?Object.fromEntries((await canli.akisIdler(gids)).map(g=>[g.id,canli.bicim(g)])):{};
  const ak=$("#ms-akis"); if(!ak) return;
  ak.innerHTML=data.length?data.map(m=>{ const g=m.gonderi_id&&gm[m.gonderi_id];
      const kart=m.gonderi_id?(g?'<a class="ms-gonderi" data-gk="'+g.kullanici_id+'" data-gid="'+g.id+'">'+(g.fotoUrl&&g.medya_tur!=="video"?'<img src="'+esc(g.fotoUrl)+'" alt="">':'<span class="ms-gk">'+(g.medya_tur==="video"?"▶":ik("balik"))+'</span>')+'<span><b>@'+esc(g.kullanici_adi)+'</b><br>'+esc((g.metin||g.tur||"Gönderi").slice(0,70))+'</span></a>':'<div class="ms-gonderi"><span class="soluk">Bu gönderi artık yok.</span></div>'):'';
      return '<div class="ms-balon'+(m.gonderen_id===ben.id?" benim":"")+'">'+kart+(m.metin?esc(m.metin):'')+'<small>'+new Date(m.olusturma).toLocaleTimeString("tr-TR",{hour:"2-digit",minute:"2-digit"})+(m.gonderen_id===ben.id&&m.okundu?" · görüldü":"")+'</small></div>'; }).join("")
    :'<div class="soluk kucuk" style="text-align:center;padding:30px 0">Henüz mesaj yok. İlk mesajı sen yaz.</div>';
  ak.querySelectorAll("[data-gid]").forEach(a=>a.onclick=()=>profilAc(a.dataset.gk,+a.dataset.gid));
  setTimeout(()=>{ const f=$("#ms-form"); if(f) f.scrollIntoView({block:"end"}); },30);
  if(data.some(m=>m.alici_id===ben.id&&!m.okundu)){ await sb.from("mesajlar").update({okundu:true}).eq("alici_id",ben.id).eq("gonderen_id",uid).eq("okundu",false); rozetGuncelle(); }
}

/* =================== KİŞİ SEÇ / İLET =================== */
async function kisiSecAc(o){
  let m=$("#kisi-sec"); if(!m){ m=document.createElement("div"); m.id="kisi-sec"; m.className="modal-arka"; document.body.appendChild(m); }
  m.hidden=false;
  m.innerHTML='<div class="modal-kutu" role="dialog" aria-modal="true" aria-label="'+esc(o.baslik)+'"><div style="display:flex;align-items:center;margin-bottom:10px"><b style="font-size:16px">'+esc(o.baslik)+'</b><button class="baglanti" id="ks-kapat" style="margin-left:auto" aria-label="Kapat">✕</button></div>'
    +(o.onizleme||'')+'<input id="ks-ara" placeholder="Kullanıcı adı ara…" autocomplete="off" autocapitalize="none"><div id="ks-liste" style="margin-top:8px"><div class="soluk kucuk">Yükleniyor…</div></div>'
    +(o.tek?'':'<input id="ks-not" placeholder="Bir not ekle (isteğe bağlı)" maxlength="1000" style="margin-top:10px"><button class="ana" id="ks-gonder" style="width:100%;justify-content:center;margin-top:10px" disabled>Gönder</button>')+'</div>';
  const kapat=()=>{ m.hidden=true; m.innerHTML=""; };
  $("#ks-kapat").onclick=kapat; m.onclick=e=>{ if(e.target===m) kapat(); };
  const secili=new Set();
  const t=await Promise.all([sb.from("takipler").select("takip_edilen").eq("takip_eden",ben.id).limit(300),sb.from("takipler").select("takip_eden").eq("takip_edilen",ben.id).limit(300)]);
  const tanidik=[...new Set([...(t[0].data||[]).map(x=>x.takip_edilen),...(t[1].data||[]).map(x=>x.takip_eden)])];
  const ciz=l=>{ $("#ks-liste").innerHTML=l.length?l.map(x=>'<button class="ilet-kisi'+(secili.has(x.id)?" secili":"")+'" data-id="'+x.id+'">'+avatarHtml(x.kullanici_adi,x.avatar_yol)+'<span><b>@'+esc(x.kullanici_adi)+'</b>'+(x.ad?' <span class="soluk">'+esc(x.ad)+'</span>':'')+'</span><span class="tik">'+(secili.has(x.id)?"✓":"")+'</span></button>').join(""):'<div class="soluk kucuk" style="padding:8px 4px">Kimse bulunamadı. Kullanıcı adıyla ara.</div>';
    $$("#ks-liste .ilet-kisi").forEach(b=>b.onclick=()=>{ const id=b.dataset.id; if(o.tek){ kapat(); return o.tamam([id]); } secili.has(id)?secili.delete(id):secili.add(id); ciz(l); $("#ks-gonder").disabled=!secili.size; $("#ks-gonder").textContent=secili.size?secili.size+" kişiye gönder":"Gönder"; }); };
  const varsayilan=tanidik.length?((await sb.from("profiller").select("id,kullanici_adi,ad,avatar_yol").in("id",tanidik.slice(0,100))).data||[]):[];
  ciz(varsayilan);
  let zt; $("#ks-ara").oninput=e=>{ clearTimeout(zt); const q=e.target.value.trim().toLowerCase().replace(/[^a-z0-9_.]/g,""); zt=setTimeout(async()=>{
    if(!q) return ciz(varsayilan); const r=await sb.from("profiller").select("id,kullanici_adi,ad,avatar_yol").ilike("kullanici_adi",q+"%").neq("id",ben.id).limit(20); ciz(r.data||[]); },250); };
  if(!o.tek) $("#ks-gonder").onclick=async()=>{ const b=$("#ks-gonder"); b.disabled=true; const not=$("#ks-not").value.trim()||null;
    try{ await o.tamam([...secili],not); kapat(); }catch(x){ b.disabled=false; bildir("Gönderilemedi: "+x.message,1); } };
}
function iletAc(g){
  const on='<div class="ms-gonderi" style="margin-bottom:10px">'+(g.fotoUrl&&g.medya_tur!=="video"?'<img src="'+esc(g.fotoUrl)+'" alt="">':'<span class="ms-gk">'+ik("balik")+'</span>')+'<span><b>@'+esc(g.kullanici_adi)+'</b><br>'+esc((g.metin||g.tur||"Gönderi").slice(0,70))+'</span></div>';
  kisiSecAc({baslik:"Gönderiyi ilet",onizleme:on,tamam:async(ids,not)=>{
    const r=await sb.from("mesajlar").insert(ids.map(a=>({gonderen_id:ben.id,alici_id:a,gonderi_id:g.id,metin:not}))); if(r.error) throw r.error;
    bildir(ids.length===1?"Gönderi iletildi.":"Gönderi "+ids.length+" kişiye iletildi."); }});
}

/* =================== AKIŞ ARAMA =================== */
function aramaKur(){
  const g=$("#p-ara"), k=$("#p-ara-sonuc"); if(!g||g.dataset.kurulu) return; g.dataset.kurulu=1;
  let zt=null, sira=0;
  const kapat=()=>{ k.hidden=true; };
  g.addEventListener("input",()=>{ clearTimeout(zt); const q=g.value.trim().toLowerCase().replace(/[^a-z0-9_.çğıöşü ]/gi,"").slice(0,30);
    if(q.length<2){ k.hidden=true; return; }
    zt=setTimeout(async()=>{ const n=++sira;
      if(!CANLI||!sb){ k.hidden=false; k.innerHTML='<div class="soluk kucuk" style="padding:8px">Arama, hesaplar açılınca çalışır.</div>'; return; }
      const r=await sb.from("profiller").select("id,kullanici_adi,ad,avatar_yol,biyografi").or("kullanici_adi.ilike.%"+q.replace(/ /g,"")+"%,ad.ilike.%"+q+"%").limit(20);
      if(n!==sira) return; const l=r.data||[];
      k.hidden=false; k.innerHTML=l.length?l.map(x=>'<button class="ilet-kisi" data-kisi="'+x.id+'">'+avatarHtml(x.kullanici_adi,x.avatar_yol)+'<span style="min-width:0"><b>@'+esc(x.kullanici_adi)+'</b>'+(x.ad?' <span class="soluk">'+esc(x.ad)+'</span>':'')+(x.biyografi?'<div class="soluk kucuk" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(x.biyografi)+'</div>':'')+'</span></button>').join("")
        :'<div class="soluk kucuk" style="padding:8px">“'+esc(q)+'” ile eşleşen balıkçı bulunamadı.</div>';
      k.querySelectorAll("[data-kisi]").forEach(b=>b.onclick=()=>{ kapat(); g.value=""; profilAc(b.dataset.kisi); });
    },250); });
  g.addEventListener("keydown",e=>{ if(e.key==="Escape"){ g.value=""; kapat(); } });
  document.addEventListener("click",e=>{ if(!e.target.closest(".p-ara-kutu")) kapat(); });
}

/* =================== GÜNLÜKTEN TASLAK =================== */
let taslakKonum=null;
window.paylasimTaslak=async o=>{
  await baslat(); location.hash="#paylasim";
  if(CANLI&&!(ben&&benProfil)) return girisIste();
  $("#p-yeni").hidden=false; $("#p-metin").value=(o.metin||"").slice(0,1000);
  if(o.tur){ const s=$("#p-tur"); if(![...s.options].some(x=>x.value===o.tur||x.text===o.tur)) s.add(new Option(o.tur,o.tur)); s.value=o.tur; }
  if(o.blob){ secilenFoto=o.blob; secilenVideo=false; if(onizlemeUrl) URL.revokeObjectURL(onizlemeUrl); onizlemeUrl=URL.createObjectURL(o.blob);
    $("#p-onizleme").innerHTML='<img src="'+onizlemeUrl+'" alt="Tutuş fotoğrafı"><button id="p-foto-kaldir" aria-label="Kaldır">✕</button>';
    $("#p-foto-kaldir").onclick=()=>{ secilenFoto=null; $("#p-onizleme").innerHTML=""; $("#p-foto").value=""; }; }
  const ko=$('#p-konum option[value="gunluk"]');
  if(o.konum){ taslakKonum=o.konum; ko.hidden=false; $("#p-konum").value="gunluk"; } else { ko.hidden=true; taslakKonum=null; $("#p-konum").value=""; }
  window.scrollTo({top:0,behavior:"smooth"}); bildir("Taslak hazır. Kontrol edip “Paylaş”a bas.");
};

/* =================== CANLI KONUM =================== */
const CK_ANAHTAR="kiyi_canli_konum";
let ckAyar=(()=>{ try{ return Object.assign({acik:false,gor:"takipci",not:""},JSON.parse(localStorage.getItem(CK_ANAHTAR)||"{}")); }catch(e){ return {acik:false,gor:"takipci",not:""}; } })();
let ckIzle=null, ckSon=null, ckNabiz=null;
const ckKaydet=()=>{ try{ localStorage.setItem(CK_ANAHTAR,JSON.stringify(ckAyar)); }catch(e){} };
const ckHaber=()=>window.dispatchEvent(new Event("canli-degisti"));
async function ckGonder(p,zorla){
  if(!ckAyar.acik||!ben||!sb) return;
  const la=Math.round(p.coords.latitude*1000)/1000, lo=Math.round(p.coords.longitude*1000)/1000, t=Date.now(); // ~100 m
  if(!zorla&&ckSon&&(t-ckSon.t<20000||(ckSon.la===la&&ckSon.lo===lo&&t-ckSon.t<240000))) return;
  ckSon={t,la,lo};
  const r=await sb.from("canli_konumlar").upsert({kullanici_id:ben.id,enlem:la,boylam:lo,gorunurluk:ckAyar.gor,not_metin:(ckAyar.not||"").slice(0,80)||null,guncelleme:new Date().toISOString()});
  if(r.error){ if(r.error.code==="23514") bildir("Konumun hizmet bölgesinin dışında görünüyor; paylaşılamadı.",1); return; }
  ckHaber();
}
function ckBaslat(){
  if(!ckAyar.acik||!ben||!sb||document.visibilityState!=="visible") return;
  if(!navigator.geolocation){ bildir("Bu cihaz konum desteklemiyor.",1); return; }
  if(ckIzle==null) ckIzle=navigator.geolocation.watchPosition(p=>ckGonder(p,false),e=>{ if(e.code===1){ ckAyar.acik=false; ckKaydet(); ckDurdur(true); bildir("Konum izni verilmedi. Canlı konum kapatıldı.",1); if(sosyalSon==="ayarlar") ayarlarSayfa(); } },{enableHighAccuracy:true,maximumAge:30000,timeout:30000});
  clearInterval(ckNabiz); ckNabiz=setInterval(()=>{ if(ckAyar.acik&&document.visibilityState==="visible") navigator.geolocation.getCurrentPosition(p=>ckGonder(p,true),()=>{},{maximumAge:60000,timeout:20000}); },5*60000);
}
function ckDurdur(sil){
  if(ckIzle!=null) navigator.geolocation.clearWatch(ckIzle); ckIzle=null; clearInterval(ckNabiz); ckSon=null;
  if(sil&&ben&&sb) sb.from("canli_konumlar").delete().eq("kullanici_id",ben.id).then(ckHaber);
}
document.addEventListener("visibilitychange",()=>{ if(document.visibilityState==="visible") ckBaslat(); else if(ckIzle!=null){ navigator.geolocation.clearWatch(ckIzle); ckIzle=null; } });
// Hayalet avcı: açıkken konum gizli (silinir). Kapalıyken konum paylaşılır; 2 saat güncellenmeyen konum
// (telefonda konum kapandı, uygulama kapandı) sunucuda gizlenir ve silinir (kurulum.sql: canli_konum_eskileri_sil).
window.canliKontrol={
  durum:()=>({giris:!!(CANLI&&ben&&benProfil),hayalet:!ckAyar.acik,gor:ckAyar.gor,not:ckAyar.not||""}),
  giris:()=>girisIste(),
  hayalet(ac){ return new Promise(res=>{
    if(ac){ ckAyar.acik=false; ckKaydet(); ckDurdur(true); bildir("Hayalet avcı açık: konumun gizlendi."); return res(true); }
    if(!navigator.geolocation){ bildir("Bu cihaz konum desteklemiyor.",1); return res(false); }
    navigator.geolocation.getCurrentPosition(async p=>{ ckAyar.acik=true; ckKaydet(); ckBaslat(); await ckGonder(p,true); bildir("Konumun paylaşılıyor. Uygulama açıkken güncellenir; 2 saat güncellenmezse kendiliğinden gizlenir."); res(true); },
      er=>{ bildir(er.code===1?"Konum izni verilmedi. Telefon ayarlarından bu siteye konum izni ver.":"Konum alınamadı. GPS'i aç.",1); res(false); },{enableHighAccuracy:true,timeout:15000}); }); },
  gor(v){ ckAyar.gor=v; ckKaydet(); if(ckAyar.acik&&ben) sb.from("canli_konumlar").update({gorunurluk:v}).eq("kullanici_id",ben.id).then(ckHaber); },
  not(t){ ckAyar.not=(t||"").trim().slice(0,80); ckKaydet(); if(ckAyar.acik&&ben) sb.from("canli_konumlar").update({not_metin:ckAyar.not||null}).eq("kullanici_id",ben.id).then(ckHaber); }
};
window.canliKonumVeri=async()=>{
  await baslat(); if(!CANLI||!ben) return {giris:true};
  const {data,error}=await sb.from("canli_konumlar").select("*").limit(300); if(error) throw error;
  const sinir=Date.now()-2*36e5, taze=(data||[]).filter(k=>new Date(k.guncelleme).getTime()>sinir); // 2 saatten eski konum gösterilmez
  const ids=taze.map(k=>k.kullanici_id); const pr=ids.length?Object.fromEntries(((await sb.from("profiller").select("id,kullanici_adi,avatar_yol").in("id",ids)).data||[]).map(x=>[x.id,x])):{};
  return {liste:taze.filter(k=>pr[k.kullanici_id]).map(k=>Object.assign({},k,{kullanici_adi:pr[k.kullanici_id].kullanici_adi,avatar:avatarUrl(pr[k.kullanici_id].avatar_yol),ben:k.kullanici_id===ben.id,zaman:once(k.guncelleme)}))};
};

/* =================== PROFİL PAYLAŞ / QR =================== */
let kurulumIstegi=null;
window.addEventListener("beforeinstallprompt",e=>{ e.preventDefault(); kurulumIstegi=e; kurSeritPlanla(); });
/* ---------- "Ana ekrana ekle" önerisi: Android'de tek dokunuşla yükleme, iPhone'da kısa tarif ---------- */
const KUR_ANAHTAR="kiyi_kur_kapat";
const kurYuklu=()=>matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;
const kurIos=()=>/iphone|ipad|ipod/i.test(navigator.userAgent)&&/safari/i.test(navigator.userAgent)&&!/crios|fxios|edgios/i.test(navigator.userAgent);
function kurKapatildi(){ try{ return Date.now()-(+localStorage.getItem(KUR_ANAHTAR)||0)<10*864e5; }catch(e){ return false; } }
let kurZ=null;
function kurSeritPlanla(){ clearTimeout(kurZ); if(kurYuklu()||kurKapatildi()) return; kurZ=setTimeout(kurSerit,6000); }
function kurSerit(){
  if(kurYuklu()||kurKapatildi()||document.getElementById("kur-serit")) return;
  const ios=!kurulumIstegi&&kurIos(); if(!kurulumIstegi&&!ios) return;
  const d=document.createElement("div"); d.id="kur-serit"; d.setAttribute("role","dialog"); d.setAttribute("aria-label","Ana ekrana ekle");
  d.innerHTML='<img src="icon-192.png" alt="" width="40" height="40"><div class="ks-metin"><b>Kıyı Atlası’nı ana ekrana ekle</b><small>'
    +(ios?'Alttaki Paylaş <span class="ks-ios">⬆︎</span> düğmesine, sonra <b>Ana Ekrana Ekle</b>’ye dokun.':'Tam ekran açılır, bildirimler gelir, çevrimdışı da çalışır.')+'</small></div>'
    +(ios?'':'<button class="ana ks-yukle">Yükle</button>')+'<button class="ks-kapat" aria-label="Kapat">✕</button>';
  document.body.appendChild(d); requestAnimationFrame(()=>d.classList.add("acik"));
  const kapat=(hatirla)=>{ if(hatirla) try{ localStorage.setItem(KUR_ANAHTAR,String(Date.now())); }catch(e){} d.classList.remove("acik"); setTimeout(()=>d.remove(),300); };
  d.querySelector(".ks-kapat").onclick=()=>kapat(true);
  const y=d.querySelector(".ks-yukle"); if(y) y.onclick=async()=>{ if(!kurulumIstegi) return kapat(false); kurulumIstegi.prompt(); const c=await kurulumIstegi.userChoice.catch(()=>null); kurulumIstegi=null; kapat(!(c&&c.outcome==="accepted")); };
}
window.addEventListener("appinstalled",()=>{ kurulumIstegi=null; const d=document.getElementById("kur-serit"); if(d) d.remove(); bildir("Kıyı Atlası ana ekrana eklendi. Artık simgesinden açabilirsin."); });
if(kurIos()) kurSeritPlanla();
const profilLinki=p=>location.origin+location.pathname+"?u="+encodeURIComponent(p.kullanici_adi);
async function qrCiz(metin,alt){
  if(!window.qrcode) await scriptYukle("https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js");
  const q=window.qrcode(0,"M"); q.addData(metin); q.make();
  const n=q.getModuleCount(), h=10, kenar=4, boy=(n+kenar*2)*h, altY=alt?56:0;
  const c=document.createElement("canvas"); c.width=boy; c.height=boy+altY; const x=c.getContext("2d");
  x.fillStyle="#fff"; x.fillRect(0,0,c.width,c.height); x.fillStyle="#0a2236";
  for(let r=0;r<n;r++) for(let k=0;k<n;k++) if(q.isDark(r,k)) x.fillRect((k+kenar)*h,(r+kenar)*h,h,h);
  if(alt){ x.fillStyle="#086e7e"; x.font="bold 22px system-ui,sans-serif"; x.textAlign="center"; x.fillText(alt,boy/2,boy+18); x.fillStyle="#4a5f6d"; x.font="15px system-ui,sans-serif"; x.fillText("Kıyı Atlası",boy/2,boy+42); }
  return c;
}
async function profilPaylas(p){
  const url=profilLinki(p);
  let m=$("#qr-modal"); if(!m){ m=document.createElement("div"); m.id="qr-modal"; m.className="modal-arka"; document.body.appendChild(m); }
  m.hidden=false;
  m.innerHTML='<div class="modal-kutu qr-kutu" role="dialog" aria-modal="true" aria-label="Profili paylaş"><div style="display:flex;align-items:center"><b style="font-size:16px">@'+esc(p.kullanici_adi)+' profilini paylaş</b><button class="baglanti" id="qr-kapat" style="margin-left:auto" aria-label="Kapat">✕</button></div>'
    +'<div class="qr" id="qr-yer"><span class="soluk kucuk">QR hazırlanıyor…</span></div>'
    +'<p class="kucuk" style="margin:0 0 4px">QR’ı telefon kamerasıyla okutan kişi uygulamayı açar, bu profili görür; kayıt olup takip edebilir ve uygulamayı ana ekranına yükleyebilir.</p>'
    +'<div class="baglanti-metin">'+esc(url)+'</div>'
    +'<div class="dugmeler"><button class="ana" id="qr-paylas">'+ik("gonder")+' Paylaş</button><button id="qr-kopya">Bağlantıyı kopyala</button><button id="qr-indir" style="grid-column:1/-1">QR’ı resim olarak indir</button></div></div>';
  const kapat=()=>{ m.hidden=true; m.innerHTML=""; };
  $("#qr-kapat").onclick=kapat; m.onclick=e=>{ if(e.target===m) kapat(); };
  let tuval=null;
  try{ tuval=await qrCiz(url,"@"+p.kullanici_adi); const im=new Image(); im.alt="Profil QR kodu"; im.src=tuval.toDataURL("image/png"); im.style.width="220px"; im.style.height="auto"; $("#qr-yer").innerHTML=""; $("#qr-yer").appendChild(im); }
  catch(e){ $("#qr-yer").innerHTML='<span class="soluk kucuk">QR oluşturulamadı (internet bağlantısını kontrol et). Bağlantıyı yine de paylaşabilirsin.</span>'; }
  $("#qr-kopya").onclick=async()=>{ try{ await navigator.clipboard.writeText(url); bildir("Bağlantı kopyalandı."); }catch(e){ prompt("Bağlantıyı kopyala:",url); } };
  $("#qr-indir").onclick=()=>{ if(!tuval) return; const a=document.createElement("a"); a.href=tuval.toDataURL("image/png"); a.download="kiyi-atlasi-"+p.kullanici_adi+"-qr.png"; document.body.appendChild(a); a.click(); a.remove(); };
  $("#qr-paylas").onclick=async()=>{
    const veri={title:"Kıyı Atlası · @"+p.kullanici_adi,text:"Kıyı Atlası’nda @"+p.kullanici_adi+" profilini gör, beni takip et:",url};
    try{ if(tuval&&navigator.canShare){ const b=await new Promise(r=>tuval.toBlob(r,"image/png")); const f=new File([b],"kiyi-atlasi-"+p.kullanici_adi+".png",{type:"image/png"}); if(navigator.canShare({files:[f]})){ await navigator.share(Object.assign({files:[f]},veri)); return; } }
      if(navigator.share) await navigator.share(veri); else { await navigator.clipboard.writeText(url); bildir("Paylaşım desteklenmiyor; bağlantı kopyalandı."); } }catch(e){ if(e.name!=="AbortError") bildir("Paylaşılamadı.",1); } };
}

/* =================== AYARLAR =================== */
function temaUygula(t){ try{ localStorage.setItem("kiyi_tema",t); }catch(e){} const k=t==="koyu"||(t==="sistem"&&matchMedia("(prefers-color-scheme: dark)").matches); document.documentElement.dataset.tema=k?"koyu":"acik"; }
(matchMedia("(prefers-color-scheme: dark)").addEventListener||function(){}).call(matchMedia("(prefers-color-scheme: dark)"),"change",()=>{ let t="sistem"; try{ t=localStorage.getItem("kiyi_tema")||"sistem"; }catch(e){} if(t==="sistem") temaUygula("sistem"); });
async function ayarlarSayfa(){
  await baslat(); const a=$("#ay-alan"); let tema="sistem"; try{ tema=localStorage.getItem("kiyi_tema")||"sistem"; }catch(e){}
  const seg=(ad,sec,ops)=>'<div class="seg3" data-seg="'+ad+'">'+ops.map(([v,y])=>'<button data-v="'+v+'" class="'+(sec===v?"secili":"")+'">'+y+'</button>').join("")+'</div>';
  const giris=CANLI&&ben&&benProfil;
  const ios=/iphone|ipad|ipod/i.test(navigator.userAgent), kurulu=matchMedia("(display-mode: standalone)").matches||navigator.standalone;
  let h='<div class="ay-grup"><h3>Görünüm</h3><div class="ay-satir"><span>Tema<small>Koyu tema gece avında gözü yormaz.</small></span>'+seg("tema",tema,[["acik","Açık"],["koyu","Koyu"],["sistem","Otomatik"]])+'</div>'
    +'<div class="ay-satir"><span>Uygulama içi ses<small>Uygulama açıkken mesaj, beğeni, yorum ve takip gelince kısa ses ve titreşim.</small></span>'+seg("ses",sesAcik()?"1":"0",[["1","Açık"],["0","Kapalı"]])+'</div>'
    +(giris?(()=>{ const d=pushDurum(); return '<div class="ay-satir"><span>Telefon bildirimleri<small>'+({granted:"Açık: uygulama kapalıyken de bildirim ve ses gelir.",denied:"Engellendi: telefon ayarlarından bu uygulamaya bildirim izni ver.",ios:"iPhone’da önce ana ekrana ekleyip oradan açman gerekir.",yok:"Bu tarayıcı desteklemiyor."}[d]||"Kapalı: mesaj ve beğenileri kaçırma.")+'</small></span>'
      +(d==="default"?'<button class="ana" data-push-ac>Aç</button>':d==="granted"?'<button data-push-ac>Yenile</button>':'')+'</div>'; })():'')+'</div>';
  if(giris){
    h+='<div class="ay-grup"><h3>Konum</h3><div class="ay-satir"><span>Hayalet avcı modu '+(ckAyar.acik?'<b style="color:#16a34a">kapalı · konumun paylaşılıyor</b>':'<b>açık · konumun gizli</b>')+'<small>Haritadaki “Canlı” düğmesinden açıp kapatabilir, kimlerin göreceğini seçebilirsin.</small></span><button id="ay-canli-git">Aç</button></div></div>';
    h+='<div class="ay-grup"><h3>Hesap</h3>'
      +'<div class="ay-satir"><span>E-posta<small>'+esc(ben.email||"")+'</small></span></div>'
      +'<details class="ay-satir" style="display:block"><summary style="cursor:pointer">Kullanıcı adını değiştir <span class="soluk kucuk">(@'+esc(benProfil.kullanici_adi)+')</span></summary><div class="ay-form" style="padding:10px 0 0"><input id="ay-kadi" value="'+esc(benProfil.kullanici_adi)+'" maxlength="20" autocapitalize="none" autocomplete="off"><span class="soluk kucuk">3–20 karakter: küçük harf, rakam, nokta, alt çizgi. Eski QR kodların ve bağlantıların çalışmaz olur.</span><button class="ana" id="ay-kadi-kaydet">Kaydet</button></div></details>'
      +'<details class="ay-satir" style="display:block"><summary style="cursor:pointer">Şifreyi değiştir</summary><div class="ay-form" style="padding:10px 0 0"><input type="password" id="ay-s1" placeholder="Yeni şifre (en az 8 karakter)" autocomplete="new-password"><input type="password" id="ay-s2" placeholder="Yeni şifre tekrar" autocomplete="new-password"><button class="ana" id="ay-sifre-kaydet">Şifreyi güncelle</button></div></details>'
      +'<div class="ay-satir"><span>Çıkış yap</span><button id="ay-cikis">Çıkış</button></div></div>';
    h+='<div class="ay-grup"><h3>Gizlilik ve güvenlik</h3><details class="ay-satir" style="display:block" id="ay-engel"><summary style="cursor:pointer">Engellenen kullanıcılar</summary><div id="ay-engel-liste" class="soluk kucuk" style="padding-top:8px">Yükleniyor…</div></details>'
      +'<div class="ay-satir"><a href="gizlilik.html" target="_blank" rel="noopener">Gizlilik politikası (KVKK) ↗</a></div><div class="ay-satir"><a href="kosullar.html" target="_blank" rel="noopener">Kullanım koşulları ↗</a></div>'
      +'<details class="ay-satir" style="display:block"><summary style="cursor:pointer;color:#c62828">Hesabımı ve verilerimi sil</summary><p class="soluk kucuk">Gönderilerin, fotoğrafların, videoların, yorumların, mesajların, beğenilerin, takiplerin ve canlı konumun kalıcı olarak silinir. Av günlüğün bu cihazda kalır.</p><button id="ay-hesap-sil" class="tehlike">Hesabımı kalıcı olarak sil</button></details></div>';
  } else if(CANLI){
    h+='<div class="ay-grup"><h3>Hesap</h3><div class="ay-satir"><span>Giriş yapmadın<small>Canlı konum, profil ve hesap ayarları için giriş yap.</small></span><button class="ana" id="ay-giris">Giriş yap</button></div></div>'
      +'<div class="ay-grup"><h3>Gizlilik</h3><div class="ay-satir"><a href="gizlilik.html" target="_blank" rel="noopener">Gizlilik politikası (KVKK) ↗</a></div><div class="ay-satir"><a href="kosullar.html" target="_blank" rel="noopener">Kullanım koşulları ↗</a></div></div>';
  }
  h+='<div class="ay-grup"><h3>Uygulama</h3><div class="ay-satir"><span>Ana ekrana yükle<small>'+(kurulu?"Uygulama yüklü.":ios?"Safari’de Paylaş ⬆︎ › Ana Ekrana Ekle.":"Uygulama gibi tam ekran açılır, çevrimdışı harita önbelleği kullanır.")+'</small></span>'+(!kurulu&&!ios?'<button id="ay-kur">Yükle</button>':'')+'</div>'
    +'<div class="ay-satir"><span>Rehber ve veri kaynakları<small>Haritadaki veriler, kurallar, kaynaklar</small></span><button id="ay-rehber">Aç</button></div></div>';
  a.innerHTML=h;
  a.querySelectorAll("[data-seg]").forEach(sg=>sg.onclick=e=>{ const b=e.target.closest("[data-v]"); if(!b) return; sg.querySelectorAll("button").forEach(x=>x.classList.toggle("secili",x===b));
    if(sg.dataset.seg==="tema") temaUygula(b.dataset.v);
    if(sg.dataset.seg==="ses"){ try{ localStorage.setItem("kiyi_ses",b.dataset.v); }catch(x){} if(b.dataset.v==="1") sesCal("bildirim"); }
  });
  if($("#ay-rehber")) $("#ay-rehber").onclick=()=>{ const d=$("#rehber-ac"); d.open=true; d.scrollIntoView({behavior:"smooth"}); };
  if($("#ay-kur")) $("#ay-kur").onclick=async()=>{ if(kurulumIstegi){ kurulumIstegi.prompt(); await kurulumIstegi.userChoice; kurulumIstegi=null; } else bildir("Tarayıcı menüsünden “Ana ekrana ekle” ya da “Uygulamayı yükle”yi seç."); };
  if($("#ay-giris")) $("#ay-giris").onclick=()=>girisAc("giris");
  if(!giris) return;
  $("#ay-canli-git").onclick=()=>{ location.hash="#harita"; setTimeout(()=>window.canliAc&&window.canliAc(),300); };
  $("#ay-kadi-kaydet").onclick=async e=>{ const ad=$("#ay-kadi").value.trim().toLowerCase();
    if(ad===benProfil.kullanici_adi) return; if(!/^[a-z0-9_.]{3,20}$/.test(ad)) return bildir("Kullanıcı adı uygun değil: 3–20 karakter, küçük harf, rakam, nokta, alt çizgi.",1);
    e.currentTarget.disabled=true; const r=await sb.from("profiller").update({kullanici_adi:ad}).eq("id",ben.id).select("id");
    e.currentTarget.disabled=false; if(r.error) return bildir(r.error.code==="23505"?"Bu kullanıcı adı alınmış.":"Değiştirilemedi: "+r.error.message,1);
    await profilYukle(); hesapCiz(); bildir("Kullanıcı adın artık @"+ad); ayarlarSayfa(); };
  $("#ay-sifre-kaydet").onclick=async e=>{ const s1=$("#ay-s1").value, s2=$("#ay-s2").value;
    if(s1.length<8) return bildir("Şifre en az 8 karakter olmalı.",1); if(s1!==s2) return bildir("Şifreler aynı değil.",1);
    e.currentTarget.disabled=true; const {error}=await sb.auth.updateUser({password:s1}); e.currentTarget.disabled=false;
    if(error) return bildir(/reauth|recent/i.test(error.message)?"Güvenlik için çıkış yapıp yeniden giriş yaptıktan sonra dene.":/same/i.test(error.message)?"Yeni şifre eskisiyle aynı olamaz.":"Şifre değiştirilemedi: "+error.message,1);
    $("#ay-s1").value=$("#ay-s2").value=""; bildir("Şifren güncellendi."); };
  $("#ay-cikis").onclick=async()=>{ ckDurdur(true); await pushKapat(); await sb.auth.signOut(); location.hash="#profil"; };
  $("#ay-hesap-sil").onclick=async e=>{ const b=e.currentTarget;
    if(!b.dataset.onay){ b.dataset.onay=1; b.textContent="Emin misin? Geri alınamaz. Tekrar bas."; return; }
    try{ ckDurdur(false); await canli.hesapSil(); profilHedef=null; bildir("Hesabın ve verilerin silindi."); location.hash="#profil"; }catch(x){ bildir("Silinemedi: "+x.message,1); } };
  $("#ay-engel").addEventListener("toggle",async function f(){ if(!this.open) return;
    const r=await sb.from("engeller").select("engellenen").eq("engelleyen",ben.id); const ids=(r.data||[]).map(x=>x.engellenen); const el=$("#ay-engel-liste");
    if(!ids.length){ el.textContent="Engellediğin kimse yok."; return; }
    const pr=(await sb.from("profiller").select("id,kullanici_adi,avatar_yol").in("id",ids)).data||[];
    el.innerHTML=pr.map(x=>'<div style="display:flex;align-items:center;gap:8px;padding:4px 0">'+avatarHtml(x.kullanici_adi,x.avatar_yol)+'<b style="flex:1;color:var(--metin)">@'+esc(x.kullanici_adi)+'</b><button data-engel-kaldir="'+x.id+'">Engeli kaldır</button></div>').join("");
    el.querySelectorAll("[data-engel-kaldir]").forEach(b=>b.onclick=async()=>{ await sb.from("engeller").delete().eq("engelleyen",ben.id).eq("engellenen",b.dataset.engelKaldir); b.closest("div").remove(); bildir("Engel kaldırıldı."); }); });
}

/* =================== QR BAĞLANTISIYLA AÇILIŞ =================== */
const uParam=(new URLSearchParams(location.search).get("u")||"").toLowerCase().replace(/[^a-z0-9_.]/g,"");
function qrAcilis(){ if(!(uParam&&CANLI)) return; try{ sessionStorage.setItem("kiyi_giris_gec","1"); }catch(e){}
  (async()=>{ await baslat(); const {data}=await sb.from("profiller").select("id").eq("kullanici_adi",uParam).maybeSingle();
    history.replaceState(null,"",location.pathname);
    if(!data){ bildir("@"+uParam+" bulunamadı.",1); return; }
    if(!ben){ try{ localStorage.setItem("kiyi_bekleyen_profil",data.id); }catch(e){} }
    profilAc(data.id); })(); }
function bekleyenProfilAc(){ if(!(ben&&benProfil)) return; let id=null; try{ id=localStorage.getItem("kiyi_bekleyen_profil"); localStorage.removeItem("kiyi_bekleyen_profil"); }catch(e){} if(id&&id!==ben.id){ setTimeout(()=>{ profilAc(id); bildir("Kaydın tamam! Şimdi takip edebilirsin."); },300); } }
window.fotoHazirla=fotoHazirla;
window.paylasimSohbetAc=uid=>{ if(!ben) return girisIste(); sohbetAc(uid); };

/* =================== GÖRÜNÜM YÖNETİMİ =================== */
let sosyalSon=null;
function sosyalGoster(v){
  sosyalSon=v; if(v!=="mesajlar") clearInterval(msZamanlayici);
  if(v==="profil") profilSayfa(); else if(v==="bildirimler") bildirimSayfa(); else if(v==="mesajlar") msSayfa(); else if(v==="ayarlar") ayarlarSayfa();
}
function sosyalYenile(){ if(["profil","bildirimler","mesajlar","ayarlar"].includes(sosyalSon)) sosyalGoster(sosyalSon); }
window.sosyalGoster=sosyalGoster;
document.addEventListener("click",e=>{ const a=e.target.closest('#sekmeler a[data-v="profil"]'); if(a){ profilHedef=null; if(location.hash==="#profil") profilSayfa(); } const m=e.target.closest("#ust-mesaj"); if(m){ msKisi=null; if(location.hash==="#mesajlar") msSayfa(); } });

const degisti=()=>window.dispatchEvent(new Event("paylasim-degisti"));
let baslaP=null; const baslat=()=>baslaP||(baslaP=basla());
window.paylasimGoster=baslat;
if(CANLI||location.hash==="#paylasim") baslat();  // canlıda açılışta oturumu kontrol et, giriş ekranını göster
{ const ilk=location.hash.slice(1); if(["profil","bildirimler","mesajlar","ayarlar"].includes(ilk)&&!uParam) sosyalGoster(ilk); }
qrAcilis();
// Harita katmanı için: konumu olan gönderiler
window.paylasimHaritaVeri=async()=>{ await baslat(); const l=CANLI?(sb?await canli.haritaListe():[]):await yerel.haritaListe();
  return l.map(g=>Object.assign(g,{zaman:once(g.olusturma)})); };
window.paylasimProfilAc=uid=>{ location.hash="#paylasim"; setTimeout(()=>{ baslat().then(()=>profilAc(uid)); },150); };
/* =================== BALIK NOKTASI PUAN VE YORUMLARI =================== */
// Haritadaki nokta penceresinde <div class="ny" data-ny="anahtar" data-ad data-il data-k="enlem,boylam"> yer tutucusu kendiliğinden doldurulur
const NY_ON=new Map();
const yildiz=(n,b)=>'<span class="ny-y'+(b?" b":"")+'" aria-label="'+n+' / 5">'+[1,2,3,4,5].map(i=>i<=Math.round(n)?"★":"☆").join("")+'</span>';
const mesafeKm=(a,b)=>{ const r=Math.PI/180, d1=(b[0]-a[0])*r, d2=(b[1]-a[1])*r, x=Math.sin(d1/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin(d2/2)**2; return 12742*Math.asin(Math.sqrt(x)); };
async function nyGetir(k,zorla){
  const o=NY_ON.get(k); if(!zorla&&o&&Date.now()-o.t<60000) return o.v;
  const {data,error}=await sb.from("nokta_yorumlar").select("id,kullanici_id,puan,metin,yerinde,guncelleme").eq("nokta",k).order("guncelleme",{ascending:false}).limit(60);
  if(error) throw error;
  const ids=[...new Set(data.map(x=>x.kullanici_id))];
  const pr=ids.length?Object.fromEntries(((await sb.from("profiller").select("id,kullanici_adi,avatar_yol").in("id",ids)).data||[]).map(x=>[x.id,x])):{};
  const liste=data.filter(x=>pr[x.kullanici_id]).map(x=>Object.assign(x,{ad:pr[x.kullanici_id].kullanici_adi,avatar:pr[x.kullanici_id].avatar_yol}));
  const v={liste,n:liste.length,ort:liste.length?liste.reduce((s,x)=>s+x.puan,0)/liste.length:0}; NY_ON.set(k,{t:Date.now(),v}); return v;
}
async function noktaYorumYukle(el,zorla){
  el.dataset.yuklendi="1"; const k=el.dataset.ny; if(!k) return;
  await baslat(); if(!CANLI||!sb){ el.innerHTML=""; return; }
  if(!el.innerHTML) el.innerHTML='<div class="soluk kucuk">Yorumlar yükleniyor…</div>';
  let v; try{ v=await nyGetir(k,zorla); }catch(e){ el.innerHTML='<div class="soluk kucuk">Yorumlar yüklenemedi.</div>'; return; }
  const benim=ben&&v.liste.find(x=>x.kullanici_id===ben.id), tum=el.dataset.tum==="1", goster=tum?v.liste:v.liste.slice(0,3);
  el.innerHTML='<div class="ny-ozet">'+(v.n?'<b>'+v.ort.toFixed(1).replace(".",",")+'</b>'+yildiz(v.ort,1)+'<span class="soluk kucuk">'+v.n+' değerlendirme</span>':'<span class="soluk kucuk">Henüz değerlendirme yok. İlk yorumu sen yaz.</span>')+'</div>'
    +goster.map(x=>'<div class="ny-oge"><div class="ny-bas">'+avatarHtml(x.ad,x.avatar,"kucuk")+'<button class="pay-kisi ny-ad" data-kisi="'+esc(x.kullanici_id)+'">@'+esc(x.ad)+'</button>'+yildiz(x.puan)
        +(x.yerinde?'<span class="ny-yer" title="Bu noktayı ziyaret ettiği doğrulandı (500 m)">📍 yerinde</span>':'')+'<span class="soluk kucuk ny-z">'+once(x.guncelleme)+'</span></div>'
        +(x.metin?'<p>'+esc(x.metin)+'</p>':'')
        +(ben&&x.kullanici_id===ben.id?'<div class="ny-eylem"><button data-ny-yaz>Düzenle</button><button data-ny-sil="'+x.id+'">Sil</button></div>':ben?'<div class="ny-eylem"><button data-ny-sikayet="'+x.id+'">Şikâyet et</button></div>':'')+'</div>').join("")
    +(v.n>3&&!tum?'<button class="ny-tumu" data-ny-tumu>Tüm yorumlar ('+v.n+')</button>':'')
    +'<button class="ana ny-yaz" data-ny-yaz>'+(benim?"Değerlendirmeni güncelle":"★ Puan ver, yorum yaz")+'</button>'
    +(benim?'':'<div class="soluk kucuk ny-sart">📍 Yorum için noktanın 500 m yakınına gitmiş olmalısın.</div>');
}
window.noktaYorumYukle=noktaYorumYukle;
new MutationObserver(()=>{ document.querySelectorAll(".ny[data-ny]:not([data-yuklendi])").forEach(el=>noktaYorumYukle(el)); }).observe(document.body,{childList:true,subtree:true});
function nyYenile(k){ NY_ON.delete(k); document.querySelectorAll('.ny[data-ny="'+CSS.escape(k)+'"]').forEach(el=>noktaYorumYukle(el,true)); }
// Yorum şartı: son 30 günde noktanın 500 m yakınında konum doğrulaması (sunucu da denetler)
function nyBilgi(baslik,metin,dugme){ const d=document.createElement("div"); d.className="ny-modal";
  d.innerHTML='<div class="ny-kutu" role="dialog" aria-modal="true"><div class="ny-mbas"><b>'+esc(baslik)+'</b><button class="ny-kapat" aria-label="Kapat">✕</button></div><div class="ny-bilgi-metin">'+metin+'</div>'+(dugme?'<button class="ana ny-tekrar" style="width:100%;justify-content:center;margin-top:12px">'+esc(dugme)+'</button>':'')+'</div>';
  document.body.appendChild(d); const kapat=()=>d.remove(); d.querySelector(".ny-kapat").onclick=kapat; d.onclick=e=>{ if(e.target===d) kapat(); }; return d; }
async function nyZiyaret(el){
  const k=el.dataset.ny, kk=(el.dataset.k||"").split(",").map(Number);
  const z=await sb.from("nokta_ziyaretler").select("id").eq("nokta",k).eq("kullanici_id",ben.id).gte("olusturma",new Date(Date.now()-30*864e5).toISOString()).limit(1);
  if(z.data&&z.data.length) return true;
  if(!navigator.geolocation){ nyBilgi("Konum gerekli","Bu cihaz konum desteklemiyor. Yorum yapabilmek için noktanın 500 m yakınında konumunu doğrulaman gerekiyor."); return false; }
  const bek=nyBilgi("📍 Konum doğrulanıyor…",'<p class="soluk kucuk">Yorum yapabilmek için bu noktanın 500 m yakınında olman gerekiyor. Konum izni isterse “İzin ver”e bas.</p>');
  const p=await new Promise(ok=>navigator.geolocation.getCurrentPosition(ok,er=>ok({hata:er}),{timeout:15000,maximumAge:30000,enableHighAccuracy:true}));
  bek.remove();
  if(p.hata){ const d=nyBilgi("Konum alınamadı",'<p>'+(p.hata.code===1?"Konum izni verilmedi. Telefon ayarlarından bu uygulamaya (ya da tarayıcıya) konum izni ver.":"Konumun alınamadı. Açık alanda tekrar dene.")+'</p>',"Tekrar dene"); d.querySelector(".ny-tekrar").onclick=()=>{ d.remove(); { const y=el.querySelector("[data-ny-yaz]"); if(y) y.click(); } }; return false; }
  const r=await sb.from("nokta_ziyaretler").insert({nokta:k,kullanici_id:ben.id,n_enlem:kk[0]||null,n_boylam:kk[1]||null,konum_enlem:p.coords.latitude,konum_boylam:p.coords.longitude,dogruluk:Math.round(p.coords.accuracy||9999)});
  if(!r.error) return true;
  const m=r.error.message||"", uz=/UZAK:(\d+)/.exec(m);
  if(uz){ const mt=+uz[1], ms=mt>=1000?(mt/1000).toFixed(1).replace(".",",")+" km":mt+" m";
    nyBilgi("Bu noktaya uzaktasın",'<p>Şu an bu noktaya yaklaşık <b>'+ms+'</b> uzaktasın.</p><p>Puan ve yorum verebilmek için noktanın <b>500 m</b> yakınına gitmelisin. Oradayken “★ Puan ver, yorum yaz”a bas; ziyaretin kaydedilir ve <b>30 gün</b> boyunca istediğin zaman yorum yazabilirsin.</p><p class="soluk kucuk">Konumun kaydedilmez, yalnızca noktaya uzaklığın kontrol edilir.</p>'); }
  else nyBilgi("Doğrulanamadı",'<p>'+esc(m.replace(/^.*?:\s*/,""))+'</p>',null);
  return false;
}
async function nyModal(el){
  if(!ben) return girisIste();
  { const v0=(NY_ON.get(el.dataset.ny)||{}).v; const varMi=v0&&v0.liste.find(x=>x.kullanici_id===ben.id);
    if(!varMi&&!(await nyZiyaret(el))) return; }
  const k=el.dataset.ny, ad=el.dataset.ad||"Balık noktası", v=(NY_ON.get(k)||{}).v, onceki=v&&v.liste.find(x=>x.kullanici_id===ben.id);
  let puan=onceki?onceki.puan:0;
  const d=document.createElement("div"); d.className="ny-modal"; d.innerHTML='<div class="ny-kutu" role="dialog" aria-modal="true" aria-label="Nokta değerlendirmesi"><div class="ny-mbas"><b>'+esc(ad)+'</b><button class="ny-kapat" aria-label="Kapat">✕</button></div>'
    +'<p class="soluk kucuk" style="margin:2px 0 10px">Burada balık tuttuysan deneyimini paylaş: nasıl bir yer, ne tuttun, nelere dikkat etmeli?</p>'
    +'<div class="ny-sec" role="radiogroup" aria-label="Puan">'+[1,2,3,4,5].map(i=>'<button data-p="'+i+'" aria-label="'+i+' yıldız">★</button>').join("")+'</div><div class="ny-pyazi soluk kucuk"></div>'
    +'<textarea maxlength="400" rows="4" placeholder="Ör. Mendirek ucunda akşamüstü levrek geldi, park yeri var, kaya kaygan.">'+esc(onceki&&onceki.metin||"")+'</textarea>'
    +'<p class="ny-konum">📍 Bu noktayı ziyaretin doğrulandı</p>'
    +'<button class="ana ny-gonder" style="width:100%;justify-content:center">Gönder</button></div>';
  document.body.appendChild(d);
  const yaz=["","Kötü","Vasat","İdare eder","İyi","Harika"], boya=()=>{ d.querySelectorAll(".ny-sec button").forEach(b=>b.classList.toggle("on",+b.dataset.p<=puan)); d.querySelector(".ny-pyazi").textContent=puan?yaz[puan]:"Puan seç"; };
  boya(); d.querySelector(".ny-sec").onclick=e=>{ const b=e.target.closest("[data-p]"); if(b){ puan=+b.dataset.p; boya(); } };
  const kapat=()=>d.remove(); d.querySelector(".ny-kapat").onclick=kapat; d.onclick=e=>{ if(e.target===d) kapat(); };
  d.querySelector(".ny-gonder").onclick=async e=>{
    if(!puan) return bildir("Önce 1–5 arası puan seç.",1);
    const btn=e.currentTarget; btn.disabled=true; btn.textContent="Gönderiliyor…";
    const kk=(el.dataset.k||"").split(",").map(Number), metin=d.querySelector("textarea").value.trim().slice(0,400)||null;
    const r=onceki?await sb.from("nokta_yorumlar").update({puan,metin,guncelleme:new Date().toISOString()}).eq("id",onceki.id)
      :await sb.from("nokta_yorumlar").insert({nokta:k,nokta_ad:ad.slice(0,80),il:+el.dataset.il||null,enlem:kk[0]||null,boylam:kk[1]||null,kullanici_id:ben.id,puan,metin});
    if(r.error){ btn.disabled=false; btn.textContent="Gönder"; return bildir(/ZIYARET_YOK/.test(r.error.message)?"Önce bu noktanın 500 m yakınında konumunu doğrulamalısın.":"Gönderilemedi: "+r.error.message,1); }
    kapat(); bildir("Teşekkürler! Değerlendirmen 📍 yerinde rozetiyle eklendi."); nyYenile(k);
  };
}
document.addEventListener("click",async e=>{
  const ny=e.target.closest(".ny"); if(!ny) return;
  if(e.target.closest("[data-ny-yaz]")) return nyModal(ny);
  const pk=e.target.closest(".ny-ad"); if(pk){ e.stopPropagation(); return profilAc(pk.dataset.kisi); }
  if(e.target.closest("[data-ny-tumu]")){ ny.dataset.tum="1"; return noktaYorumYukle(ny); }
  const s=e.target.closest("[data-ny-sil]"); if(s){ if(!confirm("Değerlendirmen silinsin mi?")) return; const r=await sb.from("nokta_yorumlar").delete().eq("id",+s.dataset.nySil); if(r.error) return bildir(r.error.message,1); bildir("Silindi."); return nyYenile(ny.dataset.ny); }
  const sk=e.target.closest("[data-ny-sikayet]"); if(sk){ const n=prompt("Şikâyet nedeni (ör. uygunsuz, yanıltıcı, spam):",""); if(n==null) return;
    const x=((NY_ON.get(ny.dataset.ny)||{}).v||{liste:[]}).liste.find(y=>y.id===+sk.dataset.nySikayet);
    const r=await sb.from("sikayetler").insert({sikayet_eden:ben.id,kullanici_id:x?x.kullanici_id:null,neden:("Nokta yorumu #"+sk.dataset.nySikayet+": "+n).slice(0,300)});
    bildir(r.error?"Gönderilemedi: "+r.error.message:"Teşekkürler, şikâyetin incelenecek.",!!r.error); }
},true); // yakalama aşaması: harita pencereleri tıklamanın yukarı yayılmasını durduruyor


/* =================== ORTAK AV PLANI (Bugün > Av planları) =================== */
// Kurallar sunucuda: plan herkese ya da takipçilere açık, engelleşenler birbirini görmez,
// geçmişe plan açılamaz, plan saatinden 6 saat sonra kaybolur, kontenjan dolunca katılım kapanır.
const PL={liste:[],tumu:false,odak:null};
const plSaat=t=>new Date(t).toLocaleTimeString("tr-TR",{hour:"2-digit",minute:"2-digit"});
function plGun(t){ const d=new Date(t), b=new Date(); b.setHours(0,0,0,0); const g=new Date(d); g.setHours(0,0,0,0); const f=Math.round((g-b)/864e5);
  return f===0?"Bugün":f===1?"Yarın":f===-1?"Dün":d.toLocaleDateString("tr-TR",{weekday:"short",day:"numeric",month:"short"}); }
const plYerel=d=>{ const p=n=>String(n).padStart(2,"0"); return d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate())+"T"+p(d.getHours())+":"+p(d.getMinutes()); };
const plTur=id=>{ try{ const t=(typeof TURLER!=="undefined"?TURLER:[]).find(x=>x.id===id); return t?t.ad:id; }catch(e){ return id; } };
async function planlarGetir(){
  const {data,error}=await sb.from("av_planlari").select("*,sahip:profiller(kullanici_adi,avatar_yol),katilim:av_plan_katilim(kullanici_id,kisi:profiller(kullanici_adi,avatar_yol))")
    .gte("tarih",new Date(Date.now()-3*36e5).toISOString()).order("tarih").limit(40);
  if(error) throw error; return data||[];
}
function planHtml(p){
  const benim=ben&&p.olusturan===ben.id, katildim=ben&&(p.katilim||[]).some(k=>k.kullanici_id===ben.id);
  const kisi=1+(p.katilim||[]).length, dolu=p.kontenjan&&kisi>=p.kontenjan, gecti=new Date(p.tarih)<new Date();
  const s=p.sahip||{};
  const kisiler=[{kullanici_id:p.olusturan,kisi:s,sahip:true}].concat(p.katilim||[]);
  return '<div class="pl-oge'+(PL.odak===p.id?' odak':'')+'" data-pl="'+p.id+'">'
    +'<div class="pl-tarih"><b>'+esc(plGun(p.tarih))+'</b><span>'+esc(plSaat(p.tarih))+'</span></div>'
    +'<div class="pl-govde"><b class="pl-baslik">'+esc(p.baslik)+'</b>'
    +'<small>📍 '+esc(p.yer_adi)+(p.tur?' · 🐟 '+esc(plTur(p.tur)):'')+'</small>'
    +'<small>'+(p.gorunurluk==="herkes"?"🌐 Herkese açık":"👥 Takipçilere")+' · '+kisi+(p.kontenjan?'/'+p.kontenjan:'')+' kişi'+(gecti?' · <b>başladı</b>':'')+'</small>'
    +(p.not_metin?'<p class="pl-not">'+esc(p.not_metin)+'</p>':'')
    +'<div class="pl-kisiler">'+kisiler.map(k=>{ const ad=(k.kisi||{}).kullanici_adi||"?";
        return '<span class="pl-kisi"><button type="button" data-pl-kisi="'+esc(k.kullanici_id)+'" title="@'+esc(ad)+'">'+avatarHtml(ad,(k.kisi||{}).avatar_yol)+'<span>@'+esc(ad)+(k.sahip?' <i>düzenleyen</i>':'')+'</span></button>'
          +(benim&&!k.sahip?'<button type="button" class="pl-cikar" data-pl-cikar="'+esc(k.kullanici_id)+'" aria-label="@'+esc(ad)+' plandan çıkar">✕</button>':'')+'</span>'; }).join("")+'</div>'
    +'<div class="pl-eylem">'
      +(benim?'<button type="button" data-pl-duzen>Düzenle</button><button type="button" class="pl-sil" data-pl-sil>Planı iptal et</button>'
        :(katildim?'<button type="button" data-pl-ayril>Ayrıl</button>'
          :'<button type="button" class="ana" data-pl-katil'+((dolu||gecti)?' disabled':'')+'>'+(dolu?'Dolu':gecti?'Başladı':'Katıl')+'</button>')
         +'<button type="button" data-pl-mesaj>Mesaj at</button>')
      +(p.enlem!=null?'<button type="button" data-pl-harita="'+p.enlem+','+p.boylam+'">Haritada</button>':'')
    +'</div></div></div>';
}
async function planCiz(){
  const kok=$("#plan-alan"); if(!kok) return;
  if(!CANLI){ kok.innerHTML=""; return; }
  const bas='<div class="pl-bas"><h3>📅 Av planları</h3><button type="button" class="ana" data-pl-yeni>+ Plan aç</button></div>';
  if(!sb) return; // sunucu bağlantısı kurulunca baslaDevam yeniden çizer
  if(!(ben&&benProfil)){ kok.innerHTML='<div class="kart plan-kart">'+bas+'<p class="soluk kucuk" style="margin:0">Birlikte ava çıkmak için plan aç ya da arkadaşlarının planlarına katıl. Bunun için giriş yapman gerekiyor.</p></div>'; return; }
  try{ PL.liste=await planlarGetir(); }catch(e){ kok.innerHTML='<div class="kart plan-kart">'+bas+'<p class="soluk kucuk" style="margin:0">Planlar yüklenemedi. İnternet bağlantını kontrol et.</p></div>'; return; }
  const l=PL.liste, goster=PL.tumu?l:l.slice(0,3);
  kok.innerHTML='<div class="kart plan-kart">'+bas
    +(l.length?'<div class="pl-liste">'+goster.map(planHtml).join("")+'</div>'
      +(l.length>3?'<button type="button" class="pl-tumu" data-pl-tumu>'+(PL.tumu?'Daha az göster':'Tüm planlar ('+l.length+')')+'</button>':'')
      :'<p class="soluk kucuk" style="margin:0">Yaklaşan plan yok. “+ Plan aç” ile bir av planı aç; takipçilerin ya da herkes görüp katılabilir.</p>')
    +'</div>';
  if(PL.odak){ const o=kok.querySelector('[data-pl="'+PL.odak+'"]'); if(o) o.scrollIntoView({block:"center",behavior:"smooth"});
    const id=PL.odak; clearTimeout(PL.odakZ); PL.odakZ=setTimeout(()=>{ if(PL.odak===id){ PL.odak=null; kok.querySelectorAll(".pl-oge.odak").forEach(x=>x.classList.remove("odak")); } },5000); }
}
window.planCiz=planCiz;
function planModal(p){
  if(!ben) return girisIste();
  const d=document.createElement("div"); d.className="ny-modal";
  const simdi=new Date(), yarin=new Date(); yarin.setDate(yarin.getDate()+1); yarin.setHours(6,0,0,0);
  const enAz=plYerel(new Date(simdi.getTime()+5*6e4)), enCok=plYerel(new Date(simdi.getTime()+60*864e5));
  const turler=(typeof TURLER!=="undefined"?TURLER:[]);
  let gor=p?p.gorunurluk:"takipci", konum=p&&p.enlem!=null?[p.enlem,p.boylam]:null;
  d.innerHTML='<div class="ny-kutu pl-form" role="dialog" aria-modal="true" aria-label="Av planı"><div class="ny-mbas"><b>'+(p?'Planı düzenle':'📅 Yeni av planı')+'</b><button class="ny-kapat" aria-label="Kapat">✕</button></div>'
    +'<label>Başlık<input id="pl-baslik" maxlength="60" placeholder="Ör. Sabah lüfer avı" value="'+esc(p?p.baslik:"")+'"></label>'
    +'<label>Tarih ve saat<input id="pl-tarih" type="datetime-local" min="'+enAz+'" max="'+enCok+'" value="'+(p?plYerel(new Date(p.tarih)):plYerel(yarin))+'"></label>'
    +'<label>Buluşma yeri<input id="pl-yer" maxlength="80" placeholder="Ör. Kurupelit mendireği" value="'+esc(p?p.yer_adi:"")+'"></label>'
    +'<div class="pl-konum"><button type="button" id="pl-konum-btn"></button></div>'
    +'<div class="pl-iki"><label>Hedef balık<select id="pl-tur"><option value="">Fark etmez</option>'+turler.map(t=>'<option value="'+esc(t.id)+'"'+(p&&p.tur===t.id?' selected':'')+'>'+esc(t.ad)+'</option>').join("")+'</select></label>'
    +'<label>Kişi sınırı<select id="pl-kont"><option value="">Sınırsız</option>'+[2,3,4,5,6,8,10,15,20,30].map(n=>'<option'+(p&&p.kontenjan===n?' selected':'')+'>'+n+'</option>').join("")+'</select></label></div>'
    +'<div class="pl-etiket">Kimler görsün?</div><div class="segment pl-gor" style="grid-template-columns:1fr 1fr"><button type="button" data-g="takipci">👥 Takipçilerim</button><button type="button" data-g="herkes">🌐 Herkes</button></div>'
    +'<label>Not <span class="soluk">(isteğe bağlı)</span><textarea id="pl-not" maxlength="300" rows="3" placeholder="Ör. Takımını getir, araçla gideceğiz, 2 kişilik yer var.">'+esc(p&&p.not_metin||"")+'</textarea></label>'
    +'<p class="soluk kucuk" style="margin:0 0 10px">Planı görenler katılabilir. Plan saatinden 6 saat sonra kendiliğinden kaldırılır. Seni engelleyenler ve engellediklerin planı görmez.</p>'
    +'<button class="ana pl-kaydet" style="width:100%;justify-content:center">'+(p?'Kaydet':'Planı aç')+'</button></div>';
  document.body.appendChild(d);
  const kapat=()=>d.remove(); d.querySelector(".ny-kapat").onclick=kapat; d.onclick=e=>{ if(e.target===d) kapat(); };
  const gorBoya=()=>d.querySelectorAll(".pl-gor button").forEach(b=>b.classList.toggle("secili",b.dataset.g===gor));
  gorBoya(); d.querySelector(".pl-gor").onclick=e=>{ const b=e.target.closest("[data-g]"); if(b){ gor=b.dataset.g; gorBoya(); } };
  const kb=d.querySelector("#pl-konum-btn"), kbYaz=()=>{ kb.textContent=konum?"✓ Buluşma konumu eklendi (kaldırmak için dokun)":"📍 Şu anki konumumu buluşma noktası yap"; kb.classList.toggle("var",!!konum); };
  kbYaz(); kb.onclick=()=>{ if(konum){ konum=null; return kbYaz(); }
    if(!navigator.geolocation) return bildir("Bu cihaz konum desteklemiyor.",1);
    kb.textContent="Konum alınıyor…";
    navigator.geolocation.getCurrentPosition(x=>{ const la=+x.coords.latitude.toFixed(4), lo=+x.coords.longitude.toFixed(4);
      if(la<35||la>43||lo<25||lo>45){ konum=null; kbYaz(); return bildir("Konum Türkiye kıyıları dışında görünüyor.",1); }
      konum=[la,lo]; kbYaz(); },er=>{ kbYaz(); bildir(er.code===1?"Konum izni verilmedi.":"Konum alınamadı.",1); },{timeout:15000,maximumAge:60000,enableHighAccuracy:true}); };
  d.querySelector(".pl-kaydet").onclick=async e=>{
    const baslik=d.querySelector("#pl-baslik").value.trim(), yer=d.querySelector("#pl-yer").value.trim(), tv=d.querySelector("#pl-tarih").value;
    if(baslik.length<3) return bildir("Başlık en az 3 harf olmalı.",1);
    if(!tv) return bildir("Tarih ve saat seç.",1);
    const t=new Date(tv); if(isNaN(t)) return bildir("Tarih anlaşılamadı.",1);
    if(t<new Date()) return bildir("Geçmiş bir saate plan açılamaz.",1);
    if(t>new Date(Date.now()+60*864e5)) return bildir("Plan en fazla 60 gün sonrası için açılabilir.",1);
    if(yer.length<2) return bildir("Buluşma yerini yaz.",1);
    const k=d.querySelector("#pl-kont").value, kayit={baslik,tarih:t.toISOString(),yer_adi:yer,enlem:konum?konum[0]:null,boylam:konum?konum[1]:null,
      tur:d.querySelector("#pl-tur").value||null,kontenjan:k?+k:null,gorunurluk:gor,not_metin:d.querySelector("#pl-not").value.trim().slice(0,300)||null};
    if(p&&kayit.kontenjan&&kayit.kontenjan<1+(p.katilim||[]).length) return bildir("Kişi sınırı şu anki katılımcı sayısından az olamaz.",1);
    const btn=e.currentTarget; btn.disabled=true; btn.textContent="Kaydediliyor…";
    const r=p?await sb.from("av_planlari").update(kayit).eq("id",p.id).select("id").single()
             :await sb.from("av_planlari").insert(Object.assign({olusturan:ben.id},kayit)).select("id").single();
    if(r.error){ btn.disabled=false; btn.textContent=p?"Kaydet":"Planı aç"; return bildir("Kaydedilemedi: "+r.error.message,1); }
    kapat(); bildir(p?"Plan güncellendi.":"Plan açıldı. "+(gor==="herkes"?"Herkes":"Takipçilerin")+" görüp katılabilir."); PL.odak=r.data.id; planCiz();
  };
  setTimeout(()=>d.querySelector(p?"#pl-tarih":"#pl-baslik").focus(),50);
}
document.addEventListener("click",async e=>{
  const kok=e.target.closest("#plan-alan"); if(!kok) return;
  const b=e.target.closest("button"); if(!b) return;
  if(b.hasAttribute("data-pl-yeni")) return planModal(null);
  if(b.hasAttribute("data-pl-tumu")){ PL.tumu=!PL.tumu; return planCiz(); }
  const oge=b.closest("[data-pl]"); if(!oge) return; const p=PL.liste.find(x=>x.id===+oge.dataset.pl); if(!p) return;
  if(b.dataset.plKisi) return profilAc(b.dataset.plKisi);
  if(b.dataset.plHarita){ const [la,lo]=b.dataset.plHarita.split(",").map(Number); location.hash="#harita";
    return setTimeout(()=>{ if(window.payKonumAc) window.payKonumAc(la,lo); else if(typeof harita!=="undefined"&&harita) harita.setView([la,lo],14); },150); }
  if(!ben) return girisIste();
  if(b.hasAttribute("data-pl-mesaj")) return window.paylasimSohbetAc(p.olusturan);
  if(b.hasAttribute("data-pl-duzen")) return planModal(p);
  b.disabled=true; let r=null, m="";
  if(b.hasAttribute("data-pl-katil")){ r=await sb.from("av_plan_katilim").insert({plan_id:p.id,kullanici_id:ben.id}); m="Plana katıldın. @"+((p.sahip||{}).kullanici_adi||"")+" haberdar edildi."; }
  else if(b.hasAttribute("data-pl-ayril")){ if(!confirm("Bu plandan ayrılmak istiyor musun?")){ b.disabled=false; return; } r=await sb.from("av_plan_katilim").delete().eq("plan_id",p.id).eq("kullanici_id",ben.id); m="Plandan ayrıldın."; }
  else if(b.dataset.plCikar){ if(!confirm("Bu kişi plandan çıkarılsın mı?")){ b.disabled=false; return; } r=await sb.from("av_plan_katilim").delete().eq("plan_id",p.id).eq("kullanici_id",b.dataset.plCikar); m="Plandan çıkarıldı."; }
  else if(b.hasAttribute("data-pl-sil")){ if(!confirm("Plan iptal edilsin mi? Katılanların listesinden de kalkar.")){ b.disabled=false; return; } r=await sb.from("av_planlari").delete().eq("id",p.id); m="Plan iptal edildi."; }
  else { b.disabled=false; return; }
  if(r&&r.error){ b.disabled=false; const x=r.error.message||""; return bildir(/dolu/i.test(x)?"Plan dolu.":/geçti/.test(x)?"Bu planın saati geçti.":"Yapılamadı: "+x,1); }
  bildir(m); planCiz();
});
window.addEventListener("hashchange",()=>{ if(location.hash==="#ne-tutulur") planCiz(); }); // Av planları Bugün sayfasında

/* =================== GÜNLÜK TUTUŞLARI: haritada herkese açık noktalar =================== */
window.kiyiOturum=()=>!!(ben&&benProfil);
window.kiyiGirisAc=()=>{ baslat().then(()=>girisIste()); };
window.tutusGonderiOlustur=async o=>{ await baslat(); if(!CANLI||!sb) return {hata:"Çevrim içi paylaşım kapalı."};
  if(!(ben&&benProfil)) return {giris:true};
  let yol=null;
  if(o.blob){ yol=ben.id+"/"+Date.now()+".jpg"; const y=await sb.storage.from("fotograflar").upload(yol,o.blob,{contentType:o.blob.type||"image/jpeg",cacheControl:"31536000"}); if(y.error) return {hata:y.error.message}; }
  const r=await sb.from("gonderiler").insert({kullanici_id:ben.id,metin:o.metin,tur:o.tur||null,foto_yol:yol,medya_tur:yol?"foto":null,enlem:o.enlem,boylam:o.boylam,gunluk:o.gunluk}).select("id").single();
  if(r.error){ if(yol) sb.storage.from("fotograflar").remove([yol]); return {hata:r.error.message}; }
  return {id:r.data.id,uid:ben.id}; };
window.tutusGonderiSil=async id=>{ await baslat(); if(!CANLI||!sb||!ben) return false;
  const r=await sb.from("gonderiler").delete().eq("id",id).eq("kullanici_id",ben.id).select("foto_yol"); if(r.error) return false;
  const f=(r.data||[]).map(x=>x.foto_yol).filter(Boolean); if(f.length) await sb.storage.from("fotograflar").remove(f); return true; };
window.tutusHaritaVeri=async()=>{ await baslat(); if(!CANLI||!sb) return [];
  const {data,error}=await sb.from("akis").select("id,kullanici_id,kullanici_adi,avatar_yol,metin,tur,foto_yol,medya_tur,enlem,boylam,olusturma,gunluk,begeni_sayisi,yorum_sayisi")
    .not("gunluk","is",null).not("enlem","is",null).order("olusturma",{ascending:false}).limit(500);
  if(error) throw error; return data.map(g=>Object.assign(canli.bicim(g),{avatarUrl:avatarUrl(g.avatar_yol)})); };
window.paylasimGonderiAc=(uid,gid)=>{ location.hash="#paylasim"; setTimeout(()=>{ baslat().then(()=>profilAc(uid,gid)); },150); };

})();
