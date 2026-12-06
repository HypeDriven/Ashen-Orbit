// Shared frontier: bounded client movement, authoritative combat and progression.
var universeLegacy=globalThis.game;
function uRound(n){return Math.round(n*10)/10;}
function uRole(p){return ROLES[p.role]||ROLES[0];}
function uStats(p){var st=shipStats(p),motion=pilotMotionStats(p,st);return {hp:st.hp,shield:st.shield,speed:motion.speed,turn:motion.turn,radius:motion.radius};}
function uBase(f){return {x:FACTIONS[f].baseX,y:0};}
function uFriendlyBase(s,p){var closest=null,best=Infinity;for(var i=0;i<s.bases.length;i++){var b=s.bases[i];if(b.faction!==p.faction||b.hp<=0)continue;var d=distance(p,b);if(d<best){best=d;closest=b;}}return closest;}
function uAtBase(s,p){var base=uFriendlyBase(s,p);return base&&distance(p,base)<280?base:null;}
function uProfile(p){return {hull:p.hull,role:p.role,tech:p.tech,upgrades:p.upgrades,loadout:p.loadout,hangar:shipHangar(p),cargo:p.cargo||readCargo(),owned:p.owned,cleared:p.cleared,stance:p.stance||0,trust:{policy:4,untrusted:!!p.untrusted,violations:p.violations||0,authority:movementAuthority(p),reason:p.lastFlightReason||''}};}
function uProfilePacket(s,p){return {to:[p.id],data:{type:'profile',profile:{...uProfile(p),groups:uGroupView(s,p)}}};}
function uSaved(p,s){return Object.assign(uProfile(p),{world:s.worldId,scrap:p.scrap,faction:p.faction,total:p.total,day:s.day,dayScrap:p.dayScrap,spawnSeq:p.spawnSeq||0,squadron:uSquadronSave(s,p),cargoOrigins:p.cargoOrigins});}
function uSave(s,ctx){var docs={};Object.keys(s.parked||{}).forEach(function(id){if(s.parkedDirty&&s.parkedDirty[id]&&ctx.players.some(function(p){return p.id===id;})){delete s.parkedDirty[id];docs[id]=Object.assign({},ctx.playerStates&&ctx.playerStates[id]||{},{universe:s.parked[id],flightTrust:s.parked[id].trust});}});s.pilots.filter(function(p){return !p.ai;}).forEach(function(p){docs[p.id]=Object.assign({},ctx.playerStates&&ctx.playerStates[p.id]||{},{universe:uSaved(p,s),flightTrust:{policy:4,untrusted:!!p.untrusted,violations:p.violations||0}});});return docs;}
function uRecord(s,p){s.records[p.id]=[p.id,p.name,p.faction,p.kills||0,p.deaths||0,p.baseKills||0,Math.round(p.damage||0),p.total||0,p.shots||0,!!p.untrusted];}
function uAdd(s,ctx,person){
 var parked=s.parked[person.id],stored=ctx.playerStates&&ctx.playerStates[person.id]||{},saved=parked||stored.universe||{},same=saved.world===s.worldId,trust=stored.flightTrust||saved.trust||{};
 var currentTrust=trust.policy===4||saved.trust&&saved.trust.policy===4;
 var p={id:person.id,pilot:true,flightPolicy:4,name:(person.displayName||person.name||'Pilot').slice(0,20),faction:saved.faction===1?1:saved.faction===0?0:-1,x:0,y:0,vx:0,vy:0,a:-Math.PI/2,hp:0,max:176,energy:100,boost:100,heat:0,overheated:false,cloaked:false,lock:0,mineCd:0,respawn:0,input:clean({}),inputAck:0,lastInput:ctx.now,choiceAt:-100,spawnSeq:same?saved.spawnSeq||0:0,hull:same?clamp(saved.hull,0,4)|0:0,role:same?clamp(saved.role,0,5)|0:0,scrap:same?clamp(saved.scrap,0,1000000):120,tech:same?clamp(saved.tech,0,10000):0,upgrades:same&&saved.upgrades||{gun:1,armor:0},loadout:same&&saved.loadout||defaultLoadout(),owned:same&&saved.owned||['cannon','drive','reactor','barrier'],cleared:same&&saved.cleared||[],total:same?saved.total||0:0,dayScrap:saved.day===s.day?saved.dayScrap||0:0,sector:4,untrusted:!!(currentTrust&&(trust.untrusted||saved.trust&&saved.trust.untrusted)),violations:currentTrust?Math.max(trust.violations||0,saved.trust&&saved.trust.violations||0):0,kills:0,deaths:0,baseKills:0,damage:0,shots:0,profileDirty:true};
 p.loadout=HULLS[p.hull].mounts.map(function(m,i){return compatible(m,p.loadout[i],p.hull)?p.loadout[i]||null:null;});
 if(!same)uRecoverSquadron(s,p,saved.squadron);
 p.hangar=shipHangar(p,same?saved.hangar:null);uReadPilotCargo(p,same?saved.cargo:null,same?saved.cargoOrigins:null);
 if(s.records[p.id]){var row=s.records[p.id];p.kills=row[3];p.deaths=row[4];p.baseKills=row[5];p.damage=row[6];p.total=row[7];p.shots=row[8];}
 s.pilots.push(p);delete s.parked[p.id];if(s.parkedDirty)delete s.parkedDirty[p.id];if(p.faction>=0)uSpawn(s,p);
}
function uMigrate(s,ctx){
 s.pilots.forEach(function(p){if(p.equipmentPolicy!==1&&p.loadout){p.loadout=HULLS[p.hull||0].mounts.map(function(m,i){return compatible(m,(p.loadout||[])[i],p.hull||0)?(p.loadout||[])[i]||null:null;});p.equipmentPolicy=1;p.mounts=[];p.profileDirty=true;}if(p.flightPolicy!==4){p.flightPolicy=4;p.untrusted=false;p.violations=0;p.lastFlightReason='';if(p.audit)p.audit.score=0;p.profileDirty=true;}});
 s.squadrons=s.squadrons||[];s.wings=s.wings||[];s.markets=s.markets||[];s.marketEpoch=s.marketEpoch||0;
 s.pilots.forEach(p=>{if(!p.cargoOrigins&&!p.ai)uReadPilotCargo(p,p.cargo);});
 uFrontierInit(s);
 if(s.version===2)return;
 s.worldId=s.worldId||ctx.sessionId||'local';s.escorts=s.escorts||[];s.records=s.records||{};s.parked=s.parked||{};
 var old=s.bases||[];s.bases=[];s.beacons=[];
 for(var sec=0;sec<9;sec++){for(var f=0;f<2;f++){var previous=sec===4?old.find(function(b){return b.faction===f;}):null;s.bases.push({id:'base-'+f+'-'+sec,base:true,x:FACTIONS[f].baseX,y:sectorY(sec),hp:previous?Math.min(1600,previous.hp):1600,max:1600,faction:f,sector:sec,cd:0,a:0});}s.beacons.push({x:0,y:sectorY(sec),sector:sec,owner:-1,charge:0});}
 s.pilots.forEach(function(p){p.pilot=true;p.tech=p.tech||0;p.upgrades=p.upgrades||{gun:1,armor:0};p.owned=p.owned||['cannon','drive','reactor','barrier'];p.cleared=p.cleared||[];p.loadout=p.loadout||HULLS[p.hull||0].mounts.map(function(m,i){return compatible(m,defaultLoadout()[i],p.hull)?defaultLoadout()[i]||null:null;});p.boost=100;p.heat=0;p.sector=sectorAt(p.y);p.profileDirty=true;p.max=uStats(p).hp;p.hp=Math.min(p.hp,p.max);p.maxShield=uStats(p).shield;resetFlightAudit(p,ctx.now);});s.version=2;
}
function uOnline(ctx,id){return !ctx.presence||!!(ctx.presence[id]&&ctx.presence[id].online);}
function uWarp(s,p,out){if(p.hp<=0||p.faction<0)return;serverVisual(s,'warp',p.x,p.y,{max:.85,size:uStats(p).radius,a:p.a,out:!!out,hull:p.hull,role:p.role,faction:p.faction});}
function uDepart(s,p){uWarp(s,p,true);uRecord(s,p);if(!p.ai){s.parked[p.id]=uSaved(p,s);s.parkedDirty=s.parkedDirty||{};s.parkedDirty[p.id]=true;}s.escorts=s.escorts.filter(function(e){return e.owner!==p.id;});s.rosterDirty=true;}
function uReconcile(s,ctx){
 uMigrate(s,ctx);s.parked=s.parked||{};s.records=s.records||{};s.exited=s.exited||{};
 var humans=ctx.players.filter(function(p){if(!uOnline(ctx,p.id)){delete s.exited[p.id];return false;}return !p.ai&&!s.exited[p.id];}),ids=new Set(humans.map(function(p){return p.id;}));
 s.pilots=s.pilots.filter(function(p){if(p.ai||ids.has(p.id))return true;uDepart(s,p);return false;});
 var parkedIds=Object.keys(s.parked);while(parkedIds.length>100){var oldest=parkedIds.shift();delete s.parked[oldest];if(s.parkedDirty)delete s.parkedDirty[oldest];}
 var recordIds=Object.keys(s.records);while(recordIds.length>64)delete s.records[recordIds.shift()];
 var pilotIds=new Set(s.pilots.map(function(p){return p.id;})),humanCount=s.pilots.filter(function(p){return !p.ai;}).length;humans.forEach(function(person){if(!pilotIds.has(person.id)&&humanCount<WORLD_CAPACITY){uAdd(s,ctx,person);pilotIds.add(person.id);humanCount++;}});s.pilots.forEach(function(p){p.online=true;});uBotPopulation(s,ctx);
}
function uSpawn(s,p){
 var base=uFriendlyBase(s,p);if(!base){p.hp=0;p.respawn=0;return false;}
 var st=uStats(p);p.x=base.x;p.y=base.y+120;p.sector=base.sector;p.vx=p.vy=p.av=0;p.pendingInputs=[];p.input=clean({});p.latestMotion=null;p.impactX=p.impactY=0;p.impactAt=s.time;p.hp=p.max=st.hp;p.shield=p.maxShield=st.shield;p.energy=p.boost=100;p.heat=0;p.overheated=false;p.cloaked=false;p.respawn=0;p.lock=3;p.spawnSeq=(p.spawnSeq||0)+1;p.mounts=[];p.warpAt=s.time;resetFlightAudit(p,s.now);uWarp(s,p,false);return true;
}
function uCreate(ctx){
 if(ctx.players.filter(function(p){return !p.ai&&uOnline(ctx,p.id);}).length>WORLD_CAPACITY)return {ok:false,error:'Universe capacity reached.'};
 var s={kind:'universe',version:2,worldId:ctx.sessionId||'local',now:ctx.now,time:0,tick:0,day:Math.floor(ctx.now/86400000),pilots:[],parked:{},records:{},rocks:[],bullets:[],mines:[],loot:[],enemies:[],escorts:[],fx:[],next:1,spawn:6,control:[0,0],bases:[],beacons:[],ended:false,winner:-1};
 for(var sector=0;sector<WORLD_SECTORS;sector++){
  for(var faction=0;faction<2;faction++)s.bases.push({id:'base-'+faction+'-'+sector,base:true,x:FACTIONS[faction].baseX,y:sectorY(sector),hp:1600,max:1600,faction:faction,sector:sector,cd:0,a:0});
  s.beacons.push({x:0,y:sectorY(sector),sector:sector,owner:-1,charge:0});
  for(var j=0;j<4;j++){var index=sector*4+j,a=index*2.39996,r=500+j*240;s.rocks.push({x:uRound(Math.cos(a)*r),y:uRound(sectorY(sector)+Math.sin(a)*500),r:30+j*8,hp:42,type:index%10,a:index,seed:index+934,mineral:index%3,ore:36});}
 }
 uReconcile(s,ctx);return {ok:true,sessionState:s};
}
function uLeaderboard(s){
 var rows={};Object.keys(s.records).forEach(function(id){rows[id]=s.records[id];});s.pilots.forEach(function(p){rows[p.id]=[p.id,p.name,p.faction,p.kills||0,p.deaths||0,p.baseKills||0,Math.round(p.damage||0),p.total||0,p.shots||0,!!p.untrusted];});
 var score=function(r){return r[5]*1000+r[3]*100+Math.floor(r[6]/10)+r[7];};
 return [0,1].map(function(f){return Object.keys(rows).map(function(id){return rows[id];}).filter(function(r){return r[2]===f;}).sort(function(a,b){return score(b)-score(a)||a[4]-b[4]||a[0].localeCompare(b[0]);}).slice(0,64).map(function(r){return {id:r[0],name:r[1],kills:r[3],deaths:r[4],bases:r[5],damage:r[6],salvage:r[7],shots:r[8],untrusted:r[9],score:score(r)};});});
}
function uFinish(s){
 if(s.ended)return;var live=[0,1].map(function(f){return s.bases.some(function(b){return b.faction===f&&b.hp>0;});});
 if(live[0]&&live[1])return;
 s.ended=true;s.winner=live[0]?0:live[1]?1:-1;s.results={winner:s.winner,duration:Math.round(s.time),teams:uLeaderboard(s),bases:s.bases.map(function(b){return {faction:b.faction,sector:b.sector,destroyed:b.hp<=0};})};
}
function uMotionIntent(e){var row=encodeFlightEvent(e);row[0]=Math.round(row[0]*1000)/1000;row[1]=0;for(var i=3;i<=8;i++)if(Number.isFinite(row[i]))row[i]=Math.round(row[i]*1000)/1000;row[5]=clamp(row[5]-(e.controls.brake?1:0),-1,1);return row.slice(0,12);}
function uPilotRows(s,f,sector,allies){var center=sector===undefined?0:sectorY(sector),nearby=function(e){return sector===undefined||Math.abs(e.y-center)<2400;};
 allies=allies||s.pilots.filter(function(p){return p.faction===f&&p.hp>0;});var shown=s.pilots.filter(function(p){return p.faction>=0&&nearby(p)&&(!p.cloaked||p.faction===f||allies.some(function(a){return visibleShip(a,p);}));}),mineCounts=new Map();for(var i=0;i<s.mines.length;i++)mineCounts.set(s.mines[i].owner,(mineCounts.get(s.mines[i].owner)||0)+1);
 var pilots=shown.map(function(p){var st=pilotMotionStats(p);return [p.id,p.name,p.faction,uRound(p.x),uRound(p.y),uRound(p.vx),uRound(p.vy),Math.round(p.a*1000)/1000,Math.ceil(p.hp),p.max,Math.round(p.shield||0),p.hull,p.role,p.cloaked,Math.round(p.energy),p.faction===f?p.scrap:0,uRound(p.respawn),mineCounts.get(p.id)||0,p.hp>0&&s.now-p.lastInput<800?p.input.voiceLevel||0:0,p.inputAck||0,p.spawnSeq||0,movementAuthority(p),p.correctionSeq||0,p.sector,Math.round(p.boost),Math.round(p.heat),Math.round((p.av||0)*1000)/1000,!!p.thrusting,uMotionIntent({at:p.inputAt||s.time,seq:p.input.seq||0,controls:p.input}),(p.pendingInputs||[]).concat(p.botPlanned?[{at:p.botPlanned.at,seq:0,controls:p.botPlanned.controls}]:[]).slice(0,3).map(uMotionIntent),[uRound(st.speed),Math.round(st.turn*1000)/1000],p.warpAt??-10];});
 return pilots;
}
var uWeaponIndices=new Map(WEAPONS.map(function(w,i){return [w.id,i];}));
function uView(s,f,sector){
 var center=sector===undefined?0:sectorY(sector),nearby=function(e){return sector===undefined||Math.abs(e.y-center)<2400+(e.r||0);};
 var allies=s.pilots.filter(function(p){return p.faction===f&&p.hp>0;}),pilots=uPilotRows(s,f,sector,allies),pilotIds=[],pilotIndices=new Map(),humanCount=0;for(var i=0;i<s.pilots.length;i++){var p=s.pilots[i];pilotIndices.set(p.id,i);pilotIds.push(p.id);if(!p.ai&&p.online!==false)humanCount++;}
 var enemies=[];for(var pass=0;pass<2;pass++){var list=pass?s.escorts:s.enemies;for(var i=0;i<list.length;i++){var e=list[i];if(!nearby(e))continue;enemies.push([e.id,uRound(e.x),uRound(e.y),uRound(e.vx||0),uRound(e.vy||0),Math.round(e.a*1000)/1000,Math.ceil(e.hp),e.max||150,e.faction,e.kind||0,e.owner?pilotIndices.get(e.owner)??-1:-1,e.mining?1:0,Math.round(e.cargo||0),e.carrierRound!==undefined?1:0]);}}
 var rocks=[];for(var i=0;i<s.rocks.length;i++){var r=s.rocks[i];if(nearby(r))rocks.push([uRound(r.x),uRound(r.y),uRound(r.r),Math.ceil(r.hp),r.type,Math.round(r.a*1000)/1000,uRound(r.vx||0),uRound(r.vy||0),Math.round((r.spin||0)*1000)/1000,r.mineral??-1]);}
 var shotRows=[];for(var i=0;i<s.bullets.length;i++){var b=s.bullets[i];if(!nearby(b)||Math.abs(b.x)>=3500||Math.abs(b.y)>=7500)continue;var v=projectileVelocity(b,weapon(b.weapon)||{});shotRows.push([b.id,uRound(b.x),uRound(b.y),uRound(v.vx),uRound(v.vy),uRound(b.t),b.faction,uRound(b.dmg),uWeaponIndices.get(b.weapon)??-1]);}
 var baseRows=[],core=null,progress=0;for(var i=0;i<s.bases.length;i++){var b=s.bases[i];baseRows.push([b.faction,b.sector,b.x,b.y,Math.ceil(b.hp),b.max,Math.round(b.a*100)/100]);if(!core&&b.faction===f&&b.sector===4)core=b;if(b.faction!==f&&b.hp<=0)progress++;}core=core||s.bases[f];
 var beacons=[];for(var i=0;i<s.beacons.length;i++){var b=s.beacons[i];beacons.push([b.x,b.y,b.owner,uRound(b.charge),b.sector,b.jamUntil>s.time?1:0]);}
 var view={kind:'universe',worldId:s.worldId,mission:'universe',time:Math.round(s.time*1000)/1000,tick:s.tick,pilots:pilots,enemies:enemies,pilotIds:pilotIds,rocks:rocks,bullets:[],shots:packShots(shotRows),loot:s.loot.filter(nearby),mines:s.mines.filter(function(m){return m.faction===f||allies.some(function(a){return distance(a,m)<240;});}).map(function(m){return [m.id,m.x,m.y,m.faction,uRound(m.arm),uRound(m.t)];}),bases:baseRows,beacons:beacons,market:uMarketView(s,f,sector),operations:uOperationsView(s,f,sector),fx:s.fx.filter(function(e){return nearby(e)&&e.effect!=='muzzle';}),core:core,message:s.ended?'WORLD COMPLETE':('SECTOR WAR / '+humanCount+'/'+WORLD_CAPACITY+' PILOTS / DESTROY EVERY ENEMY BASE'),ended:s.ended,won:s.ended&&s.winner===f,progress:progress,goal:WORLD_SECTORS,results:s.ended?s.results:null};
 return view;
}
function uPackets(s,f,recipients,sector){
 var view=uView(s,f,sector),messages=[];
 if(JSON.stringify(view).length<=13500)return [{to:recipients,data:{type:'snapshot',world:view}}];
 // Stream bounded chunks before their commit snapshot. FIFO sockets make the
 // client publish the whole frame together, with no invisible nearby colliders.
 if(view.shots){for(var offset=0;offset<view.shots.length;offset+=11952)messages.push({to:recipients,data:{type:'shot-part',time:view.time,shots:view.shots.slice(offset,offset+11952)}});view.shots='';}
 var fields=['pilots','rocks','bullets','loot','mines','enemies','fx'];
 fields.forEach(function(kind){var values=view[kind];for(var i=0,chunk=kind==='pilots'?12:24;i<values.length;i+=chunk)messages.push({to:recipients,data:{type:'entity-part',time:view.time,kind:kind,values:values.slice(i,i+chunk)}});view[kind]=[];});
 if(view.results){var result=view.results;messages.push({to:recipients,data:{type:'world-results',worldId:s.worldId,results:Object.assign({},result,{teams:[[],[]]})}});result.teams.forEach(function(rows,faction){for(var i=0;i<rows.length;i+=12)messages.push({to:recipients,data:{type:'results-team',faction:faction,rows:rows.slice(i,i+12)}});});view.results=null;}
 view.multipart=true;messages.push({to:recipients,data:{type:'snapshot',world:view}});return messages;
}
function uBroadcast(s,both){var messages=[],groups={};s.pilots.forEach(function(p){if(p.faction<0||p.ai||p.online===false)return;var key=p.faction+':'+p.sector;if(!groups[key])groups[key]={f:p.faction,sector:p.sector,ids:[]};groups[key].ids.push(p.id);});Object.keys(groups).forEach(function(key){var g=groups[key];if(!both&&g.f!==s.tick%2){var rows=uPilotRows(s,g.f,g.sector);for(var i=0;i<rows.length;i+=12)messages.push({to:g.ids,data:{type:'motion',time:s.time,pilots:rows.slice(i,i+12)}});}else messages=messages.concat(uPackets(s,g.f,g.ids,g.sector));});return messages;}
function uRefit(s,p,heal){var st=uStats(p),missing=Math.max(0,p.max-p.hp);p.max=st.hp;p.hp=heal?p.max:Math.max(1,p.max-missing);p.maxShield=st.shield;p.shield=heal?st.shield:Math.min(p.shield||0,st.shield);p.profileDirty=true;p.mounts=[];p.spawnSeq++;resetFlightAudit(p,s.now);}
function uShipyard(s,p,m){
 if(p.hp<=0||!uAtBase(s,p))return 'Dock at a surviving friendly base.';
 var status;
 if(m.type==='hull'){
  var error=buyNextShip(p);if(error)return error;uRefit(s,p,true);
 }else if(m.type==='hangar'){
  if(m.hull===p.hull)return '';
  if(!selectHangarShip(p,m.hull))return 'Ship not in hangar.';
  uRefit(s,p,true);
 }else if(m.type==='role'){
  if(!Number.isInteger(m.role)||!ROLES[m.role])return 'Unknown role.';if(p.role===m.role)return '';if(p.scrap<ROLES[m.role].cost)return 'Not enough scrap.';p.scrap-=ROLES[m.role].cost;p.role=m.role;uRefit(s,p,true);
 }else if(m.type==='fit'){
  if(!Number.isInteger(m.slot))return 'Choose a mount.';var id=m.item||null;status=shipFitStatus(p,m.slot,id);if(!status.ok)return status.reason;p.scrap-=status.cost;p.tech-=status.research;if(id&&p.owned.indexOf(id)<0)p.owned.push(id);p.loadout[m.slot]=id;uRefit(s,p,false);
 }else if(m.type==='upgrade'){
  if(m.id==='repair'){var cost=SECTOR_INFO[p.sector].repair;if(p.scrap<cost)return 'Not enough scrap.';p.scrap-=cost;p.hp=p.max;p.shield=p.maxShield;s.escorts.forEach(function(e){if(e.owner===p.id)e.max=e.hp=150+shipLevel(p,'winghull')*55;});}
  else if(m.id==='escort'){var wing=s.escorts.filter(function(e){return e.owner===p.id&&!e.mining;}).length,cost=95+wing*25;if(wing>=2+shipLevel(p,'hangar'))return 'HANGAR FULL / UPGRADE HANGAR DECK';if(p.scrap<cost)return 'Not enough scrap.';if(s.escorts.filter(function(e){return !e.mining;}).length>=160)return 'Escort traffic is at capacity.';p.scrap-=cost;s.escorts.push({id:s.next++,owner:p.id,faction:p.faction,x:p.x+65,y:p.y+35,hp:150+shipLevel(p,'winghull')*55,max:150+shipLevel(p,'winghull')*55,a:p.a,cd:1,slot:wing});}
  else{status=shipUpgradeStatus(p,m.id);if(!status.ok)return status.reason||'Unknown upgrade.';p.scrap-=status.cost;p.tech-=status.tech;p.upgrades[m.id]=status.level+1;if(m.id==='armor'||m.id==='shield')uRefit(s,p,true);if(m.id==='winghull')s.escorts.forEach(function(e){if(e.owner===p.id)e.max=e.hp=150+shipLevel(p,'winghull')*55;});}
  p.profileDirty=true;
 }
 return '';
}
function uCommand(ctx){
 var notices=[],s=ctx.sessionState;if(ctx.message.data&&['choose','resync'].indexOf(ctx.message.data.type)>=0&&s.exited)delete s.exited[ctx.message.from];uReconcile(s,ctx);var p=s.pilots.find(function(p){return p.id===ctx.message.from;}),m=ctx.message.data||{};if(!p)return {ok:false,error:'Universe capacity reached. Try again when a pilot leaves.'};
 if(m.type==='scheduled-action'){if(!m.command||['cloak','mine','pulse','stance'].indexOf(m.command.type)<0||typeof m.id!=='string'||m.id.length>64||!Number.isFinite(m.at))return {ok:false,error:'Invalid scheduled action.'};p.recentActions=p.recentActions||[];if(p.recentActions.indexOf(m.id)>=0)return {ok:true,sessionState:s};p.pendingActions=p.pendingActions||[];if(p.pendingActions.length>=16)return {ok:false,error:'Action queue is full.'};p.recentActions.push(m.id);p.recentActions=p.recentActions.slice(-64);p.pendingActions.push({at:clamp(m.at,s.time,s.time+.25),command:{type:m.command.type}});p.pendingActions.sort(function(a,b){return a.at-b.at;});return {ok:true,sessionState:s};}
 if(m.type==='resync')return {ok:true,sessionState:s,broadcast:p.faction>=0?[uProfilePacket(s,p)].concat(uPackets(s,p.faction,[p.id])):[{to:[p.id],data:{type:'choose-faction'}}]};
 if(m.type==='leave'){var saved=uSave(s,ctx);s.exited[p.id]=true;uDepart(s,p);s.pilots=s.pilots.filter(function(q){return q!==p;});return {ok:true,sessionState:s,playerStates:saved,broadcast:uBroadcast(s,true)};}
 if(s.ended)return {ok:false,error:'This world is complete. Join the next world.'};
 if(m.type==='input'){acceptPilotInput(p,m,ctx.now,s.time);return {ok:true,sessionState:s};}
 if(m.type==='choose'){
  if(m.faction!==0&&m.faction!==1)return {ok:false,error:'Choose a faction.'};
  if(p.faction===m.faction)return {ok:true,sessionState:s,broadcast:[uProfilePacket(s,p)].concat(uPackets(s,p.faction,[p.id]))};
  if(p.faction>=0&&(p.hp<=0||!uAtBase(s,p)||s.time-p.choiceAt<60))return {ok:false,error:'Change sides at a surviving base after 60 seconds.'};
  if(!s.bases.some(function(b){return b.faction===m.faction&&b.hp>0;}))return {ok:false,error:'That faction has no surviving base.'};
  uGroupDetach(s,p,'squadrons');uGroupDetach(s,p,'wings');s.mines=s.mines.filter(function(mine){return mine.owner!==p.id;});s.escorts=s.escorts.filter(function(escort){return escort.owner!==p.id;});p.faction=m.faction;p.choiceAt=s.time;p.x=uBase(p.faction).x;p.y=0;uSpawn(s,p);
 }else if(p.faction<0)return {ok:false,error:'Choose a faction first.'};
 else if(m.type==='cloak'){if(p.cloaked)p.cloaked=false;else{if(p.hp<=0||!uRole(p).cloak||p.energy<25||p.lock>0)return {ok:false,error:'Cloak unavailable: recharge or change role.'};p.cloaked=true;}}
 else if(m.type==='mine'){if(p.hp<=0||p.cloaked||p.mineCd>0||p.energy<25||s.mines.filter(function(a){return a.owner===p.id;}).length>=uRole(p).mines||s.mines.length>=64)return {ok:false,error:'Mine rack or capacitor unavailable.'};p.energy-=25;p.mineCd=2.5;s.mines.push({id:s.next++,x:uRound(p.x-Math.cos(p.a)*45),y:uRound(p.y-Math.sin(p.a)*45),faction:p.faction,owner:p.id,arm:1.2,t:90,dmg:p.role===3?140:95});}
 else if(m.type==='jump-sector'){var destination=s.bases.find(function(b){return b.faction===p.faction&&b.sector===m.sector&&b.hp>0;});if(!uAtBase(s,p)||!destination||p.hp<=0)return {ok:false,error:'Jump from a surviving friendly base to another friendly base.'};uWarp(s,p,true);p.x=destination.x;p.y=destination.y+120;p.sector=destination.sector;p.vx=p.vy=p.av=0;p.spawnSeq++;p.warpAt=s.time;resetFlightAudit(p,s.now);uWarp(s,p,false);}
 else if(m.type==='stance'){p.stance=p.stance?0:1;}
 else if(m.type==='pulse'){if(p.hp<=0||p.pulse>0)return {ok:false,error:'EMP is recharging.'};p.pulse=14-shipLevel(p,'emp')*2;var range=420+shipLevel(p,'emp')*70,amount=110+shipLevel(p,'emp')*40;uTargets(s).forEach(function(t){if(t.hp>0&&t.faction!==p.faction&&distance(p,t)<range)uDamage(s,t,amount,p.id,{},{x:t.x-p.x,y:t.y-p.y});});s.bullets=s.bullets.filter(function(b){return b.faction===p.faction||distance(p,b)>range;});serverVisual(s,'pulse',p.x,p.y,{max:.65,size:range});}
 else if(m.type==='squadron'||m.type==='wing'){var groupError=uGroupCommand(s,p,m);if(groupError)return {ok:false,error:groupError};s.pilots.forEach(q=>{if(q.faction===p.faction)q.profileDirty=true;});}
 else if(m.type==='frontier'){var opsError=uFrontierCommand(s,p,m,notices);if(opsError)return {ok:false,error:opsError};}
 else if(m.type==='market'){var orderError=uTrade(s,p,m);if(orderError)return {ok:false,error:orderError};}
 else if(['hull','role','fit','upgrade','hangar'].indexOf(m.type)>=0){var error=uShipyard(s,p,m);if(error)return {ok:false,error:error};}
 else return {ok:false,error:'Unknown universe command.'};
 return {ok:true,sessionState:s,playerStates:uSave(s,ctx),broadcast:notices.concat([uProfilePacket(s,p)],uBroadcast(s,true))};
}
function uTick(ctx){
 var s=ctx.sessionState;if(s.ended)return {ok:true,broadcast:uBroadcast(s,true)};
 var dt=Math.max(0,Math.min(.1,(ctx.now-s.now)/1000));s.now=ctx.now;s.time+=dt;s.tick++;advanceServerVisuals(s,dt);uReconcile(s,ctx);
 var day=Math.floor(ctx.now/86400000);if(day!==s.day){s.day=day;s.pilots.forEach(function(p){p.dayScrap=0;});}
 var inputs=ctx.inputs||[];if(inputs.length){var pilotById=new Map(s.pilots.map(function(p){return [p.id,p];}));inputs.forEach(function(packet){var p=pilotById.get(packet.from);if(p)acceptPilotInput(p,packet.data||{},ctx.now,s.time);});}
 var actionPackets=[];s.pilots.slice().forEach(function(p){while(p.pendingActions&&p.pendingActions.length&&p.pendingActions[0].at<=s.time){var action=p.pendingActions.shift(),result=uCommand(Object.assign({},ctx,{message:{from:p.id,data:action.command}}));if(result.broadcast)actionPackets=actionPackets.concat(result.broadcast);if(!result.ok&&!p.ai)actionPackets.push({to:[p.id],data:{type:'notice',message:result.error}});}});
 s.pilots.forEach(function(p){
  if(p.faction<0)return;if(p.online===false){p.input=clean({});p.latestMotion=null;}
  if(p.ai){if(s.time>=(p.botThink||0)){p.botPlanned={at:s.time+.032,controls:uBotThink(s,p,ctx)};p.botThink=s.time+.1;}if(p.botPlanned&&p.botPlanned.at<=s.time){p.input=p.botPlanned.controls;p.inputAt=p.botPlanned.at;p.botPlanned=null;}p.lastInput=ctx.now;}
  if(p.hp<=0){p.respawn-=dt;if(p.respawn<=0)uSpawn(s,p);return;}
  applyQueuedPilotInput(p,s.time);var m=ctx.now-p.lastInput<800?p.input:clean({}),role=uRole(p),st=shipStats(p);
  p.mineCd=Math.max(0,p.mineCd-dt);p.pulse=Math.max(0,(p.pulse||0)-dt);p.jam=Math.max(0,(p.jam||0)-dt);p.lock=Math.max(0,p.lock-dt);p.burn=Math.max(0,(p.burn||0)-dt);if(p.burn>0)uDamage(s,p,dt*9,p.burnOwner,{});
  if(s.time-(p.lastHit||0)>6){p.shield=Math.min(p.maxShield||0,(p.shield||0)+dt*(9+shipLevel(p,'shield')*2));if(shipLevel(p,'regen'))p.hp=Math.min(p.max,p.hp+dt*shipLevel(p,'regen')*1.2);}
  if(m.fire||m.boost){p.cloaked=false;p.lock=Math.max(p.lock,2);}
  if(p.cloaked){p.energy=Math.max(0,p.energy-dt*18*role.cloak);if(!p.energy){p.cloaked=false;p.lock=3;}}else p.energy=Math.min(100,p.energy+dt*st.regen);
  p.boost=clamp(p.boost+dt*(m.boost?-34/(1+shipLevel(p,'engine')*.2):19),0,100);p.heat=Math.max(0,p.heat-dt*st.cooling);if(p.overheated&&p.heat<35)p.overheated=false;
  var oldVx=p.vx,oldVy=p.vy;stepPilotMovement(p,dt,m,s.rocks,true);
  var report=p.latestMotion||{seq:m.seq,report:m.motion};if(report.report){var auditResult=validateFlightReport(p,report.report,report.seq,ctx.now,m,s.rocks);if(!auditResult.accepted&&['none','old-input','old-spawn','resync','collision'].indexOf(auditResult.reason)<0){p.profileDirty=true;s.trustDirty=true;}}
  p.ax=clamp((p.vx-oldVx)/Math.max(dt,.001),-1200,1200);p.ay=clamp((p.vy-oldVy)/Math.max(dt,.001),-1200,1200);
  p.inputAck=Math.max(p.inputAck||0,p.input.seq||0);p.sector=sectorAt(p.y);
  uFireMounts(s,p,dt,m);
  var base=uAtBase(s,p);if(base){p.hp=Math.min(p.max,p.hp+dt*12);p.energy=Math.min(100,p.energy+dt*20);}
  if(p.role===5&&p.energy>10)s.pilots.forEach(function(q){if(q!==p&&q.faction===p.faction&&q.hp>0&&distance(p,q)<220&&q.hp<q.max){q.hp=Math.min(q.max,q.hp+dt*3);p.energy=Math.max(0,p.energy-dt*2);}});
 });
 s.enemies.concat(s.escorts).forEach(function(e){if(e.burn>0&&e.hp>0){e.burn=Math.max(0,e.burn-dt);uDamage(s,e,dt*9,e.burnOwner,{});}e.jam=Math.max(0,(e.jam||0)-dt);});
 uMiningDrones(s,dt);uEscorts(s,dt);uBaseDefenses(s,dt);uProjectiles(s,dt);driftRocks(s.rocks,dt);
 var fragments=[];s.rocks=s.rocks.filter(function(r){if(r.hp>0)return true;var pieces=fractureRock(r,r.hitX||r.x-1,r.hitY||r.y);if(pieces.length&&s.rocks.length+fragments.length+pieces.length-1>96)pieces=[Object.assign({},r,{hp:Math.max(8,r.r*.85),vx:(r.vx||0)+20,spin:.5})];fragments=fragments.concat(pieces);if(!pieces.length){s.loot.push({x:uRound(r.x),y:uRound(r.y),v:r.ore??8,mineral:r.mineral});serverVisual(s,'explosion',r.x,r.y,{max:.7,size:r.r*.6});}return false;}).concat(fragments);
 var mineTargets=uTargets(s);s.mines=s.mines.filter(function(m){m.arm-=dt;m.t-=dt;if(m.t<=0)return false;if(m.arm>0)return true;var target=mineTargets.find(function(p){return p.hp>0&&p.faction>=0&&p.faction!==m.faction&&distance(p,m)<(p.base?190:75);});if(!target)return true;mineTargets.forEach(function(p){var d=distance(p,m);if(p.hp>0&&p.faction!==m.faction&&d<(p.base?260:180))uDamage(s,p,m.dmg*(1-d/(p.base?340:220)),m.owner,{},{x:p.x-m.x,y:p.y-m.y});});serverVisual(s,'explosion',m.x,m.y,{max:.7,size:55});return false;});
 s.loot=s.loot.filter(function(l){var closest=null,best=Infinity;s.pilots.forEach(function(p){if(p.hp<=0||p.faction<0)return;var x=p.x-l.x,y=p.y-l.y,d=x*x+y*y;if(d<best){closest=p;best=d;}});if(!closest)return true;var p=closest,dd=Math.sqrt(best),range=(340+shipLevel(p,'tractor')*110+shipStats(p).magnet*140)*uRole(p).tractor;if(p.input.tractor&&ctx.now-p.lastInput<800&&p.energy>0&&dd<range){var a=Math.atan2(p.y-l.y,p.x-l.x);l.x+=Math.cos(a)*Math.min(dd,400*dt);l.y+=Math.sin(a)*Math.min(dd,400*dt);p.energy=Math.max(0,p.energy-dt*10);}if(dd<30){uCargoAdd(p,l.mineral,l.v);var value=Math.round(l.v*(p.role===2?1.6:1)),before=Math.floor(p.total/100);p.scrap+=value;p.total+=value;p.dayScrap+=value;p.tech+=Math.floor(p.total/100)-before;p.profileDirty=true;return false;}return true;}).slice(-48);
 s.spawn-=dt;if(s.spawn<=0){s.spawn=12;if(s.rocks.length<36){var sec=((s.oreSpawnSector??-1)+1)%WORLD_SECTORS,seed=s.next++;s.oreSpawnSector=sec;s.rocks.push({x:uRound(Math.cos(seed)*1400),y:uRound(sectorY(sec)+Math.sin(seed)*500),r:45,hp:42,type:seed%10,a:0,seed,mineral:uOreChoice(s,sec,seed),ore:36});}if(s.enemies.length<8){var active=s.pilots.filter(function(p){return p.hp>0;})[s.tick%Math.max(1,s.pilots.length)],f=uPatrolFaction(s,active?.sector??4,s.patrolFaction);s.patrolFaction=f;s.enemies.push({id:s.next++,faction:f,x:(f?1:-1)*1100,y:active?sectorY(active.sector):0,vx:0,vy:0,a:0,hp:100,max:100,cd:1,kind:0});}}
 s.enemies=s.enemies.filter(function(e){if(e.hp<=0){if(!e.wingPaid)s.loot.push({x:e.x,y:e.y,v:24,wreck:true});return false;}if(e.carrierRound!==undefined)return uMoveCarrier(s,e,dt);var target=null,best=Infinity;for(var i=0;i<s.pilots.length;i++){var p=s.pilots[i];if(p.hp<=0||p.faction<0||p.faction===e.faction||e.siteSector!==undefined&&p.sector!==e.siteSector||!visibleShip(e,p))continue;var x=p.x-e.x,y=p.y-e.y,d=x*x+y*y;if(d<best){best=d;target=p;}}if(target){var a=Math.atan2(target.y-e.y,target.x-e.x);e.a=a;if(Math.sqrt(best)>300){e.vx=Math.cos(a)*90*(e.jam>0?.4:1);e.vy=Math.sin(a)*90*(e.jam>0?.4:1);e.x=uRound(e.x+e.vx*dt);e.y=uRound(e.y+e.vy*dt);}else e.vx=e.vy=0;e.cd-=dt*(e.jam>0?.15:1);if(e.cd<=0&&distance(e,target)<800&&s.bullets.length<1536){e.cd=1.6;s.bullets.push({id:s.next++,x:e.x,y:e.y,vx:uRound(Math.cos(a)*380+(e.vx||0)),vy:uRound(Math.sin(a)*380+(e.vy||0)),t:2.2,faction:e.faction,dmg:12,weapon:'cannon',owner:e.id,hits:[]});}}return true;});
 s.beacons.forEach(function(b){var near=s.pilots.filter(function(p){return p.online!==false&&p.hp>0&&!p.cloaked&&distance(p,b)<180;});if(near.length&&near.every(function(p){return p.faction===near[0].faction;})){if(b.owner!==near[0].faction){if(b.attacker!==near[0].faction){b.attacker=near[0].faction;b.charge=0;}b.charge+=dt;}if(b.charge>=12){b.owner=near[0].faction;b.charge=0;s.pilots.forEach(function(p){if(p.faction===b.owner){p.scrap+=80;p.tech+=1;p.profileDirty=true;}});}}else b.charge=Math.max(0,b.charge-dt);if(b.owner>=0&&!(b.jamUntil>s.time))s.control[b.owner]+=dt;});
 s.rocks.forEach(function(r){r.x=uRound(r.x);r.y=uRound(r.y);r.r=Math.round(r.r*1000)/1000;r.a=Math.round(r.a*1000)/1000;});
 var roundKeys=['x','y','vx','vy','a','hp','energy','boost','heat','lock','mineCd','respawn','damage'];s.pilots.forEach(function(p){roundKeys.forEach(function(k){p[k]=Math.round((p[k]||0)*1000)/1000;});});
 uAdvanceMarkets(s,dt,actionPackets);
 uTickFrontier(s,dt,actionPackets);
 uFinish(s);var out={ok:true,sessionState:s,broadcast:actionPackets.concat(uBroadcast(s,s.ended))};
 var humans=s.pilots.filter(function(p){return !p.ai;});if(humans.length){var profile=humans[s.tick%humans.length];if(profile.profileDirty||s.tick%20===0){out.broadcast.unshift(uProfilePacket(s,profile));profile.profileDirty=false;}}
 if(s.tick%100===0||s.ended||s.trustDirty||s.rosterDirty){s.trustDirty=false;s.rosterDirty=false;var scores={};s.pilots.forEach(function(p){if(!p.ai)scores[p.id]=p.dayScrap;});out.scores={'daily-scrap':scores};out.playerStates=uSave(s,ctx);}
 if(s.ended)out.result={kind:'world-victory',winner:s.winner,statistics:s.results};return out;
}
globalThis.game={persistent:true,tickRateHz:30,replays:false,queues:universeLegacy.queues,createSession:function(ctx){return ctx.room&&ctx.room.metadata&&ctx.room.metadata.universe?uCreate(ctx):universeLegacy.createSession(ctx);},onMembershipChange:function(ctx){return {ok:!!(ctx.sessionState&&ctx.sessionState.kind==='universe'&&!ctx.sessionState.ended&&ctx.players.filter(function(p){return !p.ai&&(uOnline(ctx,p.id)||ctx.membership&&ctx.membership.change==='joined'&&ctx.membership.userId===p.id);}).length<=WORLD_CAPACITY)};},onPlayerMessage:function(ctx){return ctx.sessionState&&ctx.sessionState.kind==='universe'?uCommand(ctx):universeLegacy.onPlayerMessage(ctx);},onTick:function(ctx){return ctx.sessionState&&ctx.sessionState.kind==='universe'?uTick(ctx):universeLegacy.onTick(ctx);}};
