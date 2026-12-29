/** UTC chart dates with consistent capitalized month names and unambiguous years. */
function parts(date:Date,locale:string){const values=new Intl.DateTimeFormat(locale,{day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'}).formatToParts(date);return Object.fromEntries(values.map(p=>[p.type,p.value]));}
function month(value:string,locale:string){const clean=value.replace(/\.$/,'');return clean.charAt(0).toLocaleUpperCase(locale)+clean.slice(1);}
export function formatChartDay(day:string,locale='en-GB'){const p=parts(new Date(day),locale);return `${p.day} ${month(p.month,locale)} ${p.year}`;}
export function formatChartMonth(key:string,locale='en-GB'){const p=parts(new Date(`${key.slice(0,7)}-01T00:00:00Z`),locale);return `${month(p.month,locale)}/${p.year}`;}
export function formatChartAxis(time:number,locale='en-GB',span=Infinity){const p=parts(new Date(time),locale);return span<=90*86400000?`${p.day}/${String(new Date(time).getUTCMonth()+1).padStart(2,'0')}/${p.year}`:`${month(p.month,locale)}/${p.year}`;}
