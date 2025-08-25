// Goldyporter's Pacman — Neon Edition
// Maze, ghosts, power pellets, left-side controls, wider screen
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

// --- Audio FX ---
class FX {
  constructor(){ this.enabled = true; this.ctx = null; }
  _ctx(){ if(!this.ctx) this.ctx = new (window.AudioContext||window.webkitAudioContext)(); return this.ctx; }
  tone(freq=440,dur=0.08,type='square',gain=0.05){
    if(!this.enabled) return;
    const c=this._ctx(); const osc=c.createOscillator(); const g=c.createGain();
    osc.type=type; osc.frequency.value=freq; g.gain.value=gain;
    osc.connect(g).connect(c.destination); osc.start(); osc.stop(c.currentTime + dur);
  }
  pellet(){ this.tone(740,0.05,'square',0.04); }
  power(){ this.tone(320,0.12,'sawtooth',0.07); }
  eat(){ this.tone(520,0.18,'triangle',0.07); }
  hit(){ this.tone(180,0.22,'triangle',0.08); }
  start(){ this.tone(520,0.16,'square',0.06); setTimeout(()=>this.tone(660,0.16),140); }
}
const fx = new FX();

// --- UI Controls ---
const playBtn = document.getElementById('playPause');
const diffSel = document.getElementById('difficulty');
const soundSel = document.getElementById('sound');

let paused = true;
playBtn.addEventListener('click', ()=>{ paused = !paused; playBtn.textContent = paused?'Play':'Pause'; if(!paused) fx.start(); });
document.addEventListener('keydown', (e)=>{ if (e.key===' ') { paused = !paused; playBtn.textContent = paused?'Play':'Pause'; e.preventDefault(); } });

soundSel.addEventListener('change', (e)=>{ fx.enabled = (e.target.value==='on'); });

// Difficulty defaults to easy and resets on death
let difficulty = 'easy';
diffSel.value = 'easy';
diffSel.addEventListener('change', (e)=>{ difficulty = e.target.value; });

// --- HUD ---
let score = 0;
let highScore = parseInt(localStorage.getItem('goldyHighScore')||'0',10);
let lives = 3;
document.getElementById('score').textContent = 'Score: ' + score;
document.getElementById('highScore').textContent = 'High: ' + highScore;
document.getElementById('lives').textContent = 'Lives: ' + lives;

// --- Maze Layout (custom neon) ---
const TILE = 32; // 21x20 logical space (canvas 672x640)
const GRID_W = 21;
const GRID_H = 20;

// Legend: W=wall, .=pellet, o=power, P=pacman start, G=ghost spawn, ' ' empty
const LEVEL = [
"WWWWWWWWWWWWWWWWWWWWW",
"W....W....WWW....W..W",
"W.WW.W.WW.W.WW.W.WW.W",
"W.o..W..........W..oW",
"WWW.WW.WWWWWWWW.WW.WW",
"W...W....W....W.....W",
"W.W.W.WW.WW.WW.W.WW.W",
"W.W...W..o..W...W...W",
"W.WWW.WWWWWWWW.WWWW.W",
"W....W....G....W....W",
"W.WWW.WWWPWWWW.WWW.WW",
"W...W....G....W.....W",
"W.WWW.WWWWWWWW.WWWW.W",
"W.W...W..o..W...W...W",
"W.W.W.WW.WW.WW.W.WW.W",
"W.....W...W...W.....W",
"W.WWW.WWWWWWWWW.WWW.W",
"W.o..W..........W..oW",
"W.WW.W.WW.W.WW.W.WW.W",
"WWWWWWWWWWWWWWWWWWWWW"
];

const walls = [];
const pellets = [];
const powers = [];
const spawns = [];
let pacStart = {x: TILE*10.5, y: TILE*10};

for (let y=0; y<GRID_H; y++){
  for (let x=0; x<GRID_W; x++){
    const c = LEVEL[y][x];
    const px = x*TILE + TILE/2;
    const py = y*TILE + TILE/2;
    if (c==='W') walls.push({x,y});
    if (c==='.'){ pellets.push({x:px, y:py, eaten:false}); }
    if (c==='o'){ powers.push({x:px, y:py, eaten:false}); }
    if (c==='P'){ pacStart = {x:px, y:py}; }
    if (c==='G'){ spawns.push({x:px, y:py}); }
  }
}

// --- Entities ---
const pac = { x: pacStart.x, y: pacStart.y, r: 12, dir:{x:0,y:0}, wants:{x:0,y:0}, speed: 2.2 };
const ghosts = [
  { x:(spawns[0]?.x||TILE*10.5), y:(spawns[0]?.y||TILE*9), r:12, dir:{x:1,y:0}, color:'#ff4d6d', state:'normal', fright:0 },
  { x:(spawns[1]?.x||TILE*9), y:(spawns[1]?.y||TILE*9), r:12, dir:{x:-1,y:0}, color:'#ffa6ff', state:'normal', fright:0 },
  { x:(spawns[2]?.x||TILE*12), y:(spawns[2]?.y||TILE*9), r:12, dir:{x:0,y:-1}, color:'#5df0ff', state:'normal', fright:0 },
  { x:(spawns[3]?.x||TILE*11), y:(spawns[3]?.y||TILE*9), r:12, dir:{x:0,y:1}, color:'#ffb34d', state:'normal', fright:0 },
];

// --- Helpers ---
function isWallPx(px,py){
  const x = Math.floor(px / TILE);
  const y = Math.floor(py / TILE);
  if (x<0||y<0||x>=GRID_W||y>=GRID_H) return true;
  return LEVEL[y][x]==='W';
}

function canMove(ent, dx, dy){
  const nx = ent.x + dx, ny = ent.y + dy;
  const r = ent.r - 2;
  const pts = [
    {x: nx - r, y: ny - r},
    {x: nx + r, y: ny - r},
    {x: nx - r, y: ny + r},
    {x: nx + r, y: ny + r},
  ];
  for (const p of pts){ if (isWallPx(p.x, p.y)) return false; }
  return true;
}

function ghostBaseSpeed(){
  if (difficulty==='easy') return 0.85;
  if (difficulty==='hard') return 1.35;
  return 1.05;
}
function chaseBias(){
  if (difficulty==='easy') return 0.22;
  if (difficulty==='hard') return 0.6;
  return 0.4;
}

// --- Drawing ---
function drawGridGlow(){
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 1;
  for (let x=0;x<=GRID_W;x++){ ctx.beginPath(); ctx.moveTo(x*TILE, 0); ctx.lineTo(x*TILE, canvas.height); ctx.stroke(); }
  for (let y=0;y<=GRID_H;y++){ ctx.beginPath(); ctx.moveTo(0, y*TILE); ctx.lineTo(canvas.width, y*TILE); ctx.stroke(); }
  ctx.restore();
}

function drawWalls(){
  ctx.save();
  // glow layer
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(58,168,255,0.25)';
  for (const w of walls){
    const x = w.x*TILE, y = w.y*TILE;
    ctx.strokeRect(x+4,y+4,TILE-8,TILE-8);
  }
  // bright line
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#3aa8ff';
  for (const w of walls){
    const x = w.x*TILE, y = w.y*TILE;
    ctx.strokeRect(x+7,y+7,TILE-14,TILE-14);
  }
  ctx.restore();
}

function drawPellets(){
  ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--dot') || '#c8e8ff';
  for (const p of pellets){ if(!p.eaten){ ctx.beginPath(); ctx.arc(p.x,p.y,3,0,Math.PI*2); ctx.fill(); } }
  ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--power') || '#fff59c';
  for (const p of powers){ if(!p.eaten){ ctx.beginPath(); ctx.arc(p.x,p.y,6,0,Math.PI*2); ctx.fill(); } }
}

function drawPac(){
  const t = (Date.now()/120)%(Math.PI/2);
  ctx.fillStyle = '#ffe100';
  ctx.beginPath();
  ctx.arc(pac.x,pac.y,pac.r, t, Math.PI*2 - t);
  ctx.lineTo(pac.x,pac.y); ctx.fill();
}

function drawGhost(g){
  ctx.fillStyle = (g.state==='fright') ? '#3b62ff' : g.color;
  ctx.beginPath();
  ctx.arc(g.x,g.y,g.r,Math.PI,0,false);
  ctx.lineTo(g.x+g.r,g.y+g.r); ctx.lineTo(g.x-g.r,g.y+g.r);
  ctx.closePath(); ctx.fill();
}

// --- Collisions & scoring ---
function pelletCollisions(){
  for (const p of pellets){
    if (p.eaten) continue;
    if (Math.hypot(pac.x-p.x, pac.y-p.y) < pac.r){
      p.eaten = true; score += 10;
      document.getElementById('score').textContent = 'Score: ' + score;
      if (score > highScore){ highScore = score; localStorage.setItem('goldyHighScore', String(highScore)); document.getElementById('highScore').textContent = 'High: ' + highScore; }
      fx.pellet();
    }
  }
  for (const p of powers){
    if (p.eaten) continue;
    if (Math.hypot(pac.x-p.x, pac.y-p.y) < pac.r){
      p.eaten = true; score += 50;
      document.getElementById('score').textContent = 'Score: ' + score;
      if (score > highScore){ highScore = score; localStorage.setItem('goldyHighScore', String(highScore)); document.getElementById('highScore').textContent = 'High: ' + highScore; }
      fx.power();
      for (const g of ghosts){ g.state='fright'; g.fright = 6000; } // 6 seconds
    }
  }
}

function checkGhostCollisions(){
  for (const g of ghosts){
    const d = Math.hypot(pac.x-g.x, pac.y-g.y);
    if (d < pac.r + g.r - 2){
      if (g.state==='fright'){
        score += 200;
        document.getElementById('score').textContent = 'Score: ' + score;
        fx.eat();
        // send ghost to spawn
        const s = spawns[0] || {x:canvas.width/2, y:canvas.height/2};
        g.x = s.x; g.y = s.y; g.state='normal'; g.fright=0; g.dir={x:1,y:0};
      } else {
        onDeath(); return;
      }
    }
  }
}

// --- Movement ---
document.addEventListener('keydown', (e)=>{
  if (e.key==='ArrowUp') pac.wants = {x:0,y:-1};
  if (e.key==='ArrowDown') pac.wants = {x:0,y:1};
  if (e.key==='ArrowLeft') pac.wants = {x:-1,y:0};
  if (e.key==='ArrowRight') pac.wants = {x:1,y:0};
});

document.getElementById('touchControls').addEventListener('click', (e)=>{
  const dir = e.target.getAttribute('data-dir');
  if (!dir) return;
  if (dir==='up') pac.wants={x:0,y:-1};
  if (dir==='down') pac.wants={x:0,y:1};
  if (dir==='left') pac.wants={x:-1,y:0};
  if (dir==='right') pac.wants={x:1,y:0};
});

function stepPac(){
  // turning if next direction open
  const speed = pac.speed;
  const tryDX = pac.wants.x * speed, tryDY = pac.wants.y * speed;
  if (canMove(pac, tryDX, tryDY)) pac.dir = {...pac.wants};
  const dx = pac.dir.x * speed, dy = pac.dir.y * speed;
  if (canMove(pac, dx, dy)) { pac.x += dx; pac.y += dy; }
}

function optionsAt(ent){
  const opts = [{x:1,y:0},{x:-1,y:0},{x:0,y:1},{x:0,y:-1}];
  const pass = [];
  const spd = ghostBaseSpeed();
  for (const o of opts){
    if (canMove(ent, o.x*spd*2, o.y*spd*2)) pass.push(o);
  }
  return pass;
}

function stepGhost(g, dt){
  // fright timer
  if (g.state==='fright'){ g.fright -= dt; if (g.fright<=0){ g.state='normal'; g.fright=0; } }
  const spd = (g.state==='fright') ? ghostBaseSpeed()*0.75 : ghostBaseSpeed();
  // intersection choice
  const near = (Math.floor(g.x)%TILE<2 && Math.floor(g.y)%TILE<2);
  if (near){
    const dirs = optionsAt(g);
    const rev = {x:-g.dir.x, y:-g.dir.y};
    const filtered = dirs.length>1 ? dirs.filter(d=>!(d.x===rev.x && d.y===rev.y)) : dirs;
    let choice = filtered[Math.floor(Math.random()*filtered.length)] || g.dir;
    if (Math.random()<chaseBias() && g.state!=='fright'){
      let best=choice, bestDist=Infinity;
      for (const d of filtered){
        const nx = g.x + d.x*spd*8, ny = g.y + d.y*spd*8;
        const dist = (pac.x-nx)**2 + (pac.y-ny)**2;
        if (dist < bestDist){ bestDist=dist; best=d; }
      }
      choice = best;
    }
    g.dir = choice;
  }
  const dx = g.dir.x * spd, dy = g.dir.y * spd;
  if (canMove(g, dx, dy)) { g.x += dx; g.y += dy; } else {
    const dirs = optionsAt(g);
    g.dir = dirs[Math.floor(Math.random()*dirs.length)] || {x:0,y:0};
  }
}

// --- Death & Reset ---
function resetPositions(){
  pac.x = pacStart.x; pac.y = pacStart.y; pac.dir={x:0,y:0}; pac.wants={x:0,y:0};
  let i=0; for (const g of ghosts){ const s = spawns[i%spawns.length] || {x:canvas.width/2, y:canvas.height/2}; g.x=s.x; g.y=s.y; g.dir={x:(i%2?1:-1), y:(i%2?0:1)}; g.state='normal'; g.fright=0; i++; }
}
function onDeath(){
  lives--; document.getElementById('lives').textContent='Lives: ' + lives; fx.hit();
  // Reset difficulty to Easy on death
  difficulty = 'easy'; diffSel.value = 'easy';
  if (lives<=0){ alert('Game Over! Score: '+score); location.reload(); }
  else { resetPositions(); }
}

// --- Main Loop ---
function frame(){
  if (!paused){
    ctx.clearRect(0,0,canvas.width,canvas.height);
    drawGridGlow(); drawWalls(); drawPellets(); drawPac();
    for (const g of ghosts) drawGhost(g);
    stepPac();
    const now = performance.now();
    for (const g of ghosts) stepGhost(g, 16); // approx dt
    pelletCollisions();
    checkGhostCollisions();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Start game on first input
['keydown','click','touchstart'].forEach(ev=>{
  window.addEventListener(ev, ()=>{ if (paused){ paused=false; playBtn.textContent='Pause'; fx.start(); } }, {once:true});
});
