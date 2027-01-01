// node --test tests/engine.test.cjs
// Observe actual draw commands without a browser. The canvas double does not
// rasterize paths; a small synthetic alpha mask supplies the dissolve samples.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

globalThis.Path2D = class {
  constructor(path) {
    assert.ok(typeof path === 'string' && path.startsWith('M'));
    this.path = path;
  }
};
globalThis.window = {devicePixelRatio: 2};
globalThis.document = {createElement: () => surface()};
require('../core.js');
require('../qr.js');
require('../motion.js');
require('../engine.js');

const at = Date.UTC(2027, 0, 1, 11, 27);
const base = {at, zone:'Asia/Tokyo', url:'https://example.org/one', effect:'particles', duration:15};
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-6, `${a} != ${b}`);
function surface(width = 340) {
  const stack = [];
  const ctx = {
    frames: 0, rects: [], arcs: [], paths: [], polygons: 0, globalAlpha: 1,
    sx: 1, sy: 1, dx: 0, dy: 0,
    save() {
      const {sx,sy,dx,dy,fillStyle,globalAlpha} = this;
      stack.push({sx,sy,dx,dy,fillStyle,globalAlpha});
    },
    restore() { assert.ok(stack.length); Object.assign(this, stack.pop()); },
    setTransform(sx,b,c,sy,dx,dy) {
      assert.equal(b,0); assert.equal(c,0);
      Object.assign(this, {sx,sy,dx,dy});
    },
    translate(x,y) { this.dx += x*this.sx; this.dy += y*this.sy; },
    scale(x,y) { this.sx *= x; this.sy *= y; },
    xy(x,y) {
      const point = {x:this.dx+x*this.sx, y:this.dy+y*this.sy};
      assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y));
      assert.ok(this.globalAlpha >= 0 && this.globalAlpha <= 1);
      return point;
    },
    beginPath() {}, stroke() {}, clip() {}, rect() {}, closePath() {},
    moveTo(x,y) { this.xy(x,y); this.polygons++; },
    lineTo(x,y) { this.xy(x,y); },
    createRadialGradient() { return {addColorStop(){}}; },
    createLinearGradient() { return {addColorStop(){}}; },
    arc(x,y,r) {
      this.arcs.push({...this.xy(x,y), r:r*this.sx});
    },
    fill(path) {
      if (!path) return;
      assert.ok(path instanceof Path2D);
      this.paths.push({...this.xy(0,0), scale:this.sx,
        logo:TimeMotion.logos.indexOf(path.path), alpha:this.globalAlpha});
    },
    fillRect(x,y,w,h) {
      if (this.fillStyle === '#fff') {
        this.frames++;
        this.rects = []; this.arcs = []; this.paths = []; this.polygons = 0;
      }
      this.rects.push({...this.xy(x,y), w:w*this.sx, h:h*this.sy,
        color:this.fillStyle, alpha:this.globalAlpha});
    },
    getImageData(x,y,w,h) {
      const data = new Uint8ClampedArray(4*w*h);
      for (let i=2;i<w;i+=4) data[4*(62*w+i)+3] = 255;
      return {data};
    }
  };
  return {ctx, cssWidth:width, getContext:() => ctx,
    getBoundingClientRect() { return {width:this.cssWidth}; }};
}
function setup(config=base,width) {
  const canvas = surface(width);
  const engine = TimeEngine.create(canvas);
  engine.configure(config);
  return {canvas,engine,g:canvas.ctx};
}
const logos = g => g.paths.filter(p => p.logo >= 0);
function checkClock(g) {
  assert.equal(g.rects.length, 1);
  assert.ok(g.paths.filter(p => p.logo < 0).length >= 14); // date and time
  assert.deepEqual(logos(g).map(p => p.logo), [1,2]);
  assert.ok(g.arcs.length > 6);
}
function checkLive(canvas,url) {
  const m = TimeQR.art(url), n = m.length, g = canvas.ctx;
  const [bg,...black] = g.rects;
  assert.equal(canvas.height, Math.round(1.25*canvas.width));
  assert.deepEqual(bg,{x:0,y:0,w:canvas.width,h:canvas.height,color:'#fff',alpha:1});
  assert.equal(g.polygons,0);
  assert.ok(black.length > 0);
  // Recover the grid from the actual paint commands, without assuming a
  // particular size, origin or backing-store pixel ratio.
  const unit = black[0].w;
  const left = Math.min(...black.map(r=>r.x)), top = Math.min(...black.map(r=>r.y));
  assert.ok(Number.isInteger(unit) && unit > 0);
  for (const gap of [left,top,canvas.width-left-n*unit,canvas.height-top-n*unit]) {
    assert.ok(gap >= 4*unit, 'quiet zone must be at least four modules');
  }
  const seen = Array.from({length:n}, () => Array(n).fill(false));
  for (const r of black) {
    assert.equal(r.color,'#000');
    assert.equal(r.alpha,1);
    assert.ok([r.x,r.y,r.w,r.h].every(Number.isInteger));
    assert.ok(r.w===unit && r.h===unit);
    const x=(r.x-left)/unit, y=(r.y-top)/unit;
    assert.ok([x,y].every(i=>Number.isInteger(i) && i>=0 && i<n));
    assert.equal(seen[y][x],false);
    seen[y][x]=true;
  }
  assert.deepEqual(seen,m);
  // The date remains in the top margin. Each date glyph fits within
  // 60 local units of its baseline in the measured film contours.
  const date = g.paths.filter(p=>p.logo < 0);
  assert.equal(date.length,8);
  for (const p of date) assert.ok(p.y+60*p.scale <= top-4*unit);
  const circles = g.arcs.filter(a=>a.y>top);
  const marks = logos(g);
  if(n!==41) {
    assert.equal(marks.length,0); assert.equal(circles.length,0);
  } else {
    const expected = [[20.5,16.75,3.4],[16.625,23.75,2.8],[24.375,23.75,2.8]];
    assert.equal(circles.length,3);
    assert.deepEqual(marks.map(p=>p.logo),[0,1,2]);
    expected.forEach(([x,y,r],i)=>{
      near((marks[i].x-left)/unit,x); near((marks[i].y-top)/unit,y);
      near(circles[i].x,marks[i].x); near(circles[i].y,marks[i].y);
      near(circles[i].r/unit,r);
      assert.equal(marks[i].alpha,1);
    });
  }
}

test('clock, dawn, approaching markers and their meeting at the bottom',()=>{
  const {engine,g} = setup();
  engine.draw(at-36000);
  checkClock(g);
  engine.draw(at-35000);
  assert.ok(g.rects.slice(1).some(r=>typeof r.color==='object'));
  engine.draw(at-5500);
  const heads = g.arcs.filter(a=>a.r===11.8);
  assert.equal(heads.length,2);
  assert.ok(heads[0].x<540 && heads[1].x>540);
  near(heads[0].x+heads[1].x,1080);
  near(heads[0].y,heads[1].y);
  engine.draw(at-5000);
  const joined = g.arcs.filter(a=>a.r===11.8);
  assert.equal(joined.length,1);
  near(joined[0].x,540); near(joined[0].y,981);
});

test('particles replace the clock and both logos fly toward the center',()=>{
  const {engine,g}=setup();
  engine.draw(at-4000);
  const start = logos(g);
  assert.ok(g.polygons>0);
  engine.draw(at-3000);
  assert.ok(g.polygons>100);
  assert.equal(g.paths.filter(p=>p.logo<0).length,8);
  const flying = logos(g);
  assert.equal(flying.length,2);
  assert.ok(flying[0].y < start[0].y && flying[0].x < start[0].x);
  near(flying[0].x+flying[1].x,1080);
  engine.draw(at-1000);
  assert.deepEqual(logos(g).map(p=>p.logo),[0,1,2]);
});

test('the three finder centers are withheld until the exact reveal instant',()=>{
  const {engine,canvas,g}=setup();
  engine.draw(at-1);
  const n=TimeQR.art(base.url).length;
  assert.ok(g.rects.length>100);
  for(const [x,y] of [[3,3],[n-4,3],[3,n-4]]) {
    const cx=212+(x+.5)*656/n, cy=287+(y+.5)*656/n;
    assert.ok(!g.rects.slice(1).some(r=>r.x<=cx && r.y<=cy && r.x+r.w>=cx && r.y+r.h>=cy));
  }
  engine.draw(at);
  checkLive(canvas,base.url);
  const frames=g.frames;
  engine.draw(at+14999);
  assert.equal(g.frames,frames);
  checkLive(canvas,base.url);
  engine.draw(at+15000);
  checkClock(g);
});

test('late arrivals get one final millisecond of QR, then a clock',()=>{
  for(const duration of [15,30,60,120]) {
    const {canvas,engine,g}=setup({...base,duration});
    engine.draw(at+duration*1000-1,false);
    checkLive(canvas,base.url);
    engine.draw(at+duration*1000,false);
    checkClock(g);
  }
});

test('minimal mode and reduced motion skip the sequence and restore the same QR',()=>{
  for (const [effect,motion] of [['minimal',true],['particles',false]]) {
    const {engine,g,canvas}=setup({...base,effect});
    for (const offset of [-35000,-3000,-1]) {
      engine.draw(at+offset,motion);
      checkClock(g); assert.equal(g.polygons,0);
    }
    engine.draw(at,motion);
    checkLive(canvas,base.url);
  }
});

test('changing the motion preference mid-frame invalidates the particle cache',()=>{
  const {engine,g}=setup();
  engine.draw(at-3000,true);
  assert.ok(g.polygons>100);
  engine.draw(at-3000,false);
  checkClock(g); assert.equal(g.polygons,0);
  engine.draw(at-3000,true);
  assert.ok(g.polygons>100);
});

test('indefinite reveal handles resize and URL changes across the logo threshold',()=>{
  const config={...base,duration:0};
  const {canvas,engine,g}=setup(config,180);
  const now=at+86400000;
  for(const len of [58,59,480,25]) {
    const url='https://example.org/'.padEnd(len,'x');
    engine.configure({...config,url});
    assert.equal(TimeQR.art(url).length===41,len<=58);
    for(const width of [180,313.5,740,1440]) {
      canvas.cssWidth=width;
      engine.draw(now);
      checkLive(canvas,url);
    }
  }
  engine.configure({...config,at:now+60000});
  engine.draw(now);
  checkClock(g);
});

test('hidden, resumed and cleared canvases do not retain a stale reveal',()=>{
  const {engine,g,canvas}=setup(base,0);
  engine.draw(at); assert.equal(g.frames,0);
  canvas.cssWidth=361; engine.draw(at+1000);
  checkLive(canvas,base.url);
  canvas.cssWidth=0; engine.draw(at+15000);
  canvas.cssWidth=361; engine.draw(at+16000);
  checkClock(g);
  engine.draw(at); checkLive(canvas,base.url);
  engine.clear(); engine.draw(at);
  assert.equal(g.rects.length,1);
  assert.equal(g.paths.length,0); assert.equal(g.arcs.length,0);
});
