import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {once, summarize} from './check.mjs';
const env = {CHAT_URL:'https://example.invalid/v1/chat/completions',MODEL:'demo',API_KEY:'fake-for-test'};
test('sample, including empty HTTP 200 and timeout',async()=>{
  const result = summarize(JSON.parse(await readFile(new URL('./sample.json',import.meta.url))));
  assert.deepEqual(result,{attempts:8,validText:5,timeouts:1,failures:{no_text:1,HTTP_429:1,timeout:1},
    successPercent:62.5,medianMs:160,p95Ms:900,under20ValidSamples:true,differentIds:1,missingIds:1});
});
test('nearest rank, even median, all failed and invalid input',()=>{
  const samples=Array.from({length:20},(_,i)=>({status:200,text:true,ms:20-i}));
  assert.equal(summarize(samples).p95Ms,19);
  assert.equal(summarize(samples).medianMs,10.5);
  assert.equal(summarize([{status:403,ms:5,text:false}]).p95Ms,null);
  for(const v of [[],[null],[{status:200,text:true,ms:-1}],[{status:200,text:true,ms:1,timeout:true}]]) assert.throws(()=>summarize(v));
});
test('single request with no redirects, no returned content in summary',async()=>{
  let calls=0;
  const row=await once(env,async(url,opts)=>{
    assert.equal(opts.redirect,'manual'); assert.equal(url.href,env.CHAT_URL); calls++;
    return Response.json({model:'demo',choices:[{message:{content:'sensitive'}}]});
  });
  assert.equal(calls,1); assert.equal(row.text,true); assert.doesNotMatch(JSON.stringify(summarize([row])),/sensitive|fake-for-test/);
});
test('redirects, malformed replies, network errors and non-HTTPS URLs',async()=>{
  assert.equal((await once(env,async()=>new Response(null,{status:302}))).status,302);
  assert.equal((await once(env,async()=>new Response('html'))).text,false);
  assert.equal((await once(env,async()=>{throw Error()})).status,0);
  for(const u of ['http://x/chat/completions','https://x/chat/completions?k=1','https://x/v1','https://user@x/chat/completions'])
    await assert.rejects(once({...env,CHAT_URL:u},async()=>{}));
});
