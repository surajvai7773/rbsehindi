let allNotes=[], selectedClass="all", selectedIds=[];
const $=id=>document.getElementById(id);
const money=n=>"₹"+Number(n||0).toLocaleString("en-IN");
function show(id){$(id).classList.add("show")}function hide(id){$(id).classList.remove("show")}
document.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>hide(b.dataset.close));
document.getElementById("year").textContent=new Date().getFullYear();
async function api(url,opts={}){const r=await fetch(url,opts);let d={};try{d=await r.json()}catch{}if(!r.ok)throw Error(d.error||"कुछ गड़बड़ हुई");return d}
async function load(){
 allNotes=await api("/api/notes");render();
 const cfg=await api("/api/config");$("upiId").textContent=cfg.upiConfigured?cfg.upiId:"Admin ने अभी UPI ID सेट नहीं की है";
}
function render(){
 const q=$("search").value.toLowerCase();
 const notes=allNotes.filter(n=>(selectedClass==="all"||n.className===selectedClass)&&`${n.title} ${n.subject} ${n.description}`.toLowerCase().includes(q));
 $("notes").innerHTML=notes.length?notes.map(n=>`<article class="note"><span class="pill">कक्षा ${n.className} • ${esc(n.subject)}</span><h3>${esc(n.title)}</h3><p>${esc(n.description||"RBSE हिंदी माध्यम अध्ययन सामग्री")}</p><div class="price">${money(n.price)}</div><button class="primary" onclick="buy('${n.id}')">नोट्स खरीदें</button></article>`).join(""):'<p class="muted">अभी नोट्स उपलब्ध नहीं हैं। जल्द ही सामग्री जोड़ी जाएगी।</p>';
 const groups={}; notes.forEach(n=>{const k=n.className+"|"+n.subject;(groups[k]??=[]).push(n)});
 $("packages").innerHTML=Object.values(groups).filter(g=>g.length && Number(g[0].packagePrice)>0).map(g=>`<article class="note"><span class="pill">कक्षा ${g[0].className} • ${esc(g[0].subject)}</span><h3>${esc(g[0].subject)} पूरा पैकेज</h3><p>${g.length} PDF एक साथ</p><div class="price">${money(g[0].packagePrice)}</div><button class="primary" onclick="buyPackage('${g.map(n=>n.id).join(",")}')">पूरा पैकेज खरीदें</button></article>`).join("") || '<p class="muted">अभी पैकेज उपलब्ध नहीं हैं।</p>';
}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
document.querySelectorAll(".class").forEach(b=>b.onclick=()=>{document.querySelectorAll(".class").forEach(x=>x.classList.remove("active"));b.classList.add("active");selectedClass=b.dataset.class;render()});
$("search").oninput=render;
window.buy=async id=>{
 const n=allNotes.find(x=>x.id===id);if(!n)return;
 selectedIds=[id];$("payForm").dataset.package="false";$("payInfo").textContent=`${n.title} • ${money(n.price)}. भुगतान करने के बाद UTR और स्क्रीनशॉट भेजें.`;
 show("payModal");
};
window.buyPackage=ids=>{
 selectedIds=ids.split(",");const first=allNotes.find(x=>x.id===selectedIds[0]);
 $("payForm").dataset.package="true";$("payInfo").textContent=`कक्षा ${first.className} ${first.subject} पूरा पैकेज • ${money(first.packagePrice)}. भुगतान करने के बाद UTR और स्क्रीनशॉट भेजें.`;
 show("payModal");
};
$("copyUpi").onclick=async()=>{try{await navigator.clipboard.writeText($("upiId").textContent);$("copyUpi").textContent="Copied";}catch{}};
$("payForm").onsubmit=async e=>{
 e.preventDefault();const f=new FormData(e.target);f.append("noteIds",selectedIds.join(","));f.append("package",e.target.dataset.package||"false");
 try{const d=await api("/api/purchase",{method:"POST",body:f});$("payMsg").textContent=d.message;e.target.reset();}
 catch(err){$("payMsg").textContent=err.message;}
};
$("adminOpen").onclick=async()=>{show("adminModal");$("adminArea").hidden=true;try{const d=await api("/api/admin/me");if(d.admin)adminReady()}catch{}};
$("loginForm").onsubmit=async e=>{e.preventDefault();try{await api("/api/admin/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password:e.target.password.value})});adminReady();}catch(err){$("loginMsg").textContent=err.message}};
async function adminReady(){$("loginForm").hidden=true;$("adminArea").hidden=false;await adminData();}
$("uploadForm").onsubmit=async e=>{e.preventDefault();try{await api("/api/admin/notes",{method:"POST",body:new FormData(e.target)});$("loginMsg").textContent="PDF सफलतापूर्वक अपलोड हुआ।";e.target.reset();await load();await adminData();}catch(err){$("loginMsg").textContent=err.message}};
async function adminData(){
 const [ps,ns]=await Promise.all([api("/api/admin/payments"),api("/api/notes")]);
 $("payments").innerHTML=ps.length?ps.map(p=>`<div class="request"><b>${esc(p.buyer)}</b> • ${money(p.amount)} • ${esc(p.status)}<br>UTR: ${esc(p.utr)}<br>${p.proofUrl?`<a href="${p.proofUrl}" target="_blank">Screenshot देखें</a><br>`:""}${p.status==="pending"?`<button class="ghost" onclick="approve('${p.id}')">Approve</button><button class="danger" onclick="reject('${p.id}')">Reject</button>`:""}</div>`).join(""):"<p class='muted'>कोई payment request नहीं।</p>";
 $("adminNotes").innerHTML=ns.map(n=>`<div class="request">${esc(n.title)} • कक्षा ${n.className} • ${money(n.price)} <button class="danger" onclick="removeNote('${n.id}')">Delete</button></div>`).join("");
}
window.approve=async id=>{try{const d=await api(`/api/admin/payments/${id}/approve`,{method:"POST"});const links=d.noteIds.map(nid=>location.origin+`/api/access/${nid}?token=${d.accessToken}`+" फिर PDF खोलने के लिए /api/notes/"+nid+"/pdf");alert("Payment approved. नीचे दिए लिंक खरीदार को निजी तौर पर भेजें:\\n"+links.join("\\n"));adminData();}catch(e){alert(e.message)}};
window.reject=async id=>{await api(`/api/admin/payments/${id}/reject`,{method:"POST"});adminData()};
window.removeNote=async id=>{if(confirm("यह PDF हटानी है?")){await api(`/api/admin/notes/${id}`,{method:"DELETE"});await load();adminData()}};
$("logout").onclick=async()=>{await api("/api/admin/logout",{method:"POST"});location.reload()};
load().catch(e=>{$("notes").textContent=e.message});
