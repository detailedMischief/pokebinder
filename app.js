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
 // OCR often adds card suffixes (ex, V, VMAX) or HP text after the Pokémon name.
 // Prefer longer species names to avoid short-name false positives.
 const ordered=[...species].filter(s=>norm(s.name).length>=4).sort((a,b)=>norm(b.name).length-norm(a.name).length);
 hit=ordered.find(s=>n.includes(norm(s.name)));
 return hit||null;
}
function makeCrop(source, sx, sy, sw, sh, enhance=true){
 const w=source.naturalWidth||source.width, h=source.naturalHeight||source.height;
 const canvas=document.createElement('canvas');
 const scale=2.5;
 canvas.width=Math.max(1,Math.round(w*sw*scale));
 canvas.height=Math.max(1,Math.round(h*sh*scale));
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 if(enhance)ctx.filter='grayscale(1) contrast(1.65) brightness(1.12)';
 ctx.drawImage(source,Math.round(w*sx),Math.round(h*sy),Math.round(w*sw),Math.round(h*sh),0,0,canvas.width,canvas.height);
 ctx.filter='none';
 return canvas;
}
async function readCardName(file,progressEl){
 if(!window.Tesseract)throw Error('The text-recognition library did not load. Check your internet connection and reload.');
 const img=new Image();
 const objectUrl=URL.createObjectURL(file);
 try{
  await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('Could not open that photo. Please try another picture.'));img.src=objectUrl});
  const w=img.naturalWidth,h=img.naturalHeight;
  // Do not assume the card fills the photo. Scan overlapping horizontal bands
  // down the full image because phone photos often include hands/table around it.
  const crops=[];
  // Live-camera green guide geometry: x=11%, y=7%, width=78%, card AR≈0.714.
  // OCR bands are mapped into the guide, then overlap downward to handle a low card.
  const guide={x:0.11,y:0.07,w:0.78,h:0.78/0.714};
  const nameBands=[
   [0.105,0.105],[0.145,0.115],[0.185,0.12],
   [0.225,0.12],[0.265,0.12],[0.31,0.13],
   [0.36,0.14],[0.41,0.14]
  ];
  for(const [relY,relH] of nameBands){
   const y=guide.y+guide.h*relY;
   const h=guide.h*relH;
   if(y+h<0.96)crops.push(makeCrop(img,guide.x+guide.w*0.035,y,guide.w*0.93,h,true));
  }
  // Wider checkpoints cover title bars with different card templates.
  for(const [relY,relH] of [[0.07,0.20],[0.16,0.22],[0.25,0.22],[0.34,0.22]]){
   const y=guide.y+guide.h*relY,h=guide.h*relH;
   if(y+h<0.97)crops.push(makeCrop(img,guide.x,y,guide.w,h,true));
  }
  // Fall back to upper image and full frame for unusual framing/layouts.
  crops.push(makeCrop(img,0.02,0.02,0.96,0.48,false));
  crops.push(makeCrop(img,0,0,1,1,false));
  const worker=await Tesseract.createWorker('eng',1,{logger:m=>{
   if(m.status==='recognizing text')progressEl.textContent=`Reading card (${Math.round(m.progress*100)}%)…`;
  }});
  let combined='';
  try{
   if(worker.setParameters && Tesseract.PSM) await worker.setParameters({
    tessedit_pageseg_mode:Tesseract.PSM.SPARSE_TEXT,
    preserve_interword_spaces:'1'
   });
   for(let i=0;i<crops.length;i++){
    progressEl.textContent=`Searching for the Pokémon name (${i+1}/${crops.length})…`;
    const result=await worker.recognize(crops[i]);
    const line=(result.data.text||'').trim();
    if(line)combined+='\n'+line;
   }
  }finally{await worker.terminate()}
  return combined.trim();
 }finally{URL.revokeObjectURL(objectUrl)}
}
async function ocr(file,progressEl){
 if(!window.Tesseract)throw Error('The text-recognition library did not load. Check your internet connection.');
 const worker=await Tesseract.createWorker('eng',1,{logger:m=>{
  if(m.status==='recognizing text')progressEl.textContent=`Reading binder page (${Math.round(m.progress*100)}%)…`;
 }});
 try{const {data}=await worker.recognize(file);return data.text||''}
 finally{await worker.terminate()}
}
function extractSpecies(text){
 const n=norm(text);
 if(!n)return [];
 // Match longer names first. This handles "Arboliva ex", "Pikachu V" and
 // other card suffixes without treating the suffix as part of the species.
 const matches=species.filter(s=>{
  const name=norm(s.name);
  return name.length>=4 && n.includes(name);
 }).sort((a,b)=>norm(b.name).length-norm(a.name).length);
 return matches.slice(0,8).sort((a,b)=>a.id-b.id);
}
async function processCardFile(f){
 if(!f)return;
 const previewUrl=URL.createObjectURL(f);
 $('cardPreview').innerHTML='';
 const preview=document.createElement('img');preview.src=previewUrl;preview.alt='Card selected for scanning';
 $('cardPreview').append(preview);
 $('cardStatus').textContent='Preparing card-title scan…';
 try{
  if(!species.length)throw Error('The Pokémon index is not ready yet. Wait for it to finish loading, then try again.');
  const txt=await readCardName(f,$('cardStatus'));
  const found=extractSpecies(txt);
  if(found.length===1){
   const p=found[0];showCardResult(p,!!db.owned[p.id]);
  }else if(found.length>1){
   $('cardStatus').textContent='I found several possible names. Choose the Pokémon printed at the top of the card:';
   showChoices(found);
  }else{
   $('cardStatus').textContent='I still could not read the name confidently. You can search manually below. OCR text: '+(txt.replace(/\s+/g,' ').slice(0,420)||'(no text detected)');
   showManual();
  }
 }catch(err){$('cardStatus').textContent=err.message;showManual()}
}
$('cardPhoto').addEventListener('change',async e=>{
 const f=e.target.files[0];
 await processCardFile(f);
 e.target.value='';
});

// Guided live camera. The visual frame is a placement guide; the full frame is
// captured so the overlapping OCR checkpoints have room to compensate.
let cameraStream=null;
const video=$('cameraVideo'), stage=$('cameraStage');
$('startCamera').addEventListener('click',async()=>{
 try{
  if(!navigator.mediaDevices?.getUserMedia)throw Error('Live camera access is not available here. Use Choose existing card photo instead.');
  cameraStream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1080},height:{ideal:1920}}});
  video.srcObject=cameraStream;await video.play();
  stage.classList.remove('hidden');
  $('captureCard').disabled=false;$('stopCamera').disabled=false;
  $('startCamera').disabled=true;
  $('cardStatus').textContent='Fit the card inside the green border. Align its top edge and name with the yellow NAME CHECK guide. Keep all four edges visible.';
 }catch(err){$('cardStatus').textContent=err.message||'Could not open the camera. Check Chrome camera permission.'}
});
function stopCamera(){
 if(cameraStream){cameraStream.getTracks().forEach(t=>t.stop());cameraStream=null}
 video.srcObject=null;stage.classList.add('hidden');
 $('captureCard').disabled=true;$('stopCamera').disabled=true;$('startCamera').disabled=false;
}
$('stopCamera').addEventListener('click',stopCamera);
$('captureCard').addEventListener('click',async()=>{
 if(!cameraStream||!video.videoWidth)return;
 const canvas=document.createElement('canvas');
 canvas.width=video.videoWidth;canvas.height=video.videoHeight;
 canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.94));
 if(!blob){$('cardStatus').textContent='Could not capture the photo. Try again.';return}
 stopCamera();
 const f=new File([blob],'pokebinder-card.jpg',{type:'image/jpeg'});
 await processCardFile(f);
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