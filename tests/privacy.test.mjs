import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const project=JSON.parse(read('vercel.json'));
const policy=read('dist/privacy.html');
const terms=read('dist/terms.html');
for(const page of [policy,terms]){
 assert(!/<(?:script|iframe|object|embed|form)\b/i.test(page));
 assert(page.includes('datetime="2026-12-24"'));
 assert(page.includes('Revoke all viewer links'));
 assert(page.includes('mailto:yashjoshi1827@gmail.com'));
 for(const [,anchor] of page.matchAll(/href="#([^"]+)"/g))
  assert(page.includes('id="'+anchor+'"'),'Missing legal anchor '+anchor);
}
assert(policy.includes('Stop sharing and clear history'));
assert(policy.includes('href="./terms.html"')&&terms.includes('href="./privacy.html"'));
for(const source of ['/terms.html','/privacy.html','/mobile/open','/mobile-open.html']){
 const rule=project.headers.find(h=>h.source===source);
 const cache=rule?.headers.find(h=>h.key==='Cache-Control')?.value;
 assert(cache?.includes(source.startsWith('/mobile')?'no-store':'must-revalidate'));
}
const verification='google8047f2a2f0ef4a53.html';
assert.equal(read('dist/'+verification).trim(),'google-site-verification: '+verification);
assert(!/<(?:script|iframe|object|embed|form)\b/i.test(policy));
for(const section of ['drive','sharing','services','safety','remove','contact']){
 assert(policy.includes('id="'+section+'"')&&policy.includes('href="#'+section+'"'));
}
assert(policy.includes('mailto:yashjoshi1827@gmail.com'));
assert(policy.includes('Google API Services User Data Policy'));
assert(policy.includes('Limited Use'));
for(const name of ['index.html','app.js','workspace-sharing.js'])assert(read('dist/'+name).includes('href="/privacy.html"'),name);
const headers=Object.fromEntries(project.headers.find(rule=>rule.source==='/(.*)').headers.map(row=>[row.key,row.value]));
assert.equal(headers['X-Content-Type-Options'],'nosniff');
assert.equal(headers['Referrer-Policy'],'no-referrer');
assert.equal(headers['X-Frame-Options'],'DENY');
assert.equal(headers['Cross-Origin-Resource-Policy'],'same-origin');
assert.equal(headers['Cross-Origin-Opener-Policy'],'same-origin-allow-popups');
assert.equal(headers['Strict-Transport-Security'],'max-age=31536000');
assert(headers['Permissions-Policy'].includes('geolocation=()'));
const csp=headers['Content-Security-Policy'];
for(const rule of ["default-src 'self'","object-src 'none'","frame-ancestors 'none'","form-action 'self'","base-uri 'none'"])assert(csp.split('; ').includes(rule));
assert.doesNotMatch(csp.split('; ').find(s=>s.startsWith('script-src ')),/'unsafe-inline'|'unsafe-eval'/);
const viewer=project.headers.find(rule=>rule.source==='/'&&rule.has?.some(item=>item.type==='query'&&item.key==='view'));
assert(viewer?.headers.some(h=>h.key==='Cache-Control'&&h.value.includes('no-store')));
const sw=read('dist/sw.js');
assert(sw.includes('if(u.search||'));
assert(!sw.includes('"/api/')&&!sw.includes('"./api/'));

// Only count matches, never print potentially sensitive contents.
const forbidden=[/-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----/,/\bGOCSPX-[\w-]{18,}/,
 /\b(?:postgres|postgresql):\/\/[^/\s]+:[^/\s]+@/i,/\bya29\.[-\w.]{28,}/,
 /\b(?:ghp_|github_pat_|sb_secret_)[\w-]{20,}/,/\b1\/\/[-\w]{45,}/];
let checked=0;
function checkFiles(dir){
 for(const f of fs.readdirSync(dir,{withFileTypes:true})){
  const entry=path.join(dir,f.name);
  assert(!f.isSymbolicLink(),'Unexpected symlink in public output');
  assert(!/^(?:\.env(?:\..*)?|\.git|.*\.(?:pem|key|p12|jks|keystore|sql)|(?:credentials|client_secret.*)\.json)$/i.test(f.name),'Private file in web output');
  if(f.isDirectory())checkFiles(entry);
  else if(/\.(?:js|mjs|css|json|txt|html|svg|webmanifest|map)$/i.test(f.name)){
   const content=fs.readFileSync(entry,'utf8');
   assert(!forbidden.some(rx=>rx.test(content)),'Review potential credential in '+path.relative(root,entry));
   checked++;
  }
 }
}
checkFiles(path.join(root,project.outputDirectory));
assert(checked>10);
for(const [name,entry] of Object.entries(JSON.parse(read('package-lock.json')).packages)){
 if(!name)continue;
 assert.equal(new URL(entry.resolved).origin,'https://registry.npmjs.org');
 assert.match(entry.integrity,/^sha512-/);
}
console.log('Privacy page, verification file, locked dependencies, browser headers and credential checks passed for '+checked+' public text assets.');
