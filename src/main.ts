import { showCursor } from "./cursor.js";
import { localizedDrawOptions as __l10nDrawOptions } from "./l10n/font.js";
import { withLanguageRender as __l10nRender } from "./l10n/menu.js";
// localization-runtime:attached
import { localizedFont as __l10nFont } from "./l10n/font.js";
// display-localization:attached
import { localizedText as __displayText, preserveUserText as keepName } from "./l10n/text.js";
import {CARGO_LIMIT,COMMODITIES} from './frontier-market.js';
import {shipHangar} from './shipyard.js';
import {shipGeometry,HULL_OUTLINES} from './ship-debris.js';
import {InputTimeline} from './input-timeline.js';
import {FACTIONS,ROLES,driftRocks,sectorY} from './universe-rules.js';
import {comms,toggleVoice,transmit,updateVoice,voiceLevel} from './comms.js';
import {resetExpedition,saveExpedition,savedExpedition} from './campaign.js';
import {flightControls,FLIGHT_KEYS,cursorHeading,flightTouchLayout} from './controls.js';
import {createEffectPainter,renderProjectile,renderVisual,renderBeam,renderHullDetail,stepVisuals,warpScale,renderMiningDrone} from './effects.js';
import {frame,onStart,onFixedUpdate,onRender,setFixedRate,onQuit,strings} from 'starhermit:engine';
import {Color,PerspectiveCamera,renderer,scene} from 'starhermit:scene';
import * as input from 'starhermit:input';
import * as ui from 'starhermit:ui';
import * as draw from 'starhermit:draw';
import {OffscreenCanvas,createImageBitmap} from 'starhermit:canvas';
import type {ImageBitmap} from 'starhermit:canvas';
import {storage} from 'starhermit:storage';
import {createClip,OfflineAudioContext,SoundBank,setMuted,isMuted} from 'starhermit:audio';
import type {AudioClip} from 'starhermit:audio';
import {createGame,update,emp,interact,upgrade,jump,clear,dist,SECTORS,SECTOR_INFO,UPGRADES,TREES,ENEMIES,upgradeStatus,routes,tractorRange,WEAPONS,COMPONENTS,HULLS,stats,hullStatus,expandHull,fitStatus,fit,launchHangarShip,selectTarget,selectedTarget,campaignStatus,chooseRole,toggleCloak,layMine} from './sim.js';
import {online,onSnapshot,refresh,signIn,host,join,start,daily,leave,updateOnline,resumeLaunch,enterUniverse,universeCommand,quitOnline,frontierNotice} from './online.js';
const ink='#dedbc5',dim='#8a8d83',line='#3b403c',black='#101516',accent='#c2b698',danger='#cf9c89';
const camera=new PerspectiveCamera(50,1,.1,100);camera.position.z=10;renderer.camera=camera;scene.background=new Color(0x101516);
let soloTimeline=new InputTimeline(),soloSequence=0,replayingAction=false;const soloActions:{id:string;at:number}[]=[];
let flightSource='keyboard',selectedFaction=0;
let state=createGame(),soloState=state,mode='title',paused=false,showHelp=false,tree=0,coopTractor=false,mountSlot=0,weaponPage=0,routePage=0;
const worldMenus=['worldrefit','worldoutfit','worldroles','worldchart','worldhangar','worldmarket','worldoperations'];
const onlineMode=()=>mode==='coop_play'||worldMenus.includes(mode)||mode==='worldresults';
onSnapshot(s=>{if(!onlineMode()||Math.hypot(s.player.x-cx,s.player.y-cy)>650){cx=s.player.x;cy=s.player.y;}state=s;if(online.shared&&online.ended)mode='worldresults';else if(!worldMenus.includes(mode))mode='coop_play';});
let operationTab=0,rosterPage=0,groupName='',lastTouchFlight=false,lastCompactTouch=false;
type Discovery = {name:string;sector:number;x:number;y:number};
let discoverySector:number|null=null,trackedDiscovery='';
const discoveryKey=(mark:Discovery)=>`${mark.sector}:${mark.x}:${mark.y}:${mark.name}`;
function discoveries():Discovery[]{return online.operations?.finds||[];}
let W=1440,H=900,K=1,ox=0,oy=0,cx=0,cy=0,zoom=1,shake=0,saveClock=0;
let images:ImageBitmap[]=[];let station:ImageBitmap;const sounds:Record<string,SoundBank>={};
let buttons:{x:number,y:number,w:number,h:number,id:string}[]=[];
let starTile:OffscreenCanvas|null=null;
const stars=Array.from({length:64},()=>{return{x:Math.random()*6000-3000,y:Math.random()*6000-3000,s:Math.random()>.92?2:1,a:Math.random()};});
let ptx=720,pty=450,hasMouse=false;
function rect(x:number,y:number,w:number,h:number,c=black){draw.rect(ox+x*K,oy+y*K,w*K,h*K,c);}
function border(x:number,y:number,w:number,h:number,c=line){draw.strokeRect(ox+x*K,oy+y*K,w*K,h*K,c,K);}
function ln(x:number,y:number,xx:number,yy:number,c=line,width=1){draw.line(ox+x*K,oy+y*K,ox+xx*K,oy+yy*K,c,width*K);}
function text(t:string,x:number,y:number,size=12,c=ink,font='monospace',align:'start'|'center'|'end'='start'){draw.text(__displayText(t),ox+x*K,oy+y*K,__l10nDrawOptions({size:size*K,color:c,font: __l10nFont(font),align}));}
function circle(x:number,y:number,r:number,c=ink,filled=false){if(filled)draw.circle(ox+x*K,oy+y*K,r*K,c);else draw.strokeCircle(ox+x*K,oy+y*K,r*K,c,K);}
function img(im:ImageBitmap,x:number,y:number,w:number,h:number,a=0){if(im)draw.image(im,ox+x*K,oy+y*K,w*K,h*K,{rotation:a,origin:{x:ox+(x+w/2)*K,y:oy+(y+h/2)*K}});}
function button(id:string,label:string,x:number,y:number,w:number,h=42,primary=false,enabled=true){let hover=enabled&&ptx>=x&&ptx<=x+w&&pty>=y&&pty<=y+h;rect(x,y,w,h,primary&&enabled?ink:hover?'#292f2c':black);border(x,y,w,h,primary&&enabled?ink:line);text(label,x+w/2,y+(h-14)/2,12,!enabled?dim:primary?black:ink,'monospace','center');if(enabled)buttons.push({id,x,y,w,h});}
function save(){if(!online.shared&&mode!=='coop_play'&&mode!=='lobby')saveExpedition(storage,state);}
function paragraph(t:string,x:number,y:number,w:number,size=11,c=dim){draw.text(__displayText(t),ox+x*K,oy+y*K,__l10nDrawOptions({size:size*K,color:c,font:__l10nFont('monospace'),maxWidth:w*K}));}
function act(id:string){
 if(!online.shared&&mode==='play'&&!replayingAction&&['cloak','mine','pulse','fleet'].includes(id)){soloActions.push({id,at:state.time+.032});return;}
 if(id==='launch'||id==='new'||id==='reset'){if(online.busy)return;const restarting=id!=='launch';if(restarting&&(online.shared||mode==='coop_play'||mode==='lobby'))return;state=restarting?resetExpedition(storage,selectedFaction):createGame(savedExpedition(storage,selectedFaction));if(!restarting&&!savedExpedition(storage,selectedFaction)){state.faction=selectedFaction;state.player.faction=selectedFaction;}soloState=state;soloTimeline=new InputTimeline();soloSequence=0;soloActions.length=0;mode='play';cx=state.player.x;cy=state.player.y;paused=false;showHelp=false;saveClock=0;shake=0;tree=0;mountSlot=0;weaponPage=0;routePage=0;coopTractor=false;if(restarting)zoom=1;return;}
 if(id.startsWith('faction:')){selectedFaction=Number(id.slice(8));return;}
 if(id==='universe'){soloState=state;enterUniverse(selectedFaction);return;}
 if(id==='voice'){toggleVoice(online.sessionId);return;}
 if(id==='cloak'){if(online.shared)universeCommand({type:'cloak'});else toggleCloak(state);return;}
 if(id==='mine'){if(online.shared)universeCommand({type:'mine'});else layMine(state);return;}
 if(id==='roles'){mode=online.shared?'worldroles':'roles';return;}
 if(id.startsWith('role:')){if(online.shared)universeCommand({type:'role',role:Number(id.slice(5))});else{chooseRole(state,Number(id.slice(5)));save();}return;}
 if(id==='world-hull'){universeCommand({type:'hull'});return;}
 if(id==='world-back'){mode='coop_play';return;}
 if(id==='operations'&&online.shared){discoverySector=null;mode='worldoperations';return;}
 if(id.startsWith('chart-discoveries:')&&mode==='worldchart'){
  discoverySector=Number(id.split(':')[1]);operationTab=3;rosterPage=0;mode='worldoperations';return;
 }
 if(id.startsWith('track-discovery:')&&mode==='worldoperations'){
  const key=id.slice('track-discovery:'.length);
  if(discoveries().some(mark=>discoveryKey(mark)===key)){
   trackedDiscovery=trackedDiscovery===key?'':key;
   mode='coop_play';
  }
  return;
 }
 if(id.startsWith('operation-tab:')){operationTab=Number(id.split(':')[1]);discoverySector=null;rosterPage=0;groupName='';return;}
 if(id==='roster-next'){rosterPage++;return;}
 if(id.startsWith('operation:')){
  const [,action,index]=id.split(':');
  universeCommand(index===undefined?{type:'frontier',action}:{type:'frontier',action,mineral:Number(index)});
  return;
 }
 if(id.startsWith('group:')){
  const [,type,action,member,role]=id.split(':');
  if(action==='create'){universeCommand({type,action,name:groupName});groupName='';}
  else if(action==='contact'){
   const target=selectedTarget(state);
   if(target)universeCommand({type,action,id:target.id});
  }else if(member)universeCommand(role?{type,action,id:member,role}:{type,action,id:member});
  else universeCommand({type,action});
  return;
 }
 if(id==='hangar'){mode=online.shared?'worldhangar':'hangar';return;}
 if(id==='market'&&online.shared&&mode==='worldrefit'){mode='worldmarket';return;}
 if(id.startsWith('fly-hull:')){
  const hull=Number(id.slice(9));
  if(online.shared)universeCommand({type:'hangar',hull});
  else if(launchHangarShip(state,hull))save();
  return;
 }
 if(id.startsWith('trade:')&&mode==='worldmarket'){
  const [,side,good,price]=id.split(':');
  universeCommand({type:'market',side,good,price:Number(price),sector:state.sector});return;
 }
 if(id==='outfit'){mode=online.shared?'worldoutfit':'outfit';mountSlot=0;weaponPage=0;return;}
 if(id==='refits'){mode=online.shared?'worldrefit':'dock';return;}
 if(id==='grow'){if(online.shared)universeCommand({type:'hull'});else{expandHull(state);save();}return;}
 if(id.startsWith('slot:')){mountSlot=Number(id.slice(5));weaponPage=0;return;}
 if(id.startsWith('chart-page:')){routePage=Math.max(0,Number(id.slice(11)));return;}
 if(id.startsWith('catalog:')){weaponPage=Math.max(0,Number(id.slice(8)));return;}
 if(id.startsWith('fit:')){if(online.shared)universeCommand({type:'fit',slot:mountSlot,item:id.slice(4)||null});else{fit(state,mountSlot,id.slice(4)||null);save();}return;}
 if(id==='zoom-in'){zoom=Math.min(3.6,zoom*1.2);return;}if(id==='zoom-out'){zoom=Math.max(.55,zoom/1.2);return;}
 if(id==='target'){if(mode==='play'||mode==='coop_play')selectTarget(state);return;}
 if(id==='help'){showHelp=!showHelp;return;}if(id==='sound'){setMuted(!isMuted());return;}if(id==='pause'){if(mode==='play')paused=!paused;return;}
 if(id==='tractor'){if(mode==='coop_play')coopTractor=!coopTractor;else state.tractorOn=!state.tractorOn;return;}
 if(id==='lobby'){if(mode==='play'||mode==='dock')save();soloState=state;mode='lobby';refresh();return;}
 if(id==='sign-in'){signIn();return;}if(id==='host'){host();return;}if(id==='join'){join();return;}if(id==='online-start'){start();return;}if(id==='daily'){daily();return;}if(id==='refresh'){refresh();return;}
 if(id==='back-solo'){trackedDiscovery='';leave().then(()=>{state=soloState;mode='title';});return;}
 if(id.startsWith('mission:')){if(!online.room)online.mission=id.slice(8);return;}
 if(id==='world-next'){if(online.busy)return;trackedDiscovery='';const faction=state.faction;leave().then(()=>enterUniverse(faction));mode='lobby';return;}
 if(id.startsWith('sector:')){universeCommand({type:'jump-sector',sector:Number(id.slice(7))});mode='coop_play';return;}
 if(id==='dock'){if(worldMenus.includes(mode)){mode='coop_play';return;}if(mode==='coop_play'){if(online.shared){const base=state.bases.find(b=>b.faction===state.faction&&b.hp>0&&dist(b,state.player)<280);if(base)mode='worldrefit';else online.status='Return to a surviving friendly base to refit.';}else act('back-solo');return;}if(mode==='dock'||mode==='chart'||mode==='outfit'||mode==='roles'||mode==='hangar'){mode='play';save();}else if(mode==='play'&&interact(state)==='dock'){mode='dock';paused=false;}return;}
 if(id==='chart'){if(online.shared){if(!online.ended)mode=mode==='worldchart'?'coop_play':'worldchart';return;}if(mode==='coop_play'||mode==='title'||mode==='lobby')return;if(mode==='chart'){mode='dock';return;}if(mode==='dock'||mode==='play'&&interact(state)==='dock')mode='chart';return;}
 if(id==='fleet'){if(online.shared)universeCommand({type:'stance'});else state.stance=1-state.stance;return;}if(id==='pulse'&&online.shared){universeCommand({type:'pulse'});return;}if(id==='pulse'&&mode==='play'){emp(state);return;}
 if(id==='jump'){if(online.shared){act('chart');return;}if(state.sector===6&&jump(state)){save();mode='play';}else act('chart');return;}
 if(id.startsWith('route:')){if(jump(state,Number(id.slice(6)))){mode='play';save();cx=state.player.x;cy=state.player.y;}return;}
 if(id.startsWith('tree:')){tree=Number(id.slice(5));return;}
 if(id.startsWith('buy:')){if(online.shared)universeCommand({type:'upgrade',id:id.slice(4)});else{upgrade(state,id.slice(4));save();}return;}
}
function audio(name:string){sounds[name]?.play();}
// Effects baked once, natively: a sine whose frequency ramps linearly (the old loop's phase ω0·t − k·t²), or seeded
// white noise for the boom, under a (1 − t/T)² envelope at 22.05 kHz. The bank adds the old ±10% pitch per play.
const SFX_RATE=22050;
async function bake(seconds:number,level:number,omega0:number,omega1:number):Promise<AudioClip>{
 const off=new OfflineAudioContext(1,Math.round(seconds*SFX_RATE),SFX_RATE),env=off.createGain(),curve=new Float32Array(65);
 for(let i=0;i<65;i++)curve[i]=level*(1-i/64)**2;
 env.gain.setValueCurveAtTime(curve,0,seconds);
 let source;
 if(omega0){const osc=off.createOscillator();osc.frequency.setValueAtTime(omega0/(2*Math.PI),0);osc.frequency.linearRampToValueAtTime(omega1/(2*Math.PI),seconds);source=osc;}
 else source=off.createNoise({seed:11,seconds});
 source.connect(env).connect(off.destination);source.start();
 return createClip(await off.startRendering());
}
async function bakeSounds(){
 const shot=3500/SFX_RATE,pulse=16000/SFX_RATE,clips=await Promise.all([bake(shot,.4,1900,1900-14000*shot),bake(11000/SFX_RATE,.65,0,0),bake(pulse,.45,1500,1500-2200*pulse),bake(shot,.4,2400,2400-14000*shot)]);
 ['shot','boom','pulse','buy'].forEach((name,i)=>{sounds[name]=new SoundBank({clips:[clips[i]],gain:name==='shot'?.08:.18,pitchJitter:.1});});
}
onQuit(quitOnline);
function touchLabel(value:string):string{return Array.from(__displayText(value)).slice(0,16).join('');}
let touchControlsReady=false;let floats:{x:number,y:number,t:number,v:number}[]=[],lastScrap=-1;
function touchFlightActive(){return (mode==='play'||mode==='coop_play')&&!paused&&!showHelp&&!state.dead&&!state.won&&state.player.hp>0;}
function touchLogicalWidth(){return ui.viewport?.().width??frame().width/Math.max(1,frame().scale);}
function refreshTouchControls(){
 lastTouchFlight=touchFlightActive();
 const logicalWidth=touchLogicalWidth();
 lastCompactTouch=logicalWidth<600;
 if(!lastTouchFlight){input.setTouchControls([]);return;}
 const {stick,fire,boost,cloak,mine,talk}=flightTouchLayout(logicalWidth);
 const right=(action:string,label:string,layout:typeof fire)=>({kind:'button' as const,action,label:touchLabel(label),anchor:'bottom-right' as const,offset:layout.offset as [number,number],radius:layout.radius});
 const controls:Parameters<typeof input.setTouchControls>[0]=[
  {kind:'stick',up:'up',down:'down',left:'left',right:'right',anchor:'bottom-left',offset:stick.offset as [number,number],radius:stick.radius},
  right('fire','FIRE',fire),right('boost','BOOST',boost),right('cloak','CLOAK',cloak),right('mine','MINE',mine),
 ];
 if(mode==='coop_play')controls.push(right('talk','PTT',talk));
 input.setTouchControls(controls);
}
strings.onChange(()=>{if(touchControlsReady)refreshTouchControls();});
onStart(async()=>{
  showCursor();setFixedRate(60);starTile=new OffscreenCanvas(512,512);const sky=starTile.getContext('2d');if(sky)for(const st of stars){sky.fillStyle=st.a>.65?'#aaa99b':'#424944';sky.fillRect((st.x%512+512)%512,(st.y%512+512)%512,st.s,st.s);}resumeLaunch();images=await Promise.all(Array.from({length:10},(_,i)=>createImageBitmap('assets/rock'+i+'.png')));station=await createImageBitmap('assets/station.png');void bakeSounds();showCursor();touchControlsReady=true;refreshTouchControls();});
input.onPointerMove((x,y)=>{ptx=(x-ox)/K;pty=(y-oy)/K;if(input.primaryPointer()==='fine'){hasMouse=true;flightSource='pointer';}});
input.onPointerButton(e=>{if(!e.pressed||e.button!==0)return;ptx=(e.x-ox)/K;pty=(e.y-oy)/K;for(let i=buttons.length-1;i>=0;i--){let b=buttons[i];if(ptx>=b.x&&ptx<=b.x+b.w&&pty>=b.y&&pty<=b.y+b.h){act(b.id);return;}}if((mode==='play'||mode==='coop_play')&&pty>105&&pty<H-110)selectTarget(state,(ptx-W/2)/zoom+cx,(pty-H/2)/zoom+cy);});
input.onWheel((_,y)=>{zoom=Math.max(.55,Math.min(3.6,zoom*Math.exp(-y*.075)));});
input.onText(t=>{if(mode==='lobby'&&!online.room)online.code=(online.code+t.replace(/[^a-zA-Z0-9-]/g,'')).slice(0,16).toUpperCase();});
input.onKey(e=>{if(e.pressed&&(mode==='play'||mode==='coop_play')){if(e.code==='Equal'||e.code==='NumpadAdd')act('zoom-in');if(e.code==='Minus'||e.code==='NumpadSubtract')act('zoom-out');}if(mode==='lobby'&&e.pressed&&e.code==='Backspace'&&!online.room)online.code=online.code.slice(0,-1);});
input.onAction(e=>{if(e.action==='talk'){transmit(e.pressed);return;}if(!e.pressed)return;if((mode==='play'||mode==='coop_play')&&e.action==='cloak')act('cloak');if((mode==='play'||mode==='coop_play')&&e.action==='mine')act('mine');if(['up','down','left','right','boost','fire'].includes(e.action)&&e.pressed)flightSource=e.source;if(!e.pressed)return;if(mode==='title'&&e.action==='one')selectedFaction=0;if(mode==='title'&&e.action==='two')selectedFaction=1;if(e.action==='start'){if(mode==='title')act('universe');else if(state.dead)act('launch');else if(mode==='dock')act('dock');}if(e.action==='tractor'&&(mode==='play'||mode==='coop_play'))act('tractor');if(e.action==='chart')act('chart');if(e.action==='share'&&mode==='coop_play'&&online.profile?.groups?.wing)act('group:wing:contact');if(e.action==='target')act('target');if(mode==='title'||mode==='lobby')return;if(e.action==='pause')act('pause');if(e.action==='dock')act('dock');if(e.action==='pulse'&&(mode==='play'||mode==='coop_play'))act('pulse');if(e.action==='fleet')act('fleet');if(mode==='dock'||mode==='worldrefit'){const hot=['one','two','three'].indexOf(e.action);if(hot>=0)act('buy:'+UPGRADES.filter(u=>u.tree===tree)[hot].id);if(e.action==='four')act('buy:repair');}});
onFixedUpdate(dt=>{
 const aim=hasMouse&&flightSource!=='touch'&&flightSource!=='gamepad'&&input.primaryPointer()==='fine'?cursorHeading(ptx,pty,state.player.x,state.player.y,cx,cy,zoom,W,H):null;
 const values:Record<string,number>={};for(const action of ['up','down','left','right']){values[action]=input.value(action);if(flightSource!=='touch'&&FLIGHT_KEYS[action].some(key=>input.isKeyDown(key)))values[action]=1;}
 const controls={...flightControls(values,flightSource),fire:input.isDown('fire')||(input.buttons()&1)>0&&pty>100&&pty<H-110,boost:input.isDown('boost')||input.isKeyDown('ShiftLeft')||input.isKeyDown('ShiftRight'),aim,tractor:coopTractor,voiceLevel:voiceLevel(),target:state.targetId};
 updateOnline(dt,(worldMenus.includes(mode)||mode==='worldresults'||mode==='lobby')?{...controls,fire:false,thrust:0,turn:0,strafe:0,x:0,y:0,boost:false}:controls);updateVoice(dt,state);
 if(onlineMode()){state.fx=stepVisuals(state.fx,dt);if(state.baseDefense)state.baseDefense.fx=stepVisuals(state.baseDefense.fx,dt);state.time+=dt;for(const b of state.bullets){b.x+=b.vx*dt;b.y+=b.vy*dt;b.t-=dt;}state.bullets=state.bullets.filter(b=>b.t>0);driftRocks(state.rocks,dt);cx=state.player.x;cy=state.player.y;return;}
 if(mode!=='play'||paused||showHelp)return;if(state.dead||state.won){update(state,dt,controls);shake=Math.max(0,shake-dt*22);return;}
 while(soloActions.length&&soloActions[0].at<=state.time){replayingAction=true;act(soloActions.shift()!.id);replayingAction=false;}soloTimeline.capture(++soloSequence,controls,state.time,state.time);soloTimeline.advance(state.time,state.time+dt,(span,held)=>update(state,span,held));for(const e of state.events){audio(e);if(e==='boom')shake=5;}cx+=(state.player.x-cx)*dt*5;cy+=(state.player.y-cy)*dt*5;shake=Math.max(0,shake-dt*22);saveClock+=dt;if(saveClock>12){saveClock=0;save();}
});
function world(){let z=zoom;const painter=createEffectPainter({line:ln,arc:(x,y,r,c,width,start,end)=>draw.strokeArc(ox+x*K,oy+y*K,r*K,start,end,c,width*K),disc:(x,y,r,c)=>draw.circle(ox+x*K,oy+y*K,r*K,c),polygon:(points,c)=>draw.polygon(points.map(q=>[ox+q[0]*K,oy+q[1]*K] as [number,number]),c),path:(points,c,width)=>{for(let i=1;i<points.length;i++)ln(points[i-1][0],points[i-1][1],points[i][0],points[i][1],c,width);}},{zoom:z,scale:K,cx,cy,width:W,height:H});const sx=(x:number)=>(x-cx)*z+W/2;const sy=(y:number)=>(y-cy)*z+H/2;const visible=(x:number,y:number,r=100)=>{const px=(x-cx)*z+W/2,py=(y-cy)*z+H/2;return px>-r&&px<W+r&&py>70-r&&py<H-65+r;};
if(starTile){const tile=512*z,x0=((-cx*.25*z)%tile+tile)%tile-tile,y0=((-cy*.25*z)%tile+tile)%tile-tile;for(let xx=x0;xx<W;xx+=tile)for(let yy=y0;yy<H;yy+=tile)draw.image(starTile,ox+xx*K,oy+yy*K,tile*K,tile*K);}for(let i=0;i<4;i++){let x=((i*700-cx)*z+W/2)%W;ln(x,100,x,H-86,'#1a211f');}let x=sx(0),y=sy(0);if(!online.shared&&visible(0,0,320)){circle(x,y,285*z,'#303b35');circle(x,y,265*z,'#26332d');img(station,x-185*z,y-185*z,370*z,370*z);text(state.faction===1?'REBEL GARRISON':'REPUBLIC GARRISON',x,y+208*z,10,dim,'monospace','center');if(mode==='play'&&dist(state.player,{x:0,y:0})<285)text('[ E ] DOCK / REFIT',x,y+227*z,11,ink,'monospace','center');}
const defense=state.baseDefense;if(defense){
 for(const screen of defense.shields){if(!visible(screen.x,screen.y,110))continue;const xx=sx(screen.x),yy=sy(screen.y),lit=screen.hp>0;circle(xx,yy,screen.r*z,lit?(screen.flash>0?'#d5edf0':'#7399aa'):'#34434a');if(lit){circle(xx,yy,(screen.r-4)*z,'#324c5740',true);rect(xx-28*z,yy+screen.r*z+8,56*z,2,'#2c3c42');rect(xx-28*z,yy+screen.r*z+8,56*z*screen.hp/screen.max,2,'#8db5c3');}if(screen.flash>0)renderVisual(painter,{effect:'shield',x:screen.hitX??screen.x,y:screen.hitY??screen.y,t:screen.flash,max:.2,size:24,color:'#8fc7ed'},state.time);text(lit?'SHIELD POCKET':'SCREEN RECHARGING',xx,yy-screen.r*z-16,8,lit?'#91b1bf':dim,'monospace','center');}
 for(const turret of defense.turrets){if(!visible(turret.x,turret.y,20))continue;const xx=sx(turret.x),yy=sy(turret.y);circle(xx,yy,8*z,'#93b5bd',true);circle(xx,yy,5*z,black,true);ln(xx,yy,xx+Math.cos(turret.a)*18*z,yy+Math.sin(turret.a)*18*z,'#bdcfd0',3);}
 for(const f of defense.fighters){if(f.hp<=0||!visible(f.x,f.y,12))continue;const xx=sx(f.x),yy=sy(f.y),a=f.a,r=7*z,ca=Math.cos(a),sa=Math.sin(a);const pt=(fx:number,fy:number):[number,number]=>[ox+(xx+(ca*fx-sa*fy)*r)*K,oy+(yy+(sa*fx+ca*fy)*r)*K];draw.polygon([pt(1,0),pt(-.8,-.55),pt(-.45,0),pt(-.8,.55)],f.squad?'#9ebfc3':'#a7bea1');}
 for(const f of defense.fx){if(f.effect==='ship-breakup'){renderVisual(painter,f,state.time);continue;}renderBeam(painter,{...f,max:.14,weapon:f.kind==='pd'?'pd':'pulse'},state.time);renderVisual(painter,{effect:'impact',x:f.x2,y:f.y2,t:f.t,max:.14,size:5,color:'#b6dcea',seed:Math.floor(f.x2)},state.time);}
 if(mode==='play'&&dist(state.player,{x:0,y:0})<560){const active=defense.fighters.filter(f=>f.hp>0).length;text('RING DEFENSES / '+Math.ceil(defense.shields.reduce((hp,s)=>hp+s.hp,0)/195*100)+'% SCREEN / '+active+' LOCAL FIGHTERS',28,H-128,9,'#92b0ae');}
}
for(const base of state.bases){const xx=sx(base.x),yy=sy(base.y),friendly=base.faction===state.faction;if(!visible(base.x,base.y,400*z))continue;if(base.hp<=0){circle(xx,yy,150*z,'#493c35');ln(xx-90*z,yy-90*z,xx+90*z,yy+90*z,'#675047',3);text('DESTROYED / NO SPAWN',xx,yy+180*z,10,dim,'monospace','center');continue;}circle(xx,yy,260*z,friendly?'#617762':'#8b6559');img(station,xx-185*z,yy-185*z,370*z,370*z);ln(xx,yy,xx+Math.cos(base.a||0)*172*z,yy+Math.sin(base.a||0)*172*z,friendly?ink:danger,3);text(FACTIONS[base.faction].short+' BASE / SECTOR '+(base.sector+1),xx,yy+215*z,12,friendly?ink:danger,'monospace','center');rect(xx-65*z,yy+196*z,130*z,4,line);rect(xx-65*z,yy+196*z,130*z*Math.max(0,base.hp/base.max),4,friendly?ink:danger);if(friendly&&dist(state.player,base)<280)text('E / SHIPYARD / M / SECTOR JUMP',xx,yy+238*z,10,ink,'monospace','center');}
for(const m of state.mines)if(visible(m.x,m.y,30*z))renderProjectile(painter,{x:m.x,y:m.y,vx:0,vy:0,t:m.arm>0?9:7,weapon:'mine'},state.time);
for(let r of state.rocks){if(!visible(r.x,r.y,r.r*z+10))continue;img(images[r.type],sx(r.x)-r.r*z,sy(r.y)-r.r*z,r.r*2*z,r.r*2*z,r.a);if(r.hp<r.r*.8&&z*K>1){const a=(r.seed||r.type)*1.7,xx=sx(r.x),yy=sy(r.y);for(let i=0;i<3;i++){const aa=a+i*2.1;ln(xx,yy,xx+Math.cos(aa)*r.r*.65*z,yy+Math.sin(aa)*r.r*.65*z,'#62675c',.6);}}}
for(const n of state.nests){if(n.hp<=0||!visible(n.x,n.y,150))continue;const xx=sx(n.x),yy=sy(n.y),rr=65*z;circle(xx,yy,rr+8,'#685749');const points:[number,number][]=[];for(let i=0;i<6;i++){const a=i*Math.PI/3;points.push([ox+(xx+Math.cos(a)*rr)*K,oy+(yy+Math.sin(a)*rr)*K]);}draw.polygon(points,'#53564b');for(let i=0;i<6;i++){const a=i*Math.PI/3,px=xx+Math.cos(a)*rr*.67,py=yy+Math.sin(a)*rr*.67;rect(px-9*z,py-7*z,18*z,14*z,'#827c66');border(px-9*z,py-7*z,18*z,14*z,'#373d36');ln(px,py,px+Math.cos(a)*16*z,py+Math.sin(a)*16*z,danger,2);}circle(xx,yy,rr*.35,'#293b35',true);circle(xx,yy,rr*.26,'#b09276');ln(xx,yy,xx,yy-rr*.5,ink,2);circle(xx,yy-rr*.5,2*z,danger,true);if(z*K>1.3){for(let i=0;i<4;i++)ln(xx-12*z,yy+(i*6-9)*z,xx+12*z,yy+(i*6-9)*z,'#485548',.6);}text(state.faction===1?'REPUBLIC OUTPOST':'REBEL OUTPOST',xx,yy-rr-30,10,danger,'monospace','center');rect(xx-38,yy-rr-12,76,3,line);rect(xx-38,yy-rr-12,76*Math.max(0,n.hp/n.max),3,danger);}
for(const o of state.objectives){if(o.done||o.failed||!visible(o.x,o.y,120))continue;const xx=sx(o.x),yy=sy(o.y);circle(xx,yy,o.id==='core'?60:35,'#a9b6a0');circle(xx,yy,o.id==='relay'?65:19,line);ln(xx-13,yy,xx+13,yy,ink);ln(xx,yy-13,xx,yy+13,ink);text(o.id==='core'?'PROTECT':o.id.toUpperCase(),xx,yy-59,9,ink,'monospace','center');if(o.hp!==undefined){rect(xx-35,yy+44,70,3,line);rect(xx-35,yy+44,70*Math.max(0,o.hp/(o.id==='core'?900:260)),3,ink);}else if(o.progress>0){rect(xx-35,yy+44,70*o.progress/o.total,3,accent);}}
if((mode==='coop_play'?coopTractor:state.tractorOn)&&state.energy>0){const p=state.player,px=sx(p.x),py=sy(p.y),range=tractorRange(state),rr=range*z;circle(px,py,rr,'#334c40');let beams=0;for(const l of state.loot){if(dist(l,p)<range&&beams++<12)ln(px,py,sx(l.x),sy(l.y),'#91b7a1',1.3);}for(const o of state.objectives)if(o.id==='wreck'&&!o.done&&dist(o,p)<160){ln(px-7,py,sx(o.x),sy(o.y),'#91b7a1');ln(px+7,py,sx(o.x),sy(o.y),'#91b7a1');}}
for(let l of state.loot){let xx=sx(l.x),yy=sy(l.y);if(visible(l.x,l.y,10)){ln(xx-3,yy,xx,yy-4,accent);ln(xx,yy-4,xx+3,yy,accent);ln(xx+3,yy,xx,yy+4,accent);ln(xx,yy+4,xx-3,yy,accent);}}
painter.simple=state.bullets.length>80;painter.budget=painter.simple?4000:1700;for(const b of state.bullets)if(visible(b.x,b.y,220*z))renderProjectile(painter,b,state.time);
painter.simple=false;painter.budget=2300;const playerMountAngles=state.mountState.map(m=>m?.a??state.player.a);for(let e of state.ships){if(e.hp<=0||!visible(e.x,e.y,100))continue;if(e.mining){renderMiningDrone(painter,e,state.time);continue;}const geometry=shipGeometry(e,!!e.pilot||e===state.player,e.hull??state.hull,e.role??state.role);let xx=sx(e.x),yy=sy(e.y),a=e.a,r=geometry.size*z*warpScale(e.warpAt,state.time);let col=e.team?danger:ink;if(e.cloaked)col=e===state.player||!e.team?'#60766b':'#344c43';
const ca=Math.cos(a),sa=Math.sin(a),pt=(fx:number,fy:number):[number,number]=>[ox+(xx+(ca*fx-sa*fy)*r)*K,oy+(yy+(sa*fx+ca*fy)*r)*K];
if(e.pilot||e===state.player?(e.thrusting??(Math.hypot(e.vx,e.vy)>35)):Math.hypot(e.vx,e.vy)>35){draw.polygon([pt(-.55,-.19),pt(-1.3-Math.random()*.6,0),pt(-.55,.19)],e.team?'#76665a':'#aaa892');}
const shape=HULL_OUTLINES[geometry.shape];let hull=shape.map(q=>pt(q[0],q[1]));draw.polygon(hull,e.hit>0?'#ffffff':col);ln(xx+ca*r*.6,yy+sa*r*.6,xx-ca*r*.4,yy-sa*r*.4,black,2);circle(xx,yy,r*.13,black,true);if(e.team&&e.kind===3&&e.charge>0)ln(xx,yy,xx+ca*900*z,yy+sa*900*z,'#9e7562');if(e.bounty)text('BOUNTY',xx,yy-r-31,9,accent,'monospace','center');if(e.team&&(e.kind>0))text(state.faction===1?ENEMIES[e.kind].name.replace('REBEL','REPUBLIC'):ENEMIES[e.kind].name,xx,yy+r+16,8,dim,'monospace','center');if(e.pilot&&!e.team){const bars=comms.bars[e.pilot];if(bars&&bars.some(v=>v>0)){rect(xx-24,yy-r-55,48,18,'#17291fe8');for(let i=0;i<bars.length;i++)rect(xx-20+i*4.5,yy-r-40-bars[i]*10,2.5,Math.max(1,bars[i]*10),'#a8d8b7');}}if(e.pilot&&e!==state.player)text(e.name||'PILOT',xx,yy-r-24,10,e.team?danger:'#91b7a1','monospace','center');renderHullDetail(painter,e===state.player?{...e,mountAngles:playerMountAngles}:e,r/z,state.time,e===state.player?HULLS[state.hull||0].mounts:[],e===state.player?state.loadout:[]);if(e===state.player){circle(xx,yy,r+12,'#536252');text('YOU',xx,yy+r+18,9,dim,'monospace','center');}if(e.shield>0)circle(xx,yy,r+5,'#7b9ac4');if(e.team&&e.kind===2)text(state.ships.some(g=>g.bossGuard&&g.hp>0)?'GUARD SHIELD ACTIVE':'PHASE '+((e.phase||0)+1),xx,yy-r-42,10,accent,'monospace','center');if(e.hp<e.max){rect(xx-18,yy-r-13,36,2,line);rect(xx-18,yy-r-13,36*Math.max(0,e.hp/e.max),2,col);}}
painter.budget=3000;for(const breakup of [true,false])for(const f of state.fx){const wreck=f.effect==='ship-breakup';if(wreck!==breakup)continue;const age=(f.max||0)-f.t,extent=wreck?f.size*2+age*(120+Math.abs(f.av||0)*f.size*1.6):(f.size||f.r||80)*4;if(f.beam||visible(f.x,f.y,extent*z))renderVisual(painter,wreck?Object.assign(f,{hullColor:f.shape===12?(f.hullColor||'#a7bea1'):f.shape===11?'#819b91':f.faction===state.faction?ink:danger}):f,state.time);}
if(online.shared&&mode==='coop_play'){
 const ops=online.operations,wing=online.profile?.groups?.wing;
 const markers=[
  ...(ops?.hub?[{...ops.hub.hook,label:'Skyhook'},{...ops.hub.site,label:'Threat site'}]:[]),
  ...discoveries().filter(mark=>mark.sector===state.sector).map(mark=>({...mark,label:mark.name,tracked:discoveryKey(mark)===trackedDiscovery})),
  ...(wing?.contact?.sector===state.sector?[{...wing.contact,label:'Shared contact'}]:[]),
  ...state.ships.filter(ship=>'carrier' in ship&&ship.carrier&&ship.hp>0).map(ship=>({...ship,label:'Supply carrier'})),
 ];
 for(const mark of markers){
  const xx=sx(mark.x),yy=sy(mark.y);
  const tracked='tracked' in mark&&mark.tracked;
  if(visible(mark.x,mark.y,tracked?-20:25)){
   circle(xx,yy,18,accent);text(mark.label,xx,yy-32,10,accent,'monospace','center');
   if(tracked)circle(xx,yy,23,ink);
  }
  else if(tracked||mark.label==='Skyhook'||mark.label==='Threat site'||mark.label==='Shared contact'){
   const angle=Math.atan2(yy-H/2,xx-W/2),px=W/2+Math.cos(angle)*(W/2-110),py=H/2+Math.sin(angle)*(H/2-280);
   circle(px,py,9,tracked?ink:accent);ln(px,py,px+Math.cos(angle)*15,py+Math.sin(angle)*15,accent);
   text(mark.label,px,py-26,9,accent,'monospace','center');
   if(tracked)text(Math.round(dist(state.player,mark))+'m',px,py+22,9,ink,'monospace','center');
  }
 }
}
const lock=(mode==='play'||mode==='coop_play')?selectedTarget(state):null;if(lock){const xx=sx(lock.x),yy=sy(lock.y);circle(xx,yy,(('r' in lock?lock.r:35))*z+12,'#e7cc8d');text('LOCK / TAB TO CYCLE',xx,yy-65*z,9,accent,'monospace','center');}
if(mode==='play'){let targets:{x:number,y:number}[]=state.nests.filter(n=>n.hp>0).concat([]);targets=targets.concat(state.objectives.filter(o=>!o.done&&!o.failed));const secured=clear(state);if(secured)targets=[{x:0,y:0}];let nearest:{x:number,y:number}|null=null;for(const n of targets)if(!nearest||dist(state.player,n)<dist(state.player,nearest))nearest=n;const pulse=.5+.5*Math.sin(performance.now()/260);for(let n of targets){let xx=sx(n.x),yy=sy(n.y);if(n===nearest)circle(Math.max(55,Math.min(W-55,xx)),Math.max(140,Math.min(H-160,yy)),22+pulse*6,accent);if(xx>55&&xx<W-55&&yy>140&&yy<H-140)continue;let a=Math.atan2(yy-H/2,xx-W/2),tx=W/2+Math.cos(a)*(W/2-55),ty=H/2+Math.sin(a)*(H/2-160);circle(tx,ty,13,line);text(secured?'R':'!',tx,ty-7,12,secured?ink:danger,'monospace','center');text(Math.round(dist(state.player,n))+'m',tx,ty+20,9,dim,'monospace','center');}}
{const now=performance.now();if(lastScrap>=0&&state.scrap>lastScrap)floats.push({x:state.player.x,y:state.player.y,t:now,v:state.scrap-lastScrap});lastScrap=state.scrap;floats=floats.filter(f=>now-f.t<1400);for(const f of floats){const age=(now-f.t)/1400;text('+'+f.v,sx(f.x),sy(f.y)-40-age*60,26,age>.6?accent:ink,'monospace','center');}}
}
function hud(){
 const coop=onlineMode();rect(0,0,W,96,black);ln(26,95,W-26,95);text('R / R',28,25,26,ink,'serif');text('RIGHTEOUS REPUBLIC',125,26,12);text(coop?(online.shared?FACTIONS[state.faction].name:'TWO-PILOT OPERATIONS'):'REPUBLIC FLEET / REBELLION CAMPAIGN',125,49,9,dim);
 if(W>900){text(coop?online.summary:(state.faction===1?SECTORS[state.sector].replace('REBEL','REPUBLIC'):SECTORS[state.sector]),W/2,27,12,ink,'monospace','center');text(coop?online.partner:SECTOR_INFO[state.sector].risk+' RISK / '+SECTOR_INFO[state.sector].hazard.toUpperCase(),W/2,50,9,dim,'monospace','center');}
 const walletX=W-(W<900?258:220);text('SCRAP / '+state.scrap,walletX,24,13);if(!coop||online.shared)text('RESEARCH / '+state.tech,walletX,46,10,accent);button('sound',isMuted()?'MUTE':'SOUND',W-(W<900?141:86),27,60,30);
 rect(0,H-106,W,106,black);ln(26,H-106,W-26,H-106);if(!coop&&mode==='play'){text(HULLS[state.hull].name+' / HEAT '+Math.ceil(state.heat)+'%'+(state.overheated?' COOLING':''),W/2,94,9,state.overheated?danger:dim,'monospace','center');}
 text('HULL '+Math.max(0,Math.ceil(state.player.hp))+'/'+state.player.max,28,H-87,12);rect(28,H-62,125,4,line);rect(28,H-62,125*Math.max(0,state.player.hp/state.player.max),4,ink);text('SHIELD '+Math.ceil(state.player.shield||0),28,H-43,9,dim);text(state.wing+' WINGMEN',28,H-25,9,dim);
 const beam=coop?coopTractor:state.tractorOn;
 button('tractor',beam?'T / BEAM ON':'T / TRACTOR',W<900?175:235,H-80,W<900?130:150,40,beam);text('CAPACITOR '+Math.ceil(state.energy)+'%',W<900?175:235,H-30,9,dim);
 if(W>900){text('BOOST '+Math.ceil(state.boost)+'%',420,H-80,11,dim);button('fleet',state.stance?'R / HUNT':'R / ESCORT',420,H-56,120,30);button('pulse',coop?(online.shared?'Q / EMP':'CO-OP'):state.pulse>0?'EMP '+Math.ceil(state.pulse)+'s':'Q / EMP',570,H-75,100,40);button('dock',coop?(online.shared?'E / REFIT':'EXIT MISSION'):'E / REFIT',690,H-75,120,40);button('chart','M / CHART',830,H-75,110,40);button('pause',paused?'RESUME':'PAUSE',W-135,H-75,75,40);}
 else{if(mode==='play'||mode==='coop_play'){button('zoom-out','−',W-105,112,38,30);button('zoom-in','+',W-58,112,38,30);}button('dock',coop?(online.shared?'REFIT':'EXIT'):'REFIT',320,H-80,75,40);button('chart','CHART',405,H-80,80,40);button('pause',paused?'PLAY':'PAUSE',495,H-80,75,40);}
 if(mode==='play'){text((state.player.cloaked?'CLOAKED / ':'')+'C CLOAK / L MINE / '+ROLES[state.role].name,28,H-148,9,accent);text(clear(state)?'SECTOR SECURED':'DISABLE 3 REBEL OUTPOSTS',28,120,11);let yy=143;for(const o of state.objectives){text((o.done?'[OK] ':o.failed?'[X] ':'[ ] ')+(o.id==='relay'&&[2,5,8].includes(state.sector)?'CIPHER RELAY':o.id.toUpperCase())+' / '+(o.done?'PAID':o.failed?'LOST':Math.floor(o.progress/o.total*100)+'%'),28,yy,9,o.done?'#91b7a1':dim);yy+=18;}if(state.messageTime>0)text(state.message,W/2,W<900?240:116,10,ink,'monospace','center');if(W>900)minimap();}
 if(coop){button('voice',comms.enabled?'VOICE ON':'ENABLE VOICE',W-180,125,150,30,comms.enabled);text(comms.status,W-180,163,9,dim);paragraph(frontierNotice()||online.status,28,122,Math.max(220,W-260),11,ink);if(online.shared){if(W>900)minimap();button('mine','L / MINE',W-180,190,150,30);button('cloak',state.player.cloaked?'C / DECLOAK':'C / CLOAK',W-180,227,150,30,state.player.cloaked);if(state.trust?.untrusted)text('FLIGHT VALIDATION / RESTRICTED AUTHORITY',28,213,9,danger);text(ROLES[state.role]?.name+' / HULL '+(state.hull+1)+' / ENERGY '+Math.floor(state.energy),28,147,10,accent);text('MINES '+(state.player.mineCount||0)+'/'+ROLES[state.role].mines+' / '+(state.player.cloaked?'CLOAKED':'VISIBLE')+' / C,L,E,V',28,168,10,dim);button('back-solo','LEAVE UNIVERSE',28,190,160,30);button('operations','Operations',202,190,137,30);
  if(mode==='coop_play'){
   text('Speed',28,239,9,dim);text(Math.floor(Math.hypot(state.player.vx||0,state.player.vy||0))+' m/s',80,239,9,accent);
   if(online.profile?.groups?.wing)button('group:wing:contact','Share contact',202,226,137,28,false,!!selectedTarget(state));
  }}}if(coop&&!online.shared){if(online.ended)button('back-solo','RETURN TO SOLO',W/2-100,H/2,200,44,true);}
}
function minimap(){let x=W-180,y=online.shared?290:126,r=65;rect(x-15,y-14,160,183,'#121918');border(x-15,y-14,160,183);text('LOCAL SCAN',x,y,9,dim);circle(x+r,y+85,r,line);ln(x,y+85,x+130,y+85,'#28332d');ln(x+r,y+20,x+r,y+150,'#28332d');let mx=(xx:number)=>x+r+xx/2900*r,my=(yy:number)=>y+85+(yy-(online.shared?sectorY(state.sector):0))/2900*r;if(online.shared){for(const b of state.bases)if(b.hp>0&&Math.abs(b.y-sectorY(state.sector))<1500)circle(mx(b.x),my(b.y),4,b.faction===state.faction?ink:danger);}else circle(mx(0),my(0),3,ink);for(let n of state.nests)if(n.hp>0)circle(mx(n.x),my(n.y),4,danger);for(const o of state.objectives)if(!o.done&&!o.failed)circle(mx(o.x),my(o.y),3,'#91b7a1');for(let e of state.ships)if(e.hp>0)rect(mx(e.x)-1,my(e.y)-1,e===state.player?4:2,e===state.player?4:2,e.team?danger:ink);text('RANGE / 5.8 KM',x,y+154,8,dim);button('zoom-out','−',x-15,y+183,43,28);text(zoom.toFixed(1)+'x',x+65,y+192,9,dim,'monospace','center');button('zoom-in','+',x+102,y+183,43,28);}
function title(){const panel=Math.min(530,W-60);rect(30,150,panel,H-300,'#101516ed');text('CHOOSE YOUR ALLEGIANCE',60,192,10,accent);text('Righteous',56,227,49,ink,'serif');text('Republic',56,287,58,ink,'serif');text('ONE FRONTIER. TWO SIDES. YOUR SHIP.',60,372,11);
button('faction:0','1 / REPUBLIC',60,416,174,36,selectedFaction===0);button('faction:1','2 / REBELLION',244,416,174,36,selectedFaction===1);text(selectedFaction===0?'Defend the Republic and secure the frontier.':'Fight for the Rebellion and seize the frontier.',60,466,11,dim);
button('universe',online.busy?'CONNECTING...':'ENTER SHARED UNIVERSE',60,492,362,44,true);button('launch',savedExpedition(storage,selectedFaction)?'CONTINUE SOLO CAMPAIGN':'START SOLO CAMPAIGN',60,544,362,34);button('reset','RESET SOLO',60,586,174,28);button('help','FLIGHT MANUAL',244,586,174,28);button('lobby','CO-OP MISSIONS / DAILY SCRAP',60,624,362,30);if(online.status)paragraph(online.status,28,108,W-56,10,accent);}
function dock(){
 rect(0,96,W,H-202,'#101516f5');const x=Math.max(28,(W-960)/2),ww=Math.min(960,W-56);text('RING 07 / DRY DOCK',x,128,10,accent);button('outfit','HULL / OUTFIT',x+ww-160,117,160,32,true);
 button('hangar','Ship hangar',x+ww-310,117,138,32);
 if(online.shared)button('market','Goods market',x+ww-460,117,138,32);text('Build your flotilla.',x,153,36,ink,'serif');text(state.scrap+' SCRAP / '+state.tech+' RESEARCH',x+ww,166,12,ink,'monospace','end');
 for(let i=0;i<4;i++)button('tree:'+i,TREES[i],x+i*(ww+8)/4,211,(ww-24)/4,35,i===tree);
 const nodes=UPGRADES.filter(u=>u.tree===tree),mobile=W<900;
 for(let i=0;i<3;i++){const u=nodes[i],st=upgradeStatus(state,u.id),xx=mobile?x:x+i*(ww+14)/3,yy=mobile?265+i*96:270,cw=mobile?ww:(ww-28)/3,ch=mobile?88:225;rect(xx,yy,cw,ch,'#18201d');border(xx,yy,cw,ch);text((i+1)+' / '+u.name,xx+14,yy+14,12);text('RANK '+st.level+' / '+u.max,xx+cw-14,yy+15,9,accent,'monospace','end');paragraph(u.desc,xx+14,yy+(mobile?36:48),mobile?cw-200:cw-28,10);if(!mobile){text(u.need?'REQUIRES '+u.need.toUpperCase()+' '+u.rank:'ROOT TECHNOLOGY',xx+14,yy+112,9,dim);text(st.reason||'READY TO INSTALL',xx+14,yy+135,9,st.ok?'#91b7a1':accent);}button('buy:'+u.id,st.level>=u.max?'MAX RANK':st.cost+' S / '+st.tech+' R',mobile?xx+cw-170:xx+14,mobile?yy+37:yy+170,mobile?156:cw-28,34,st.ok);}
 const fy=mobile?553:525;button('buy:repair','REPAIR / '+SECTOR_INFO[state.sector].repair+' S',x,fy,ww/2-7,38);button('buy:escort','BUILD ESCORT / '+(95+state.wing*25)+' S',x+ww/2+7,fy,ww/2-7,38);button('dock','UNDOCK / E',x,fy+55,155,42);button('jump',!online.shared&&state.sector===6?'FINISH EXPEDITION':'SECTOR CHART / M',x+ww-260,fy+55,260,42,clear(state));if(state.messageTime>0)text(state.message,W/2,197,10,accent,'monospace','center');
}
function outfit(){
 rect(0,96,W,H-202,'#101516fc');const x=Math.max(28,(W-960)/2),ww=Math.min(960,W-56),mobile=W<900,h=HULLS[state.hull],st=stats(state),grow=hullStatus(state);mountSlot=Math.min(mountSlot,h.mounts.length-1);const slot=h.mounts[mountSlot];
 text('SHIPYARD / '+h.name,x,123,12,accent);text(state.scrap+' S / '+state.tech+' R',x+ww,123,11,ink,'monospace','end');
 paragraph('Hull '+st.hp+' / radius '+h.radius+'m / speed '+Math.round(st.speed*100)+'% / power '+st.power+'/'+st.budget+' / cooling '+st.cooling+'/s',x,153,ww,10);
 const next=HULLS[state.hull+1];button('grow',next?next.name+' / '+grow.cost+' S / '+grow.research+' R':'MAXIMUM HULL',x,184,ww,36,grow.ok);
 text(grow.reason||'More mounts and armor; slower turning. Hull-specific weapons may be unfitted.',x,230,9,dim);
 let rx=x,rw=ww;
 if(!mobile){for(let i=0;i<h.mounts.length;i++){const m=h.mounts[i];button('slot:'+i,(i+1)+' '+m.type.toUpperCase()+' / '+(state.loadout[i]||'EMPTY'),x,260+i*27,280,24,mountSlot===i);}rx=x+300;rw=ww-300;}
 else{button('slot:'+((mountSlot+h.mounts.length-1)%h.mounts.length),'PREV',x,255,65,30);text('MOUNT '+(mountSlot+1)+'/'+h.mounts.length+' / '+slot.type.toUpperCase(),x+ww/2,264,11,ink,'monospace','center');button('slot:'+((mountSlot+1)%h.mounts.length),'NEXT',x+ww-65,255,65,30);}
 const weaponMount=slot.type==='fixed'||slot.type==='turret';const catalog=weaponMount?WEAPONS:COMPONENTS.filter(c=>c.type===slot.type);const pages=Math.ceil(catalog.length/3);weaponPage=Math.min(weaponPage,pages-1);if(!mobile)text(slot.type.toUpperCase()+' / '+(slot.type==='turret'?'TRACKS SELECTED TARGET':'CUSTOM COMPONENT SLOT'),rx,261,10,accent);
 for(let i=0;i<3;i++){const item=catalog[weaponPage*3+i];if(!item)continue;const y=mobile?299+i*91:285+i*91,status=fitStatus(state,mountSlot,item.id),equipped=state.loadout[mountSlot]===item.id;rect(rx,y,rw,83,'#18201d');border(rx,y,rw,83);text(item.name.toUpperCase(),rx+10,y+9,11);text('PWR '+item.power,rx+rw-10,y+9,9,dim,'monospace','end');paragraph(item.desc,rx+10,y+29,rw-165,9);if(item.hulls)text('HULLS / '+item.hulls.map(h=>HULLS[h].name).join(' / '),rx+10,y+54,8,status.ok?accent:dim);if(item.drone)text('AUTO MINE / AUTO HAUL / MAX 4 ACTIVE',rx+10,y+65,8,dim);if('damage' in item)text(item.damage+' DMG / '+item.energy+' E / '+item.heat+' HEAT / '+item.rate+'s',rx+10,y+65,8,dim);button('fit:'+item.id,equipped?'FITTED':status.ok?(status.cost?status.cost+' S / '+status.research+' R':'FIT LICENSE'):status.reason,rx+rw-145,y+35,135,34,equipped);}
 const py=mobile?583:570;button('catalog:'+((weaponPage+pages-1)%pages),'PREV',rx,py,75,30);text('CATALOG '+(weaponPage+1)+'/'+pages,rx+rw/2,py+10,10,dim,'monospace','center');button('catalog:'+((weaponPage+1)%pages),'NEXT',rx+rw-75,py,75,30);
 button('refits','UPGRADE TREES',x,H-151,170,34);button('roles','SHIP ROLES',x+185,H-151,155,34);button('fit:','EMPTY MOUNT',x+ww-170,H-151,170,34);if(!mobile&&state.messageTime>0&&(!online.shared||online.status!==state.message))paragraph(online.shared?online.status:state.message,x,470,280,9,accent);
}
function hangarScreen(){
 const x=Math.max(28,(W-840)/2), width=Math.min(840,W-56);
 rect(0,96,W,H-202,'#101516fc');
 text('Ship hangar',x,124,22,ink,'serif');
 paragraph('Choose a fitted ship, then undock.',x,165,width,12);
 const fleet=shipHangar(state);
 for(let i=0;i<fleet.length;i++){
  const ship=fleet[i], y=201+i*66, active=i===state.hull;
  rect(x,y,width,57,'#18201d');border(x,y,width,57,active?accent:line);
  text(HULLS[i].name,x+12,y+10,13);
  text(ROLES[ship.role].name,x+12,y+31,10,dim);
  const weapons=ship.loadout.map(id=>WEAPONS.find(item=>item.id===id)?.name).filter(Boolean);
  if(weapons.length)text(weapons.slice(0,2).map(name=>__displayText(name!)).join(' / '),x+165,y+31,10,dim);
  if(active)text('Active ship',x+width-20,y+21,11,accent,'monospace','end');
  else button('fly-hull:'+i,'Select ship',x+width-155,y+11,142,35);
 }
 button('refits','RETURN',x,H-151,130,38);
 button('dock','UNDOCK / E',x+width-155,H-151,155,38,true);
 if(online.shared&&frontierNotice())paragraph(frontierNotice(),x+145,H-146,width-315,10,accent);
}

function marketScreen(){
 const x=Math.max(28,(W-840)/2), width=Math.min(840,W-56);
 rect(0,96,W,H-202,'#101516fc');
 text('Goods market',x,124,22,ink,'serif');
 const cargo:number[]=online.profile?.cargo||[0,0,0,0];
 text('Sector',x+180,132,10,dim);text(String(state.sector+1),x+234,132,10,accent);
 text('Cargo hold',x+width-92,130,11,accent,'monospace','end');
 text(cargo.reduce((sum,count)=>sum+count,0)+' / '+CARGO_LIMIT,x+width,130,11,ink,'monospace','end');
 paragraph('Trade at friendly stations. Prices vary across sectors.',x,168,width,12);
 const book=online.market;
 if(!book){paragraph('Dock at a surviving friendly base.',x,220,width,11,accent);}
 else for(let i=0;i<COMMODITIES.length;i++){
  const good=COMMODITIES[i], [stock,buy,sell]=book[i], y=205+i*79;
  rect(x,y,width,69,'#18201d');border(x,y,width,69);
  text(good.name,x+12,y+12,13);
  text('In hold',x+12,y+38,10,dim);
  text(String(cargo[i]),x+83,y+38,11,ink);
  if(buy){text('Stock',x+120,y+38,10,dim);text(String(stock),x+187,y+38,11,ink);}
  if(!buy){
   text('Prohibited cargo',x+width-13,y+27,11,danger,'monospace','end');
   continue;
  }
  const right=x+width;
  for(const [side,price,column] of [['buy',buy,right-218],['sell',sell,right-111]] as const){
   text(side==='buy'?'Buy one':'Sell one',column+49,y+8,10,dim,'monospace','center');
   const enabled=side==='buy'?stock>0&&state.scrap>=price&&cargo.reduce((sum,count)=>sum+count,0)<CARGO_LIMIT
    :cargo[i]>0&&stock<30;
   button('trade:'+side+':'+good.id+':'+price,price+' S',column,y+27,95,32,false,enabled);
  }
 }
 const notice=frontierNotice();
 if(notice)paragraph(notice,x,535,width,11,accent);
 else if(cargo[3])paragraph('Republic stations scan for relay cores.',x,535,width,11,danger);
 button('refits','RETURN',x,H-151,130,38);
}

function operationsScreen(){
 const x=Math.max(22,(W-860)/2),width=Math.min(860,W-44);
 rect(0,96,W,H-202,'#101516fc');
 if(W<700)text('Operations',x,118,16,ink,'serif');
 else text('Operations',x,118,22,ink,'serif');
 const tabs=['Contracts','Squadron','Wing','Discoveries'];
 const tabWidth=(width-24)/4;
 for(let i=0;i<tabs.length;i++)button('operation-tab:'+i,tabs[i],x+i*(tabWidth+8),153,tabWidth,35,operationTab===i);
 if(operationTab===1||operationTab===2)groupScreen(x,width,operationTab===1);
 else if(operationTab===3)discoveryScreen(x,width);
 else frontierScreen(x,width);
 button('world-back','RETURN TO FLIGHT',x,H-151,170,36);
 const notice=frontierNotice();
 if(notice)paragraph(notice,x+184,H-144,width-184,11,accent);
}

function groupScreen(x:number,width:number,squadron:boolean){
 const type=squadron?'squadron':'wing',groups=online.profile?.groups;
 const group=groups?.[type],list=groups?.[type+'List']||[];
 if(group){
  text(keepName(group.name),x,209,19,ink,'serif');
  button('group:'+type+':leave','Leave group',x+width-125,203,125,35);
  if(squadron){
   const me=group.members.find(member=>member.id===state.player.id);
   const page=rosterPage%Math.max(1,Math.ceil(group.members.length/6));
   for(const [i,member] of group.members.slice(page*6,page*6+6).entries()){
    const y=255+i*43;
    text(keepName(member.name),x+8,y+8,12,ink);
    text(member.role,x+width*.41,y+8,11,accent);
    text(member.online?'Online':'Offline',x+width*.64,y+8,10,dim);
    if(me?.role==='Commander'&&member.id!==me.id){
     const role=member.role==='Pilot'?'Officer':'Pilot';
     button('group:squadron:role:'+member.id+':'+role,role==='Officer'?'Promote':'Demote',x+width-95,y,95,29);
    }
   }
   if(group.members.length>6)button('roster-next','Next page',x,522,115,33);
   paragraph('Squadrons can claim and operate corporation hubs.',x,565,width,12);
  }else{
   for(const [i,member] of group.members.entries()){
    text(keepName(member.name),x+8,258+i*37,12);
    text(member.online?'Online':'Offline',x+width*.55,258+i*37,11,dim);
   }
   const target=selectedTarget(state);
   button('group:wing:contact','Share locked contact',x,385,200,38,true,!!target);
   if(group.contact){
    text('Shared contact',x,442,12,accent);
    text(group.contact.name?keepName(group.contact.name):'Hostile contact',x+150,442,11);
    text(Math.max(0,Math.ceil(group.contact.until-state.time))+'s',x+width-45,442,10,dim);
   }
   if(group.bounty){text('Bounty shared',x,474,12,accent);text(String(group.bounty)+' S',x+150,474,11);}
   paragraph('Lock a hostile in flight, then share it with your wing.',x,536,width,12);
  }
  return;
 }
 const entryId='frontier-group-name',placeholder=squadron?'Squadron name':'Wing name';
 ui.place('frontier-group-entry',{x:ox+x*K,y:oy+209*K},()=>{
  groupName=ui.textField(entryId,groupName,{width:Math.min(310,width-165)*K,maxChars:24,placeholder:__displayText(placeholder),arrows:false});
  if(ui.submitted(entryId)){act('group:'+type+':create');ui.setFocus(null);}
 });
 button('group:'+type+':create','Create group',x+width-134,207,134,39,true);
 const page=rosterPage%Math.max(1,Math.ceil(list.length/6));
 if(!list.length)paragraph('No open groups in your faction.',x,274,width,12);
 for(const [i,[id,name,count]] of list.slice(page*6,page*6+6).entries()){
  const y=270+i*44;
  text(keepName(name),x+8,y+9,12);
  text(String(count)+' / '+(squadron?12:3),x+width*.63,y+9,11,dim);
  button('group:'+type+':join:'+id,'JOIN',x+width-93,y,93,32);
 }
 if(list.length>6)button('roster-next','Next page',x,544,115,33);
}

function frontierScreen(x:number,width:number){
 const data=online.operations;
 if(!data)return;
 const goal=data.goal,hub=data.hub;
 text('Community goal',x,209,17,ink,'serif');
 text('Sector',x+175,213,10,dim);
 text(String(goal.sector+1)+' / '+goal.seconds+'s',x+226,213,12,accent);
 paragraph(goal.kind==='ore'?'Deliver imported cargo or mined ore to the marked sector.':'Hold the relay in the marked sector.',x,242,width,11);
 text(FACTIONS[0].short,x,267,11,ink);text(String(goal.score[0]),x+130,267,12,accent);
 text(FACTIONS[1].short,x+width*.49,267,11,ink);text(String(goal.score[1]),x+width*.49+130,267,12,accent);
 const relay=state.objectives.find(o=>o.sector===state.sector);
 const group=online.profile?.groups?.squadron;
 const ours=hub&&hub.faction===state.faction&&hub.corp===group?.id;
 const speed=Math.floor(Math.hypot(state.player.vx||0,state.player.vy||0));
 text('Speed',x,306,10,dim);text(String(speed)+' m/s',x+54,306,10,ink);
 if(data.last){
  text('Patrol control',x+164,306,10,dim);
  text(FACTIONS[data.last.winner].short,x+280,306,10,accent);
  text('Sector',x+390,306,10,dim);
  text(String(data.last.sector+1),x+444,306,10,accent);
 }
 text('Corporation hub',x,340,18,ink,'serif');
 if(hub){
  text(keepName(hub.name),x+195,344,12,accent);
  text('Power',x,375,11,dim);text(hub.power+' / 5',x+57,375,11);
  text('Skyhook cache',x+143,375,11,dim);text(String(hub.cache),x+262,375,11);
  if(hub.raid){text('Raid in progress',x+width-175,375,11,danger);text(hub.raid+'s',x+width-35,375,11,accent);}
 }
 if(!hub||hub.faction!==state.faction){
  button('operation:plant','Plant hub / 70 S',x,405,182,34,false,!!group&&relay?.owner===state.faction);
  if(hub)button('operation:raid','Breach skyhook',x+194,405,177,34,false,dist(hub.hook,state.player)<155&&speed<110&&hub.cache>0);
 }
 if(ours){
  const bw=(width-16)/3;
  for(let i=0;i<3;i++){
   const tuned=hub.ore===i,label=__displayText(COMMODITIES[i].name);
   button('operation:ore:'+i,tuned?COMMODITIES[i].name:keepName(label+' / 30 S'),x+i*(bw+8),410,bw,33,tuned,tuned||state.scrap>=30);
  }
  if(!hub.threat)button('operation:threat-upgrade','Install threat beacon / 40 S',x,455,230,34);
  else if(hub.wave){text('Threat wave',x,463,12,accent);text(String(hub.wave)+' / 3',x+112,463,11);}
  else button('operation:threat','Start threat site',x,455,208,34);
 }
 if(relay?.owner>=0&&relay.owner!==state.faction)button('operation:jam','Jam hostile relay',x,504,178,34,false,!relay.jammed&&dist(relay,state.player)<180&&speed<110);
 paragraph(hub?.faction!==state.faction&&hub?'Approach the rival cache, slow below 110 m/s and breach it.':'Hubs require a captured relay. Hold close to install or tune upgrades.',x,551,width,11);
}

function discoveryScreen(x:number,width:number){
 const finds=discoveries().filter(mark=>discoverySector===null||mark.sector===discoverySector);
 button('operation:discover','Mark nearby discovery',x,207,210,38,true);
 if(discoverySector!==null){
  text('Sector',x+width-110,219,11,accent);
  text(String(discoverySector+1),x+width-45,219,11);
 }
 paragraph('Mark a rich asteroid or wreck within 260 m. Your faction can see it.',x,264,width,11);
 const page=rosterPage%Math.max(1,Math.ceil(finds.length/6));
 for(const [i,mark] of finds.slice().reverse().slice(page*6,page*6+6).entries()){
  const y=302+i*37;
  const key=discoveryKey(mark);
  button('track-discovery:'+key,mark.name,x,y-7,width*.39,29,key===trackedDiscovery);
  text('Sector',x+width*.43,y,10,dim);
  text(String(mark.sector+1)+' / '+mark.x+', '+mark.y,x+width*.61,y,11);
 }
 if(finds.length>6)button('roster-next','Next page',x,540,115,33);
}
function roleMenu(){rect(0,96,W,H-202,'#101516f5');const x=Math.max(28,(W-960)/2),ww=Math.min(960,W-56),cols=W<900?2:3,cw=(ww-12*(cols-1))/cols,ch=W<900?104:153;const world=online.shared;text('ACTUAL SHIP / HULL & ROLE',x,125,12,accent);text(state.scrap+' SCRAP',x+ww,125,12,ink,'monospace','end');text('Change role at a friendly base. Larger hulls add mounts in HULL / OUTFIT.',x,175,10,dim);for(let i=0;i<ROLES.length;i++){const role=ROLES[i],xx=x+i%cols*(cw+12),yy=230+Math.floor(i/cols)*(ch+12);rect(xx,yy,cw,ch,'#18201d');border(xx,yy,cw,ch);text(__displayText(role.name),xx+10,yy+10,11);paragraph(role.desc,xx+10,yy+31,cw-20,9);button('role:'+i,state.role===i?'CURRENT':role.cost+' S / REFIT',xx+10,yy+ch-35,cw-20,27,state.role===i);}button('refits','RETURN',x,H-151,170,34);text(world?online.status:state.message,x+190,H-140,9,accent);}
function worldChart(){
 rect(0,96,W,H-202,'#101516fc');const x=Math.max(28,(W-960)/2),ww=Math.min(960,W-56),rh=Math.min(43,(H-320)/9);
 const found=new Array<number>(9).fill(0);
 for(const mark of discoveries())found[mark.sector]++;
 text('SECTOR WAR / DESTROY EVERY ENEMY BASE',x,123,12,accent);text('Jump between surviving friendly bases while docked.',x,153,10,dim);
 text('Patrol control',x+ww*.56,153,10,dim,'monospace','center');
 text('Discoveries',x+ww*.72,153,10,dim,'monospace','center');
 for(let i=0;i<9;i++){const yy=190+i*rh,ours=state.bases.find(b=>b.sector===i&&b.faction===state.faction),theirs=state.bases.find(b=>b.sector===i&&b.faction!==state.faction);text('SECTOR '+(i+1)+(state.sector===i?' / HERE':''),x,yy+8,10);const relay=state.objectives.find(o=>o.sector===i),owner=relay?.owner,control=online.operations?.patrols?.[i];
  if(owner===0||owner===1)text(relay.jammed?'Jammed':FACTIONS[owner].short,x+ww*.16,yy+8,9,owner===state.faction?accent:danger);
  text('ALLY '+(ours?.hp>0?Math.ceil(ours.hp)+' HP':'DESTROYED'),x+ww*.26,yy+8,9,ours?.hp>0?ink:danger);
  text('ENEMY '+(theirs?.hp>0?Math.ceil(theirs.hp)+' HP':'DESTROYED'),x+ww*.43,yy+8,9,theirs?.hp>0?danger:dim);
  if(control===0||control===1)circle(x+ww*.6,yy+13,4,control===state.faction?accent:danger,true);
  if(found[i])button('chart-discoveries:'+i,String(found[i]),x+ww*.72-22,yy,44,rh-5);
  if(ours?.hp>0)button('sector:'+i,'JUMP',x+ww-74,yy,74,rh-5,state.sector===i);
 }
 button('world-back','RETURN TO FLIGHT',x,H-151,190,34);
 button('operations','Operations',x+202,H-151,136,34);
}
function worldResults(){
 const result=online.results;if(!result)return;rect(0,96,W,H-202,'#101516fc');const x=Math.max(28,(W-1000)/2),ww=Math.min(1000,W-56),mobile=W<900;
 text(result.winner<0?'WORLD DRAW':FACTIONS[result.winner].name.toUpperCase()+' WINS THE WORLD',x,123,mobile?17:25,ink,'serif');text('DURATION '+Math.floor(result.duration/60)+'m '+result.duration%60+'s / ALL ENEMY BASES DESTROYED',x,164,10,accent);
 const rows=Math.max(1,Math.floor((H-355)/(mobile?38:24))),pages=Math.max(1,...result.teams.map(t=>Math.ceil(t.length/rows)));routePage=Math.min(routePage,pages-1);
 for(let f=0;f<2;f++){const xx=x+f*(ww+20)/2,cw=(ww-20)/2;text(FACTIONS[f].name.toUpperCase(),xx,200,12,f===result.winner?ink:dim);if(mobile)text('PILOT / SCORE / K:D / BASES',xx,225,8,dim);else for(const [label,offset] of [['PILOT',0],['SCORE',.48],['K:D',.62],['BASES',.77],['SALVAGE',.9]] as [string,number][])text(label,xx+cw*offset,225,8,dim);const team=result.teams[f].slice(routePage*rows,(routePage+1)*rows);for(let i=0;i<team.length;i++){const p=team[i],yy=248+i*(mobile?38:24);text('#'+(routePage*rows+i+1)+' '+p.name.slice(0,mobile?14:18),xx,yy,10);if(mobile)text(p.score+' / '+p.kills+':'+p.deaths+' / '+p.bases,xx,yy+15,9,accent);else{ text(String(p.score),xx+cw*.48,yy,9,accent);text(p.kills+':'+p.deaths,xx+cw*.62,yy,9,accent);text(String(p.bases),xx+cw*.77,yy,9,accent);text(String(p.salvage),xx+cw*.9,yy,9,accent);}}}
 button('world-next',online.busy?'CONNECTING...':'JOIN NEXT WORLD',x,H-151,230,36,true);button('back-solo','MAIN MENU',x+245,H-151,160,36);if(pages>1)button('chart-page:'+((routePage+1)%pages),'MORE PILOTS',x+ww-130,H-151,130,36);
}
function factionText(value:string){return state.faction===1?value.replaceAll('REBEL','REPUBLIC').replaceAll('Rebel','Republic').replaceAll('rebel','Republic'):value;}
function chart(){
 rect(0,96,W,H-202,'#101516f5');const x=Math.max(28,(W-980)/2),ww=Math.min(980,W-56),cols=W<900?2:3,cw=(ww-(cols-1)*12)/cols,ch=W<900?128:155;const allRoutes=routes(state),pageSize=W<900?4:6;routePage=Math.min(routePage,Math.max(0,Math.ceil(allRoutes.length/pageSize)-1));const options=allRoutes.slice(routePage*pageSize,(routePage+1)*pageSize);text('CHOOSE YOUR NEXT OPERATION',x,126,10,accent);text('A route has a price.',x,150,36,ink,'serif');paragraph(campaignStatus(state).text,x,194,ww,9,dim);text(factionText('CIPHERS: THE HOLLOW / REBEL FRONTIER / SILENT ARCHIVE RELAYS'),x,212,8,accent);
 for(let i=0;i<options.length;i++){const r=options[i],xx=x+(i%cols)*(cw+12),yy=229+Math.floor(i/cols)*(ch+12);rect(xx,yy,cw,ch,'#18201d');border(xx,yy,cw,ch);text(factionText(r.name),xx+12,yy+12,12);text(r.risk+' RISK / TOLL '+r.toll+' S',xx+12,yy+35,9,accent);paragraph(r.bonus,xx+12,yy+55,cw-24,9);if(W>900)paragraph(factionText(r.note),xx+12,yy+85,cw-24,9);button('route:'+r.id,clear(state)?(state.cleared.includes(r.id)?'REVISIT →':'JUMP →'):'OUTPOSTS ACTIVE',xx+12,yy+ch-40,cw-24,29,clear(state)&&state.scrap>=r.toll);}
 button('dock','RETURN TO FLIGHT',x,H-158,190,38);if(routePage>0)button('chart-page:'+(routePage-1),'PREV',x+205,H-158,80,38);if((routePage+1)*pageSize<allRoutes.length)button('chart-page:'+(routePage+1),'MORE',x+300,H-158,80,38);if(state.messageTime>0)text(state.message,x,H-182,9,accent);
}
function lobby(){
 rect(0,96,W,H-202,'#101516fa');const x=Math.max(28,(W-1000)/2),ww=Math.min(1000,W-56);text('STARHERMIT / ONLINE OPERATIONS',x,123,10,accent);text('Bring a second pilot.',x,148,34,ink,'serif');paragraph(online.status,x,198,ww,11);
 let yy=247;for(const [i,key] of ['salvage','convoy','relay'].entries()){button('mission:'+key,['SALVAGE SIEGE','CONVOY RUN','TWIN RELAYS'][i],x+i*(ww+10)/3,yy,(ww-20)/3,36,online.mission===key);}
 const help=online.mission==='salvage'?'Recover 600 scrap, defend the core, then return together.':online.mission==='convoy'?'Protect a moving freighter for 90 seconds. Rescue a downed partner.':'One pilot per beacon. Hold both relays for 12 seconds under fire.';paragraph(help,x,yy+52,ww,11);text('TRACTOR NEAR A DOWNED PARTNER FOR 4s TO REVIVE THEM.',x,yy+86,10,accent);
 text(online.room?'ROOM CODE / '+online.code:'TYPE A ROOM CODE / '+(online.code||'—'),x,yy+120,14);text(online.room?online.room.participants.map(p=>p.username).join(' + '):'Or leave the code empty to find an open mission.',x,yy+146,10,dim);
 button('sign-in','SIGN IN',x,yy+177,ww/4-8,38);button('host','HOST ROOM',x+ww/4,yy+177,ww/4-8,38);button('join','JOIN ROOM',x+ww/2,yy+177,ww/4-8,38);button('online-start',online.busy?'WORKING...':'START CO-OP',x+ww*.75,yy+177,ww/4,38,online.isHost);
 text('DAILY SCRAP / BEST RUN / RESETS 00:00 UTC',x,yy+238,11,accent);const first=online.entries.slice(0,3);for(let i=0;i<first.length;i++)text('#'+first[i].rank+'  '+first[i].username+'  /  '+first[i].score+' SCRAP',x,yy+264+i*21,11);if(!first.length)text(online.boardReady?'No ranked runs yet.':'Publisher must provision the daily-scrap board.',x,yy+264,10,dim);
 button('daily','RANKED SOLO / 120s',x+ww-240,yy+258,240,36,true);button('refresh','REFRESH BOARD',x+ww-240,yy+305,240,32);button('back-solo','BACK TO SOLO',x,H-157,190,38);
}
function overlay(title:string,subtitle:string,backdrop='#101516e8'){rect(0,96,W,H-192,backdrop);text(title,W/2,H/2-90,52,ink,'serif','center');text(subtitle,W/2,H/2-12,12,dim,'monospace','center');}
function help(){rect(0,96,W,H-192,'#101516f5');text('Flight manual',W/2,128,38,ink,'serif','center');let x=W/2-245,y=198;for(let t of ['W / UP          Forward thrust','S / DOWN        Reverse thrust','A / LEFT        Strafe left','D / RIGHT       Strafe right','MOUSE           Turn toward cursor (hull turn rate)','CLICK / TAB     Fire + select / cycle turret target','SPACE           Fire / automatic aim on touch','EITHER SHIFT    Afterburner boost','Q / C / L       EMP / Cloak / Lay mine','V               Hold for proximity voice (enable first)','T / M           Tractor beam / sector chart','R / P           Fleet stance / tactical pause','E / ENTER       Dock at ring / launch','WHEEL / + -     Combat zoom up to 3.6x']){text(t,x,y,11);y+=20;}text('Disable rebel outposts; complete orders; regroup at the garrison.',W/2,y+10,11,accent,'monospace','center');button('help','CLOSE MANUAL',W/2-90,y+43,180,40,true);}
onRender(__l10nRender(()=>{let f=frame();K=Math.max(.1,Math.min(f.width/(f.width<f.height*.9?600:1100),f.height/760));W=f.width/K;H=f.height/K;ox=shake?(Math.random()-.5)*shake*K:0;oy=shake?(Math.random()-.5)*shake*K:0;buttons=[];if(touchControlsReady&&(lastTouchFlight!==touchFlightActive()||lastCompactTouch!==(touchLogicalWidth()<600)))refreshTouchControls();rect(0,0,W,H,black);if(mode==='title'){cx=-210;cy=220;}world();hud();if(mode==='title')title();if(mode==='dock'||mode==='worldrefit')dock();if(mode==='outfit'||mode==='worldoutfit')outfit();if(mode==='roles'||mode==='worldroles')roleMenu();if(mode==='hangar'||mode==='worldhangar')hangarScreen();if(mode==='worldmarket')marketScreen();if(mode==='worldoperations')operationsScreen();if(mode==='chart')chart();if(mode==='worldchart')worldChart();if(mode==='worldresults')worldResults();if(mode==='lobby')lobby();if(paused&&mode==='play'&&!state.dead){overlay('Hold the line.','TACTICAL PAUSE / YOUR FLEET IS HOLDING POSITION');button('pause','RESUME FLIGHT',W/2-110,H/2+46,220,45,true);button('reset','RESET EXPEDITION',W/2-110,H/2+104,220,40);}if(state.dead){const wreck=state.fx.find(f=>f.playerWreck),age=wreck?wreck.max-wreck.t:1,opacity=Math.round(90+142*Math.min(1,age/.8)).toString(16).padStart(2,'0');overlay('Lost to the belt.','YOUR EXPEDITION CAN RESUME FROM ITS LAST REFIT','#101516'+opacity);button('launch','REBUILD AT CHECKPOINT',W/2-140,H/2+42,280,45,true);button('reset','RESET EXPEDITION',W/2-140,H/2+100,280,40);}if(state.won&&!online.shared){overlay(state.faction===1?'The Rebellion rises.':'The Republic stands.',(state.faction===1?'REPUBLIC COMMAND DEFEATED / ':'REBEL COMMAND DEFEATED / ')+state.kills+' HOSTILES DESTROYED');button('reset','RESET EXPEDITION',W/2-140,H/2+50,280,45,true);}if(showHelp)help();}));

// localization-runtime:menu
import { installLanguageMenu as __installLanguageMenu } from "./l10n/menu.js";
__installLanguageMenu(true);
