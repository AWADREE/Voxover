const fs=require('fs'),vm=require('vm'),assert=require('assert');
const source=fs.readFileSync('voice-download.js','utf8');
const downloads=[],requests=[],revoked=[],timers=[],listeners=[];
let status;
class TestURL extends URL {static createObjectURL(){return 'blob:download-'+requests.length} static revokeObjectURL(url){revoked.push(url)}}
const document={getElementById(){return status},querySelector(){return {after(node){status=node}}},addEventListener(type,handler){assert.equal(type,'click');listeners.push(handler)},createElement(tag){return tag==='a'?{click(){downloads.push({href:this.href,download:this.download})},remove(){}}:{setAttribute(){},appendChild(child){this.child=child},querySelector(){return this.child},get textContent(){return this.child?this.child.textContent:this.text},set textContent(value){this.text=value}}},body:{appendChild(){}}};
const context={window:{location:{href:'http://localhost:8027/',origin:'http://localhost:8027'}},document,setTimeout(fn){timers.push(fn)},URL:TestURL,fetch:async url=>{requests.push(url);return {ok:true,blob:async()=>({size:123})}}};
const update=vm.runInNewContext('('+source+')',context);
function click(url,name='audio.wav',options={}) {
 let prevented=false,stopped=false;
 const link={href:url,parentElement:options.temporary?document.body:null,closest(selector){return selector==='.gradio-container'?!options.temporary&&{}:options.upload?{}:null},hasAttribute(){return !!options.disabled},getAttribute(key){return key==='download'?name:null}};
 const event={button:0,target:{closest(){return options.nonLink?null:link}},preventDefault(){prevented=true},stopImmediatePropagation(){stopped=true},...options};
 listeners[0](event);return {prevented,stopped};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
(async()=>{
 await update(null);assert.equal(downloads.length,0);assert.equal(listeners.length,1);
 const file={path:'E:/voices/voice.pt',url:'/gradio_api/file=cache/voice.pt',orig_name:'voice.pt'};
 await Promise.all([update(file),update({...file})]);
 assert.equal(downloads.length,1,'Duplicate Gradio change events produce one download');
 assert.deepEqual(downloads[0],{href:'blob:download-1',download:'voice.pt'});
 await update(file);assert.equal(downloads.length,1);assert.equal(listeners.length,1);
 await update({...file,url:'/gradio_api/file=cache/next.pt',orig_name:'next.pt'});assert.equal(downloads.length,2);
 await update({path:'missing-url.pt'});assert.equal(downloads.length,2);
 const wav='http://localhost:8027/gradio_api/file=cache/audio.wav';
 assert.deepEqual(click(wav),{prevented:true,stopped:true});click(wav);await tick();
 assert.equal(downloads.length,3,'In-flight double click produces one download');
 click(wav);await tick();assert.equal(downloads.length,4,'Intentional later click downloads the same artifact again');
 click(wav,'true');await tick();assert.equal(downloads.at(-1).download,'audio.wav','Boolean download attributes must preserve source filename');
 assert.equal(click(wav,'native.wav',{temporary:true}).prevented,true,'Native DownloadButton temporary body links use shared download');await tick();
 for(const [url,opts] of [[wav,{upload:true}],[wav,{ctrlKey:true}],[wav,{disabled:true}],[wav,{nonLink:true}],['https://example.com/gradio_api/file=x',{}],['blob:already-prepared',{}],['http://localhost:8027/normal-page',{}]])assert.equal(click(url,'x',opts).prevented,false);
 const fetchGood=context.fetch; context.fetch=async()=>({ok:false,status:403});
 const failed={url:'/gradio_api/file=cache/retry.pt',orig_name:'retry.pt'};
 await update(failed);assert.equal(downloads.length,6);assert.match(status.textContent,/Could not download retry.pt: HTTP 403/);
 context.fetch=fetchGood;await update(failed);assert.equal(downloads.length,7,'Failed auto-download can retry');assert.equal(status.textContent,'');
 timers.forEach(fn=>fn());assert.equal(revoked.length,7);
 console.log('PASS all file download plumbing: automatic dedupe, manual repeat/in-flight guard, scope, retry, filenames, Blob cleanup');
})().catch(error=>{console.error(error);process.exitCode=1});
