// Demo storage: replace with your team's backend when integrating.
const requested = new URLSearchParams(location.search).get('id');
const building = Object.hasOwn(buildings, requested) ? buildings[requested] : null;
const key = `comfygrade-${requested}-v1`;
const floors = building?.floors || [];
const hasSpaces = !!building && hasStudySpaces(building);
const questions=[{label:'How busy is it?',metric:'Crowd level',icon:'users',options:['Not busy','Moderate','Crowded']},{label:'Noise level',metric:'Noise level',icon:'volume-high',options:['Quiet','Moderate','Loud']},{label:'Charging outlets',metric:'Charging outlets',icon:'plug',options:['None','Some','Plenty']},{label:'Available seating',metric:'Seating',icon:'chair',options:['None','Some','Plenty']}];
let data={saved:false,conditions:{},reviews:[]};try{const stored=localStorage.getItem(key);if(stored)data=JSON.parse(stored)}catch(e){}
let floor=Math.max(0, floors.findIndex(f => f.studySpace !== false)),answers=[null,null,null,null],rating=0,tags=new Set();
const $=id=>document.getElementById(id);
function reloadData(){try{const stored=localStorage.getItem(key);if(stored)data=JSON.parse(stored);else data={saved:false,conditions:{},reviews:[]}}catch(e){}}
function persist(){try{localStorage.setItem(key,JSON.stringify(data))}catch(e){alert('Browser storage is unavailable. Changes may not persist.')}}
function button(text,cls,handler){const b=document.createElement('button');b.type='button';b.className=cls;b.textContent=text;b.addEventListener('click',handler);return b}
function renderSave(){$('save').innerHTML=data.saved?'<i class="fa-solid fa-heart" aria-hidden="true"></i> Saved':'<i class="fa-regular fa-heart" aria-hidden="true"></i> Save';$('save').setAttribute('aria-pressed',data.saved);$('save').classList.toggle('is-saved',!!data.saved)}
$('save').onclick=()=>{reloadData();data.saved=!data.saved;persist();renderSave()};
function renderFloor(){const f=floors[floor];$('floors').replaceChildren();floors.forEach((item,i)=>{const b=button('',`floor ${i===floor?'active':''}`,()=>{floor=i;answers=[null,null,null,null];rating=0;tags.clear();$('review-text').value='';$('review-message').textContent='';$('status-message').textContent='';renderFloor()});b.setAttribute('aria-pressed',i===floor);const title=document.createElement('strong');title.textContent=item.name;const desc=document.createElement('small');desc.textContent=item.description;const seats=document.createElement('small');seats.textContent=item.seats;const icon=document.createElement('i');icon.className='fa-solid fa-chair';icon.setAttribute('aria-hidden','true');if(item.studySpace===false){b.classList.add('no-seating');icon.className='fa-solid fa-ban';}b.append(icon,title,desc,seats);$('floors').append(b)});$('floor-title').textContent=f.name+' Overview';$('seat-count').textContent=f.seats;$('update-title').textContent='Update '+f.name+' Conditions';$('reviewing').textContent='Reviewing '+f.name;$('amenities').replaceChildren();f.amenities.forEach(a=>{const li=document.createElement('li');li.textContent=a;$('amenities').append(li)});const open=f.studySpace!==false;
document.querySelector('.update').hidden=!open;
$('metrics').hidden=!open;$('timestamp').hidden=!open;document.querySelector('.environment-heading').hidden=!open;
$('no-space').hidden=open;
if(!open){$('no-space').textContent=`${f.name} has no open study seating (${f.amenities.join(', ')}). Try another floor.`}
if(open)renderMetrics();renderQuestions();renderRating();renderTags();renderReviews()}
function renderMetrics(){const report=data.conditions[floor];$('metrics').replaceChildren();questions.forEach((q,i)=>{const card=document.createElement('div');card.className='metric';const label=document.createElement('small');const icon=document.createElement('span');icon.className='symbol';icon.setAttribute('aria-hidden','true');const glyph=document.createElement('i');glyph.className='fa-solid fa-'+q.icon;icon.append(glyph);label.append(icon,document.createTextNode(q.metric));const value=document.createElement('strong');value.textContent=report?q.options[report.answers[i]]:'—';const bars=document.createElement('div');bars.className='bars';bars.setAttribute('aria-hidden','true');for(let j=0;j<3;j++){const bar=document.createElement('span');if(report&&j<=report.answers[i])bar.className='on';bars.append(bar)}card.append(label,value,bars);$('metrics').append(card)});$('timestamp').textContent=report?'Last updated: '+new Date(report.time).toLocaleString():'No student updates yet.'}
function renderQuestions(){$('questions').replaceChildren();questions.forEach((q,i)=>{const field=document.createElement('fieldset');const legend=document.createElement('legend');legend.textContent=q.label;const opts=document.createElement('div');opts.className='options';q.options.forEach((o,j)=>{const b=button(o,'option',()=>{answers[i]=j;opts.querySelectorAll('button').forEach((el,k)=>el.setAttribute('aria-pressed',k===j))});b.setAttribute('aria-pressed',answers[i]===j);opts.append(b)});field.append(legend,opts);$('questions').append(field)})}
$('status-form').onsubmit=e=>{e.preventDefault();if(answers.includes(null)){$('status-message').textContent='Please select an option for all four conditions.';return}reloadData();data.conditions[floor]={answers:[...answers],time:Date.now()};persist();renderMetrics();$('status-message').textContent='Thank you! Your floor conditions have been updated locally.'};
function renderRating(){$('stars').replaceChildren();for(let i=1;i<=5;i++){const b=button(i<=rating?'★':'☆','star '+(i<=rating?'selected':''),()=>{rating=i;renderRating();$('stars').children[i-1].focus()});b.setAttribute('aria-label',i+' out of 5 stars');b.setAttribute('aria-pressed',i===rating);$('stars').append(b)}}
const reviewTags=['Quiet space','Good outlets','Comfortable seating','Great for groups','Too crowded'];
function renderTags(){$('tags').replaceChildren();reviewTags.forEach(t=>{const b=button(t,'tag',()=>{if(tags.has(t))tags.delete(t);else tags.add(t);b.setAttribute('aria-pressed',tags.has(t))});b.setAttribute('aria-pressed',tags.has(t));$('tags').append(b)})}
function renderReviews(){const list=$('review-list');list.replaceChildren();$('review-summary').textContent=data.reviews.length ? (data.reviews.reduce((sum,r)=>sum+r.rating,0)/data.reviews.length).toFixed(1)+' / 5 · '+data.reviews.length+' review(s)' : 'No ratings yet';const reviews=data.reviews.filter(r=>$('filter').value==='all'||r.floor===floor);if(!reviews.length){const empty=document.createElement('div');empty.className='empty';empty.textContent='No reviews yet. Be the first to share your experience!';list.append(empty);return}reviews.forEach(r=>{const card=document.createElement('article');card.className='review-item';const heading=document.createElement('strong');heading.textContent='★'.repeat(r.rating)+'☆'.repeat(5-r.rating)+' · '+floors[r.floor].name;const date=document.createElement('p');date.className='muted';date.textContent='Student review · '+new Date(r.time).toLocaleDateString();const body=document.createElement('p');body.textContent=r.text;const label=document.createElement('div');label.className='chips';r.tags.forEach(t=>{const chip=document.createElement('span');chip.className='chip';chip.textContent=t;label.append(chip)});card.append(heading,date,body,label);list.append(card)})}
$('filter').onchange=renderReviews;
$('review-form').onsubmit=e=>{e.preventDefault();const text=$('review-text').value.trim();if(!rating||!text){$('review-message').textContent='Please select a rating and write a review.';return}reloadData();data.reviews.unshift({id:crypto.randomUUID(),floor,rating,text,tags:[...tags],time:Date.now()});persist();rating=0;tags.clear();$('review-text').value='';renderRating();renderTags();renderReviews();$('review-message').textContent='Your review has been posted locally. Thank you!'};
if (building) {
  document.title = building.name + ' | ComfyGrade';
  $('building-name').textContent = building.name;
  const kind = building.type || 'Campus building';
  const openCount = floors.filter(f => f.studySpace !== false).length;
  $('building-meta').textContent = `${kind} · ${openCount} study ${openCount === 1 ? 'area' : 'areas'}`;
  building.amenities.forEach(a => { const chip = document.createElement('span'); chip.className='chip'; chip.textContent=a; $('building-chips').append(chip); });
  renderSave();
  if (floors.length) renderFloor();
}
// ---------- No building, unknown building, or no study spaces ----------

if (!building || !hasSpaces) {
  document.querySelector('.layout').hidden = true;
  document.querySelector('.reviews').hidden = true;
  $('save').hidden = true;
  const box = $('missing-data');
  box.hidden = false;

  const message = document.createElement('p');
  if (!building) {
    document.title = 'Building not found | ComfyGrade';
    $('building-name').textContent = 'Building not found';
    $('building-meta').textContent = '';
    message.textContent = 'We couldn’t find that building. Go back to the study spots and pick another one.';
  } else {
    $('building-meta').textContent = `${building.type} · no study spaces`;
    message.innerHTML = '<strong>This building doesn’t have any study spaces listed.</strong> ' +
      'Our team hasn’t recorded open seating here yet.';
  }
  const back = document.createElement('a');
  back.className = 'primary';
  back.href = 'https://2djamz.github.io/comfygrade/index.html#spots';
  back.textContent = 'Browse study spots';
  box.append(message, back);
}

// AUTH INTEGRATION: replace this demo check with the team's actual session API.
// For local testing only, set sessionStorage.comfygradeSignedIn to 'true'.
// Confirm these filenames with your teammates.
const AUTH = { signIn: 'login.html', profile: 'profile.html' };
function updateAccountLink() {
  const signedIn = sessionStorage.getItem('comfygradeSignedIn') === 'true';
  const link = $('account-link');
  $('account-label').textContent = signedIn ? 'Profile' : 'Sign in';
  link.href = signedIn ? AUTH.profile : AUTH.signIn;
}
updateAccountLink();

function refreshBuildingState(){
  if(!building)return;
  reloadData();
  renderSave();
  if(floors.length){renderMetrics();renderReviews();}
}
window.addEventListener('pageshow', refreshBuildingState);
window.addEventListener('storage', event=>{if(event.key===key||event.key===null)refreshBuildingState()});


// "Write a Review" button shows and hides the review form
const writeBtn = $('write-review');
if (writeBtn) {
  writeBtn.addEventListener('click', () => {
    const form = $('review-form');
    form.hidden = !form.hidden;
    writeBtn.textContent = form.hidden ? 'Write a Review' : 'Close';
    if (!form.hidden) form.querySelector('#stars button')?.focus();
  });
}
