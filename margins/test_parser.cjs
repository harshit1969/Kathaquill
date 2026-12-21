const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const text = (t, id='') => ({textContent:t,id});
const book = {id:'B000000001',getAttribute:()=>null,querySelector:s=>s.includes('h2')?text('Sample book'):text('Sample author')};
const highlight=text('An example passage.','highlight-example-annotation');
const note=text('My reflection','note-example-annotation');
const row={id:'',getAttribute:()=>null,querySelector(s){
  if(s.includes('span[id^="highlight"]')) return highlight;
  if(s.includes('span[id^="note"]')) return note;
  if(s.includes('annotationHighlightHeader')) return text('Yellow highlight');
  if(s.includes('kp-annotation-location')) return {value:'42'};
  return null;
}};
const document={
 querySelectorAll:s=>s.includes('each-book')?[book]:[row],
 querySelector:s=>s.includes('annotations-asin')?{value:'B000000001'}:null,
};
const parser=vm.runInNewContext(fs.readFileSync(__dirname+'/notebook.js','utf8'),{document});
const clean=v=>JSON.parse(JSON.stringify(v));
assert.deepEqual(clean(parser.books()),[{asin:'B000000001',title:'Sample book',author:'Sample author'}]);
assert.deepEqual(clean(parser.annotations()),[{source_id:'example-annotation',location:'42',highlight:'An example passage.',note:'My reflection',color:'yellow'}]);
assert.equal(parser.selected(),'B000000001');
assert.equal(parser.more(),false);
console.log('Notebook parser fixture passed');
