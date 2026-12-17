import { CHAT_SERVER_TIMEOUT_MS, CHAT_RECOVERY_MIN_REMAINING_MS } from '../shared/chatTiming.js'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import handler from '../api/chat.js'
const originalFetch=globalThis.fetch,originalKey=process.env.GEMINI_API_KEY,originalNow=Date.now
let id=0
const messages=[{role:'user',content:'Hello.'},{role:'assistant',content:'Hello! How can I help?'},{role:'user',content:'One recovery tip?'}]
const req=(stream=true)=>({method:'POST',headers:{host:'test.local',origin:'https://test.local','content-type':'application/json','x-real-ip':`empty-${id++}`},body:{stream,provider:'gemini',consent:true,adultConfirmed:true,messages}})
function response(){const r=new EventEmitter();r.output='';r.headers={};r.started=false;r.setHeader=(k,v)=>{assert.equal(r.started,false,'headers must not be changed after SSE starts');r.headers[k]=v};r.flushHeaders=()=>{r.started=true};r.write=s=>{r.output+=s};r.end=s=>{r.output+=s||'';r.ended=true};return r}
const frame=candidate=>`data: ${JSON.stringify({candidates:[candidate]})}\n\n`
function sse(content='',finish='STOP',extra={}){const parts=extra.thought?[{text:extra.thought,thought:true}]:[{text:content}];return{ok:true,body:new ReadableStream({start(c){c.enqueue(new TextEncoder().encode(frame({content:{parts}})+frame({content:{parts:[]},finishReason:finish})));c.close()}})}}
try{
 process.env.GEMINI_API_KEY='mock-only'
 let calls=[]
 globalThis.fetch=async(_,options)=>{const body=JSON.parse(options.body);calls.push({body,signal:options.signal});return calls.length===1?sse('','MAX_TOKENS',{thought:'NEVER SHOW THIS'}):sse('Prioritize consistent sleep.')}
 let r=response();await handler(req(),r)
 assert.equal(calls.length,2);assert.equal(calls[0].body.generationConfig.maxOutputTokens,1200);assert.equal(calls[1].body.generationConfig.maxOutputTokens,2560);assert.deepEqual(calls[0].body.contents,calls[1].body.contents);assert.deepEqual(calls[1].body.contents.map(({role,parts})=>({role:role==='model'?'assistant':role,content:parts[0].text})),messages);assert.equal(calls[0].signal,calls[1].signal);assert.equal((r.output.match(/"type":"start"/g)||[]).length,1);assert.match(r.output,/Prioritize consistent sleep/);assert.match(r.output,/"type":"done"/);assert.ok(!r.output.includes('NEVER SHOW'))
 calls=[];globalThis.fetch=async()=>{calls.push(1);return sse('','STOP')};r=response();await handler(req(),r);assert.equal(calls.length,2);assert.match(r.output,/"type":"error"/);assert.doesNotMatch(r.output,/"type":"done"/)
 for(const [content,finish,extra] of [['','SAFETY',{}],['','PROHIBITED_CONTENT',{}],['Partial answer','MAX_TOKENS',{}]]){let count=0;globalThis.fetch=async()=>{count++;return sse(content,finish,extra)};r=response();await handler(req(),r);assert.equal(count,1)}
 let count=0;globalThis.fetch=async()=>{count++;return{ok:true,body:new ReadableStream({start(c){c.close()}})}};r=response();await handler(req(),r);assert.equal(count,1);assert.match(r.output,/interrupted/)
 count=0;globalThis.fetch=async()=>++count===1?sse('','MAX_TOKENS'):{ok:false,status:429};r=response();await handler(req(),r);assert.equal(count,2);assert.equal(r.headers['Content-Type'],'text/event-stream; charset=utf-8');assert.match(r.output,/usage limit/);assert.equal(r.ended,true)
 count=0;globalThis.fetch=async()=>({ok:true,json:async()=>{count++;return count===1?{candidates:[{content:{parts:[]},finishReason:'MAX_TOKENS'}]}:{candidates:[{content:{parts:[{text:'A short reply.'}]},finishReason:'STOP'}]}}});r=response();await handler(req(false),r);assert.equal(count,2);assert.equal(JSON.parse(r.output).reply,'A short reply.')
 let clock=originalNow();Date.now=()=>clock;count=0;globalThis.fetch=async()=>{count++;clock+=CHAT_SERVER_TIMEOUT_MS - CHAT_RECOVERY_MIN_REMAINING_MS + 1;return sse('','MAX_TOKENS')};r=response();await handler(req(),r);assert.equal(count,1,'do not retry when less than the recovery window remains');Date.now=originalNow
 console.log('PASS empty-response retry once, larger recovery budget, identical two-turn history, same deadline/signal, no leaked reasoning, no retry for partial/interrupted/refused answers, exhausted retry, SSE error integrity and JSON compatibility. Mocked only.')
}finally{globalThis.fetch=originalFetch;Date.now=originalNow;if(originalKey===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=originalKey}
