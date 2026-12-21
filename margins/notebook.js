/* Read only rendered notebook elements. Never read the full book or private app storage. */
({
  books() {
    return [...document.querySelectorAll('.kp-notebook-library-each-book')].map(el => ({
      asin: el.id || el.getAttribute('data-asin') || '',
      title: el.querySelector('h2, h3, .kp-notebook-book-title')?.textContent.trim() || '',
      author: el.querySelector('p, .kp-notebook-book-author')?.textContent.trim() || ''
    })).filter(b => /^[A-Za-z0-9]{10}$/.test(b.asin) && b.title);
  },
  annotations() {
    const text = (parent, selector) => parent.querySelector(selector)?.textContent.trim() || '';
    const rows = [...document.querySelectorAll('#kp-notebook-annotations .kp-notebook-row-separator')];
    return rows.map(el => {
      const highlight = el.querySelector('span[id^="highlight"], .kp-notebook-highlight');
      const note = el.querySelector('span[id^="note"], .kp-notebook-note');
      const header = text(el, '[id^="annotationHighlightHeader"]');
      const rawId = el.getAttribute('data-annotation-id') || el.id || (highlight?.id || '').replace(/^highlight[-_:]?/, '');
      return {
        source_id: rawId && !['highlight','note'].includes(rawId) ? rawId : '',
        location: el.querySelector('[id="kp-annotation-location"]')?.value || header,
        highlight: highlight?.textContent.trim() || '',
        note: note?.textContent.trim() || '',
        color: (header.match(/\b(yellow|pink|blue|orange)\b/i) || [,''])[1].toLowerCase()
      };
    }).filter(r => r.highlight || r.note);
  },
  more() {
    const token = document.querySelector('.kp-notebook-annotations-next-page-start, #kp-notebook-annotations-next-page-start');
    return !!(token && (token.value || token.getAttribute('value') || '').trim());
  },
  selected() {
    return document.querySelector('#kp-notebook-annotations-asin')?.value || '';
  },
  scroll() {
    const pane = document.querySelector('#kp-notebook-annotations');
    pane?.lastElementChild?.scrollIntoView({block:'end'});
    for(let p=pane;p;p=p.parentElement) {
      if(p.scrollHeight>p.clientHeight+10) p.scrollTop=p.scrollHeight;
    }
    window.scrollTo(0,document.body.scrollHeight);
    const previous = document.querySelector('#kp-notebook-annotations');
    const next = previous?.querySelector('button[aria-label="Next page"], a[aria-label="Next page"], button[aria-label="Load more"]');
    if(next && !next.disabled) next.click();
  }
})
