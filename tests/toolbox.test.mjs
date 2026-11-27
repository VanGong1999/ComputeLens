import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';

const toolbox=JSON.parse(await readFile(new URL('../data/toolbox.json',import.meta.url),'utf8'));
const nonempty=value=>typeof value==='string'&&value.trim().length>0;
function httpUrl(value){
 const url=new URL(value);
 assert.ok(['https:','http:'].includes(url.protocol));
 assert.equal(url.username,'');assert.equal(url.password,'');
}
test('toolbox entries have usable, uniquely addressable content and attributable sources',()=>{
 assert.ok(Number.isFinite(Date.parse(toolbox.checkedAt)));
 assert.ok(toolbox.links.length>=20);assert.ok(toolbox.commands.length>=20);
 const ids=new Set();
 for(const item of [...toolbox.links,...toolbox.commands]){
  for(const key of ['id','title','category','description'])assert.ok(nonempty(item[key]),`${item.id}: ${key}`);
  assert.match(item.id,/^[a-z][a-z0-9-]*$/);assert.ok(!ids.has(item.id),`duplicate ${item.id}`);ids.add(item.id);
  assert.ok(Array.isArray(item.tags)&&item.tags.length>0&&item.tags.every(nonempty));
 }
 for(const link of toolbox.links){httpUrl(link.url);assert.ok(Number.isFinite(Date.parse(link.checkedAt)));}
 for(const command of toolbox.commands){
  assert.ok(nonempty(command.command));assert.ok(nonempty(command.notes));
  assert.ok(['read','modify','destructive'].includes(command.risk));
  assert.ok(command.sources.length>0);
  for(const source of command.sources){assert.ok(nonempty(source.title));httpUrl(source.url);}
  if(command.category==='编辑器维护')assert.ok(command.tags.includes('清理'),`${command.id}: cleanup search tag`);
 }
});
test('command snippets parse as Bash without executing any snippet',()=>{
 for(const item of toolbox.commands){
  const result=spawnSync('bash',['--noprofile','--norc','-n'],{input:item.command,encoding:'utf8',timeout:3000});
  assert.equal(result.status,0,`${item.id}: ${result.stderr||result.error||''}`);
 }
});
test('examples avoid broad deletion, privilege escalation and remote script execution',()=>{
 for(const item of toolbox.commands){
  const code=item.command;
  assert.doesNotMatch(code,/\bsudo\b/);
  assert.doesNotMatch(code,/(?:^|[;\n])\s*(?:export\s+)?(?:HOME|home|CODEX_HOME)\s*=/);
  assert.doesNotMatch(code,/\b(?:curl|wget)\b[^\n]*\|[^\n]*\b(?:bash|sh|zsh)\b/);
  assert.doesNotMatch(code,/\b(?:eval|pkill|killall)\b|--delete(?:\s|=|$)|--trust-remote-code/);
  assert.doesNotMatch(code,/\brm\s+[^\n]*(?:--force|-[a-z]*f)/);
  assert.doesNotMatch(code,/\b(?:cat|head|tail)\b[^\n]*(?:auth\.json|history\.jsonl)/);
  const removals=code.split('\n').filter(line=>/^\s*rm\s/.test(line));
  for(const line of removals){
   assert.equal(item.risk,'destructive');
   assert.match(line.trim(),/^rm -ri -- "\$HOME\/\.(?:cursor-server|codex|cursor)"$/);
  }
  if(item.risk==='read')assert.doesNotMatch(code,/(?:^|\n)\s*(?:rm|mv|chmod|mkdir)\b/);
  if(item.risk==='destructive'){
   assert.equal(removals.length,1,'one explicit target per destructive example');
   assert.match(item.notes,/停止/);assert.match(item.notes,/备份/);assert.match(item.notes,/不可恢复|不可逆/);
   assert.match(item.notes,/不.*(?:吊销|撤销)/);
  }
 }
});
test('server and forwarding examples are loopback-only and backups are private',()=>{
 const servers=toolbox.commands.filter(x=>/vllm serve|sglang\.launch_server/.test(x.command));
 assert.equal(servers.length,2);
 for(const item of servers){assert.match(item.command,/--host "127\.0\.0\.1"/);assert.equal(item.risk,'modify');}
 const forwards=toolbox.commands.filter(x=>/ssh .* -L |ssh -N.*\n.*-L /s.test(x.command));
 assert.ok(forwards.length>0);
 for(const item of forwards){assert.match(item.command,/127\.0\.0\.1:.*:127\.0\.0\.1:/);assert.doesNotMatch(item.command,/-g\b|0\.0\.0\.0|StrictHostKeyChecking=no/);}
 const backups=toolbox.commands.filter(x=>/mktemp -d/.test(x.command));
 assert.ok(backups.length>0);
 for(const item of backups){assert.match(item.command,/date \+%Y%m%d-%H%M%S/);assert.match(item.command,/chmod 700 -- "\$backup_dir"/);assert.match(item.command,/CODEX_HOME/);assert.match(item.notes,/恢复/);}
});
