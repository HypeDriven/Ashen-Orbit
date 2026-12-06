import test from 'node:test';import assert from 'node:assert/strict';
import {stepPilotMovement,integratePilotThrust,pilotMotionStats} from '../src/universe-rules.js';import {FlightPrediction} from '../src/prediction.js';import {createGame,update} from '../src/sim.js';
const pilot=()=>({id:'me',pilot:'me',x:0,y:0,vx:0,vy:0,a:0,av:0,hp:176,hull:0,role:0,loadout:['cannon',null,'drive','reactor'],upgrades:{gun:1},boost:100,spawnSeq:1});
const controls=(extra={})=>({steering:true,thrust:0,strafe:0,turn:0,aim:null,boost:false,...extra});
const run=(p,seconds,m)=>{for(let i=0;i<seconds*120;i++)stepPilotMovement(p,1/120,m,[],true);};
test('releasing thrust coasts at unchanged velocity and rotating does not steer existing momentum',()=>{const p=pilot();run(p,.2,controls({thrust:1}));assert.equal(p.thrusting,true);const vx=p.vx,x=p.x;run(p,1,controls({aim:Math.PI/2}));assert.equal(p.vx,vx);assert.equal(p.vy,0);assert.equal(p.thrusting,false);assert.ok(Math.abs(p.x-x-vx)<1e-7);assert.ok(p.a>1);});
test('reverse and sideways engines change velocity rather than setting it',()=>{const p=pilot();p.vx=200;stepPilotMovement(p,1/60,controls({thrust:-1,strafe:1}),[],true);assert.ok(p.vx>0&&p.vx<200);assert.ok(p.vy>0);run(p,.5,controls({thrust:-1}));assert.ok(p.vx<0);});
test('boost ending does not erase acquired momentum',()=>{const p=pilot();run(p,1,controls({thrust:1,boost:true}));const speed=p.vx;assert.ok(speed>pilotMotionStats(p).speed);run(p,.5,controls());assert.equal(p.vx,speed);});
test('mouse steering applies bounded torque and brakes angular momentum at the target',()=>{const p=pilot(),st=pilotMotionStats(p);stepPilotMovement(p,1/120,controls({aim:Math.PI/2}),[],true);assert.ok(p.a>0&&p.a<.01);assert.ok(p.av>0&&p.av<=st.turn*9/120+1e-9);run(p,2,controls({aim:Math.PI/2}));assert.ok(Math.abs(p.a-Math.PI/2)<.01);assert.ok(Math.abs(p.av)<.1);});
test('30Hz server and 60Hz prediction integrate the same held forces and torque',()=>{const a=pilot(),b=pilot(),m=controls({aim:2,thrust:1,strafe:.3});for(let i=0;i<90;i++)stepPilotMovement(a,1/30,m,[],true);for(let i=0;i<180;i++)stepPilotMovement(b,1/60,m,[],true);for(const k of ['x','y','a','vx','vy','av'])assert.ok(Math.abs(a[k]-b[k])<1e-8,k);});
test('remote dead reckoning advances translation and angular velocity immediately',()=>{const prediction=new FlightPrediction(),me=pilot(),other={...pilot(),id:'other',pilot:'other',x:500,vx:120,av:1.2};const s={player:me,ships:[me,other],rocks:[]};prediction.receive(s,0,true);prediction.step(1/60,controls(),s);assert.ok(Math.abs(other.x-502)<1e-7);assert.ok(Math.abs(other.a-.02)<1e-7);});
test('solo uses the same force integration and preserves coast',()=>{const s=createGame();s.rocks=[];s.player.x=400;s.player.y=400;s.player.vx=120;s.player.vy=0;s.player.a=0;const x=s.player.x;update(s,1/60,controls());assert.equal(s.player.vx,120);assert.ok(Math.abs(s.player.x-x-2)<1e-7);});


test('portrait and tablet touch controls leave separate hit regions',async()=>{
 const {flightTouchLayout}=await import('../src/controls.js');
 for(const width of [320,384,600,800]){
  const buttons=Object.entries(flightTouchLayout(width)).map(([action,box])=>({
   action,x:action==='stick'?box.offset[0]:width-box.offset[0],y:box.offset[1],radius:box.radius,
  }));
  for(const [i,a] of buttons.entries())for(const b of buttons.slice(i+1)){
   assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>(a.radius+b.radius)*1.25,width+' px: '+a.action+' overlaps '+b.action);
  }
 }
});
