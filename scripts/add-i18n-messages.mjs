/** Apply an authored English/Brazilian Portuguese tab-separated translation batch. */
import fs from 'node:fs';
const file='src/lib/i18n/pt-BR.json',messages=JSON.parse(fs.readFileSync(file,'utf8'));
for(const line of fs.readFileSync(process.argv[2],'utf8').split('\n')){
 if(!line.trim())continue;const tab=line.indexOf('\t');if(tab<0)throw new Error('Each authored translation needs an English key and Portuguese value.');
 const key=line.slice(0,tab),value=line.slice(tab+1);if(!key||!value)throw new Error('Empty translation.');messages[key]=value;
}
fs.writeFileSync(file,JSON.stringify(Object.fromEntries(Object.entries(messages).sort(([a],[b])=>a.localeCompare(b))),null,2)+'\n');
console.log(`Translations: ${Object.keys(messages).length}`);
