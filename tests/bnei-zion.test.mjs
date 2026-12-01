import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import '../src/core.js';
const C=globalThis.LectureCore;
const read=(name)=>JSON.parse(readFileSync(new URL('../src/'+name,import.meta.url),'utf8'));
const session=C.validate(read('bnei-zion.json'));
const visual=C.validate(read('bnei-zion-3.json'));
const merom=C.validate(read('merom-golan.json'));
const safety=C.validate(read('inbal-safety.json'));
const workshop=C.validate(read('golan.json'));
const lecture=C.validate(read('content.json'));
const shown=session.slides.filter(s=>C.isShown(s));

/* Three talks now share one stage, and the browser keeps each presenter copy
   under its document's id: two ids that match hand one deck the other's
   slides, in front of a room. */
test('every deck is its own document',()=>{
  const ids=[session.documentId,visual.documentId,merom.documentId,safety.documentId,
    workshop.documentId,lecture.documentId];
  assert.equal(new Set(ids).size,6,'two decks share a documentId');
  for(const id of ids) assert.ok(id.length>0);
  assert.equal(shown.length,29);
  assert.equal(visual.slides.filter(s=>C.isShown(s)).length,30);
  assert.equal(merom.slides.filter(s=>C.isShown(s)).length,30);
  assert.equal(safety.slides.filter(s=>C.isShown(s)).length,36);
});

/* The prompts are the thing the room was promised: a demo slide keeps its
   prompt off the screen and offers it for copying, so a demo without one is a
   slide that silently promises nothing. */
test('every ready-made prompt is actually there',()=>{
  const marks=JSON.parse(readFileSync(new URL('../assets/tool-marks.json',import.meta.url),'utf8'));
  const known=new Set(Object.values(marks).map(m=>m.picture));
  const demos=[...shown,...visual.slides,...merom.slides,...safety.slides]
    .filter(s=>C.isShown(s)&&s.type==='demo');
  assert.ok(demos.length>=4,`only ${demos.length} prompt slides`);
  for(const s of demos){
    assert.ok(s.prompt.trim().length>120,`${s.id} carries no real prompt`);
    /* Ideogram and Flow have no rasterised mark, so those slides name the tool
       in text rather than carry a drawing of somebody's logo. */
    if(s.mark) assert.ok(known.has(s.mark),`${s.id} carries a mark that is not in the manifest`);
    assert.match(s.link,/^https:\/\//,`${s.id} has no openable link`);
    assert.ok(s.tool.trim().length>0,`${s.id} does not name its tool`);
  }
});

/* A note is what the presenter reads while the room reads the slide. */
test('every slide carries a presenter note',()=>{
  for(const s of [...session.slides,...visual.slides,...merom.slides,...safety.slides]){
    assert.ok(s.note.trim().length>0,`${s.id} has no note`);
    assert.ok(s.note.length<=500,`${s.id} note is over the limit`);
    assert.ok(/[.?!]$/.test(s.note.trim()),`${s.id} note ends mid-sentence`);
  }
});

/* The arc moves in acts, and no transition may become the default. */
test('each session keeps its tonal and motion variety',()=>{
  for(const [deck,name] of [[session,'session two'],[visual,'session three'],
    [merom,'the Claude workshop'],[safety,'the safety workshop']]){
    const stage=deck.slides.filter(s=>C.isShown(s));
    const tally=(key)=>stage.reduce((t,s)=>({...t,[s[key]]:(t[s[key]]??0)+1}),{});
    const transitions=tally('transition');
    assert.equal(Object.keys(transitions).length,6,`${name}: a transition is unused`);
    for(const [t,n] of Object.entries(transitions))
      assert.ok(n<=stage.length/3,`${name}: ${t} is on ${n} of ${stage.length} slides`);
    const palettes=tally('palette');
    assert.equal(palettes.violet,2,`${name}: violet marks the two human moments`);
    /* `steel` is the colour draining out, so a deck earns one only when it has
       a moment that breaks. The Claude workshop has none and carries none. */
    assert.ok((palettes.steel??0)<=1,`${name}: steel is on ${palettes.steel} slides`);
  }
});

/* Same drift as the workshop's: a re-rendered diagram that was never
   re-embedded leaves the deck showing the old picture, and it looks exactly
   like the new one until someone reads it. */
test('every diagram on a slide is the one its source produced',()=>{
  const made=JSON.parse(readFileSync(new URL('../assets/diagrams.json',import.meta.url),'utf8'));
  const known=new Map(Object.entries(made).map(([name,d])=>[d.picture,name]));
  let found=0;
  for(const s of [...session.slides,...visual.slides,...merom.slides,...safety.slides]){
    if(s.type!=='image'||!s.picture) continue;
    found++;
    assert.ok(known.has(s.picture),`slide ${s.id} carries a picture no diagram source produced`);
    assert.ok(s.alt.trim().length>0,`slide ${s.id} has no alt text`);
  }
  assert.ok(found>=20,`only ${found} diagram slides`);
});

/* The safety workshop is projected in front of people who write real
   investigations, and the deck is on the open web: nothing on a slide may
   carry what the workshop itself teaches them to delete. */
test('the safety workshop shows no identifying detail',()=>{
  const text=JSON.stringify(safety.slides.map(s=>({...s,picture:'',mark:'',objects:s.objects.map(o=>({...o,picture:''}))})));
  for(const banned of ['קוגן','בן 74','בן 78','16.04','19.05','05.06','25.05'])
    assert.ok(!text.includes(banned),`the safety deck carries "${banned}"`);
  const demos=safety.slides.filter(s=>s.type==='demo');
  assert.ok(demos.filter(s=>C.isShown(s)).length>=5);
  /* Perplexity searches the web rather than a notebook's sources, so its
     prompts ask for a link per claim instead of opening with the sources. */
  const search=demos.filter(s=>C.isShown(s)&&s.tool==='Perplexity');
  assert.ok(search.length>=3,'the source-finding slides are missing');
  for(const s of search){
    assert.equal(s.link,'https://www.perplexity.ai');
    assert.match(s.prompt,/קישור/,`${s.id} does not ask for a link to the source`);
  }
  const asks=demos.filter(s=>C.isShown(s)&&s.id!=='i-video'&&s.tool!=='Perplexity');
  assert.ok(asks.length>=4,'the prompt check examined nothing');
  for(const s of asks){
    assert.match(s.prompt,/^במקורות יש/,`${s.id} prompt does not open with its context`);
    assert.doesNotMatch(s.prompt,/^אתה /,`${s.id} prompt still tells the tool who it is`);
  }
  /* The room is taught to clean before uploading, so no shown exercise may
     upload a document in order to ask what identifying detail it holds. */
  for(const s of asks)
    assert.doesNotMatch(s.prompt,/פרטים מזהים/,`${s.id} asks the tool to find identifying detail`);
  /* Every practice slide says, in its emphasised line, which file goes up. */
  const practice=[...demos.filter(s=>C.isShown(s)&&s.id!=='i-tomorrow'&&(s.tool!=='Perplexity'||s.upload)),safety.slides.find(s=>s.id==='i-practice')];
  for(const s of practice){
    /* The field, not a free object: a pinned box stays put while the
       headline above it wraps, and the two collided on a narrower screen. */
    assert.match(s.upload,/^(מעלים|מקור):/,`${s.id} does not say which file to upload`);
    assert.match(s.upload,/\d\d/,`${s.id} names its file without the folder's number`);
    assert.ok(!s.objects.some(o=>o.type==='text'&&/^(מעלים|מקור):/.test(o.text)),`${s.id} still pins its upload line`);
  }
});

/* The folder code is read back by tools/check-qr.mjs; this holds that the
   slide carries that same code and opens the same folder. */
test('the safety workshop folder code is the one that was verified',()=>{
  const codes=JSON.parse(readFileSync(new URL('../assets/qr-workshops.json',import.meta.url),'utf8'));
  const code=codes['inbal-drive'];
  const slide=safety.slides.find(s=>s.id==='i-qr-folder');
  assert.ok(C.isShown(slide));
  const picture=slide.objects.find(o=>o.type==='image');
  assert.equal(picture.picture,code.picture);
  assert.equal(picture.link,code.url);
  assert.equal(slide.link,code.url);
});
