const assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
 try{
  const p=await browser.newPage({viewport:{width:360,height:780}});
  p.setDefaultTimeout(4000);
  const site='https://subhasischem.github.io/CompChemie/',events=[];
  await p.route('**/*',async r=>{
    const url=r.request().url();
    if(url.startsWith(site)){
      const file=new URL(url).pathname.split('/').pop();
      if(!/^[a-z0-9.-]+\.(html|css|js)$/.test(file))return r.abort();
      return r.fulfill({path:file});
    }
    if(url.includes('cdn.jsdelivr.net'))return r.fulfill({contentType:'application/javascript',body:`
      window.supabase={createClient:()=>({
        auth:{getSession:async()=>({data:{session:location.pathname.includes('analytics')?{user:{id:'admin'}}:null}}),
          onAuthStateChange(){},signUp:async()=>({data:{user:{identities:[{}]}}})},
        rpc:async name=>({data:name==='cc_signup_report'?{visitors:4,landing:3,booster:1,attempts:2,errors:1,converted:1,clicks:3,forms:2,registered:2,verified:1,approved:0}:[]})
      })};`});
    if(url.endsWith('/cc_signup_record')&&r.request().method()==='POST')events.push(r.request().postDataJSON());
    return r.fulfill({json:[],headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'}});
  });
  await p.goto(site+'membership.html');
  assert.equal(events.length,0);
  await p.getByText('Allow optional analytics').click();
  await p.locator('#guest-actions a').first().click();
  await p.fill('#email','test@example.invalid');
  await p.fill('#password','sample-only');
  await p.click('#submit-account');
  await p.getByText(/Check your inbox/).waitFor();
  await p.waitForTimeout(150);
  assert.deepEqual(events.map(x=>x.p_event).sort(),['attempt','click','form','landing','success']);
  assert.equal(new Set(events.map(x=>x.p_browser)).size,1);
  for(const x of events)assert.deepEqual(Object.keys(x).sort(),['p_browser','p_event']);
  await p.getByText('Decline / turn off').click();
  await p.goto(site+'membership.html');
  assert.equal(events.length,5);
  await p.goto(site+'analytics-access-20261207.html');
  await p.getByText('25.0%').waitFor();
  await p.getByText('50.0%').waitFor();
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  console.log('PASS mobile opt-in, signup, opt-out, conversion and verification rates');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
