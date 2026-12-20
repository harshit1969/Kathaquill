// Kathaquill's reader-owned shelf and optional Groq journal tools.
// This module provides features to the main app renderer; it never replaces navigation or core functions.
if (!db.collections) db.collections = [];
if (!db.connections) db.connections = [];
ui.collectionId ||= '';
ui.aiJournalPrompt ||= '';
ui.aiJournalAnswer ||= '';
ui.aiJournalError ||= '';
ui.groqStatus ||= 'Checking service…';
let aiBusy = false;
const apiEndpoint=path=>db.prefs.apiBaseURL?new URL(path,db.prefs.apiBaseURL.replace(/\/+$/,'')+'/').toString():path;

const roomEsc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const roomBook = id => db.books.find(book => book.id === id);
const roomEntries = () => db.books.flatMap(book => [
  ...(book.notes || []).map(note => ({...note, book})),
  ...(book.review ? [{id:`review-${book.id}`,type:'review',text:book.review,date:book.reviewDate||book.updatedAt,book}] : [])
]).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
const roomCover = book => cover(book,'small');

function homeShelves(){
  const counts = [['reading','Reading'],['want','Want to read'],['read','Finished']];
  const collections=db.collections||[];
  return `<div class="home-shelf-links">${counts.map(([status,label])=>`<button data-nav="library" data-status="${status}"><span>${label}</span><strong>${db.books.filter(book=>book.status===status).length}</strong></button>`).join('')}${collections.slice(0,2).map(collection=>`<button data-nav="library" data-library-pane="shelves"><span>${roomEsc(collection.title)}</span><strong>${(collection.bookIds||[]).length}</strong></button>`).join('')}</div>`;
}
function renderCollectionOverview(){
  const collections=db.collections||[];
  return `<div class="collections-block"><div class="section-row"><div><span class="eyebrow">MADE BY YOU</span><h2 class="section-title">Custom shelves</h2></div><button class="button small secondary" data-action="new-collection">Create a shelf</button></div>${collections.length?`<div class="custom-shelf-list">${collections.map(collection=>`<button class="custom-shelf-row" data-action="collection-open" data-id="${roomEsc(collection.id)}"><span class="shelf-swatch" aria-hidden="true"></span><span><strong>${roomEsc(collection.title)}</strong><small>${roomEsc(collection.description||'A shelf for books you choose.')}</small></span><em>${(collection.bookIds||[]).length} books</em><b aria-hidden="true">↗</b></button>`).join('')}</div>`:`<div class="shelf-empty"><div><strong>Make a shelf for a thought you’re following.</strong><p>Gather the books you want to keep together. It stays private on this device.</p></div><button class="button secondary" data-action="new-collection">Create a shelf</button></div>`}</div>`;
}
function renderCollections(){
  const selected=db.collections.find(item=>item.id===ui.collectionId);
  if(!selected)return `<div class="collections-view"><div class="collection-view-head"><button class="text-action back-link" data-action="back-to-library">← Back to library</button><span class="eyebrow">YOUR PERSONAL SHELVES</span><h1 class="page-title">Custom shelves</h1><p class="subhead">Give a group of books a name that means something to you.</p></div>${renderCollectionOverview()}</div>`;
  const books=(selected.bookIds||[]).map(roomBook).filter(Boolean);
  return `<div class="collections-view"><div class="collection-view-head"><button class="text-action back-link" data-action="back-to-library">← All shelves</button><span class="eyebrow">PRIVATE SHELF · ${books.length} ${books.length===1?'BOOK':'BOOKS'}</span><div class="collection-title-row"><div><h1 class="page-title">${roomEsc(selected.title)}</h1><p class="subhead">${roomEsc(selected.description||'A shelf arranged by you.')}</p></div><button class="button secondary" data-action="edit-collection" data-id="${roomEsc(selected.id)}">Edit shelf</button></div></div>${books.length?`<div class="book-grid collection-book-grid">${books.map(book=>`<article class="book-tile" data-action="open-book" data-id="${roomEsc(book.id)}"><div class="tile-cover-wrap">${cover(book,'medium')}</div><div class="tile-title">${roomEsc(book.title)}</div><div class="tile-author">${roomEsc(book.author||'Author not listed')}</div>${badge(book.status)}</article>`).join('')}</div>`:`<div class="shelf-empty"><div><strong>This shelf is ready for a book.</strong><p>Edit the shelf to choose from your library.</p></div><button class="button secondary" data-action="edit-collection" data-id="${roomEsc(selected.id)}">Choose books</button></div>`}</div>`;
}
function renderCollectionModal(collection){
  const data=collection||{id:crypto.randomUUID(),title:'',description:'',bookIds:[]};
  openModal(collection?'Edit shelf':'Create a shelf','A private place for books you choose.',`<form id="collection-form" data-id="${roomEsc(data.id)}"><div class="field"><label for="collection-title">Shelf name</label><input id="collection-title" class="input" required maxlength="70" value="${roomEsc(data.title)}" placeholder="Books for a long journey"></div><div class="field"><label for="collection-description">A note about this shelf <span class="optional">Optional</span></label><textarea id="collection-description" class="compact" maxlength="300" placeholder="What do these books have in common?">${roomEsc(data.description)}</textarea></div><fieldset class="shelf-picker"><legend>Choose books <span class="optional">Optional</span></legend>${db.books.length?db.books.map(book=>`<label><input type="checkbox" name="collectionbook" value="${roomEsc(book.id)}" ${(data.bookIds||[]).includes(book.id)?'checked':''}><span>${roomCover(book)}</span><span><strong>${roomEsc(book.title)}</strong><small>${roomEsc(book.author||'Author not listed')}</small></span></label>`).join(''):'<p class="quiet-empty">Add books to your library first. You can save this shelf now and come back later.</p>'}</fieldset><div class="modal-actions"><button type="button" class="button secondary" data-action="close-modal">Cancel</button><button class="button">Save shelf</button></div></form>${collection?`<div class="modal-danger-row"><button type="button" class="text-action danger-text" data-action="delete-collection" data-id="${roomEsc(collection.id)}">Delete this shelf</button></div>`:''}`);
}
function renderJournalTools(){
  const entries=roomEntries().filter(entry=>entry.type!=='review');
  return `<section class="journal-assist"><div><span class="eyebrow">OPTIONAL · GROQ</span><h2 class="section-title">Find a thought in your journal</h2><p class="section-caption">Ask a question about the notes and passages you’ve saved. Your writing is sent only when you choose to ask.</p></div><form id="ai-notes-form"><label class="sr-only" for="ai-journal-prompt">Question for your journal</label><textarea id="ai-journal-prompt" name="prompt" placeholder="What did I keep coming back to?" ${aiBusy?'disabled':''}>${roomEsc(ui.aiJournalPrompt)}</textarea><label class="ai-consent"><input type="checkbox" name="ai-consent" required ${aiBusy?'disabled':''}><span>Send my saved notes and quotes to Groq to answer this question.</span></label><button class="button" ${aiBusy?'disabled':''}>${aiBusy?'Looking through your notes…':'Ask your journal'}</button><p class="ai-service-state">${entries.length?roomEsc(ui.groqStatus):'Add a note or quote before asking a question.'}</p></form>${ui.aiJournalError?`<div class="ai-answer error-copy">${roomEsc(ui.aiJournalError)}</div>`:''}${ui.aiJournalAnswer?`<div class="ai-answer"><strong>Your journal, gathered</strong><p>${roomEsc(ui.aiJournalAnswer)}</p><span>Prepared from the notes you chose to send. This is private and is not saved automatically.</span></div>`:''}</section>`;
}
function renderSettingsStatus(){
  return `<section class="settings-card full ai-settings-card"><div><span class="eyebrow">OPTIONAL JOURNAL TOOL</span><h2>Groq connection</h2><p>Questions about your notes are sent to Kathaquill’s server and then to Groq only after you submit them. The API key stays on the server.</p></div><div class="field api-url-field"><label for="api-base-url">Service URL for the Android app <span class="optional">Optional</span></label><input class="input" id="api-base-url" type="url" value="${roomEsc(db.prefs.apiBaseURL||'')}" placeholder="https://your-kathaquill-deployment.vercel.app"><small class="legal-small">The web app uses this site automatically. A packaged Android app needs its deployed Kathaquill URL to reach Groq.</small><button class="button small secondary" type="button" data-action="save-api-base">Save service URL</button></div><div class="setting-row"><div><strong>Service status</strong><small id="groq-status">${roomEsc(ui.groqStatus)}</small></div><a class="source-link" href="https://console.groq.com/docs/quickstart" target="_blank" rel="noreferrer">Groq setup</a></div></section>`;
}

window.roomFeatures={homeShelves,renderCollections,renderJournalTools,renderSettingsStatus,collectionCount:()=>(db.collections||[]).length};

document.addEventListener('click',event=>{
  const action=event.target.closest('[data-action]');if(!action)return;
  if(action.dataset.action==='new-collection'){renderCollectionModal();return;}
  if(action.dataset.action==='save-api-base'){const value=document.getElementById('api-base-url')?.value.trim()||'';if(value&&!/^https:\/\//i.test(value)){toast('Use the HTTPS URL of your Kathaquill deployment.',true);return;}db.prefs.apiBaseURL=value.replace(/\/+$/,'');persist();toast(value?'Service URL saved.':'Using the current web address.');checkService();render();return;}
  if(action.dataset.action==='collection-open'){ui.collectionId=action.dataset.id;ui.libraryPane='shelves';ui.view='library';render();return;}
  if(action.dataset.action==='edit-collection'){const collection=db.collections.find(item=>item.id===action.dataset.id);if(collection)renderCollectionModal(collection);return;}
  if(action.dataset.action==='delete-collection'){if(confirm('Delete this shelf? Its books and writing will stay in your library.')){db.collections=db.collections.filter(item=>item.id!==action.dataset.id);ui.collectionId='';ui.libraryPane='shelves';persist();closeModal();render();toast('Shelf deleted.');}return;}
});

document.addEventListener('submit',async event=>{
  const form=event.target;
  if(form.id==='collection-form'){
    event.preventDefault();const id=form.dataset.id;const current=db.collections.find(item=>item.id===id);const selected=[...form.querySelectorAll('input[name="collectionbook"]:checked')].map(input=>input.value);const shelf=current||{id,createdAt:new Date().toISOString(),bookIds:[]};shelf.title=form.querySelector('#collection-title').value.trim();shelf.description=form.querySelector('#collection-description').value.trim();shelf.bookIds=[...(shelf.bookIds||[]).filter(bookId=>selected.includes(bookId)),...selected.filter(bookId=>!(shelf.bookIds||[]).includes(bookId))];shelf.updatedAt=new Date().toISOString();if(!current)db.collections.unshift(shelf);persist();ui.libraryPane='shelves';ui.collectionId=id;closeModal();render();toast('Shelf saved.');return;
  }
  if(form.id==='ai-notes-form'){
    event.preventDefault();const prompt=form.elements.prompt.value.trim();const entries=roomEntries().filter(entry=>entry.type!=='review');if(!entries.length){toast('Save a note or passage first.');return;}if(!form.elements['ai-consent'].checked){toast('Choose the send option before asking.',true);return;}ui.aiJournalPrompt=prompt;ui.aiJournalAnswer='';ui.aiJournalError='';aiBusy=true;render();
    try{const response=await fetch(apiEndpoint('/api/ai'),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'notes-search',prompt,items:entries.map(entry=>({id:entry.id,title:entry.book.title,text:entry.text,page:entry.page}))})});const data=await response.json();if(!response.ok)throw new Error(data.error||'The journal tool could not answer just now.');ui.aiJournalAnswer=data.text||'';}catch(error){ui.aiJournalError=error.message||'The journal tool could not answer just now.';}finally{aiBusy=false;render();}return;
  }
});

function checkService(){fetch(apiEndpoint('/api/status')).then(response=>response.json()).then(status=>{ui.groqStatus=status.aiConfigured?'Ready · Groq is configured on this server.':'Not configured · set GROQ_API_KEY in the deployment environment.';const target=document.getElementById('groq-status');if(target)target.textContent=ui.groqStatus;}).catch(()=>{ui.groqStatus='AI endpoint not detected · deploy the API routes and set GROQ_API_KEY.';const target=document.getElementById('groq-status');if(target)target.textContent=ui.groqStatus;});}
checkService();
render();
