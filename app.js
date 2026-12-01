const $=id=>document.getElementById(id);
const STORE="pokebinder-v1";
let db=JSON.parse(localStorage.getItem(STORE)||'{"owned":{},"slots":{}}');
let species=[], pageCandidates=[];
const save=()=>{localStorage.setItem(STORE,JSON.stringify(db));render()};
const norm=s=>String(s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]/g,"");
const pretty=s=>s.replace(/-/g," ").replace(/\b\w/g,c=>c.toUpperCase());
async function loadSpecies(){
  $("cardStatus").textContent="Loading Pokémon index…";
  try{
    const cached=localStorage.getItem("pokebinder-species");
    if(cached) species=JSON.parse(cached);
    else{
      const r=await fetch("https://pokeapi.co/api/v2/pokemon-species?limit=2000");
      if(!r.ok)throw Error("PokéAPI unavailable");
      const j=await r.json();
      species=j.results.map(x=>({name:x.name,url:x.url,id:+x.url.match(/\/(\d+)\/?$/)[1]})).sort((a,b)=>a.id-b.id);
      localStorage.setItem("pokebinder-species",JSON.stringify(species));
    }
    $("cardStatus").textContent="Pokémon index ready. Scan a card or binder page.";
  }catch(e){$("cardStatus").textContent="Couldn't load the Pokémon index. Connect to the internet and reload.";console.error(e)}
}
function matchName(raw){
 const n=norm(raw);
 if(!n)return null;
 let hit=species.find(s=>norm(s.name)===n);
 if(hit)return hit;
 // OCR commonly reads spaces or punctuation inconsistently.
 hit=species.find(s=>n.includes(norm(s.name))||norm(s.name).includes(n)&&n.length>4);
 return hit||null;
}
async function ocr(file,progressEl){
 if(!window.Tesseract)throw Error("OCR library did not load. Check your internet connection.");
 const worker=await Tesseract.createWorker("eng",1,{logger:m=>{if(m.status==="recognizing text")progressEl.textContent=`Reading image… ${Math.round(m.progress*100)}%`}});
 try{const {data}=await worker.recognize(file);return data.text}finally{await worker.terminate()}
}
function extractSpecies(text){
 const lines=text.split(/\n/).map(x=>x.trim()).filter(Boolean);
 // Placeholder cards print the Pokémon name prominently and its # beneath it.
 const matches=[];
 for(const line of lines){
   const cleaned=line.replace(/[^A-Za-zÀ-ÿ0-9' .-]/g," ").trim();
   const m=matchName(cleaned);
   if(m&&!matches.some(x=>x.id===m.id))matches.push(m);
 }
 return matches;
}
$("cardPhoto").addEventListener("change",async e=>{
 const f=e.target.files[0];if(!f)return;
 $("cardPreview").innerHTML=`<img src="${URL.createObjectURL(f)}">`;
 $("cardStatus").textContent="Preparing scan…";
 try{
  const txt=await ocr(f,$("cardStatus"));
  const found=extractSpecies(txt);
  if(found.length===1){
   const p=found[0],owned=db.owned[p.id];
   $("cardStatus").innerHTML="";
   showCardResult(p,!!owned);
  }else if(found.length>1){
   $("cardStatus").textContent="More than one Pokémon name may have been read. Choose the correct match:";
   showChoices(found);
  }else{
   $("cardStatus").textContent="I couldn't confidently read the Pokémon name. Try a clearer, closer photo, or add it manually.";
   showManual();
  }
 }catch(err){$("cardStatus").textContent=err.message}
 e.target.value="";
});
function showCardResult(p,owned){
 const box=document.createElement("div");box.className="pokemon";
 box.innerHTML=`<div class="dex">#${String(p.id).padStart(3,"0")}</div><div><div class="pname">${pretty(p.name)}</div><div class="pmeta">${owned?"Already represented in your binder":"Not represented yet"}</div></div>`;
 $("cardStatus").replaceChildren(box);
 if(!owned){const b=document.createElement("button");b.className="primary";b.textContent="Mark as represented";b.onclick=()=>{db.owned[p.id]={name:p.name,added:new Date().toISOString()};save();showCardResult(p,true)};$("cardStatus").append(b)}
}
function showChoices(found){const d=document.createElement("div");found.forEach(p=>{const b=document.createElement("button");b.className="smallbtn";b.textContent=`#${p.id} ${pretty(p.name)}`;b.onclick=()=>showCardResult(p,!!db.owned[p.id]);d.append(b)});$("cardStatus").append(d)}
function showManual(){
 const wrap=document.createElement("div");wrap.className="edit";
 const inp=document.createElement("input");inp.placeholder="Enter Pokémon name (e.g. Charizard)";
 const b=document.createElement("button");b.className="primary";b.textContent="Find Pokémon";
 b.onclick=()=>{const p=matchName(inp.value);if(p)showCardResult(p,!!db.owned[p.id]);else $("cardStatus").append(" No match found. Check spelling.")};
 wrap.append(inp,b);$("cardStatus").append(wrap);
}
$("pagePhoto").addEventListener("change",async e=>{
 const f=e.target.files[0];if(!f)return;
 $("pagePreview").innerHTML=`<img src="${URL.createObjectURL(f)}">`;
 $("pageStatus").textContent="Reading page. This may take a minute…";
 // OCR whole page first. Placeholder names and printed dex numbers are used to find candidate species.
 try{
  const txt=await ocr(f,$("pageStatus"));
  const found=extractSpecies(txt);
  pageCandidates=found;
  if(!found.length){$("pageStatus").textContent="No Pokémon names detected. Try a sharper, straight-on photo with less glare.";return}
  $("pageStatus").textContent=`Detected ${found.length} possible Pokémon. Review the list before saving. OCR can miss or misread slots.`;
  renderPageReview();
 }catch(err){$("pageStatus").textContent=err.message}
 e.target.value="";
});
function renderPageReview(){
 const root=$("pageReview");root.innerHTML="";
 pageCandidates.forEach((p,i)=>{
  const row=document.createElement("div");row.className="reviewrow";
  const n=document.createElement("span");n.textContent=`${i+1}.`;
  const name=document.createElement("input");name.value=pretty(p.name);name.dataset.idx=i;
  const dex=document.createElement("input");dex.value=String(p.id);dex.inputMode="numeric";dex.dataset.idx=i;
  row.append(n,name,dex);root.append(row);
 });
 const b=document.createElement("button");b.className="primary";b.textContent="Save detected binder slots";
 b.onclick=()=>{
  root.querySelectorAll(".reviewrow").forEach(row=>{
   const name=row.children[1].value.trim(),id=Number(row.children[2].value);
   if(id>0&&id<=2000)db.slots[id]={name:name||`Pokémon ${id}`,status:db.owned[id]?"owned":"empty"};
  });
  save();$("pageStatus").textContent=`Saved ${pageCandidates.length} detected slots. Check your Missing list.`;
  root.innerHTML="";
 };root.append(b);
}
function render(){
 const owned=Object.entries(db.owned).map(([id,v])=>({id:+id,...v})).sort((a,b)=>a.id-b.id);
 $("ownedCount").textContent=owned.length;
 const known=species.length||1025,missing=Math.max(0,known-owned.length);
 $("missingCount").textContent=species.length?missing:"—";
 const pct=species.length?Math.round(owned.length/known*100):0;
 $("progress").textContent=species.length?pct+"%":"—";$("progressBar").style.width=pct+"%";
 drawList("ownedList",owned,$("searchOwned").value);
 const missingRows=species.filter(p=>!db.owned[p.id]).map(p=>({id:p.id,name:p.name}));
 drawList("missingList",missingRows,$("searchMissing").value);
}
function drawList(target,rows,q){
 const root=$(target),needle=norm(q);
 const list=rows.filter(p=>!needle||norm(p.name).includes(needle)||String(p.id).includes(needle));
 root.innerHTML="";
 if(!list.length){root.innerHTML='<div class="empty">Nothing to show.</div>';return}
 list.slice(0,400).forEach(p=>{
  const el=document.createElement("div");el.className="pokemon";
  const dex=document.createElement("div");dex.className="dex";dex.textContent="#"+String(p.id).padStart(3,"0");
  const info=document.createElement("div");info.innerHTML=`<div class="pname"></div><div class="pmeta">${target==="ownedList"?"Represented":"Not yet represented"}</div>`;info.querySelector(".pname").textContent=pretty(p.name);
  el.append(dex,info);
  if(target==="ownedList"){const b=document.createElement("button");b.className="smallbtn";b.textContent="Remove";b.onclick=()=>{if(confirm(`Remove ${pretty(p.name)} from represented collection?`)){delete db.owned[p.id];save()}};el.append(b)}
  root.append(el);
 });
 if(list.length>400){const more=document.createElement("div");more.className="empty";more.textContent=`Showing first 400 of ${list.length}. Search to narrow the list.`;root.append(more)}
}
document.querySelectorAll(".tab").forEach(b=>b.onclick=()=>{
 document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x===b));
 ["scan","collection","missing"].forEach(id=>$(id).classList.toggle("hidden",id!==b.dataset.tab));
});
$("searchOwned").oninput=render;$("searchMissing").oninput=render;
$("exportBtn").onclick=()=>{const blob=new Blob([JSON.stringify(db,null,2)],{type:"application/json"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="pokebinder-backup.json";a.click();URL.revokeObjectURL(a.href)};
loadSpecies().then(render);
if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));