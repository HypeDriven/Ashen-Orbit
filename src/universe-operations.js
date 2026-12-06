const HUB_POWER=5;
const GOAL_DURATION=150;

function uHubActive(s,hub) {
 return hub&&s.beacons[hub.sector]?.owner===hub.faction;
}
function uHubUpgradePower(hub) {
 return (hub.ore>=0?2:0)+(hub.threat?3:0);
}
function uOreChoice(s,sector,seed) {
 const hub=s.hubs[sector];
 return uHubActive(s,hub)&&hub.ore>=0&&Math.floor(seed/9)%5!==0?hub.ore:seed%3;
}
function uFrontierInit(s) {
 s.hubs=s.hubs||[];
 s.finds=s.finds||[[],[]];
 s.patrolControl=s.patrolControl||[];
 s.patrolSpawn=s.patrolSpawn||[];
 if(!s.goal)s.goal=uNewGoal(s,0);
}

function uNewGoal(s,round) {
 return {round,sector:(4+round*5)%WORLD_SECTORS,kind:round%2?'relays':'ore',score:[0,0],until:s.time+GOAL_DURATION,carriers:false};
}
function uGoalScore(s,sector,faction,points) {
 if(s.goal.sector===sector&&s.time<s.goal.until)s.goal.score[faction]+=points;
}
function uCommunityDelivery(s,p,port) {
 if(s.goal.kind==='ore')uGoalScore(s,port.sector,p.faction,1);
}
function uPatrolFaction(s,sector,previous) {
 const owner=s.patrolControl[sector];
 if(owner!==0&&owner!==1)return 1-(previous===1?1:0);
 const count=(s.patrolSpawn[sector]||0)+1;
 s.patrolSpawn[sector]=count;
 return count%3===0?1-owner:owner;
}
function uCarrierLost(s,target,pilot) {
 if(pilot&&!pilot.ai&&target.faction!==pilot.faction&&target.carrierRound===s.goal.round){
  uGoalScore(s,s.goal.sector,pilot.faction,18);
  pilot.scrap+=30;pilot.profileDirty=true;
 }
}

function uNewPatrol(s,sector,faction,x,y,hp,kind,extra={}) {
 return {id:s.next++,faction,x,y,vx:0,vy:0,a:faction?Math.PI:0,hp,max:hp,cd:1,kind,...extra};
}
function uTickGoal(s,dt) {
 const current=s.goal;
 if(s.time>=current.until){
  if(current.score[0]!==current.score[1]){
   const winner=current.score[0]>current.score[1]?0:1;
   s.patrolControl[current.sector]=winner;
   s.lastGoal={sector:current.sector,winner,round:current.round};
  }
  s.enemies=s.enemies.filter(enemy=>enemy.carrierRound!==current.round);
  s.goal=uNewGoal(s,current.round+1);
  return;
 }
 const relay=s.beacons[current.sector];
 if(current.kind==='relays'&&relay.owner>=0&&!(relay.jamUntil>s.time))uGoalScore(s,relay.sector,relay.owner,dt);
 if(!current.carriers){
  current.carriers=true;
  for(let f=0;f<2;f++)s.enemies.push(uNewPatrol(s,current.sector,f,(f?1:-1)*640,sectorY(current.sector)+320,260,4,{carrierRound:current.round}));
 }
}
function uMoveCarrier(s,enemy,dt) {
 const destination=FACTIONS[enemy.faction].baseX;
 const heading=Math.sign(destination-enemy.x);
 enemy.a=heading<0?Math.PI:0;
 enemy.vx=heading*52;enemy.vy=0;
 enemy.x=uRound(enemy.x+enemy.vx*dt);
 return Math.abs(destination-enemy.x)>150;
}

function uHubSite(hub) {
 return {x:hub.faction?550:-550,y:sectorY(hub.sector)-390};
}
function uSkyhook(hub) {
 return {x:hub.faction?720:-720,y:sectorY(hub.sector)+350};
}
function uNearHold(p,point,radius) {
 return p.hp>0&&!p.cloaked&&distance(p,point)<radius&&Math.hypot(p.vx,p.vy)<110;
}
function uOperationNotice(packets,ids,message) {
 if(ids.length)packets.push({to:ids,data:{type:'notice',message}});
}

function uFrontierCommand(s,p,m,packets) {
 if(p.ai||p.hp<=0)return 'A living pilot must do that.';
 const sector=p.sector,relay=s.beacons[sector],hub=s.hubs[sector],squad=uGroupFor(s,p,'squadrons');
 if(m.action==='discover'){
  const rock=uNearest(s.rocks,p,r=>r.hp>0&&r.r>=35&&(r.mineral===2||r.ore>=42));
  const wreck=uNearest(s.loot,p,l=>l.wreck===true);
  const sources=[['Rich asteroid',rock],['Salvage wreck',wreck]].filter(([,source])=>source&&distance(p,source)<260);
  if(!sources.length)return 'Move within 260 m of a rich rock or wreck.';
  sources.sort((a,b)=>distance(p,a[1])-distance(p,b[1]));
  const [name,source]=sources[0],map=s.finds[p.faction];
  if(map.some(mark=>mark.name===name&&distance(mark,source)<100))return 'Already on your faction chart.';
  map.push({name,x:uRound(source.x),y:uRound(source.y),sector});
  if(map.length>18)map.shift();
  uOperationNotice(packets,[p.id],'Discovery added to your faction chart.');
  return '';
 }
 if(m.action==='jam'){
  if(relay.owner<0||relay.owner===p.faction||!uNearHold(p,relay,180))return 'Hold close and slow at a rival relay.';
  if(relay.jamUntil>s.time||p.energy<25)return 'Relay already jammed or capacitor low.';
  p.energy-=25;relay.jamUntil=s.time+20;
  uGoalScore(s,sector,p.faction,12);
  uOperationNotice(packets,[p.id],'Rival relay jammed.');
  return '';
 }
 if(m.action==='raid'){
  if(!hub||hub.faction===p.faction||hub.cache<1||!uNearHold(p,uSkyhook(hub),155))return 'Hold close and slow at a stocked rival skyhook.';
  if(hub.raid)return 'A raid is already in progress.';
  hub.raid={pilot:p.id,remaining:6};
  const hook=uSkyhook(hub);
  uOperationNotice(packets,s.pilots.filter(q=>!q.ai&&q.hp>0&&q.faction===hub.faction&&distance(q,hook)<1200).map(q=>q.id),'Rival pilot raiding your skyhook.');
  return '';
 }
 if(!squad)return 'Join a squadron to operate a corporation hub.';
 if(m.action==='threat'){
  if(!uHubActive(s,hub)||hub.corp!==squad.id||!hub.threat)return 'Install a threat beacon at your hub.';
  if(hub.site||hub.nextThreat>s.time)return 'Threat site is active or recharging.';
  if(distance(p,uHubSite(hub))>260)return 'Fly within 260 m of the threat site.';
  hub.site={wave:0,next:s.time};
  return '';
 }
 const member=squad.members.find(row=>row.id===p.id);
 if(member.role==='Pilot')return 'A commander or officer must upgrade the hub.';
 if(relay.owner!==p.faction||!uNearHold(p,relay,220))return 'Capture the relay and hold close to it.';
 if(m.action==='plant'){
  if(hub&&hub.faction===p.faction)return 'This sector already has a friendly hub.';
  if(p.scrap<70)return 'Not enough scrap.';
  p.scrap-=70;
  s.hubs[sector]={sector,faction:p.faction,corp:squad.id,name:squad.name,ore:-1,threat:false,cache:32,nextCache:s.time+45,nextThreat:0};
  return '';
 }
 if(!hub||hub.corp!==squad.id)return 'Your squadron does not own this hub.';
 if(m.action==='ore'){
  if(!Number.isInteger(m.mineral)||m.mineral<0||m.mineral>2)return 'Choose a mineral.';
  if(hub.ore===m.mineral)return 'That ore array is already tuned.';
  if(p.scrap<30)return 'Not enough scrap.';
  p.scrap-=30;hub.ore=m.mineral;
  return '';
 }
 if(m.action==='threat-upgrade'){
  if(hub.threat||uHubUpgradePower(hub)+3>HUB_POWER)return 'Threat beacon already installed or out of power.';
  if(p.scrap<40)return 'Not enough scrap.';
  p.scrap-=40;hub.threat=true;
  return '';
 }
 return 'Unknown frontier order.';
}

function uTickHub(s,hub,dt,packets) {
 const active=uHubActive(s,hub);
 if(active&&s.time>=hub.nextCache){
  hub.cache=Math.min(60,hub.cache+10);hub.nextCache=s.time+45;
 }
 if(hub.raid){
  const raid=hub.raid,p=uShooter(s,raid.pilot),hook=uSkyhook(hub);
  if(!p||p.faction===hub.faction||!uNearHold(p,hook,155)){
   hub.raid=null;
   if(p)uOperationNotice(packets,[p.id],'Skyhook raid interrupted.');
  }else if(!s.pilots.some(q=>q.faction===hub.faction&&q.hp>0&&!q.cloaked&&distance(q,hook)<150)){
   raid.remaining-=dt;
   if(raid.remaining<=0){
    const salvage=hub.cache;
    hub.cache=0;p.scrap+=salvage;p.profileDirty=true;hub.raid=null;s.rosterDirty=true;
    uOperationNotice(packets,[p.id],'Skyhook raided. Salvage recovered.');
   }
  }
 }
 if(!hub.site)return;
 if(!active){
  s.enemies=s.enemies.filter(e=>e.siteSector!==hub.sector);
  hub.site=null;return;
 }
 if(s.enemies.some(e=>e.hp>0&&e.siteSector===hub.sector)||s.time<hub.site.next)return;
 const site=uHubSite(hub);
 if(hub.site.wave>=3){
  const group=s.squadrons.find(squad=>squad.id===hub.corp);
  if(group){
   const recipients=s.pilots.filter(p=>!p.ai&&p.hp>0&&distance(p,site)<1400&&group.members.some(member=>member.id===p.id));
   for(const p of recipients){p.scrap+=85;p.tech+=1;p.profileDirty=true;}
   uOperationNotice(packets,recipients.map(p=>p.id),'Threat site cleared. Salvage awarded.');
  }
  hub.site=null;hub.nextThreat=s.time+45;s.rosterDirty=true;return;
 }
 const wave=++hub.site.wave;
 hub.site.next=s.time+4;
 for(let i=0;i<wave+1;i++)s.enemies.push(uNewPatrol(s,hub.sector,1-hub.faction,site.x+(i-1)*95,site.y+i*65,50+wave*28,wave-1,{siteSector:hub.sector}));
}
function uTickFrontier(s,dt,packets) {
 uTickGoal(s,dt);
 s.hubs.forEach(hub=>{if(hub)uTickHub(s,hub,dt,packets);});
 for(const wing of s.wings){
  if(wing.contact&&wing.contact.until<s.time)wing.contact=null;
 }
}
function uOperationsView(s,faction,sector) {
 const hub=s.hubs[sector],goal=s.goal;
 return {
  goal:{...goal,score:goal.score.map(n=>Math.floor(n)),seconds:Math.ceil(goal.until-s.time)},
  last:s.lastGoal||null,patrols:s.patrolControl,finds:s.finds[faction],
  hub:hub?{faction:hub.faction,corp:hub.corp,name:hub.name,ore:hub.ore,threat:hub.threat,power:uHubUpgradePower(hub),active:uHubActive(s,hub),cache:hub.cache,site:uHubSite(hub),hook:uSkyhook(hub),raid:hub.raid?Math.ceil(hub.raid.remaining):0,wave:hub.site?.wave||0}:null,
 };
}
