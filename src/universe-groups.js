// Squadron rosters belong to a faction and persist in the frontier. Wings are
// independent flight groups with at most three human pilots.
function uGroupFor(s,p,kind) {
 return s[kind].find(group=>group.faction===p.faction&&group.members.some(member=>member.id===p.id));
}

function uGroupDetach(s,p,kind) {
 const group=uGroupFor(s,p,kind);
 if(!group)return;
 group.members=group.members.filter(member=>member.id!==p.id);
 if(!group.members.length)s[kind]=s[kind].filter(entry=>entry!==group);
 else if(!group.members.some(member=>member.role==='Commander'))group.members[0].role='Commander';
 group.revision=s.now;
}

function uGroupMembers(s,group) {
 return group.members.map(member=>{
  const live=s.pilots.find(p=>p.id===member.id&&!p.ai&&p.online!==false);
  return {id:member.id,name:live?.name||member.name,role:member.role,online:!!live};
 });
}

function uGroupView(s,p) {
 const squadron=uGroupFor(s,p,'squadrons'),wing=uGroupFor(s,p,'wings');
 return {
  squadron:squadron?{id:squadron.id,name:squadron.name,members:uGroupMembers(s,squadron)}:null,
  wing:wing?{id:wing.id,name:wing.name,members:uGroupMembers(s,wing),contact:wing.contact||null,bounty:wing.bounty||0}:null,
  squadronList:squadron?[]:s.squadrons.filter(group=>group.faction===p.faction&&group.members.length<12).map(g=>[g.id,g.name,g.members.length]),
  wingList:wing?[]:s.wings.filter(group=>group.faction===p.faction&&group.members.length<3).map(g=>[g.id,g.name,g.members.length]),
 };
}

function uSquadronSave(s,p) {
 const squadron=uGroupFor(s,p,'squadrons');
 return squadron?{...squadron,members:squadron.members.map(member=>({...member}))}:null;
}

function uRecoverSquadron(s,p,stored) {
 if(!stored||stored.faction!==p.faction||!Array.isArray(stored.members)||!stored.members.some(member=>member.id===p.id))return;
 if(s.squadrons.some(group=>group.id===stored.id||group.members.some(member=>member.id===p.id)))return;
 s.squadrons.push(stored);
}

function uGroupCommand(s,p,m) {
 if(p.ai)return 'Groups are for human pilots.';
 const kind=m.type==='squadron'?'squadrons':'wings',squadron=kind==='squadrons',cap=squadron?12:3;
 const group=uGroupFor(s,p,kind);
 if(m.action==='leave'){
  uGroupDetach(s,p,kind);
  return '';
 }
 if(m.action==='join'){
  if(group)return 'Leave your current group first.';
  const entry=s[kind].find(g=>g.id===m.id&&g.faction===p.faction);
  if(!entry||entry.members.length>=cap)return 'That group is no longer open.';
  entry.members.push({id:p.id,name:p.name,role:'Pilot'});entry.revision=s.now;
  return '';
 }
 if(m.action==='create'){
  if(group)return 'Leave your current group first.';
  if(s[kind].filter(g=>g.faction===p.faction).length>=8)return 'This faction has no open group slots.';
  const name=typeof m.name==='string'?m.name.trim().replace(/[\u0000-\u001f\u007f]/g,'').slice(0,24):'';
  const label=name||p.name;
  if(s[kind].some(g=>g.faction===p.faction&&g.name.toLowerCase()===label.toLowerCase()))return 'That group name is already in use.';
  s[kind].push({id:p.id+'-'+s.worldId.replace(/[^a-zA-Z0-9-]/g,'').slice(-12)+'-'+s.next++,faction:p.faction,name:label,members:[{id:p.id,name:p.name,role:'Commander'}],revision:s.now});
  return '';
 }
 const member=group?.members.find(row=>row.id===p.id);
 if(!member)return 'Join a group first.';
 if(squadron&&m.action==='role'){
  const target=group.members.find(row=>row.id===m.id&&row.id!==p.id);
  if(member.role!=='Commander'||!target||!['Officer','Pilot'].includes(m.role))return 'Only the commander can assign roles.';
  target.role=m.role;group.revision=s.now;
  return '';
 }
 if(!squadron&&m.action==='contact'){
  const target=uTargets(s).find(entry=>entry.id===m.id&&entry.hp>0&&entry.faction>=0&&entry.faction!==p.faction);
  if(p.hp<=0||!target||!visibleShip(p,target)||distance(p,target)>1400)return 'Lock a visible hostile first.';
  group.contact={id:target.id,name:target.name||'',x:uRound(target.x),y:uRound(target.y),sector:sectorAt(target.y),until:s.time+30};
  return '';
 }
 return 'Unknown group order.';
}

function uWingBounty(s,p,target,reward) {
 const wing=uGroupFor(s,p,'wings');
 if(!wing||wing.contact?.id!==target.id||wing.contact.until<s.time)return false;
 const pilots=wing.members.map(member=>uShooter(s,member.id)).filter(pilot=>pilot&&!pilot.ai&&pilot.faction===wing.faction);
 const share=Math.floor(reward/pilots.length),extra=reward-share*pilots.length;
 for(const pilot of pilots){pilot.scrap+=share+(pilot===p?extra:0);pilot.profileDirty=true;}
 wing.bounty=reward;
 wing.contact=null;
 return true;
}
