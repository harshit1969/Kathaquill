// Kathaquill Reading Room: reader-owned collections, map links, and opt-in Groq tools.
if (!db.collections) db.collections = [];
if (!db.connections) db.connections = [];
if (!db.prefs.theme) db.prefs.theme = 'system';

const oldRender = window.render;
const oldOpenBook = openBook;
let collectionMode = 'covers';
let mapMode = 'map';
let aiBusy = false;
let aiMapResult = '';
let aiMapSources = [];
let activeBookTab = 'overview';
ui.mapFilters ||= { collection: 'all', period: 'all', tag: 'all', query: '' };
ui.roomJournalBookId ||= 'all';
ui.roomJournalType ||= 'all';
ui.groqStatus ||= 'Checking server configuration…';

const byId = id => db.books.find(book => book.id === id);
const roomEsc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));
const noteEntries = () => db.books.flatMap(book => (book.notes || []).map(note => ({ ...note, book })))
  .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
const journalEntries = () => [
  ...noteEntries(),
  ...db.books.filter(book => book.review).map(book => ({
    id: `review-${book.id}`, type: 'review', text: book.review,
    date: book.reviewDate || book.updatedAt, book
  }))
].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
const miniCover = book => cover(book, 'small');

function roomNav() {
  const desktop = document.querySelector('.primary-nav');
  if (desktop) desktop.innerHTML = `
    <button class="nav-item" data-nav="room"><span class="nav-icon">⌂</span><span>My Room</span></button>
    <button class="nav-item" data-nav="collections"><span class="nav-icon">▤</span><span>Collections</span><span class="nav-count">${db.collections.length}</span></button>
    <button class="nav-item" data-nav="map"><span class="nav-icon">⌁</span><span>Reading Map</span></button>
    <button class="nav-item" data-nav="library"><span class="nav-icon">◫</span><span>All books</span><span class="nav-count" id="nav-count">${db.books.length}</span></button>
    <button class="nav-item" data-nav="discover"><span class="nav-icon">⌕</span><span>Discover</span></button>
    <button class="nav-item" data-nav="journal"><span class="nav-icon">✳</span><span>Journal</span></button>`;
  const mobile = document.querySelector('.mobile-nav');
  if (mobile) mobile.innerHTML = `
    <button class="mobile-nav-item" data-nav="room"><span>⌂</span><small>Room</small></button>
    <button class="mobile-nav-item" data-nav="collections"><span>▤</span><small>Collections</small></button>
    <button class="mobile-nav-item add-tab" data-nav="add"><span>＋</span><small>Add</small></button>
    <button class="mobile-nav-item" data-nav="map"><span>⌁</span><small>Map</small></button>
    <button class="mobile-nav-item" data-nav="journal"><span>✳</span><small>Journal</small></button>`;
  const welcome = document.querySelector('.sidebar-note');
  if (welcome) welcome.innerHTML = '<span class="note-spark">⌁</span><p>A room of your own,<br>made from your reading.</p>';
  const top = document.querySelector('.topbar-actions');
  if (top && !document.getElementById('quick-add-top')) {
    top.insertAdjacentHTML('afterbegin', '<button id="quick-add-top" class="button small" data-action="room-add">＋ Add a book</button>');
  }
}

function applyTheme() {
  document.documentElement.dataset.theme = db.prefs.theme || 'system';
}

function collectionCard(collection) {
  const books = (collection.bookIds || []).map(byId).filter(Boolean);
  return `<button type="button" class="room-collection" data-action="open-collection" data-id="${roomEsc(collection.id)}">
    <span class="arranged-covers" aria-hidden="true">
      ${books.slice(0, 4).map((book, index) => `<span class="arr-cover c${index}">${cover(book, 'small')}</span>`).join('')}
      ${!books.length ? `<span class="arr-placeholder">${roomEsc(collection.title.slice(0, 1).toUpperCase())}<small>A PLACE TO GATHER</small></span>` : ''}
    </span>
    <span class="collection-card-copy"><span class="eyebrow">${books.length} ${books.length === 1 ? 'BOOK' : 'BOOKS'} · PRIVATE</span><span class="collection-card-title">${roomEsc(collection.title)}</span><span class="collection-card-description">${roomEsc(collection.description || 'A collection in your reading room.')}</span></span>
  </button>`;
}

function readingRoom() {
  const current = db.books.filter(book => book.status === 'reading')
    .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  const recent = noteEntries()[0];
  const collections = db.collections.slice(0, 3);
  return `<div class="room-welcome"><div><span class="eyebrow">YOUR READING ROOM</span><h1 class="page-title">A life, read in chapters.</h1><p class="subhead">Your books, the thoughts they leave behind, and the paths between them.</p><div class="button-row room-welcome-actions"><button class="button" data-nav="collections">Shape a collection</button><button class="button secondary" data-nav="map">Open your reading map</button></div></div><div class="room-stamp" aria-hidden="true"><span>⌁</span><small>KEPT IN<br>THE MARGINS</small></div></div>
    <section class="room-current"><div class="section-row"><div><h2 class="section-title">On your nightstand</h2><div class="section-caption">Pick up where you left off.</div></div><button class="link-button" data-nav="library">All books →</button></div>
    ${current.length ? `<div class="nightstand">${current.slice(0, 2).map(book => `<article class="nightstand-book">${cover(book, 'large')}<div class="nightstand-detail"><span class="eyebrow">CURRENTLY READING</span><h3>${roomEsc(book.title)}</h3><p>${roomEsc(book.author || '')}</p><div class="reading-meter"><span style="width:${progressPercent(book)}%"></span></div><div class="progress-foot"><span>${book.pageCount ? `${book.progress || 0} / ${book.pageCount} pages` : `${progressPercent(book)}% complete`}</span><button class="button small secondary" data-action="quick-progress" data-id="${roomEsc(book.id)}">＋ Update place</button></div></div></article>`).join('')}</div>` : `<div class="room-empty"><div class="empty-book-stack" aria-hidden="true"><i></i><i></i><i></i></div><div><h3>The first book sets the room.</h3><p>Find a title to begin, or add the one already beside you.</p><div class="button-row"><button class="button small" data-nav="discover">Find a book</button><button class="button small secondary" data-action="room-add">Add manually</button></div></div></div>`}</section>
    <section><div class="section-row"><div><h2 class="section-title">Your collections</h2><div class="section-caption">Books gathered around the things only you would name.</div></div><button class="link-button" data-nav="collections">All collections →</button></div>
    ${collections.length ? `<div class="room-collection-grid">${collections.map(collectionCard).join('')}</div>` : `<div class="collection-prompt"><span class="prompt-mark">✳</span><div><h3>Give a few books a place together.</h3><p>A season, a feeling, a long-running question — your shelves can hold any of them.</p></div><button class="button small secondary" data-action="new-collection">Make a collection</button></div>`}</section>
    <div class="room-bottom"><section><div class="section-row"><div><h2 class="section-title">A recent trace</h2><div class="section-caption">One line you chose to keep.</div></div><button class="link-button" data-nav="journal">Open journal →</button></div>
      ${recent ? `<article class="trace-slip">${miniCover(recent.book)}<div><span class="eyebrow">${recent.type === 'quote' ? 'PASSAGE KEPT' : 'PRIVATE NOTE'}${recent.page ? ` · P. ${roomEsc(recent.page)}` : ''}</span><blockquote>${roomEsc(recent.text)}</blockquote><small>${roomEsc(recent.book.title)} · ${fmtDate(recent.date)}</small></div></article>` : '<div class="trace-empty">Your notes and passages will find a home here.</div>'}</section>
      <section class="room-ritual"><span class="eyebrow">A SMALL RITUAL</span><h2>Make a map of<br>what stayed with you.</h2><p>Link books through a question, a place, or an idea you’re still turning over.</p><button class="link-button" data-nav="map">Visit the Reading Map ↗</button></section></div>`;
}

function renderCollectionDetail(collection) {
  const books = (collection.bookIds || []).map(byId).filter(Boolean);
  return `<button class="link-button" data-action="collection-back">← All collections</button><div class="room-page-heading collection-detail-heading"><div><span class="eyebrow">PRIVATE COLLECTION · ${books.length} BOOKS</span><h1 class="page-title">${roomEsc(collection.title)}</h1><p class="subhead">${roomEsc(collection.description || 'A collection in your reading room.')}</p></div><button class="button secondary" data-action="edit-collection" data-id="${roomEsc(collection.id)}">Edit collection</button></div>
    <p class="collection-order-hint">Arrange these books in the order that makes sense to you. Changes save as you move them.</p>
    ${books.length ? `<div class="collection-order-list">${books.map((book, index) => `<article class="collection-order-row">${miniCover(book)}<div><strong>${roomEsc(book.title)}</strong><small>${roomEsc(book.author || 'Unknown author')}</small></div><button class="icon-button" data-action="move-collection-book" data-id="${roomEsc(collection.id)}" data-book-id="${roomEsc(book.id)}" data-step="-1" aria-label="Move ${roomEsc(book.title)} earlier" ${index === 0 ? 'disabled' : ''}>↑</button><button class="icon-button" data-action="move-collection-book" data-id="${roomEsc(collection.id)}" data-book-id="${roomEsc(book.id)}" data-step="1" aria-label="Move ${roomEsc(book.title)} later" ${index === books.length - 1 ? 'disabled' : ''}>↓</button></article>`).join('')}</div>` : '<div class="trace-empty">This collection is empty. Edit it to choose books from your library.</div>'}`;
}

function renderCollections() {
  const selected = db.collections.find(collection => collection.id === ui.collectionId);
  if (selected) return renderCollectionDetail(selected);
  return `<div class="eyebrow">AUTHORED SPACES</div><div class="room-page-heading"><div><h1 class="page-title">Collections</h1><p class="subhead">A collection can be a mood, a season, or a thought you’re following.</p></div><button class="button" data-action="new-collection">＋ New collection</button></div>
    <div class="collection-toolbar"><div class="toggle-group"><button data-action="collection-mode" data-mode="covers" class="${collectionMode === 'covers' ? 'active' : ''}">Cover arrangements</button><button data-action="collection-mode" data-mode="list" class="${collectionMode === 'list' ? 'active' : ''}">Compact list</button></div><span class="privacy-note">⌑ Private on this device</span></div>
    ${db.collections.length ? collectionMode === 'covers' ? `<div class="collection-archive">${db.collections.map(collectionCard).join('')}</div>` : `<div class="collection-list">${db.collections.map(collection => `<button class="collection-list-row" data-action="open-collection" data-id="${roomEsc(collection.id)}">${(collection.bookIds || []).slice(0, 3).map(byId).filter(Boolean).map(miniCover).join('')}<span><strong>${roomEsc(collection.title)}</strong><small>${roomEsc(collection.description || 'No description yet.')} · ${(collection.bookIds || []).length} books</small></span><span class="link-button">Open →</span></button>`).join('')}</div>` : `<div class="room-empty"><div class="empty-book-stack" aria-hidden="true"><i></i><i></i><i></i></div><div><h3>Start with a collection that feels like yours.</h3><p>Gather books by a question, a place, a mood, or any thread you notice.</p><button class="button small" data-action="new-collection">Create a collection</button></div></div>`}`;
}

function filteredMapData() {
  const filters = ui.mapFilters;
  const since = filters.period === 'year' ? Date.now() - 365 * 24 * 60 * 60 * 1000 : filters.period === 'month' ? Date.now() - 30 * 24 * 60 * 60 * 1000 : 0;
  const collection = db.collections.find(item => item.id === filters.collection);
  const memberIds = collection ? new Set(collection.bookIds || []) : null;
  const query = filters.query.trim().toLocaleLowerCase();
  const books = db.books.filter(book => {
    if (memberIds && !memberIds.has(book.id)) return false;
    if (filters.tag !== 'all' && !(book.shelves || []).includes(filters.tag)) return false;
    if (since) {
      const date = book.finishDate || book.startDate || book.updatedAt || book.createdAt;
      if (!date || new Date(date).getTime() < since) return false;
    }
    return !query || `${book.title} ${book.author || ''}`.toLocaleLowerCase().includes(query);
  });
  const ids = new Set(books.map(book => book.id));
  const connections = db.connections.filter(link => ids.has(link.from) && ids.has(link.to));
  return { books, connections };
}

function connectionRow(connection) {
  const first = byId(connection.from);
  const second = byId(connection.to);
  if (!first || !second) return '';
  return `<article class="connection-row"><span aria-hidden="true">⌁</span><div class="connection-books">${miniCover(first)}${miniCover(second)}</div><div class="connection-copy"><div>${roomEsc(first.title)} <span>is connected to</span> ${roomEsc(second.title)}</div><p>${roomEsc(connection.why)}</p></div><button class="text-action" data-action="delete-connection" data-id="${roomEsc(connection.id)}">Remove</button></article>`;
}

function mapSourceMarkup() {
  const entries = noteEntries().filter(entry => aiMapSources.includes(entry.id));
  return entries.length ? `<div class="ai-sources"><span class="eyebrow">NOTES BEHIND THIS SUGGESTION</span>${entries.map(entry => `<button class="ai-source" data-action="open-book" data-id="${roomEsc(entry.book.id)}"><strong>${roomEsc(entry.book.title)}${entry.page ? ` · p. ${roomEsc(entry.page)}` : ''}</strong><span>${roomEsc(entry.text)}</span></button>`).join('')}</div>` : '';
}

function renderMap() {
  const { books, connections } = filteredMapData();
  const filters = ui.mapFilters;
  const shelves = [...new Set(db.books.flatMap(book => book.shelves || []))].sort();
  const picked = books.filter(book => book.notes?.length);
  return `<div class="eyebrow">YOUR IDEAS, IN RELATION</div><div class="room-page-heading"><div><h1 class="page-title">Reading Map</h1><p class="subhead">A visual record of the connections you make between books.</p></div><button class="button" data-action="new-connection" ${db.books.length < 2 ? 'disabled' : ''}>＋ Connect books</button></div>
    <form class="map-filters" id="map-filter-form"><label><span>Collection</span><select name="collection"><option value="all">All books</option>${db.collections.map(collection => `<option value="${roomEsc(collection.id)}" ${filters.collection === collection.id ? 'selected' : ''}>${roomEsc(collection.title)}</option>`).join('')}</select></label><label><span>Time period</span><select name="period"><option value="all" ${filters.period === 'all' ? 'selected' : ''}>Any time</option><option value="year" ${filters.period === 'year' ? 'selected' : ''}>Past year</option><option value="month" ${filters.period === 'month' ? 'selected' : ''}>Past month</option></select></label><label><span>Your tag</span><select name="tag"><option value="all">All tags</option>${shelves.map(tag => `<option value="${roomEsc(tag)}" ${filters.tag === tag ? 'selected' : ''}>${roomEsc(tag)}</option>`).join('')}</select></label><label class="map-search"><span>Find a book</span><input class="input" name="query" type="search" value="${roomEsc(filters.query)}" placeholder="Title or author"></label><button class="button small secondary">Apply</button></form>
    <div class="map-toolbar"><span class="privacy-note">Every line has a reason in your own words.</span><div class="toggle-group"><button data-action="map-mode" data-mode="map" class="${mapMode === 'map' ? 'active' : ''}">Map</button><button data-action="map-mode" data-mode="list" class="${mapMode === 'list' ? 'active' : ''}">List</button></div></div>
    ${mapMode === 'list' ? `<div class="connection-list">${connections.length ? connections.map(connectionRow).join('') : '<div class="trace-empty">No connections match these filters. Add a connection in your own words.</div>'}</div>` : `<div class="reading-map"><div class="map-cluster"><span class="cluster-label">${filters.collection !== 'all' ? roomEsc(db.collections.find(c => c.id === filters.collection)?.title || 'COLLECTION') : 'YOUR BOOKS'}</span><div class="map-nodes">${books.map(book => `<button class="map-node" data-action="open-book" data-id="${roomEsc(book.id)}">${cover(book, 'medium')}<span>${roomEsc(book.title)}</span></button>`).join('') || '<p class="legal-small">No books match these filters.</p>'}</div></div>${connections.length ? `<div class="map-lines"><span class="cluster-label">YOUR REASONS</span>${connections.map(connectionRow).join('')}</div>` : `<div class="map-empty-note"><span>⌁</span><p>${books.length ? 'Connections appear here with the reason you gave them.' : 'Change a filter or add a book to see your map.'}</p><button class="button small secondary" data-action="new-connection" ${books.length < 2 ? 'disabled' : ''}>Connect two books</button></div>`}</div>`}
    <section class="map-assist"><div><span class="eyebrow">OPTIONAL AI ASSIST · GROQ</span><h2>Notice a thread in your notes?</h2><p>Choose at least two books. Only their saved notes and quotes are sent to Groq. A suggestion stays a suggestion until you write and save a connection.</p></div><form id="ai-map-form"><div class="ai-book-picker">${books.map(book => `<label><input type="checkbox" name="mapbook" value="${roomEsc(book.id)}" ${!book.notes?.length ? 'disabled' : ''}>${roomEsc(book.title)}${book.notes?.length ? '' : ' · no traces'}</label>`).join('') || '<span class="legal-small">Add books to use this tool.</span>'}</div><button class="button small secondary" ${picked.length < 2 || aiBusy ? 'disabled' : ''}>${aiBusy ? 'Looking for a thread…' : 'Suggest from selected traces'}</button></form>${aiMapResult ? `<div class="ai-result"><span class="eyebrow">SUGGESTION · NOT SAVED</span><p>${roomEsc(aiMapResult)}</p>${mapSourceMarkup()}<button class="text-action" data-action="new-connection">Write a connection</button></div>` : ''}</section>`;
}

function renderJournalRoom() {
  const entries = journalEntries().filter(entry => (ui.roomJournalBookId === 'all' || entry.book.id === ui.roomJournalBookId) && (ui.roomJournalType === 'all' || entry.type === ui.roomJournalType));
  const traces = noteEntries();
  return `<div class="eyebrow">YOUR READING LIFE, IN YOUR OWN WORDS</div><h1 class="page-title">Journal</h1><p class="subhead">Notes, passages, and reviews you chose to keep.</p>
    <div class="journal-layout"><form class="journal-compose" id="journal-form"><h3>Leave a trace</h3><p>A thought while reading, a passage to remember, a few lines after the last page.</p><div class="field"><label for="journal-book">Book</label><select id="journal-book" required>${db.books.map(book => `<option value="${roomEsc(book.id)}" ${drafts.journal.bookId === book.id ? 'selected' : ''}>${roomEsc(book.title)}</option>`).join('') || '<option value="">Add a book first</option>'}</select></div><div class="field"><label for="journal-type">Entry type</label><select id="journal-type"><option value="note" ${drafts.journal.type === 'note' ? 'selected' : ''}>Private note</option><option value="quote" ${drafts.journal.type === 'quote' ? 'selected' : ''}>Quote or passage</option></select></div><div class="field"><label for="journal-text">Your words</label><textarea id="journal-text" placeholder="What would you like to remember?" required>${roomEsc(drafts.journal.text)}</textarea></div><div class="field"><label for="journal-page">Page, if you know it</label><input class="input" id="journal-page" inputmode="numeric" placeholder="e.g. 42" value="${roomEsc(drafts.journal.page)}"></div><button class="button" type="submit" ${db.books.length ? '' : 'disabled'}>Save trace</button><div class="legal-small" style="margin-top:10px">Drafts stay in this browser as you write.</div></form>
    <div><div class="journal-ai"><span class="eyebrow">ASK YOUR OWN MARGINS · GROQ</span><h2>Search your notes</h2><p>Your notes and quotes are sent only when you ask. The answer links back to the entries it used.</p><form id="ai-notes-form"><input class="input" name="prompt" placeholder="What did I note about belonging?" required><button class="button small secondary" ${aiBusy ? 'disabled' : ''}>${aiBusy ? 'Searching…' : 'Search notes'}</button></form>${ui.notesAnswer ? `<div class="ai-result"><p>${roomEsc(ui.notesAnswer)}</p>${(ui.noteSources || []).map(id => { const entry = traces.find(item => item.id === id); return entry ? `<button class="ai-source" data-action="open-book" data-id="${roomEsc(entry.book.id)}"><strong>Source: ${roomEsc(entry.book.title)}${entry.page ? ` · p. ${roomEsc(entry.page)}` : ''}</strong><span>${roomEsc(entry.text)}</span></button>` : ''; }).join('')}</div>` : ''}</div>
    <div class="journal-filters"><label><span>Book</span><select id="journal-book-filter"><option value="all">Every book</option>${db.books.map(book => `<option value="${roomEsc(book.id)}" ${ui.roomJournalBookId === book.id ? 'selected' : ''}>${roomEsc(book.title)}</option>`).join('')}</select></label><label><span>Entry</span><select id="journal-type-filter"><option value="all" ${ui.roomJournalType === 'all' ? 'selected' : ''}>All entries</option><option value="note" ${ui.roomJournalType === 'note' ? 'selected' : ''}>Notes</option><option value="quote" ${ui.roomJournalType === 'quote' ? 'selected' : ''}>Quotes</option><option value="review" ${ui.roomJournalType === 'review' ? 'selected' : ''}>Reviews</option></select></label></div>
    <div class="journal-feed">${entries.length ? entries.map(entry => `<article class="journal-entry">${entry.type === 'review' ? '<span class="trace-select" aria-hidden="true">✎</span>' : `<label class="trace-select"><input type="checkbox" name="ai-trace" value="${roomEsc(entry.id)}" aria-label="Select trace for review draft"></label>`}${miniCover(entry.book)}<div><div class="entry-type">${entry.type === 'quote' ? 'PASSAGE KEPT' : entry.type === 'review' ? 'YOUR REVIEW' : 'PRIVATE NOTE'}</div><div class="entry-book">${roomEsc(entry.book.title)}</div><div class="entry-meta">${entry.page ? `p. ${roomEsc(entry.page)} · ` : ''}${fmtDate(entry.date)}</div><div class="entry-body ${entry.type === 'quote' ? 'quote' : ''}">${roomEsc(entry.text)}</div><div class="entry-actions">${entry.type === 'review' ? '' : `<button class="text-action" data-action="delete-note" data-book-id="${roomEsc(entry.book.id)}" data-note-id="${roomEsc(entry.id)}">Delete</button>`}<button class="text-action" data-action="open-book" data-id="${roomEsc(entry.book.id)}">Open book</button></div></div></article>`).join('') : '<div class="trace-empty">No entries match this view yet.</div>'}</div>
    ${traces.length ? `<button class="button small secondary" data-action="ai-review" ${aiBusy ? 'disabled' : ''}>${aiBusy ? 'Shaping your draft…' : 'Shape a review from selected traces'}</button>${ui.reviewDraft ? `<div class="ai-result"><span class="eyebrow">EDITABLE DRAFT · GROQ</span><textarea id="review-draft">${roomEsc(ui.reviewDraft)}</textarea><p>Only the traces you selected were sent. Edit this draft before saving it as your review.</p>${(ui.reviewSources || []).map(id => { const entry = traces.find(item => item.id === id); return entry ? `<small class="review-source">Source: ${roomEsc(entry.book.title)}${entry.page ? ` · p. ${roomEsc(entry.page)}` : ''}</small>` : ''; }).join('')}<label class="review-target">Save review to<select id="review-draft-book">${db.books.map(book => `<option value="${roomEsc(book.id)}" ${ui.reviewBookId === book.id ? 'selected' : ''}>${roomEsc(book.title)}</option>`).join('')}</select></label><button class="button small" data-action="copy-draft">Continue in book review</button></div>` : ''}` : ''}</div></div>`;
}

function renderCollectionModal(collection = {}) {
  const data = { id: collection.id || crypto.randomUUID(), title: collection.title || '', description: collection.description || '', bookIds: collection.bookIds || [], privacy: 'private' };
  openModal(data.title ? 'Edit collection' : 'New collection', 'A personal space for books you choose.', `<form id="collection-form" data-id="${roomEsc(data.id)}"><div class="field"><label for="collection-title">Collection name</label><input id="collection-title" class="input" required maxlength="70" value="${roomEsc(data.title)}" placeholder="Books for the long way home"></div><div class="field"><label for="collection-description">A note about this collection</label><textarea id="collection-description" class="compact" maxlength="300" placeholder="What brings these books together?">${roomEsc(data.description)}</textarea></div><div class="field"><label>Choose books</label><div class="collection-book-picker">${db.books.map(book => `<label><input type="checkbox" name="collectionbook" value="${roomEsc(book.id)}" ${data.bookIds.includes(book.id) ? 'checked' : ''}>${miniCover(book)}<span>${roomEsc(book.title)}</span></label>`).join('') || '<span class="legal-small">Add books to your library first.</span>'}</div><small class="legal-small">After saving, arrange the order from the collection page.</small></div><div class="field"><label for="collection-privacy">Privacy</label><select id="collection-privacy" disabled><option value="private" selected>Private · only in this browser</option></select></div><div class="modal-actions"><button type="button" class="button secondary" data-action="close-modal">Cancel</button><button class="button">Save collection</button></div></form>${collection.id ? `<div class="modal-actions"><button class="button small danger" data-action="delete-collection" data-id="${roomEsc(collection.id)}">Delete collection</button></div>` : ''}`);
}

function renderConnectionModal() {
  openModal('Connect two books', 'Add a line, and say why these books belong together.', `<form id="connection-form"><div class="field"><label for="connection-from">First book</label><select id="connection-from" name="from" required>${db.books.map(book => `<option value="${roomEsc(book.id)}">${roomEsc(book.title)}</option>`).join('')}</select></div><div class="field"><label for="connection-to">Second book</label><select id="connection-to" name="to" required>${db.books.map((book, index) => `<option value="${roomEsc(book.id)}" ${index === 1 ? 'selected' : ''}>${roomEsc(book.title)}</option>`).join('')}</select></div><div class="field"><label for="connection-why">Your reason</label><textarea id="connection-why" name="why" required maxlength="600" placeholder="They both made me think about…"></textarea></div><div class="modal-actions"><button type="button" class="button secondary" data-action="close-modal">Cancel</button><button class="button">Save connection</button></div></form>`, true);
}

async function callGroq(action, prompt, items) {
  aiBusy = true;
  render();
  try {
    const response = await fetch('/api/ai', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action, prompt, items })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'AI request failed.');
    return data.text || '';
  } finally {
    aiBusy = false;
  }
}

function renderReadingRoomApp() {
  applyTheme();
  roomNav();
  oldRender();
  if (ui.view === 'home' || ui.view === 'room') {
    ui.view = 'room';
    screen.innerHTML = readingRoom();
  } else if (ui.view === 'collections') screen.innerHTML = renderCollections();
  else if (ui.view === 'map') screen.innerHTML = renderMap();
  else if (ui.view === 'journal') screen.innerHTML = renderJournalRoom();
  if (ui.view === 'profile') {
    const grid = screen.querySelector('.profile-grid');
    if (grid && !grid.querySelector('#theme-choice')) grid.insertAdjacentHTML('afterbegin', `<section class="settings-card"><h3>Reading room appearance</h3><p>Choose a light or dark page, or follow your device setting.</p><div class="field"><label for="theme-choice">Theme</label><select id="theme-choice"><option value="system" ${db.prefs.theme === 'system' ? 'selected' : ''}>Use device setting</option><option value="light" ${db.prefs.theme === 'light' ? 'selected' : ''}>Light</option><option value="dark" ${db.prefs.theme === 'dark' ? 'selected' : ''}>Dark</option></select></div></section>`);
    if (grid && !grid.querySelector('#groq-status')) grid.insertAdjacentHTML('beforeend', `<section class="settings-card full"><h3>Groq writing assist</h3><p>AI tools only send your notes after you choose a search, connection suggestion, or review draft. The Groq key belongs on the Node server and must never go in browser code.</p><div class="setting-row"><div><strong>Service status</strong><small id="groq-status">${roomEsc(ui.groqStatus)}</small></div><a class="source-link" href="https://console.groq.com/docs/quickstart" target="_blank" rel="noreferrer">Groq setup ↗</a></div></section>`);
  }
  document.querySelectorAll('[data-nav]').forEach(button => button.classList.toggle('active', button.dataset.nav === ui.view || (ui.view === 'home' && button.dataset.nav === 'room')));
  const count = document.getElementById('nav-count');
  if (count) count.textContent = db.books.length;
}

window.render = renderReadingRoomApp;

setView = function (view) {
  if (view === 'add') { newBook(); return; }
  ui.view = view;
  if (view !== 'collections') delete ui.collectionId;
  ui.discoverResults = null;
  render();
  window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
};

function activateBookTab(tab) {
  const body = document.querySelector('#modal-layer .modal-body');
  if (!body) return;
  activeBookTab = tab;
  body.querySelector('#book-form')?.toggleAttribute('hidden', tab !== 'overview');
  body.querySelector('[data-book-panel="traces"]')?.toggleAttribute('hidden', tab !== 'traces');
  body.querySelector('[data-book-panel="connections"]')?.toggleAttribute('hidden', tab !== 'connections');
  body.querySelectorAll('[data-book-tab]').forEach(button => {
    const selected = button.dataset.bookTab === tab;
    button.classList.toggle('active', selected);
    button.setAttribute('aria-selected', String(selected));
  });
}

openBook = function (id) {
  oldOpenBook(id);
  const book = byId(id);
  const body = document.querySelector('#modal-layer .modal-body');
  if (!book || !body) return;
  activeBookTab = 'overview';
  const notePanel = [...body.querySelectorAll('.modal-section')].find(panel => panel.querySelector('h3')?.textContent.includes('Your notes and passages'));
  if (notePanel) notePanel.dataset.bookPanel = 'traces';
  const related = db.connections.filter(connection => connection.from === id || connection.to === id);
  body.insertAdjacentHTML('afterbegin', `<div class="book-tabs" role="tablist" aria-label="Book details"><button type="button" role="tab" data-book-tab="overview" aria-selected="true" class="active">Overview</button><button type="button" role="tab" data-book-tab="traces" aria-selected="false">Traces</button><button type="button" role="tab" data-book-tab="connections" aria-selected="false">Connections</button></div>`);
  body.insertAdjacentHTML('beforeend', `<section class="modal-section" data-book-panel="connections" hidden><span class="eyebrow">YOUR READING MAP</span><h3>Connections</h3>${related.length ? `<div class="connection-list">${related.map(connectionRow).join('')}</div>` : '<p class="legal-small">No connections yet. A connection needs your own reason to belong here.</p>'}<button type="button" class="button small secondary" data-action="new-connection">Connect books</button></section>`);
  activateBookTab('overview');
};

function moveCollectionBook(collectionId, bookId, step) {
  const collection = db.collections.find(item => item.id === collectionId);
  if (!collection) return;
  const order = (collection.bookIds || []).slice();
  const index = order.indexOf(bookId);
  const next = index + step;
  if (index < 0 || next < 0 || next >= order.length) return;
  [order[index], order[next]] = [order[next], order[index]];
  collection.bookIds = order;
  collection.updatedAt = new Date().toISOString();
  persist();
  render();
}

document.addEventListener('click', async event => {
  const nav = event.target.closest('[data-nav]');
  if (nav) {
    event.preventDefault();
    event.stopImmediatePropagation();
    setView(nav.dataset.nav);
    return;
  }
  const tab = event.target.closest('[data-book-tab]');
  if (tab) { activateBookTab(tab.dataset.bookTab); return; }
  const action = event.target.closest('[data-action]');
  if (!action) return;
  const id = action.dataset.id;
  if (action.dataset.action === 'room-add') { event.stopImmediatePropagation(); newBook(); }
  else if (action.dataset.action === 'new-collection') { event.stopImmediatePropagation(); renderCollectionModal(); }
  else if (action.dataset.action === 'open-collection') { event.stopImmediatePropagation(); ui.collectionId = id; ui.view = 'collections'; render(); }
  else if (action.dataset.action === 'collection-back') { event.stopImmediatePropagation(); delete ui.collectionId; render(); }
  else if (action.dataset.action === 'edit-collection') { event.stopImmediatePropagation(); const collection = db.collections.find(item => item.id === id); if (collection) renderCollectionModal(collection); }
  else if (action.dataset.action === 'move-collection-book') { event.stopImmediatePropagation(); moveCollectionBook(id, action.dataset.bookId, Number(action.dataset.step)); }
  else if (action.dataset.action === 'collection-mode') { event.stopImmediatePropagation(); collectionMode = action.dataset.mode; render(); }
  else if (action.dataset.action === 'map-mode') { event.stopImmediatePropagation(); mapMode = action.dataset.mode; render(); }
  else if (action.dataset.action === 'new-connection') { event.stopImmediatePropagation(); if (db.books.length < 2) toast('Add two books before connecting them.'); else renderConnectionModal(); }
  else if (action.dataset.action === 'delete-connection') { event.stopImmediatePropagation(); db.connections = db.connections.filter(connection => connection.id !== id); persist(); render(); }
  else if (action.dataset.action === 'delete-collection') { event.stopImmediatePropagation(); db.collections = db.collections.filter(collection => collection.id !== id); delete ui.collectionId; persist(); closeModal(); render(); toast('Collection removed.'); }
  else if (action.dataset.action === 'ai-review') {
    event.stopImmediatePropagation();
    const ids = [...document.querySelectorAll('input[name="ai-trace"]:checked')].map(input => input.value);
    if (!ids.length) { toast('Choose one or more notes or quotes first.'); return; }
    const selected = noteEntries().filter(entry => ids.includes(entry.id));
    const items = selected.map(entry => ({ id: entry.id, title: entry.book.title, text: entry.text, page: entry.page }));
    try {
      ui.reviewDraft = await callGroq('review', 'Shape a concise, editable review draft from only these selected traces. Cite source IDs in brackets after the thoughts they support.', items);
      ui.reviewSources = ids;
      ui.reviewBookId = selected[0]?.book.id || '';
      render();
    } catch (error) { toast(error.message, true); render(); }
  } else if (action.dataset.action === 'copy-draft') {
    event.stopImmediatePropagation();
    const bookId = document.getElementById('review-draft-book')?.value || '';
    if (!bookId) { toast('Choose a book for this review.', true); return; }
    ui.reviewBookId = bookId;
    openBook(bookId);
    activateBookTab('overview');
    const input = document.getElementById('edit-review');
    if (input) { input.value = ui.reviewDraft || ''; input.dispatchEvent(new Event('input', { bubbles: true })); }
  }
});

document.addEventListener('change', event => {
  if (event.target.id === 'theme-choice') {
    db.prefs.theme = event.target.value;
    persist();
    applyTheme();
    toast('Appearance saved.');
  }
  if (event.target.id === 'journal-book-filter') { ui.roomJournalBookId = event.target.value; render(); }
  if (event.target.id === 'journal-type-filter') { ui.roomJournalType = event.target.value; render(); }
});

document.addEventListener('submit', async event => {
  const form = event.target;
  if (form.id === 'collection-form') {
    event.preventDefault();
    const collection = db.collections.find(item => item.id === form.dataset.id) || { id: form.dataset.id, bookIds: [], privacy: 'private', createdAt: new Date().toISOString() };
    const oldOrder = collection.bookIds || [];
    const selectedIds = [...form.querySelectorAll('input[name="collectionbook"]:checked')].map(input => input.value);
    collection.title = form.querySelector('#collection-title').value.trim();
    collection.description = form.querySelector('#collection-description').value.trim();
    collection.bookIds = [...oldOrder.filter(bookId => selectedIds.includes(bookId)), ...selectedIds.filter(bookId => !oldOrder.includes(bookId))];
    collection.updatedAt = new Date().toISOString();
    if (!db.collections.includes(collection)) db.collections.unshift(collection);
    persist(); closeModal(); render(); toast('Collection saved.');
  } else if (form.id === 'connection-form') {
    event.preventDefault();
    const first = form.elements.from.value;
    const second = form.elements.to.value;
    if (first === second) { toast('Choose two different books.', true); return; }
    db.connections.push({ id: crypto.randomUUID(), from: first, to: second, why: form.elements.why.value.trim(), createdAt: new Date().toISOString(), source: 'reader' });
    persist(); closeModal(); render(); toast('Connection saved.');
  } else if (form.id === 'map-filter-form') {
    event.preventDefault();
    ui.mapFilters = { collection: form.elements.collection.value, period: form.elements.period.value, tag: form.elements.tag.value, query: form.elements.query.value };
    render();
  } else if (form.id === 'ai-notes-form') {
    event.preventDefault();
    const prompt = form.elements.prompt.value.trim();
    const items = noteEntries().map(entry => ({ id: entry.id, title: entry.book.title, text: entry.text, page: entry.page }));
    if (!items.length) { toast('Save a note or quote before searching your margins.'); return; }
    try {
      ui.notesAnswer = await callGroq('notes-search', prompt, items);
      ui.noteSources = [...ui.notesAnswer.matchAll(/\[([^\]]+)\]/g)].map(match => match[1]);
      render();
    } catch (error) { toast(error.message, true); render(); }
  } else if (form.id === 'ai-map-form') {
    event.preventDefault();
    const ids = [...form.querySelectorAll('input[name="mapbook"]:checked')].map(input => input.value);
    if (ids.length < 2) { toast('Select at least two books with saved notes first.'); return; }
    const selected = noteEntries().filter(entry => ids.includes(entry.book.id));
    if (!selected.length) { toast('Those books do not have saved notes yet.'); return; }
    const items = selected.map(entry => ({ id: entry.id, title: entry.book.title, text: entry.text, page: entry.page }));
    try {
      aiMapResult = await callGroq('connections', 'Suggest possible connections between the selected books based only on these traces. Cite the source note IDs in brackets.', items);
      aiMapSources = [...aiMapResult.matchAll(/\[([^\]]+)\]/g)].map(match => match[1]);
      render();
    } catch (error) { toast(error.message, true); render(); }
  }
});

// Start in the Reading Room and persist its expanded private data model.
ui.view = 'room';
persist();
render();
fetch('/api/status').then(response => response.json()).then(status => {
  ui.groqStatus = status.aiConfigured ? 'Ready · Groq is configured on this server.' : 'Not configured · set GROQ_API_KEY on the Node server.';
  const target = document.getElementById('groq-status');
  if (target) target.textContent = ui.groqStatus;
}).catch(() => {
  ui.groqStatus = 'Node API not detected · AI needs the Kathaquill server, not static hosting.';
  const target = document.getElementById('groq-status');
  if (target) target.textContent = ui.groqStatus;
});
