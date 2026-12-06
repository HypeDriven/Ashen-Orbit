// Market inventory is station-local. The hold follows the pilot across refits.
export const CARGO_LIMIT=24;
export const COMMODITIES=[
 {id:'ferrite',name:'Ferrite ore',value:16,legalFor:null},
 {id:'silica',name:'Silica crystals',value:26,legalFor:null},
 {id:'iridium',name:'Iridium ore',value:38,legalFor:null},
 {id:'relay-cores',name:'Private relay cores',value:51,legalFor:1},
];

export function readCargo(value) {
 const units=COMMODITIES.map(()=>0);
 let room=CARGO_LIMIT;
 for(let i=0;i<units.length;i++){
  const count=value?.[i];
  units[i]=Number.isFinite(count)?Math.max(0,Math.min(room,Math.floor(count))):0;
  room-=units[i];
 }
 return units;
}

export function marketSupply(sector,faction,index) {
 return 6+(sector*13+faction*3+index*7)%18;
}

export function marketBook(sector,faction,stock,time) {
 const tide=Math.floor(time/90)%5;
 return COMMODITIES.map((good,index)=>{
  const desired=marketSupply(sector,faction,index);
  const units=stock?.[index]??desired;
  const local=Math.round(good.value*(.72+(18-(desired-6))*.031));
  const middle=Math.max(8,local+Math.round((desired-units)*1.1)+(tide+sector+index)%5-2);
  const offered=good.legalFor===null||good.legalFor===faction;
  return [units,offered?middle+3:0,offered?middle-3:0];
 });
}
