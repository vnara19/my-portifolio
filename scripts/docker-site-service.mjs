import {mkdirSync,writeFileSync,readFileSync,existsSync} from 'node:fs';
import {homedir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export const label='com.victor.portfolio.local-site';
const xml=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export function servicePlist(project,logs){return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>${label}</string>
<key>ProgramArguments</key><array><string>/bin/bash</string><string>${xml(path.join(project,'scripts/docker-local.sh'))}</string><string>start</string></array>
<key>WorkingDirectory</key><string>${xml(project)}</string>
<key>EnvironmentVariables</key><dict><key>PORTFOLIO_BACKGROUND_SERVICE</key><string>1</string></dict>
<key>RunAtLoad</key><true/><key>KeepAlive</key><true/>
<key>ThrottleInterval</key><integer>30</integer>
<key>StandardOutPath</key><string>${xml(path.join(logs,'site.log'))}</string>
<key>StandardErrorPath</key><string>${xml(path.join(logs,'site-error.log'))}</string>
</dict></plist>\n`;}
export function main(command){
 if(process.platform!=='darwin')throw new Error('This local background service requires macOS.');
 const domain=`gui/${process.getuid()}`,target=`${domain}/${label}`;
 const plist=path.join(homedir(),'Library/LaunchAgents',`${label}.plist`);
 const logs=path.join(homedir(),'Library/Logs/Portfolio');
 const run=(args,allowFailure=false)=>{const r=spawnSync('/bin/launchctl',args,{stdio:'inherit'});if(r.error||(!allowFailure&&r.status!==0))throw new Error('Could not update the local site service.');};
 if(command==='status')return run(['print',target]);
 if(command==='stop')return run(['bootout',target]);
 if(command!=='install')throw new Error('Usage: node scripts/docker-site-service.mjs install|status|stop');
 if(existsSync(plist)&&!readFileSync(plist,'utf8').includes(xml(path.join(root,'scripts/docker-local.sh'))))throw new Error('An existing service points to another checkout; it was preserved.');
 mkdirSync(path.dirname(plist),{recursive:true});mkdirSync(logs,{recursive:true});
 const running=spawnSync('/bin/launchctl',['print',target],{stdio:'ignore'}).status===0;
 if(running&&readFileSync(plist,'utf8')===servicePlist(root,logs)){console.info('Local site service is already enabled. Open http://localhost:3000.');return;}
 if(running)run(['bootout',target]);
 writeFileSync(plist,servicePlist(root,logs),{mode:0o600});
 // launchd can finish removing a previous job shortly after bootout returns.
 let installed=false;
 for(let attempt=0;attempt<10;attempt++){if(spawnSync('/bin/launchctl',['bootstrap',domain,plist],{stdio:'ignore'}).status===0){installed=true;break;}Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,300);}
 if(!installed)throw new Error('Could not install the local site service. Check launchctl status.');
 console.info('Local site service installed. It retries while Docker is unavailable and never falls back to a remote database. Open http://localhost:3000.');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{main(process.argv[2]);}catch(error){console.error(error.message);process.exitCode=1;}}
