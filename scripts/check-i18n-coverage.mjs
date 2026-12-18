/** Audit localizable display copy, preserving names and non-display contracts. */
import ts from 'typescript';
import fs from 'node:fs';
import path from 'node:path';
const catalog=JSON.parse(fs.readFileSync('src/lib/i18n/pt-BR.json','utf8')),known=new Set(Object.keys(catalog).map(key=>key.toLocaleLowerCase('en'))),copy=new Map();
const add=(text,file,kind)=>{if(!/[A-Za-z]/.test(text)||kind==='display-property'&&/^text-.*(?:font-|tracking-)/.test(text))return;const key=text.trim();if(!copy.has(key))copy.set(key,{text:key,files:[],kinds:[]});const row=copy.get(key);if(!row.files.includes(file))row.files.push(file);if(!row.kinds.includes(kind))row.kinds.push(kind);};
for(const relative of fs.readdirSync('src',{recursive:true}).filter(p=>/\.tsx?$/.test(p)&&!p.startsWith('lib/i18n/')&&!p.startsWith('generated/')&&!p.startsWith('modules/mcp/portfolio-tools')&&!p.startsWith('modules/mcp/trade-tools'))){
 const file=path.join('src',relative),source=fs.readFileSync(file,'utf8'),ast=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,relative.endsWith('x')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
 const value=node=>ts.isStringLiteralLike(node)?node.text:ts.isTemplateExpression(node)?node.head.text+node.templateSpans.map((part,index)=>`{${index}}`+part.literal.text).join(''):null;
 function visit(node){
  if(ts.isCallExpression(node)&&['tr','tr.error','tr.status'].includes(node.expression.getText(ast))&&node.arguments[0]){const text=value(node.arguments[0]);if(text)add(text,file,'direct');}
  if(ts.isPropertyAssignment(node)&&['label','description','help','message','title'].includes(node.name.getText(ast))){const text=value(node.initializer);if(text&&!/^https?:/.test(text))add(text,file,'display-property');}
  if(ts.isNewExpression(node)&&/Error$/.test(node.expression.getText(ast))&&node.arguments?.[0]){const text=value(node.arguments[0]);if(text&&text.includes(' '))add(text,file,'error');}
  ts.forEachChild(node,visit);
 }
 visit(ast);
}
const missing=[...copy.values()].filter(row=>!known.has(row.text.toLocaleLowerCase('en'))).sort((a,b)=>a.text.localeCompare(b.text));
fs.writeFileSync('/private/tmp/portfolio-i18n-missing.json',JSON.stringify(missing,null,2));
fs.writeFileSync('/private/tmp/portfolio-i18n-missing.txt',missing.map(row=>row.text).join('\n'));
console.log(JSON.stringify({catalog:Object.keys(catalog).length,displayMessages:copy.size,missing:missing.length,directMissing:missing.filter(row=>row.kinds.includes('direct')).length}));
if(process.argv.includes('--strict')&&missing.some(row=>row.kinds.includes('direct')))process.exitCode=1;
