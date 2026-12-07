import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
const SUPABASE_URL = 'https://vxwnxqrbvnvsjnvdhogi.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_yJDggNk6P42v2NIbKEWjLA_5FwW24zK';
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
let cloudReady = false;
let cloudChannel = null;
const STORAGE_KEY = 'gastromapa-restaurants-v1';
const map = L.map('map', { scrollWheelZoom: true }).setView([41.75, 1.55], 7);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors', maxZoom: 19 }).addTo(map);
map.setMaxBounds([[39.8,-0.5],[43.5,4.2]]);
let restaurants = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]').map(r => ({ ...r, lat: r.lat !== null && r.lat !== '' && Number.isFinite(Number(r.lat)) ? Number(r.lat) : null, lng: r.lng !== null && r.lng !== '' && Number.isFinite(Number(r.lng)) ? Number(r.lng) : null, favorite: Boolean(r.favorite), householdId: null, createdBy: null, updatedAt: r.updatedAt ?? r.createdAt ?? new Date().toISOString(), visits: Array.isArray(r.visits) ? r.visits : [] }));
let activeFilter = 'all';
let selectedId = null;
let userPosition = null;
let userLocationMarker = null;
let userAccuracyCircle = null;
let sortByDistance = false;
let currentPhotoData = null;
const markers = new Map();
const $ = id => document.getElementById(id);
const colors = { pending:'#d97859', visited:'#46936d', favorite:'#d2a443' };
const statusText = { pending:'Vull anar-hi', visited:'Ja visitat' };

async function save(){
  const now = new Date().toISOString();
  restaurants = restaurants.map(r => ({ ...r, updatedAt: now, householdId: null, createdBy: null }));
  localStorage.setItem(STORAGE_KEY, JSON.stringify(restaurants));
  render();
  if(cloudReady){
    const {error}=await supabase.from('gastromapa_shared').upsert({id:1,restaurants,updated_at:now,updated_by:(await supabase.auth.getUser()).data.user?.id},{onConflict:'id'});
    if(error){$('mapHint').textContent='Canvis desats al dispositiu, però no s’han pogut sincronitzar: '+error.message;}
  }
}
function distanceKm(a,b){
  const rad = n => n * Math.PI / 180;
  const dLat=rad(b.lat-a.lat),dLng=rad(b.lng-a.lng);
  const x=Math.sin(dLat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dLng/2)**2;
  return 6371*2*Math.atan2(Math.sqrt(x),Math.sqrt(1-x));
}
function formatDistance(r){
  if(!userPosition||typeof r.lat!=='number'||typeof r.lng!=='number')return '';
  const d=distanceKm(userPosition,{lat:r.lat,lng:r.lng});
  return d<10?d.toFixed(1).replace('.',',')+' km':Math.round(d)+' km';
}
function updateFilterOptions(){
  const fill=(id,values,placeholder)=>{
    const el=$(id),current=el.value;
    const unique=[...new Set(values.filter(Boolean).map(v=>String(v).trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ca'));
    el.innerHTML='<option value="">'+placeholder+'</option>'+unique.map(v=>'<option value="'+escapeHtml(v)+'">'+escapeHtml(v)+'</option>').join('');
    if(unique.includes(current))el.value=current;
  };
  fill('filterTown',restaurants.map(r=>r.town),'Tots els municipis');
  fill('filterCuisine',restaurants.map(r=>r.cuisine),'Tots els tipus de cuina');
}
function visibleItems(){
  const q=$('filterText').value.trim().toLocaleLowerCase('ca');
  return restaurants.filter(r=>{
    const matches=activeFilter==='all'||(activeFilter==='favorite'?r.favorite:r.status===activeFilter);
    const text=`${r.name} ${r.town||''} ${r.cuisine||''}`.toLocaleLowerCase('ca');
    return matches&&text.includes(q)&&(!$('filterTown').value||r.town===$('filterTown').value)&&(!$('filterCuisine').value||r.cuisine===$('filterCuisine').value)&&(!$('filterPrice').value||r.price===$('filterPrice').value);
  }).sort((a,b)=>{
    if(!sortByDistance||!userPosition)return 0;
    const da=typeof a.lat==='number'?distanceKm(userPosition,{lat:a.lat,lng:a.lng}):Infinity;
    const db=typeof b.lat==='number'?distanceKm(userPosition,{lat:b.lat,lng:b.lng}):Infinity;
    return da-db;
  });
}
function averageRating(r){ const ratings=(r.visits||[]).map(v=>Number(v.rating)).filter(n=>n>=1&&n<=5); return ratings.length?ratings.reduce((a,b)=>a+b,0)/ratings.length:null; }
function renderVisitHistory(r){ const visits=[...(r?.visits||[])].sort((a,b)=>String(b.date).localeCompare(String(a.date))); $('visitHistory').innerHTML=visits.length?visits.map(v=>{ const date=v.date?new Date(v.date+'T12:00:00').toLocaleDateString('ca-ES'):'Data no indicada'; const rating=Number(v.rating); const stars=rating>=1&&rating<=5?'★'.repeat(rating)+'☆'.repeat(5-rating):'Sense valoració'; return '<article class="visit-entry"><div class="visit-entry-head"><span>'+escapeHtml(date)+'</span><span class="visit-entry-rating">'+stars+'</span></div>'+(v.note?'<p>'+escapeHtml(v.note)+'</p>':'')+'</article>'; }).join(''):'<p class="visit-empty">Encara no has registrat cap visita.</p>'; }

function showPhotoPreview(){
  const preview=$('photoPreview'),image=$('photoPreviewImage');
  preview.classList.toggle('hidden',!currentPhotoData);
  if(currentPhotoData)image.src=currentPhotoData;else image.removeAttribute('src');
}
function compressPhoto(file){
  return new Promise((resolve,reject)=>{
    if(!file.type.startsWith('image/')){reject(new Error('El fitxer no és una imatge.'));return;}
    const reader=new FileReader();
    reader.onerror=()=>reject(new Error('No s’ha pogut llegir la fotografia.'));
    reader.onload=()=>{
      const img=new Image();
      img.onerror=()=>reject(new Error('No s’ha pogut obrir la fotografia.'));
      img.onload=()=>{
        const scale=Math.min(1,1200/Math.max(img.width,img.height));
        const canvas=document.createElement('canvas');
        canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);
        canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
        let quality=.78,data=canvas.toDataURL('image/jpeg',quality);
        while(data.length>420000&&quality>.42){quality-=.08;data=canvas.toDataURL('image/jpeg',quality);}
        if(data.length>420000){reject(new Error('La fotografia és massa gran. Tria una imatge més petita.'));return;}
        resolve(data);
      };
      img.src=reader.result;
    };
    reader.readAsDataURL(file);
  });
}
$('restaurantPhoto').addEventListener('change',async()=>{
  const file=$('restaurantPhoto').files[0];if(!file)return;
  try{currentPhotoData=await compressPhoto(file);showPhotoPreview();}
  catch(error){alert(error.message);$('restaurantPhoto').value='';}
});
$('removePhoto').addEventListener('click',()=>{currentPhotoData=null;$('restaurantPhoto').value='';showPhotoPreview();});

function markerColor(r){return r.favorite?colors.favorite:colors[r.status]||colors.pending;}
function makeIcon(r){return L.divIcon({className:'',html:`<div class="custom-marker" style="background:${markerColor(r)}"></div>`,iconSize:[17,17],iconAnchor:[8,8]});}
function escapeHtml(s=''){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function popupContent(r){return `<div class="popup-title">${escapeHtml(r.name)}</div><div class="popup-meta">${escapeHtml([r.town,r.cuisine].filter(Boolean).join(' · '))}</div><button class="popup-button" onclick="window.editRestaurant('${r.id}')">Obrir fitxa</button>`;}
function render(){
  updateFilterOptions();
  $('countPending').textContent=restaurants.filter(r=>r.status==='pending').length;
  $('countVisited').textContent=restaurants.filter(r=>r.status==='visited').length;
  $('countFav').textContent=restaurants.filter(r=>r.favorite).length;
  const items=visibleItems();$('listCount').textContent=items.length;
  $('restaurantList').innerHTML=items.map(r=>{const rating=averageRating(r);const stars=rating?('★'.repeat(Math.round(rating))+'☆'.repeat(5-Math.round(rating))):'';return `<article class="restaurant-card ${selectedId===r.id?'selected':''}" data-id="${escapeHtml(r.id)}">${r.photo?'<img class="card-photo" src="'+r.photo+'" alt="">' : '<i class="card-pin" style="background:'+markerColor(r)+'"></i>'}<div class="card-copy"><strong>${escapeHtml(r.name)}</strong><small>${escapeHtml([r.town,r.cuisine].filter(Boolean).join(' · ')||'Ubicació pendent')}</small><span class="status-label" style="color:${markerColor(r)}">${r.favorite?'★ Favorit':statusText[r.status]||statusText.pending}${formatDistance(r)?' · '+formatDistance(r):''}</span>${rating?'<span class="card-rating" aria-label="Valoració mitjana '+rating.toFixed(1)+' sobre 5">'+stars+' <span class="rating-number">'+rating.toFixed(1).replace('.',',')+'/5</span></span>':''}</div></article>`;}).join('')||'<p class="muted" style="padding:15px">Encara no hi ha restaurants. Afegeix el primer!</p>';
  document.querySelectorAll('.restaurant-card').forEach(el=>el.addEventListener('click',()=>selectRestaurant(el.dataset.id,true)));
  markers.forEach(m=>map.removeLayer(m));markers.clear();
  restaurants.forEach(r=>{
    if(typeof r.lat!=='number'||typeof r.lng!=='number')return;
    const marker=L.marker([r.lat,r.lng],{icon:makeIcon(r)}).bindPopup(popupContent(r));
    // El mapa manté tots els restaurants ubicats, independentment dels filtres de la llista.
    marker.addTo(map);
    marker.on('click',()=>{selectedId=r.id;renderListOnly();});
    markers.set(r.id,marker);
  });
}
function renderListOnly(){document.querySelectorAll('.restaurant-card').forEach(el=>el.classList.toggle('selected',el.dataset.id===selectedId));}
function selectRestaurant(id,zoom=false){selectedId=id;const r=restaurants.find(x=>x.id===id);if(!r)return;renderListOnly();const m=markers.get(id);if(m){if(zoom)map.setView(m.getLatLng(),Math.max(map.getZoom(),13));m.openPopup();}else openForm(r);}
function openForm(r=null){
  $('restaurantForm').reset();currentPhotoData=r?.photo||null;showPhotoPreview();$('restaurantId').value=r?.id||'';
  $('dialogTitle').textContent=r?'Editar restaurant':'Afegir restaurant';
  $('name').value=r?.name||'';$('town').value=r?.town||'';$('address').value=r?.address||'';$('mapLink').value=r?.mapLink||'';$('latitude').value=typeof r?.lat==='number'?r.lat:'';$('longitude').value=typeof r?.lng==='number'?r.lng:'';$('mapLinkStatus').textContent='';
  $('status').value=r?.status||'pending';$('price').value=r?.price||'';$('cuisine').value=r?.cuisine||'';$('notes').value=r?.notes||'';$('favorite').checked=Boolean(r?.favorite);$('visitDate').value=new Date().toISOString().slice(0,10);$('visitRating').value='';updateVisitStars('');$('visitNote').value='';renderVisitHistory(r);$('visitSection').classList.toggle('hidden',!r);
  $('deleteRestaurant').classList.toggle('hidden',!r);
  $('directionsRestaurant').classList.toggle('hidden',!r||typeof r.lat!=='number'||typeof r.lng!=='number');
  $('shareRestaurant').classList.toggle('hidden',!r);
  $('restaurantDialog').showModal();
}
window.editRestaurant=id=>openForm(restaurants.find(r=>r.id===id));
async function resolveMapLink(link){
  if(!link.trim())return null;
  const extract=(value)=>{
    if(!value)return null;
    const patterns=[
      /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/i,
      /@(-?\d+(?:\.\d+)?),\\s*(-?\d+(?:\.\d+)?)/,
      /[?&](?:q|query)=(-?\d+(?:\.\d+)?)[,%2C]+(-?\d+(?:\.\d+)?)/i
    ];
    for(const pattern of patterns){
      const match=value.match(pattern);
      if(match){
        const lat=Number(match[1]),lng=Number(match[2]);
        if(Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180)return {lat,lng};
      }
    }
    return null;
  };
  const direct=extract(link);
  if(direct)return {...direct,fullLink:link};
  try{
    const response=await fetch('https://mapu.retiolus.net/unshortener?link='+encodeURIComponent(link.trim()),{headers:{'Accept':'application/json'}});
    if(!response.ok)return null;
    const data=await response.json();
    const full=data.full_link||link;
    const lat=Number(data.lat),lng=Number(data.long??data.lng);
    if(Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180)return {lat,lng,fullLink:full};
    const parsed=extract(full);
    return parsed?{...parsed,fullLink:full}:null;
  }catch{return null;}
}
async function geocode(query){
  if(!query.trim())return null;
  const searches=[query+', Catalunya, Espanya',query+', Espanya'];
  for(const term of searches){
    try{
      const url=`https://photon.komoot.io/api/?limit=5&lang=ca&q=${encodeURIComponent(term)}`;
      const res=await fetch(url,{headers:{'Accept':'application/json'}});
      if(!res.ok)continue;
      const data=await res.json();
      const feature=data.features?.find(f=>Array.isArray(f.geometry?.coordinates)&&f.geometry.coordinates.length>=2);
      if(feature){
        const [lng,lat]=feature.geometry.coordinates.map(Number);
        if(Number.isFinite(lat)&&Number.isFinite(lng))return {lat,lng};
      }
    }catch{}
  }
  try{
    const url=`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=es&q=${encodeURIComponent(query+', Catalunya')}`;
    const res=await fetch(url,{headers:{'Accept-Language':'ca'}});
    if(res.ok){const data=await res.json();if(data[0])return {lat:Number(data[0].lat),lng:Number(data[0].lon)};}
  }catch{}
  return null;
}
async function locateSavedRestaurants(){
  let changed=false;
  for(const r of restaurants){
    if(typeof r.lat==='number'&&typeof r.lng==='number')continue;
    const query=[r.name,r.address,r.town].filter(Boolean).join(', ');
    if(!query)continue;
    const coords=await geocode(query);
    if(coords){r.lat=coords.lat;r.lng=coords.lng;changed=true;}
    await new Promise(resolve=>setTimeout(resolve,350));
  }
  if(changed){
    localStorage.setItem(STORAGE_KEY,JSON.stringify(restaurants));
    render();
    const located=restaurants.filter(r=>typeof r.lat==='number'&&typeof r.lng==='number');
    if(located.length){
      const bounds=L.latLngBounds(located.map(r=>[r.lat,r.lng]));
      if(located.length===1)map.setView([located[0].lat,located[0].lng],13);
      else map.fitBounds(bounds,{padding:[30,30],maxZoom:12});
    }
    $('mapHint').textContent='Ubicacions dels restaurants actualitzades al mapa.';
  }
}
$('restaurantForm').addEventListener('submit',async e=>{
  e.preventDefault();const id=$('restaurantId').value;const old=restaurants.find(r=>r.id===id);
  const name=$('name').value.trim(),town=$('town').value.trim(),address=$('address').value.trim();
  let coords=null;
  const mapLink=$('mapLink').value.trim();
  const manualLat=$('latitude').value.trim(),manualLng=$('longitude').value.trim();
  if(manualLat!==''&&manualLng!==''&&Number.isFinite(Number(manualLat))&&Number.isFinite(Number(manualLng))&&Math.abs(Number(manualLat))<=90&&Math.abs(Number(manualLng))<=180)coords={lat:Number(manualLat),lng:Number(manualLng)};
  if(!coords&&mapLink){
    $('mapHint').textContent='Llegint l’enllaç de Google Maps...';
    const resolved=await resolveMapLink(mapLink);if(resolved)coords={lat:resolved.lat,lng:resolved.lng};
    if(!coords){$('mapLinkStatus').textContent='No he pogut obtenir les coordenades d’aquest enllaç. Introdueix la latitud i la longitud manualment i torna a desar. L’enllaç es conservarà.';$('latitude').focus();return;}
  }
  if(!coords&&old&&typeof old.lat==='number'&&typeof old.lng==='number')coords={lat:old.lat,lng:old.lng};
  if(!coords){$('mapHint').textContent='Buscant la ubicació...';coords=await geocode([name,address,town].filter(Boolean).join(', '));}
  const now=new Date().toISOString();
  const item={id:id||crypto.randomUUID(),name,town,address,mapLink,status:$('status').value,price:$('price').value,cuisine:$('cuisine').value.trim(),notes:$('notes').value.trim(),favorite:$('favorite').checked,photo:currentPhotoData,visits:old?.visits||[],lat:coords?.lat??null,lng:coords?.lng??null,createdAt:old?.createdAt||now,updatedAt:now};
  if(id)restaurants=restaurants.map(r=>r.id===id?item:r);else restaurants.unshift(item);
  $('restaurantDialog').close();$('mapHint').textContent=coords?'Ubicació trobada':'No s’ha pogut trobar l’adreça; pots editar-la més endavant';selectedId=item.id;save();
  if(coords){map.setView([coords.lat,coords.lng],13);markers.get(item.id)?.openPopup();}
});
function updateVisitStars(value){const rating=Number(value)||0;$('visitStars').querySelectorAll('button').forEach(button=>{const active=Number(button.dataset.rating)<=rating;button.classList.toggle('selected',active);button.setAttribute('aria-pressed',String(Number(button.dataset.rating)===rating));});}
$('visitStars').addEventListener('click',event=>{const button=event.target.closest('button[data-rating]');if(!button)return;$('visitRating').value=button.dataset.rating;updateVisitStars(button.dataset.rating);});
$('visitRating').addEventListener('change',()=>updateVisitStars($('visitRating').value));
$('addVisit').addEventListener('click',()=>{ const id=$('restaurantId').value; const r=restaurants.find(x=>x.id===id); if(!r)return; const date=$('visitDate').value||new Date().toISOString().slice(0,10); const rating=$('visitRating').value?Number($('visitRating').value):null; const note=$('visitNote').value.trim(); if(!rating&&!note&&!$('visitDate').value){$('mapHint').textContent='Indica una data, una valoració o un comentari per registrar la visita.';return;} r.visits=Array.isArray(r.visits)?r.visits:[]; r.visits.push({id:crypto.randomUUID(),date,rating,note,createdAt:new Date().toISOString()}); r.status='visited'; $('status').value='visited'; $('visitDate').value=new Date().toISOString().slice(0,10); $('visitRating').value='';updateVisitStars('');$('visitNote').value='';renderVisitHistory(r);save();$('mapHint').textContent='Visita registrada correctament.'; });
$('deleteRestaurant').addEventListener('click',()=>{const id=$('restaurantId').value;if(!id)return;if(confirm('Vols eliminar aquest restaurant?')){restaurants=restaurants.filter(r=>r.id!==id);$('restaurantDialog').close();selectedId=null;save();}});
$('addTop').addEventListener('click',()=>openForm());
$('closeDialog').addEventListener('click',()=>$('restaurantDialog').close());
$('cancelDialog').addEventListener('click',()=>$('restaurantDialog').close());
$('filterText').addEventListener('input',render);
['filterTown','filterCuisine','filterPrice'].forEach(id=>$(id).addEventListener('change',render));
const filterBar=document.querySelector('.filters');
filterBar.addEventListener('click',event=>{
  const button=event.target.closest('button.filter');
  if(!button||!filterBar.contains(button))return;
  event.preventDefault();
  activeFilter=button.dataset.filter||'all';
  filterBar.querySelectorAll('button.filter').forEach(item=>{
    const active=item===button;
    item.classList.toggle('active',active);
    item.setAttribute('aria-pressed',String(active));
  });
  render();
});
$('fitVisibleMap').addEventListener('click',()=>{
  const visible=visibleItems().filter(r=>typeof r.lat==='number'&&typeof r.lng==='number');
  if(!visible.length){$('mapHint').textContent='No hi ha restaurants amb ubicació dins dels resultats actuals.';return;}
  if(visible.length===1){map.setView([visible[0].lat,visible[0].lng],14);}
  else{map.fitBounds(L.latLngBounds(visible.map(r=>[r.lat,r.lng])),{padding:[35,35],maxZoom:13});}
  $('mapHint').textContent=visible.length+' restaurant(s) enquadrats al mapa.';
});
function requestUserLocation(){
  if(!navigator.geolocation){$('locationStatus').textContent='Aquest dispositiu no permet obtenir la ubicació.';return;}
  $('locationStatus').textContent='Demanant permís i obtenint la teva ubicació...';
  navigator.geolocation.getCurrentPosition(position=>{
    userPosition={lat:position.coords.latitude,lng:position.coords.longitude};sortByDistance=true;
    if(userLocationMarker)map.removeLayer(userLocationMarker);
    if(userAccuracyCircle)map.removeLayer(userAccuracyCircle);
    userAccuracyCircle=L.circle([userPosition.lat,userPosition.lng],{radius:Math.max(20,position.coords.accuracy||50),color:'#1677e8',weight:1,fillColor:'#1677e8',fillOpacity:.10,interactive:false}).addTo(map);
    userLocationMarker=L.circleMarker([userPosition.lat,userPosition.lng],{radius:9,color:'#fff',weight:3,fillColor:'#1677e8',fillOpacity:1}).addTo(map).bindPopup('<strong>La meva ubicació actual</strong>');
    $('nearbyButton').classList.add('active');$('locationStatus').textContent='La teva ubicació apareix al mapa.';
    $('mapHint').textContent='Punt blau: la teva ubicació actual.';
    render();
    const located=restaurants.filter(r=>typeof r.lat==='number'&&typeof r.lng==='number');
    const bounds=L.latLngBounds([[userPosition.lat,userPosition.lng],...located.map(r=>[r.lat,r.lng])]);
    if(located.length)map.fitBounds(bounds,{padding:[35,35],maxZoom:12});else map.setView([userPosition.lat,userPosition.lng],15);
  },error=>{
    $('locationStatus').textContent=error.code===1?'Has denegat l’accés a la ubicació. Pots activar-lo als permisos del navegador.':'No s’ha pogut obtenir la ubicació. Torna-ho a provar.';
  },{enableHighAccuracy:true,timeout:12000,maximumAge:60000});
}
$('nearbyButton').addEventListener('click',requestUserLocation);
$('shareRestaurant').addEventListener('click',async()=>{
  const r=restaurants.find(x=>x.id===$('restaurantId').value);
  if(!r)return;
  const lines=[`🍽️ ${r.name}`,r.address,r.town,[r.cuisine,r.price].filter(Boolean).join(' · ')];
  const rating=averageRating(r);
  if(rating)lines.push(`Valoració personal: ${rating.toFixed(1).replace('.',',')}/5`);
  if(r.lat!=null&&r.lng!=null)lines.push(`Com arribar: https://www.google.com/maps/dir/?api=1&destination=${r.lat},${r.lng}`);
  const shareText=lines.filter(Boolean).join('\n');
  if(navigator.share){
    try{await navigator.share({title:r.name,text:shareText});}
    catch(error){if(error.name!=='AbortError')window.open('https://wa.me/?text='+encodeURIComponent(shareText),'_blank','noopener');}
  }else{
    window.open('https://wa.me/?text='+encodeURIComponent(shareText),'_blank','noopener');
  }
});
$('directionsRestaurant').addEventListener('click',()=>{
  const r=restaurants.find(x=>x.id===$('restaurantId').value);
  if(!r||typeof r.lat!=='number'||typeof r.lng!=='number')return;
  const destination=encodeURIComponent(`${r.lat},${r.lng}`);
  window.open(`https://www.google.com/maps/dir/?api=1&destination=${destination}&travelmode=driving`,'_blank','noopener');
});
render();
const gpsWelcome=$('gpsWelcome');
$('gpsAllow').addEventListener('click',()=>{gpsWelcome.classList.add('hidden');requestUserLocation();});
$('gpsLater').addEventListener('click',()=>gpsWelcome.classList.add('hidden'));
locateSavedRestaurants();

async function startSharedSession(session){
  cloudReady=false;
  $('authMessage').textContent='Comprovant els permisos del compte...';
  const user=session.user;
  const {data:member,error:memberError}=await supabase.from('gastromapa_members').select('user_id').eq('user_id',user.id).maybeSingle();
  if(memberError||!member){
    await supabase.auth.signOut();
    $('authMessage').textContent='Aquest correu encara no està autoritzat a GastroMapa. Demana que s’hi afegeixi.';
    $('authGate').classList.remove('hidden');return;
  }
  const {data:shared,error}=await supabase.from('gastromapa_shared').select('restaurants').eq('id',1).maybeSingle();
  if(error){$('authMessage').textContent='No s’han pogut carregar les dades compartides: '+error.message;return;}
  const local=JSON.parse(localStorage.getItem(STORAGE_KEY)||'[]');
  const cloud=Array.isArray(shared?.restaurants)?shared.restaurants:[];
  if(!cloud.length&&local.length){
    const {error:writeError}=await supabase.from('gastromapa_shared').upsert({id:1,restaurants:local,updated_at:new Date().toISOString(),updated_by:user.id},{onConflict:'id'});
    if(writeError){$('authMessage').textContent='No s’han pogut importar els restaurants d’aquest dispositiu: '+writeError.message;return;}
    restaurants=local;
  }else{
    restaurants=cloud.map(r=>({...r,lat:r.lat!=null&&Number.isFinite(Number(r.lat))?Number(r.lat):null,lng:r.lng!=null&&Number.isFinite(Number(r.lng))?Number(r.lng):null,favorite:Boolean(r.favorite),visits:Array.isArray(r.visits)?r.visits:[]}));
    localStorage.setItem(STORAGE_KEY,JSON.stringify(restaurants));
  }
  cloudReady=true;
  $('authGate').classList.add('hidden');
  $('mapHint').textContent='Connectat a l’espai compartit. Les dades se sincronitzen.';
  render();
  if(cloudChannel)supabase.removeChannel(cloudChannel);
  cloudChannel=supabase.channel('gastromapa-shared-changes').on('postgres_changes',{event:'UPDATE',schema:'public',table:'gastromapa_shared',filter:'id=eq.1'},payload=>{
    if(!cloudReady)return;
    const incoming=Array.isArray(payload.new.restaurants)?payload.new.restaurants:[];
    if(JSON.stringify(incoming)!==JSON.stringify(restaurants)){
      restaurants=incoming.map(r=>({...r,lat:r.lat!=null&&Number.isFinite(Number(r.lat))?Number(r.lat):null,lng:r.lng!=null&&Number.isFinite(Number(r.lng))?Number(r.lng):null,visits:Array.isArray(r.visits)?r.visits:[]}));
      localStorage.setItem(STORAGE_KEY,JSON.stringify(restaurants));render();$('mapHint').textContent='Dades actualitzades per un altre membre.';
    }
  }).subscribe();
}
$('authForm').addEventListener('submit',async e=>{
  e.preventDefault();const email=$('authEmail').value.trim();
  $('authSubmit').disabled=true;$('authMessage').textContent='Enviant l’enllaç...';
  const {error}=await supabase.auth.signInWithOtp({email,options:{emailRedirectTo:location.origin+location.pathname,shouldCreateUser:false}});
  $('authSubmit').disabled=false;
  $('authMessage').textContent=error?'No s’ha pogut enviar: '+error.message:'T’hem enviat un enllaç al correu. Obre’l en aquest mateix dispositiu per entrar.';
});
supabase.auth.onAuthStateChange((_event,session)=>{if(session)setTimeout(()=>startSharedSession(session),0);else{cloudReady=false;$('authGate').classList.remove('hidden');}});
const {data:{session}}=await supabase.auth.getSession();
if(session)await startSharedSession(session);else $('authGate').classList.remove('hidden');
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
