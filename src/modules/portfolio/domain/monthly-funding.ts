export type FundingEntry={day:string;inflow:number|null;outflow:number|null};
export type FundingMonth={month:string;inflow:number|null;outflow:number|null;net:number|null};
export function monthlyFunding(entries:FundingEntry[],from:string,asOf:string):FundingMonth[]{
 if(!/^\d{4}-\d{2}/.test(from)||!/^\d{4}-\d{2}/.test(asOf)||from.slice(0,7)>asOf.slice(0,7))return [];
 const result:FundingMonth[]=[];
 for(let date=new Date(from.slice(0,7)+'-01T00:00:00Z');date.toISOString().slice(0,7)<=asOf.slice(0,7);date=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,1))){
  const month=date.toISOString().slice(0,7),rows=entries.filter(e=>e.day.slice(0,7)===month&&e.day<=asOf);
  const sum=(field:'inflow'|'outflow')=>rows.some(e=>e[field]===null)?null:rows.reduce((n,e)=>n+e[field]!,0);
  const inflow=sum('inflow'),outflow=sum('outflow');result.push({month,inflow,outflow,net:inflow===null||outflow===null?null:Math.round((inflow-outflow)*100)/100});
 }
 return result;
}
export function fundingYear(months:FundingMonth[],year:number){
 const rows=months.filter(m=>Number(m.month.slice(0,4))===year),sum=(key:'inflow'|'outflow'|'net')=>!rows.length||rows.some(r=>r[key]===null)?null:Math.round(rows.reduce((n,r)=>n+r[key]!,0)*100)/100;
 const net=sum('net'),best=[...rows].filter(r=>r.net!==null).sort((a,b)=>b.net!-a.net!)[0]??null;
 return {year,rows,inflow:sum('inflow'),outflow:sum('outflow'),net,average:net!==null?net/rows.length:null,months:rows.length,best};
}
