/** Inventory display copy without changing financial keys, provider fields or stored notes. */
import ts from 'typescript';
import fs from 'node:fs';
import path from 'node:path';
const records=new Map();
const skip=/\/generated\/|\/lib\/i18n\/|\/modules\/mcp\/trade-tools|\/modules\/mcp\/portfolio-tools/;
const files=fs.readdirSync('src',{recursive:true}).filter(p=>/\.tsx?$/.test(p)&&!skip.test('/'+p)).map(p=>path.join('src',p));
const clean=value=>value.replace(/\s+/g,' ').trim();
function add(value,file,kind){value=clean(value);if(!value||!/[A-Za-z]/.test(value)||value.length>3000)return;if(!records.has(value))records.set(value,{text:value,files:[],kinds:[]});const row=records.get(value);if(!row.files.includes(file))row.files.push(file);if(!row.kinds.includes(kind))row.kinds.push(kind);}
for(const file of files){
 const source=ts.createSourceFile(file,fs.readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true,file.endsWith('x')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
 function visit(node){
  if(ts.isJsxText(node))add(node.text,file,'jsx');
  if(ts.isStringLiteralLike(node)){
   const parent=node.parent;
   if(ts.isJsxAttribute(parent)&&/^(aria-label|title|placeholder|label|description|summary|alt|emptyText|heading)$/.test(parent.name.getText(source)))add(node.text,file,'attribute');
   else if(ts.isPropertyAssignment(parent)&&/^(label|title|description|message|heading|detail|help|caption|name)$/.test(parent.name.getText(source)))add(node.text,file,'property');
   else if(node.text.includes(' ')&&/^[A-Z]/.test(node.text)&&!/(https?:|@\/|[a-z]-(?:[0-9]|foreground|muted|border)|SELECT |CREATE |INSERT |UPDATE |Purchase:|Sale:|FX |Bond acquisition:|Bond coupon:|Dividend:|User note:)/.test(node.text))add(node.text,file,'sentence');
   else if(ts.isJsxExpression(parent)||ts.isConditionalExpression(parent)&&parent.parent&&ts.isJsxExpression(parent.parent))add(node.text,file,'expression');
  }
  if(ts.isTemplateExpression(node)){
   const text=node.head.text+node.templateSpans.map((part,index)=>`{${index}}`+part.literal.text).join('');
   if(/^[A-Za-z]/.test(text)&&/\s/.test(text)&&!/(https?:|className|bg-|text-|border-|SELECT |Purchase:|Sale:|FX |Bond acquisition:|Bond coupon:|Dividend:|User note:)/.test(text))add(text,file,'template');
  }
  ts.forEachChild(node,visit);
 }
 visit(source);
}
const rows=[...records.values()].sort((a,b)=>a.text.localeCompare(b.text));
fs.writeFileSync('/private/tmp/portfolio-i18n-inventory.json',JSON.stringify(rows,null,2));
process.stdout.write(JSON.stringify({files:files.length,messages:rows.length,jsx:rows.filter(r=>r.kinds.includes('jsx')).length,attributes:rows.filter(r=>r.kinds.includes('attribute')).length,templates:rows.filter(r=>r.kinds.includes('template')).length}));
