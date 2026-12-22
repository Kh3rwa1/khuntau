// A village year lasts four real weeks. All devices share the Monday
// boundary in India, even offline. Story chapters still advance by playing.
const DAY=86400000, MONDAY=4*DAY-330*60000;
export const weekAt=(ms=Date.now())=>Math.floor((ms-MONDAY)/(7*DAY));
export const weekStart=week=>MONDAY+week*7*DAY;
export const cycle=[
  {id:'winter',name:'Winter',crop:2,game:'tusu',colour:0x70c9e0,activity:{talk:1.7,watch:1.35}},
  {id:'summer',name:'Summer',crop:1,game:'baha',colour:0xff623d,activity:{pump:1.8,sit:1.65}},
  {id:'monsoon',name:'Monsoon',crop:0,game:'karam',colour:0x5ddc88,activity:{door:1.9,field:1.4}},
  {id:'harvest',name:'Harvest season',crop:0,game:null,colour:0xffc12e,activity:{field:2,stall:1.9}}
];
export const seasonIndex=week=>((week%4)+4)%4;
export const seasonAt=(ms=Date.now())=>cycle[seasonIndex(weekAt(ms))];
export const inSeason=(s,k)=>s.id==='harvest'||s.crop===k;
export const ribbonMask=raw=>Number.isInteger(raw?.ribbons)&&raw.ribbons>0&&raw.ribbons<16?raw.ribbons:0;
