// Run against download_browser_fixture.py, never the user's live session.
// PLAYWRIGHT_MODULE and CHROME_PATH optionally select installed local tooling.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),assert=require('assert');
const root=process.env.VOXOVER_DOWNLOAD_QA_ROOT||path.join(require('os').tmpdir(),'voxover-download-qa');
const url=process.env.VOXOVER_DOWNLOAD_QA_URL||'http://127.0.0.1:8027';
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
 const report=[],downloads=[],errors=[];
 try {
 const page=await browser.newPage({acceptDownloads:true,viewport:{width:1920,height:1080}});
 page.on('pageerror',e=>errors.push(e.message));page.on('download',d=>downloads.push(d));
 await page.goto(url);
 await page.waitForFunction(()=>!!window.voxoverFileDownloads);
 async function exportClick(locator,label,voice=false) {
  const before=downloads.length;
  const href=voice?null:await locator.evaluate(e=>e.closest('a')?.href||e.href);
  const fetched=[];const capture=r=>{if(r.resourceType()==='fetch' && new URL(r.url()).pathname.startsWith('/gradio_api/file=')) fetched.push(r.url())}; page.on('request',capture);
  let item;
  try { [item] = await Promise.all([page.waitForEvent('download'),locator.click()]); }
  catch(error) { await page.screenshot({path:path.join(root,'failed-download.png'),fullPage:true});console.log((await page.locator('body').innerText()).slice(-7000));throw error; }
  const dest=path.join(root,'downloaded-'+item.suggestedFilename());await item.saveAs(dest);
  await page.waitForTimeout(250);
  assert.equal(downloads.length,before+1,label+' must download exactly once');
  assert(item.url().startsWith('blob:'),label+' must use fetched Blob bytes');
  page.off('request',capture);
  const sourceHref=href||fetched.at(-1);
  assert(sourceHref,label+' must fetch the source file');
  const expected=voice?fs.readFileSync(path.join(root,'voices',item.suggestedFilename())):await (await page.request.get(sourceHref)).body();
  const actual=fs.readFileSync(dest);
  assert(actual.equals(expected),label+' bytes must match the saved artifact');
  if(!voice) { const attr=await locator.evaluate(e=>(e.closest('a')||e).getAttribute('download')); const expectedName=attr && attr!=='true'?attr:decodeURIComponent(new URL(sourceHref).pathname.split(/[\\/]/).pop()); assert.equal(item.suggestedFilename(),expectedName,label+' filename'); }
  report.push({label,name:item.suggestedFilename(),bytes:actual.length});
  console.log('PASS',label,item.suggestedFilename(),actual.length);
 }
 async function generate() {
  const n=downloads.length;
  const previous=await page.evaluate(()=>({wav:document.querySelector('#listen-panel .studio-wav-output a[href]')?.href, batch:JSON.stringify(window.voxoverBatchMetadata),multiple:document.querySelector('#production-workspace').classList.contains('multiple-mode')}));
  if(previous.multiple) { await page.locator('#generate-commentary').focus(); await page.locator('#generate-commentary').press('Enter'); }
  else await page.locator('#generate-commentary').click();
  const confirm=page.locator('#generation-replace-dialog [data-confirm]');
  if(await confirm.isVisible()) await confirm.click();
  await page.waitForFunction(before=>before.multiple
    ? Boolean(window.voxoverBatchMetadata?.ids?.length && !window.voxoverBatchMetadata?.streaming && JSON.stringify(window.voxoverBatchMetadata)!==before.batch)
    : Boolean(document.querySelector('#listen-panel .studio-wav-output a[href]')?.href && document.querySelector('#listen-panel .studio-wav-output a[href]').href!==before.wav),previous);
  await page.waitForFunction(()=>document.querySelector('#generate-commentary')?.textContent.trim()==='Generate');
  await page.waitForTimeout(250);assert.equal(downloads.length,n,'Generation alone must not download');
 } await page.locator('[data-voice-mode="design"]').click();
 await page.getByLabel('Voice design instruction',{exact:true}).fill('Synthetic voice for download tests.');
 await page.locator('#production-workspace').getByLabel('Commentary text',{exact:true}).fill('Synthetic test words.');
 await generate();
 const wav=page.locator('.studio-wav-output a[download]').last();
 await exportClick(wav,'Design Listen WAV');await exportClick(wav,'Repeat same Listen WAV');
 await exportClick(page.locator('#listen-panel .studio-audio-output a[download]').first(),'Design native Audio icon');
 await exportClick(page.locator('#design-download-voice'),'Design voice save',true);
 await exportClick(page.locator('#design-voice-file a[download]'),'Manual designed .pt link');
 await page.locator('#edit-transcript input').check();
 await exportClick(page.locator('#save-corrected-audition'),'Listen voice save',true);
 const previewLink=page.locator('#audition-save-actions a[download]');
 if(await previewLink.count() && await previewLink.first().isVisible()) await exportClick(previewLink.first(),'Manual Listen .pt link');
 else console.log('SKIP manual Listen .pt link: not exposed by current UI');
 await exportClick(page.locator('#design-download-voice'),'Repeat voice save',true);
 // An actual failed fetch must show a readable error, retain file, and allow retry.
 const retryHref=await wav.getAttribute('href');
 await page.route('**/gradio_api/file=**',async route=>{if(route.request().resourceType()==='fetch'){await route.abort();}else await route.continue();});
 const failedCount=downloads.length;await wav.click();
 await page.locator('#voxover-download-status').filter({hasText:'Could not download'}).waitFor();
 assert.equal(downloads.length,failedCount);await page.unroute('**/gradio_api/file=**');
 await exportClick(wav,'Retry after failed fetch');
 // Clone and Generate use the same real output controls, with mock inference only.
 await page.locator('[data-voice-mode="clone"]').click();
 await page.locator('#clone-inputs input[type=file]').first().setInputFiles(path.join(root,'qa-reference.wav'));
 await page.locator('#clone-inputs').getByLabel('Reference transcript',{exact:true}).fill('Synthetic reference words.');
 const referenceDownload=page.locator('#clone-inputs a[download]');
 if(await referenceDownload.count()) await exportClick(referenceDownload.first(),'Reference WAV Audio icon');
 await generate();
 await exportClick(wav,'Clone Listen WAV');
 await exportClick(page.locator('#listen-panel .studio-audio-output a[download]').first(),'Clone native Audio icon');
 await exportClick(page.locator('#save-corrected-audition'),'Clone voice save',true);
 await page.locator('[data-voice-mode="generate"]').click();
 await page.locator('.studio-voice-input input[type=file]').setInputFiles(path.join(root,'qa-reference.pt'));
 await generate();await exportClick(wav,'Generate Listen WAV');
 await exportClick(page.locator('#listen-panel .studio-audio-output a[download]').first(),'Generate native Audio icon');
 await page.getByRole('tab',{name:'Multiple',exact:true}).click();
 await page.locator('.clip-source').fill('First synthetic paragraph.\n\nSecond synthetic paragraph.');
 await page.locator('.clip-split').click();await generate();
 await page.locator('#batch-output .batch-clip').nth(1).waitFor();
 for(let i=0;i<2;i++){
  const clip=page.locator('#batch-output .batch-clip').nth(i);
  await exportClick(clip.getByRole('button',{name:/^Download 00:/}),'Batch clip '+(i+1)+' button');
  await exportClick(clip.locator('.studio-audio-output a[download]'),'Batch clip '+(i+1)+' Audio icon');
 }
 await exportClick(page.getByRole('button',{name:'Download all (ZIP)',exact:true}),'Batch ZIP');
 await page.getByLabel('Total duration: minutes',{exact:true}).fill('0');
 await page.getByLabel('Total duration: seconds',{exact:true}).fill('5');
 await page.getByRole('button',{name:'Combine',exact:true}).click();
 await page.waitForTimeout(1000);
 await page.getByRole('button',{name:'Download combined WAV',exact:true}).waitFor();
 await exportClick(page.getByRole('button',{name:'Download combined WAV',exact:true}),'Combined WAV button');
 await exportClick(page.locator('#combined-timeline-result .studio-audio-output a[download]'),'Combined Audio icon');
 assert.deepEqual(errors,[],'No browser JavaScript errors');
 fs.writeFileSync(path.join(root,'all-downloads-report.json'),JSON.stringify(report,null,2));
 await page.screenshot({path:path.join(root,'all-downloads-after.png'),fullPage:true});
 console.log('PASS',report.length,'byte-exact browser export checks; retry and no generation auto-download');
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
