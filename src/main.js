const STORAGE_KEY = 'gastromapa-restaurants-v1';
const BACKUP_VERSION = 1;
const map = L.map('map', { scrollWheelZoom: true }).setView([41.75, 1.55], 7);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  maxZoom: 19
}).addTo(map);
map.setMaxBounds([[39.8,-0.5],[43.5,4.2]]);
// Es conserva la clau original per mantenir les dades ja desades en versions anteriors.
let restaurants = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]').map(r => ({
  ...r, favorite: Boolean(r.favorite), householdId: null,
  createdBy: null, updatedAt: r.updatedAt ?? r.createdAt ?? new Date().toISOString()
}));
let activeFilter = 'all';
let selectedId = null;
const markers = new Map();
const $ = id => document.getElementById(id);
const colors = { pending:'#d97859', visited:'#46936d', favorite:'#d2a443' };
const statusText = { pending:'Pendent de visitar', visited:'Ja visitat' };

function save(){
  const now = new Date().toISOString();
  restaurants = restaurants.map(r => ({ ...r, updatedAt: now, householdId: null, createdBy: null }));
  localStorage.setItem(STORAGE_KEY, JSON.stringify(restaurants));
  render();
}
function visibleItems(){
  const q = $('filterText').value.trim().toLocaleLowerCase('ca');
  return restaurants.filter(r => {
    const matches = activeFilter === 'all' || (activeFilter === 'favorite' ? r.favorite : r.status === activeFilter);
    const text = `${r.name} ${r.town||''} ${r.cuisine||''}`.toLocaleLowerCase('ca');
    return matches && text.includes(q);
  });
}
function markerColor(r){ return r.favorite ? colors.favorite : colors[r.status] || colors.pending; }
function makeIcon(r){ return L.divIcon({className:'',html:`<div class="custom-marker" style="background:${markerColor(r)}"></div>`,iconSize:[17,17],iconAnchor:[8,8]}); }
function popupContent(r){ return `<div class="popup-title">${escapeHtml(r.name)}</div><div class="popup-meta">${escapeHtml([r.town,r.cuisine].filter(Boolean).join(' · '))}</div><button class="popup-button" onclick="window.editRestaurant('${r.id}')">Obrir fitxa</button>`; }
function escapeHtml(s=''){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function render(){
  $('countPending').textContent=restaurants.filter(r=>r.status==='pending').length;
  $('countVisited').textContent=restaurants.filter(r=>r.status==='visited').length;
  $('countFav').textContent=restaurants.filter(r=>r.favorite).length;
  const items=visibleItems(); $('listCount').textContent=items.length;
  $('restaurantList').innerHTML=items.map(r=>`<article class="restaurant-card ${selectedId===r.id?'selected':''}" data-id="${escapeHtml(r.id)}"><i class="card-pin" style="background:${markerColor(r)}"></i><div class="card-copy"><strong>${escapeHtml(r.name)}</strong><small>${escapeHtml([r.town,r.cuisine].filter(Boolean).join(' · ')||'Ubicació pendent')}</small><span class="status-label" style="color:${markerColor(r)}">${r.favorite?'★ Favorit':statusText[r.status]||statusText.pending}</span></div></article>`).join('') || '<p class="muted" style="padding:15px">Encara no hi ha restaurants. Afegeix el primer!</p>';
  document.querySelectorAll('.restaurant-card').forEach(el=>el.addEventListener('click',()=>selectRestaurant(el.dataset.id,true)));
  markers.forEach(m=>map.removeLayer(m)); markers.clear();
  restaurants.forEach(r=>{
    if(typeof r.lat!=='number'||typeof r.lng!=='number') return;
    const marker=L.marker([r.lat,r.lng],{icon:makeIcon(r)}).bindPopup(popupContent(r));
    if(activeFilter==='all'||(activeFilter==='favorite'?r.favorite:r.status===activeFilter)) marker.addTo(map);
    marker.on('click',()=>{selectedId=r.id;renderListOnly();});
    markers.set(r.id,marker);
  });
}
function renderListOnly(){document.querySelectorAll('.restaurant-card').forEach(el=>el.classList.toggle('selected',el.dataset.id===selectedId));}
function selectRestaurant(id,zoom=false){selectedId=id;const r=restaurants.find(x=>x.id===id);if(!r)return;renderListOnly();const m=markers.get(id);if(m){if(zoom)map.setView(m.getLatLng(),Math.max(map.getZoom(),13));m.openPopup();}else openForm(r);}
function openForm(r=null){
  $('restaurantForm').reset();$('restaurantId').value=r?.id||'';
  $('dialogTitle').textContent=r?'Editar restaurant':'Afegir restaurant';
  $('name').value=r?.name||'';$('town').value=r?.town||'';$('address').value=r?.address||'';
  $('status').value=r?.status||'pending';$('price').value=r?.price||'';$('cuisine').value=r?.cuisine||'';$('notes').value=r?.notes||'';$('favorite').checked=Boolean(r?.favorite);
  $('deleteRestaurant').classList.toggle('hidden',!r);
  $('restaurantDialog').showModal();
}
window.editRestaurant=id=>openForm(restaurants.find(r=>r.id===id));
async function geocode(query){
  if(!query.trim())return null;
  try{
    const url=`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=es&q=${encodeURIComponent(query+', Catalunya')}`;
    const res=await fetch(url,{headers:{'Accept-Language':'ca'}});
    if(!res.ok)return null;const data=await res.json();
    return data[0]?{lat:Number(data[0].lat),lng:Number(data[0].lon)}:null;
  }catch{return null;}
}
$('restaurantForm').addEventListener('submit',async e=>{
  e.preventDefault();const id=$('restaurantId').value;const old=restaurants.find(r=>r.id===id);
  const name=$('name').value.trim();const town=$('town').value.trim();const address=$('address').value.trim();
  let coords=old&&typeof old.lat==='number'?{lat:old.lat,lng:old.lng}:null;
  if(!coords){$('mapHint').textContent='Buscant la ubicació...';coords=await geocode([name,address,town].filter(Boolean).join(', '));}
  const now=new Date().toISOString();
  const item={id:id||crypto.randomUUID(),name,town,address,status:$('status').value,price:$('price').value,cuisine:$('cuisine').value.trim(),notes:$('notes').value.trim(),favorite:$('favorite').checked,lat:coords?.lat??null,lng:coords?.lng??null,createdAt:old?.createdAt||now,updatedAt:now};
  if(id)restaurants=restaurants.map(r=>r.id===id?item:r);else restaurants.unshift(item);
  $('restaurantDialog').close();$('mapHint').textContent=coords?'Ubicació trobada':'No s’ha pogut trobar l’adreça; pots editar-la més endavant';selectedId=item.id;save();
  if(coords){map.setView([coords.lat,coords.lng],13);markers.get(item.id)?.openPopup();}
});
$('deleteRestaurant').addEventListener('click',()=>{const id=$('restaurantId').value;if(!id)return;if(confirm('Vols eliminar aquest restaurant?')){restaurants=restaurants.filter(r=>r.id!==id);$('restaurantDialog').close();selectedId=null;save();}});
$('addTop').addEventListener('click',()=>openForm());
$('closeDialog').addEventListener('click',()=>$('restaurantDialog').close());
$('cancelDialog').addEventListener('click',()=>$('restaurantDialog').close());
$('filterText').addEventListener('input',render);
document.querySelectorAll('.filter').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('.filter').forEach(x=>x.classList.remove('active'));b.classList.add('active');activeFilter=b.dataset.filter;render();}));

// Còpia de seguretat: exporta tots els restaurants a un fitxer JSON descarregable.
$('exportData').addEventListener('click',()=>{
  const backup={app:'GastroMapa Catalunya',version:BACKUP_VERSION,exportedAt:new Date().toISOString(),restaurants};
  const blob=new Blob([JSON.stringify(backup,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob);const a=document.createElement('a');
  a.href=url;a.download=`gastromapa-copia-${new Date().toISOString().slice(0,10)}.json`;
  document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
  $('mapHint').textContent='Còpia de seguretat descarregada';
});
$('importData').addEventListener('click',()=>$('importFile').click());
$('importFile').addEventListener('change',async e=>{
  const file=e.target.files?.[0];if(!file)return;
  try{
    const parsed=JSON.parse(await file.text());
    const incoming=Array.isArray(parsed)?parsed:parsed.restaurants;
    if(!Array.isArray(incoming)||incoming.some(r=>!r||typeof r.name!=='string'||!r.name.trim())){
      throw new Error('El fitxer no conté una llista de restaurants vàlida.');
    }
    if(!confirm(`El fitxer conté ${incoming.length} restaurants. Vols substituir la llista actual? Abans, fes-ne una còpia de seguretat si vols conservar-la.`))return;
    restaurants=incoming.map(r=>({
      ...r,id:typeof r.id==='string'&&r.id?r.id:crypto.randomUUID(),
      status:r.status==='visited'?'visited':'pending',favorite:Boolean(r.favorite),
      lat:Number.isFinite(Number(r.lat))&&r.lat!==null?Number(r.lat):null,
      lng:Number.isFinite(Number(r.lng))&&r.lng!==null?Number(r.lng):null,
      householdId:null,createdBy:null,updatedAt:r.updatedAt||new Date().toISOString()
    }));
    selectedId=null;save();$('mapHint').textContent='Còpia de seguretat importada correctament';
  }catch(err){alert('No s’han pogut importar les dades: '+err.message);}
  finally{e.target.value='';}
});
render();
if('serviceWorker' in navigator) window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
