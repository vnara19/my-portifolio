/** Write the complete display-call message index for translation review/tests. */
import ts from 'typescript';
import fs from 'node:fs';
const messages=new Set();
for(const file of fs.readdirSync('src',{recursive:true}).filter(p=>/\.tsx?$/.test(p)&&!p.startsWith('lib/i18n/'))){
 const source=ts.createSourceFile(file,fs.readFileSync('src/'+file,'utf8'),ts.ScriptTarget.Latest,true,file.endsWith('x')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
 function visit(node){if(ts.isCallExpression(node)&&['tr','tr.error'].includes(node.expression.getText(source))&&node.arguments[0]&&ts.isStringLiteralLike(node.arguments[0]))messages.add(node.arguments[0].text);ts.forEachChild(node,visit);}visit(source);
}
fs.writeFileSync('/private/tmp/portfolio-i18n-direct-keys.json',JSON.stringify([...messages].sort(),null,2));
console.log(`Direct display keys: ${messages.size}`);
