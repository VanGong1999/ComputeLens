import test from 'node:test';import assert from 'node:assert/strict';import {execFileSync} from 'node:child_process';import {readFile,readdir} from 'node:fs/promises';
test('published pages contain a usable initial snapshot and versioned local assets',async()=>{
 execFileSync(process.execPath,['scripts/build.mjs'],{cwd:new URL('../',import.meta.url),stdio:'pipe'});
 const root=new URL('../dist/',import.meta.url),pages=(await readdir(root)).filter(n=>n.endsWith('.html'));
 assert.equal(pages.length,9);
 for(const page of pages){const html=await readFile(new URL(page,root),'utf8');const asset=html.match(/type="module" src="(assets\/app\.[a-f0-9]{12}\.js)"/)?.[1];assert.ok(asset,page);const js=await readFile(new URL(asset,root),'utf8');assert.ok(!js.includes('bindFilters()'));const bootstrap=JSON.parse(html.match(/id="bootstrap" type="application\/json">([\s\S]*?)<\/script>/)[1]);assert.equal(bootstrap.schemaVersion,3);assert.ok(!html.includes('src="app.js"'));}
 const index=await readFile(new URL('index.html',root),'utf8');assert.ok(index.includes('class="offer"'));assert.ok(index.includes('平台官网'));assert.ok(!index.includes('正在加载完整目录，无需搜索。'));
 assert.ok(index.indexOf("window.addEventListener('error'")<index.indexOf('rel="stylesheet"'),'recovery must listen before CSS can fail');
 const assets=await readdir(new URL('assets/',root));for(const file of assets.filter(f=>/\.(js|mjs)$/.test(f))){const text=await readFile(new URL('assets/'+file,root),'utf8');for(const match of text.matchAll(/from\s*['"]\.\/([^'"]+)['"]/g))assert.ok(assets.includes(match[1]),file+' dependency '+match[1]);}
});
