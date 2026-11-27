import {pathToFileURL} from 'node:url';

export async function waitForArtifact({list,name,sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms)),retries=10}){
 for(let attempt=0;attempt<retries;attempt++){
  const data=await list();
  if(!Array.isArray(data.artifacts))throw Error('Invalid artifact metadata response');
  const matches=data.artifacts.filter(a=>a.name===name&&!a.expired);
  if(matches.length>1)throw Error(`Multiple artifacts named ${name}`);
  if(matches.length===1)return matches[0];
  if(attempt+1<retries)await sleep(3000);
 }
 throw Error(`Artifact ${name} not available after ${retries} metadata checks`);
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const {GITHUB_REPOSITORY,GITHUB_RUN_ID,GITHUB_TOKEN,PAGES_ARTIFACT}=process.env;
 if(!GITHUB_REPOSITORY||!GITHUB_RUN_ID||!GITHUB_TOKEN||!PAGES_ARTIFACT)throw Error('Missing Pages workflow environment');
 const artifact=await waitForArtifact({name:PAGES_ARTIFACT,list:async()=>{
  const response=await fetch(`https://api.github.com/repos/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}/artifacts?per_page=100`,{
   headers:{Authorization:`Bearer ${GITHUB_TOKEN}`,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(10000)
  });
  if(!response.ok)throw Error(`Artifact metadata HTTP ${response.status}`);
  return response.json();
 }});
 console.log(`Pages artifact ready: ${artifact.name} (${artifact.id})`);
}
