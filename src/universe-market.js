function uMarket(s,base) {
 const index=base.sector*2+base.faction;
 return s.markets[index]||(s.markets[index]=COMMODITIES.map((_,item)=>marketSupply(base.sector,base.faction,item)));
}

function uMarketView(s,faction,sector) {
 if(!Number.isInteger(sector))return null;
 const station=s.bases.find(b=>b.sector===sector&&b.faction===faction&&b.hp>0);
 return station?marketBook(sector,faction,s.markets[sector*2+faction],s.time):null;
}

function uCargoOrigins(cargo,stored) {
 return cargo.map((units,index)=>Array.from({length:units},(_,item)=>{
  const origin=stored?.[index]?.[item];
  return Number.isInteger(origin)&&origin>=0&&origin<WORLD_SECTORS*2?origin:-1;
 }));
}
function uReadPilotCargo(p,cargo,origins) {
 p.cargo=readCargo(cargo);p.cargoOrigins=uCargoOrigins(p.cargo,origins);
}

function uCargoAdd(p, index, units) {
 if(p.ai||!COMMODITIES[index]||index===3||units<=0)return;
 if(!p.cargo)uReadPilotCargo(p);
 const room=CARGO_LIMIT-p.cargo.reduce((sum,count)=>sum+count,0);
 if(room>0){
  const amount=Math.min(room,units);
  p.cargo[index]+=amount;
  for(let i=0;i<amount;i++)p.cargoOrigins[index].push(-1);
  p.profileDirty=true;
 }
}

function uTrade(s,p,m) {
 const port=uAtBase(s,p);
 if(p.hp<=0||!port)return 'Dock at a surviving friendly base.';
 const index=COMMODITIES.findIndex(good=>good.id===m.good);
 if(index<0||!['buy','sell'].includes(m.side))return 'Unknown market order.';
 if(port.sector!==m.sector)return 'The market quote is from another station.';
 const stock=uMarket(s,port),origin=port.sector*2+port.faction;
 const [supply,ask,bid]=marketBook(port.sector,port.faction,stock,s.time)[index];
 if(!ask)return 'This station prohibits that cargo.';
 if(m.price!==undefined&&m.price!==(m.side==='buy'?ask:bid))return 'Quote changed. Check the new price.';
 if(m.side==='buy'){
  if(!supply)return 'This station is out of stock.';
  if(p.cargo.reduce((sum,count)=>sum+count,0)>=CARGO_LIMIT)return 'Cargo hold full.';
  if(p.scrap<ask)return 'Not enough scrap.';
  p.scrap-=ask;p.cargo[index]++;p.cargoOrigins[index].push(origin);stock[index]--;
 }else{
  if(!p.cargo[index])return 'No units to sell.';
  if(supply>=30)return 'This station cannot take more units.';
  p.scrap+=bid;p.cargo[index]--;stock[index]++;
  const origins=p.cargoOrigins[index],imported=origins.findIndex(source=>source!==origin);
  origins.splice(imported>=0?imported:0,1);
  if(index!==3&&imported>=0)uCommunityDelivery(s,p,port);
 }
 p.profileDirty=true;
 return '';
}

function uAdvanceMarkets(s,dt,notices) {
 const restockAt=Math.floor(s.time/30);
 if(restockAt>s.marketEpoch){
  s.marketEpoch=restockAt;
  s.markets.forEach((stock,station)=>stock?.forEach((units,item)=>{
   const desired=marketSupply(Math.floor(station/2),station%2,item);
   stock[item]+=Math.sign(desired-units);
  }));
 }
 for(const p of s.pilots){
  if(p.ai||!p.cargo?.[3])continue;
  const port=!p.cloaked&&s.bases.find(b=>b.faction===0&&b.hp>0&&distance(p,b)<390);
  if(!port){p.cargoScan=0;continue;}
  if(p.hp>0&&!p.cargoScan)notices.push({to:[p.id],data:{type:'notice',message:'Republic scan detected. Clear the ring.'}});
  p.cargoScan=(p.cargoScan||0)+dt;
  if(p.hp>0&&p.cargoScan<2.5)continue;
  p.scrap=Math.max(0,p.scrap-10*p.cargo[3]);
  p.cargo[3]=0;p.cargoOrigins[3]=[];p.cargoScan=0;p.profileDirty=true;s.rosterDirty=true;
  notices.push({to:[p.id],data:{type:'notice',message:'Republic scan seized your relay cores and charged a fine.'}});
 }
}
