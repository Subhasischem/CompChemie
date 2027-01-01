'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({headless:true});try{const p=await b.newPage({serviceWorkers:'block'});let state='pending',signed=true;
await p.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',r=>r.fulfill({contentType:'application/javascript',body:'window.supabase={createClient(){return {auth:{getSession:async()=>({data:{session:'+ (signed?"{user:{id:'qa'}}":"null") +'}}),onAuthStateChange(){}},rpc:async()=>({data:'+JSON.stringify(state)+'})}}};'}));
const base='http://localhost:8765/';for(const s of ['pending','expired','revoked','unverified']){state=s;await p.goto(base+'lab.html');await p.waitForURL('**/membership.html?next=lab.html');assert.equal(await p.locator('#member-links').isVisible(),false)}
signed=false;await p.goto(base+'index.html');await p.waitForURL('**/membership.html?next=index.html');signed=true;
for(const s of ['admin','active']){state=s;await p.goto(base+'lab.html');await p.waitForFunction(()=>document.documentElement.dataset.ccAccess==='granted');assert.equal(await p.locator('body').isVisible(),true)}
console.log('PASS: guest, pending, expired, revoked and unverified denied; active and administrator allowed (mock server).');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});

async function checkSupport(page,selector,topic){
 const link=page.locator(selector);
 await link.waitFor();
 const url=new URL(await link.getAttribute('href'));
 assert.equal(url.origin+url.pathname,'https://wa.me/919635614109');
 assert.deepEqual([...url.searchParams.keys()],['text']);
 assert.equal(url.searchParams.get('text'),topic?'Hello CompChemie, I need help with '+topic+'.':'Hello CompChemie, I have a question.');
 assert.equal(await link.getAttribute('target'),'_blank');
 assert.equal(await link.getAttribute('rel'),'noopener noreferrer');
 const group=link.locator('..'),phone=group.locator('.support-call'),hours=group.locator('.support-hours');
 assert(await phone.isVisible()&&await hours.isVisible(),selector+' call support and availability');
 assert.equal(await phone.getAttribute('href'),'tel:+919635614109');
 assert.equal(await phone.innerText(),'Call +91 96356 14109');
 assert.equal(await hours.innerText(),'Support hours · 8 AM to 8 PM IST');
 const email=group.locator('.support-email');
 assert(await email.isVisible(),selector+' email');
 assert.equal(await email.getAttribute('href'),'mailto:compchemie@gmail.com');
}

async function landing(){
 const browser=await chromium.launch({headless:true});
 try{
  const p=await browser.newPage({serviceWorkers:'block',viewport:{width:390,height:844}});
  p.setDefaultTimeout(10000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  const base='http://localhost:8765/';
  let state='guest';
  await p.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',r=>r.fulfill({
   contentType:'application/javascript',body:`const access=${JSON.stringify(state)};
   window.calls=[];
   const qaSubjects=['English','Bengali','Mathematics','Physics','Chemistry','Biology','Hindi','History','Geography','Computer'];
   function qaAdmissions(args){
    if(window.qaState==='error')return null;
    return {board:args.p_board,grade:args.p_grade,waiting:window.qaWaiting?['*']:[],hold:window.qaHold,rows:qaSubjects.map((subject,i)=>({
     subject,starts:'2030-02-01T11:30:00Z',state:i===0&&window.qaState||'available'}))};
   }
   function qaAction(args){
    if(args.p_action==='reserve'){
     window.qaHold={subject:args.p_subject||'*',expires:new Date(Date.now()+900000).toISOString()};
     return {result:'reserved',expires:window.qaHold.expires};
    }
    window.qaWaiting=args.p_action==='join';return {result:window.qaWaiting?'joined':'left'};
   }
   window.supabase={createClient:()=>({auth:{
    getSession:async()=>({data:{session:access==='guest'?null:{user:{id:'qa'}}}}),
    onAuthStateChange(fn){window.qaEvent=fn},
    signUp:async()=>{calls.push('signup');return window.signupResult||{data:{user:{identities:[{}]},session:null}}},
    signInWithPassword:async()=>{calls.push('login');return {error:{message:'Synthetic login'}}},
    resetPasswordForEmail:async()=>{calls.push('reset');return {data:{}}}
   },from:()=>({select:()=>({eq:(key,grade)=>({maybeSingle:async()=>({data:null}),order:async()=>({data:Array.from({length:5},(_,i)=>({grade,unit:i+1,title:'Unit '+(i+1),notes:'Notes',example:'Example',items:Array.from({length:5},()=>['Question','Answer'])}))})})})}),
   rpc:async(name,args)=>({data:name==='cc_exam_info'||name==='cc_exam_action'?args?.p_group?{
    cohort:args.p_group,grade:args.p_grade,fee:1499,state:'available',held_until:args.p_action==='reserve'?new Date(Date.now()+900000).toISOString():null
   }:null:name==='cc_admissions'?qaAdmissions(args):name==='cc_admission_action'?qaAction(args):
   window.qaStudent&&name==='cc_account_portal'?'student':window.qaStudent&&name==='cc_paid_track'?null:
   window.qaStudent&&name==='cc_membership_status'?'pending':name==="cc_subject_catalog"?['7','8','10'].flatMap(grade=>['English','Bengali','Mathematics','Physics','Chemistry','Biology','Hindi','History','Geography','Computer'].filter(subject=>grade!=='8'||subject!=='Mathematics').map(subject=>({grade,subject}))):name==="cc_subject_plans"||name==="cc_weekly_schedule"?[]:name==="cc_my_term"?{track:access==='teacher'?'teacher':'10',seconds_left:access==='expired'?-100:access==='teacher'?700000:604800,expires_at:'2030-02-01T12:00:00Z'}:name==="cc_lesson_schedule"?window.qaSessions||[{grade:10,topic:'Atoms',starts:'2030-01-01T12:00:00Z',minutes:60,meet:'https://meet.google.com/abc-defg-hij'}]:name==="cc_class_history"?[{outcome:'completed',can_rate:access==='active'}]:name==="cc_visible_notices"?[{id:"notice1",audience:"public",title:"Exam notice",body:"Practice <b>today</b>",posted_at:"2026-12-28T04:00:00Z"}]:name==="cc_paid_track"?(access==='teacher'?'teacher':'10'):name==="cc_study_classes"?(window.courses||["7","8","10"]):name==="cc_open_courses"?window.qaOpen||[]:access==="teacher"?"active":access})})}`
  }));
  await p.goto(base+'membership.html?next=lab.html');
  await p.getByText(/Verify your email and get administrator approval/).waitFor();
  await p.locator('#guest-actions').waitFor();
  await checkSupport(p,'#contact-support');
  await checkSupport(p,'#footer-chat');
  assert.equal(await p.getAttribute('#quick-chat','href'),await p.getAttribute('#contact-support','href'));
  // Intercept the external navigation at the browser context, including new tabs.
  await p.context().route('https://wa.me/**',r=>r.fulfill({contentType:'text/plain',body:'Intercepted draft'}));
  const [popup]=await Promise.all([p.waitForEvent('popup'),p.click('#contact-support')]);
  await popup.waitForLoadState();
  assert.equal(await popup.innerText('body'),'Intercepted draft');
  assert(await popup.evaluate(()=>!window.opener&&!document.referrer));
  await popup.close();
  await p.evaluate(()=>scrollTo(0,0));
  await p.locator('#notice-board summary').waitFor();
  assert.match(await p.innerText('#notice-items'),/Practice <b>today<\/b>/);
  assert.equal(await p.locator('#notice-items b').count(),0);
  for(const width of [320,390,768,1024,1440]){
    await p.setViewportSize({width,height:width>800?960:844});
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+width);
    const cards=p.locator('#boards a[data-board]');
    assert.deepEqual(await cards.allInnerTexts(),['West Bengal','CBSE','ICSE / ISC']);
    const boxes=await cards.evaluateAll(links=>links.map(link=>{
     const {x,y,width,height}=link.getBoundingClientRect();return {x,y,width,height,overflow:link.scrollWidth-link.clientWidth};
    }));
    assert(boxes.every(b=>b.width>=44&&b.height>=44&&b.x>=0&&b.x+b.width<=width+1&&b.overflow<2&&b.y===boxes[0].y),'board cards at '+width);
    if(width<=768)assert(boxes[0].y+boxes[0].height<=(await p.locator('.model').boundingBox()).y);
    if(width===390)assert(boxes[0].y+boxes[0].height<775,'all boards fit above support on mobile');
    console.log('Board layout',width,boxes[0].y,boxes[0].height);
    if([390,1440].includes(width))await p.screenshot({path:'qa-output/landing-'+width+'.png',fullPage:true});
  }
  await p.setViewportSize({width:390,height:844});
  assert.equal(await p.locator('#entrance-board').count(),0);
  await p.selectOption('#entrance-grade','12');
  for(const exam of ['neet','jee'])await p.locator('#'+exam+'-state').filter({hasText:'Seats available'}).waitFor();
  for(const exam of ['neet','jee'])assert.equal(await p.getAttribute('#choose-'+exam,'href'),'./account.html?batch='+exam+'&grade=12#entrance');
  await p.selectOption('#availability-grade','12');
  for(const [code,label] of [['ic','ICSE / ISC'],['cb','CBSE'],['wb','West Bengal']]){
   const card=p.locator('#boards [data-board="'+code+'"]');
   if(code==='cb'){await card.focus();await p.keyboard.press('Enter')}else await card.click();
   await p.getByText(label+' · Class 12 · 10 of 10 available').waitFor();
   assert.equal(await p.inputValue('#availability-board'),code);
   assert.equal(await p.inputValue('#availability-grade'),'12');
   assert.equal(await p.locator('#boards [aria-current=true]').getAttribute('data-board'),code);
   assert.equal(await p.evaluate(()=>document.activeElement.id),'availability-title');
   assert(await p.locator('#availability-grade').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight));
  }
  await p.selectOption('#availability-board','ic');
  assert.equal(await p.locator('#boards [aria-current=true]').getAttribute('data-board'),'ic');
  console.log('PASS mobile board cards, keyboard activation, grade retention and dropdown sync');
  await p.selectOption('#availability-grade','10');
  await p.getByText(/ICSE \/ ISC · Class 10 · 10 of 10 available/).waitFor();
  assert.equal(await p.locator('#availability-items li').count(),10);
  assert(await p.locator("#availability-items li").evaluateAll(rows=>rows.every(row=>getComputedStyle(row,"::before").content==="none")),"step numbers must not cover subject names");
  assert.deepEqual(await p.locator('.student-prices article p:first-of-type').allInnerTexts(),['₹299 per month','₹999 per month']);
  await p.setViewportSize({width:390,height:844});
  await p.locator('#later').click();
  assert.equal(await p.locator('#compound').innerText(),'Water');
  await p.locator('#earlier').click();
  await p.getByRole('button',{name:'Hydrogen',exact:true}).click();
  assert.match(await p.locator('#explain').innerText(),/Correct/);
  await p.getByRole('button',{name:'Class 12',exact:true}).click();
  await p.getByRole('button',{name:'0.50 M'}).click();
  assert.match(await p.locator('#explain').innerText(),/Correct/);
  await p.getByRole('button',{name:'Entrance',exact:true}).click();
  await p.getByRole('button',{name:'XeF₂'}).click();
  assert.match(await p.locator('#explain').innerText(),/Correct/);
  assert.match(await p.locator('.download').getAttribute('href'),/android-v1\.7\.9\/CompChemie-Studio-1\.7\.9-release\.apk$/);
  assert.match(await p.innerText('.lead'),/Teachers of all subjects are welcome/);
  assert.equal(await p.getAttribute('#role-student','aria-pressed'),'true');
  await p.click('#role-teacher');
  assert.equal(await p.getAttribute('#role-teacher','aria-pressed'),'true');
  assert.equal(await p.getAttribute('#role-login','href'),'./account.html?role=teacher');
  await p.getByRole('link',{name:'Register for a teacher account',exact:true}).click();
  await p.waitForURL('**/account.html?mode=register&role=teacher');
  await p.locator('#signup-help').waitFor();
  assert.match(await p.innerText('#signup-help'),/Teachers of all subjects are welcome/);
  assert.match(await p.innerText('#signup-help'),/more than one subject/);
  assert.equal(await p.getAttribute('#portals [aria-current]','href'),'./account.html?mode=register&role=teacher');
  async function checkForm(role){
   await checkSupport(p,'#entry-support',role+' registration');
   assert.equal(await p.locator('.cc-bottom,.cc-module-menu-button').count(),0);
   for(const width of [320,390,768,1280]){
    await p.setViewportSize({width,height:844});
    const bounds=await p.evaluate(()=>{
     const rect=sel=>document.querySelector(sel).getBoundingClientRect();
     const title=rect('#portal-title'),art=rect('.book-art');
     return {fits:document.documentElement.scrollWidth<=innerWidth+1,
      separate:title.right<=art.left+1||title.bottom<=art.top+1,
      fullWidth:Math.abs(rect('#submit-account').width-rect('#email').width)<2};
    });
    assert.deepEqual(bounds,{fits:true,separate:true,fullWidth:true},role+' registration '+width);
    if(width!==768)await p.screenshot({path:'qa-output/'+role+'-registration-'+width+'.png',fullPage:true});
   }
   await p.setViewportSize({width:390,height:844});
  }
  await checkForm('teacher');
  await p.screenshot({path:'qa-output/phase210-registration.png'});
  await p.goBack();
  await p.click('#role-student');
  await p.locator('#role-signup').click();
  await p.waitForURL('**/account.html?mode=register');
  assert.equal(await p.locator('#payment').isVisible(),false);
  assert.match(await p.locator('#signup-help').innerText(),/₹299 per month/);
  await checkForm('student');
  await p.locator('#email').fill('synthetic@example.invalid');
  await p.locator('#password').fill('ExampleOnly');
  await p.check('#show-password');
  assert.equal(await p.getAttribute('#password','type'),'text');
  await p.locator('#password').press('Enter');
  assert.equal(await p.getAttribute('#password','type'),'password');
  await p.getByText(/Check your inbox/).waitFor();
  assert.deepEqual(await p.evaluate(()=>window.calls),['signup']);
  assert.equal(await p.locator('#password').inputValue(),'');
  await p.locator('#payment').waitFor();
  await checkSupport(p,'#payment-support','payment or membership activation');
  assert(!await p.isVisible('#entry-support'));
  assert.match(await p.locator('#payment').innerText(),/₹299 per month/);
  await p.locator('#payment-course').waitFor();
  assert.equal(await p.locator('#upi-qr').isVisible(),false);
  assert.match(await p.locator('#weekly-welcome').innerText(),/Google Meet link/);
  assert.match(await p.locator('#plan-summary').innerText(),/six older learning modules are excluded/);
  assert.match(await p.innerText('#weekly-welcome'),/20 online classes per week/);
  await p.selectOption('#payment-board','cb');
  await p.selectOption('#payment-course','7');
  await p.selectOption('#payment-plan','all');
  await p.getByText(/Verify your email and sign in to reserve/).waitFor();
  assert(!await p.isVisible('#admit-action'));
  assert.equal(await p.getAttribute('#upi-link','href'),null);
  await p.evaluate(()=>{window.qaStudent=true;window.qaEvent('SIGNED_IN',{user:{id:'qa',email:'qa@example.invalid'}})});
  await p.locator('#entrance-exam').waitFor();
  await p.selectOption('#entrance-grade','12');assert.equal(await p.locator('#entrance-board').count(),0);
  for(const exam of ['neet','jee']){
   await p.selectOption('#entrance-exam',exam);
   assert.equal(await p.getAttribute('#exam-pay','href'),null);
   if(exam==='jee')p.once('dialog',d=>d.accept());
   await p.click('#exam-action');await p.locator('#exam-qr').waitFor();
   const fee=new URL(await p.getAttribute('#exam-pay','href')).searchParams;
   assert.equal(fee.get('am'),'1499.00');
   assert.equal(fee.get('tn'),'CompChemie '+exam.toUpperCase()+' Class 12 monthly');
   assert.match(await p.innerText('#exam-subjects'),exam==='neet'?/Biology/:/Mathematics/);
  }
  await p.selectOption('#entrance-grade','11');assert(!await p.isVisible('#exam-qr'));
  console.log('PASS exam checkout, separate UPI notes and cleared QR after switching');
  await p.click('#show-plans');
  await p.locator('#payment-course').waitFor();
  await p.selectOption('#payment-board','cb');
  await p.selectOption('#payment-course','7');
  await p.evaluate(()=>window.qaState='soon');
  await p.selectOption('#payment-plan','all');
  await p.getByText('Join waiting list',{exact:true}).click();
  await p.getByText(/You are on the waiting list/).waitFor();
  await p.click('#admit-leave');await p.getByText(/Request removed/).waitFor();
  assert.equal(await p.getAttribute('#upi-link','href'),null);
  await p.evaluate(()=>window.qaState='full');await p.click('#admit-retry');
  await p.getByText('Request next batch',{exact:true}).waitFor();
  assert.equal(await p.getAttribute('#upi-qr','src'),null);
  await p.evaluate(()=>window.qaState='unavailable');await p.click('#admit-retry');
  await p.locator('#admit-detail').filter({hasText:'Unavailable'}).waitFor();
  assert(!await p.isVisible('#admit-action'));
  await p.evaluate(()=>window.qaState='error');await p.click('#admit-retry');
  await p.getByText(/Cannot verify seats/).waitFor();
  assert.equal(await p.getAttribute('#upi-link','href'),null);
  await p.evaluate(()=>window.qaState='available');
  await p.selectOption('#payment-plan','');
  const reserve=async()=>{
   assert.equal(await p.getAttribute('#upi-link','href'),null);
   await p.getByText('Reserve seats & show UPI',{exact:true}).click();
   await p.locator('#upi-qr').waitFor();
  };
  console.log('PASS guest fail-closed, partial bundle, waitlist, full, unavailable and failed availability');
  // A cached nine-subject response cannot authorize payment for the full bundle.
  await p.selectOption('#payment-course','8');
  await p.selectOption('#payment-plan','all');
  assert.match(await p.innerText('#payment-help'),/Subject list unavailable/);
  assert.equal(await p.getAttribute('#upi-link','href'),null);
  await p.selectOption('#payment-plan','');
  await p.selectOption('#payment-board','cb');
  await p.selectOption('#payment-course','7');
  assert.equal(await p.locator('#upi-qr').isVisible(),false);
  await p.selectOption('#payment-plan','month_299');
  assert.equal(await p.getAttribute('#upi-link','href'),null);
  assert.equal(await p.locator('#payment-subject option:not([value=""])').count(),10);
  await p.selectOption('#payment-subject','Mathematics');
  await reserve();
  assert.equal(new URL(await p.getAttribute('#upi-link','href')).searchParams.get('tn'),'CompChemie CBSE Class 7 Mathematics monthly');
  assert.equal(await p.innerText('#subject-included'),'Mathematics · 2 one-hour classes per week.');
  await p.selectOption('#payment-subject','Physics');
  await reserve();
  assert(!(await p.locator('#payment-help').innerText()).includes('Booster'));
  await p.selectOption('#payment-course','10');
  assert.equal(await p.getAttribute('#upi-link','href'),null);
  await p.selectOption('#payment-subject','English');
  await reserve();
  assert.match(await p.locator('#payment-help').innerText(),/18 Booster papers/);
  await p.locator('#upi-qr').waitFor();
  const uri=new URL(await p.locator('#upi-link').getAttribute('href'));
  assert.equal(uri.searchParams.get('am'),'299.00');
  assert.equal(uri.searchParams.get('tn'),'CompChemie CBSE Class 10 English monthly');
  assert.equal(uri.searchParams.get('cu'),'INR');
  assert.equal(uri.searchParams.get('pa'),"9635614109@ibl");
  const monthlyQR=await p.getAttribute('#upi-qr','src');
  assert.deepEqual(await p.locator('#payment-plan option').evaluateAll(options=>options.map(o=>o.value)),['','month_299','all']);
  assert.match(await p.innerText('#upi-link'),/₹299 for one month/);
  assert.match(await p.getAttribute('#upi-qr','alt'),/₹299 for one month/);
  await p.selectOption('#payment-subject','Mathematics');
  await reserve();
  assert.equal(new URL(await p.getAttribute('#upi-link','href')).searchParams.get('tn'),'CompChemie CBSE Class 10 Mathematics monthly');
  await p.selectOption('#payment-plan','all');
  await reserve();
  const bundle=new URL(await p.getAttribute('#upi-link','href'));
  assert.equal(bundle.searchParams.get('am'),'999.00');
  assert.equal(bundle.searchParams.get('tn'),'CompChemie CBSE Class 10 All subjects monthly');
  assert.equal(await p.isVisible('#payment-subject'),false);
  assert.match(await p.innerText('#subject-included'),/20 online classes per week.*Bengali.*Mathematics.*Geography.*Computer/);
  assert.notEqual(await p.getAttribute('#upi-qr','src'),monthlyQR);
  await p.evaluate(()=>{
   const now=Date.now;
   try{
    Date.now=()=>Date.parse(window.qaHold.expires)+1;
    window.dispatchEvent(new Event('pageshow'));
   }finally{Date.now=now}
  });
  await p.getByText(/Payment details expired/).waitFor();
  assert.equal(await p.getAttribute('#upi-link','href'),null);
  assert.equal(await p.getAttribute('#upi-qr','src'),null);
  console.log('PASS expired reservation clears payment details on return');
  console.log('PASS single-subject and ten-subject monthly UPI separation including Mathematics');
  await p.selectOption('#payment-plan','');
  assert.equal(await p.getAttribute('#upi-link','href'),null);
  assert.equal(await p.getAttribute('#upi-qr','src'),null);
  assert.equal(await p.locator('#payment-course option[value="teacher"]').count(),0);
  console.log('PASS monthly payment amounts, QR refresh and reset');
  await p.reload();
  await p.locator('#email').fill('synthetic@example.invalid');
  await p.evaluate(()=>window.signupResult={error:{message:'Synthetic failure'}});
  await p.locator('#password').fill('ExampleOnly');
  await p.locator('#password').press('Enter');
  await p.getByText('Synthetic failure').waitFor();
  assert.equal(await p.locator('#payment').isVisible(),false);
  await p.evaluate(()=>window.signupResult={data:{session:null,user:{identities:[]}}});
  await p.locator('#password').press('Enter');
  await p.getByText(/Check your inbox/).waitFor();
  assert.equal(await p.locator('#payment').isVisible(),false);
  await p.evaluate(()=>{window.courses=[];window.signupResult=null});
  await p.locator('#password').fill('ExampleOnly');
  await p.locator('#password').press('Enter');
  await p.getByText(/Payments are paused/).waitFor();
  assert.equal(await p.locator('#upi-link').getAttribute('href'),null);
  await p.locator('#switch-account').click();
  await p.waitForURL('**/account.html');
  await p.locator('#email').fill('synthetic@example.invalid');
  await p.locator('#password').fill('ExampleOnly');
  await p.locator('#password').press('Enter');
  await p.getByText('Synthetic login').waitFor();
  await checkSupport(p,'#entry-support','signing in');
  assert.deepEqual(await p.evaluate(()=>window.calls),['login']);
  await p.goto(base+'membership-admin.html');
  await p.getByText('Sign in with an administrator account.').waitFor();
  await p.screenshot({path:'qa-output/studio-sign-in.png'});
  await p.click('.admin-login');
  await p.waitForURL('**/account.html?return=admin');
  assert.equal(await p.innerText('#auth-heading'),'Admin sign in');
  assert.equal(await p.isVisible('#portals'),false);
  assert.equal(await p.isVisible('#admin-links'),false);
  console.log('PASS Studio sign-in, responsive role forms and three billing periods');
  for(state of ['pending','expired','active','admin','teacher']){
    await p.goto(base+'membership.html?next=lab.html');
    await p.waitForFunction(()=>!document.getElementById('member-status').textContent.startsWith('Checking'));
    assert.equal(await p.locator('#guest-actions').isVisible(),false);
    if(state==='expired'){
      await p.locator('#expired-renew').waitFor();assert.equal(await p.isVisible('#dashboard'),false);continue;
    }
    if(['active','teacher'].includes(state)){
     await p.locator('#dash-renew').waitFor();
     await checkSupport(p,'#dash-support',state==='teacher'?'teaching or assigned lessons':'classes or study materials');
     assert.equal(await p.innerText('#dash-title'),state==='active'?'Student Studio':'Teacher Studio');
     assert.match(await p.innerText('#dash-next'),/Atoms/);
     assert.equal(await p.isVisible('#dash-worksheet'),state==='teacher');
     assert.equal(await p.isVisible('#dash-classroom'),state==='teacher');
     assert.equal(await p.isVisible('#dash-progress'),false);
     assert.equal(await p.getAttribute('#dash-next a','href'),'https://meet.google.com/abc-defg-hij');
     await p.screenshot({path:'qa-output/phase210-'+state+'.png'});
     assert.match(await p.innerText('#dash-history'),state==='active'?/awaiting your feedback/:/1 present/);
     assert.equal(await p.isVisible('#dash-term.due'),state==='active');
     assert.equal(await p.getAttribute('#dash-renew','href'),state==='active'?'./account.html#renew':'./account.html?role=teacher#renew');
     assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    }else assert.equal(await p.isVisible('#dashboard'),false);
    assert.equal(await p.locator('#enter').isVisible(),['teacher','admin'].includes(state));
    assert.equal(await p.locator('#study-booster').isVisible(),['teacher','active'].includes(state));
    assert.equal(await p.locator('#manage').isVisible(),state==='admin');
    assert.equal(await p.locator('#enter').getAttribute('href'),'./lab.html');
    if(state==='pending'){assert.equal(await p.locator('#study-open').isVisible(),false);continue}
    await p.locator('#study-open').click();
    await p.locator('#study-body').waitFor();
    assert.equal(await p.locator('#study-picker').isVisible(),state!=='active');
    if(state!=='active')await p.selectOption('#study-grade','12');
    await p.locator('#study-body').waitFor();
    assert.match(await p.locator('#study-state').innerText(),state!=='active'?/Class 12/:/Class 10/);
    assert.equal(await p.locator('#study-questions li').count(),5);
    await p.locator('#study-questions summary').first().click();
    await p.locator('#study-questions details[open] p').waitFor();
    await p.locator('#study-next').click();
    assert.equal(await p.locator('#study-lesson h3').innerText(),'Unit 2');
    assert.equal(await p.locator('#study-questions details[open]').count(),0);
  }
  state='active';
  await p.addInitScript(()=>{
   Date.now=()=>Date.parse('2030-01-01T17:00:00Z');
   window.qaOpen=['10'];
   const lesson=(topic,starts,eligible=true)=>({topic,starts:'2030-01-01T'+starts+':00Z',grade:10,minutes:30,eligible,meet:'https://example.invalid/'});
   window.qaSessions=[lesson('Tomorrow','18:35'),lesson('Later','18:15'),lesson('Ended','14:00'),lesson('Revoked','16:55',false),lesson('Current','16:50')];
  });
  await p.goto(base+'membership.html');
  await p.locator('#dash-today').waitFor();
  assert.match(await p.innerText('#dash-next'),/Current/);
  assert.match(await p.innerText('#dash-next'),/In progress/);
  assert.equal(await p.locator('#dash-next a').count(),0);
  await p.click('#dash-today summary');
  assert.match(await p.innerText('#dash-today'),/Later/);
  assert.doesNotMatch(await p.innerText('#dashboard'),/Ended|Tomorrow|Revoked/);
  assert.equal(await p.isVisible('#dash-progress'),true);
  await p.click('#dash-shortcuts #study-open');await p.locator('#study-body').waitFor();
  await p.evaluate(()=>window.dispatchEvent(new Event('offline')));
  assert.equal(await p.isVisible('#dashboard'),false);
  assert.equal(await p.textContent('#dash-today'),'');
  console.log('PASS role dashboards, IST day boundary, link checks, offline cleanup and renewal reminder');
  assert.deepEqual(errors,[]);
  console.log('PASS: responsive landing, sample questions, molecule controls, separate signup/login, membership states');
 }finally{await browser.close()}
}
landing().catch(e=>{console.error(e);process.exitCode=1});

async function booster(){
 const b=await chromium.launch({headless:true});
 try{
 const p=await b.newPage({serviceWorkers:'block',viewport:{width:360,height:780}});
 p.setDefaultTimeout(6000);
 let state='guest';
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',r=>r.fulfill({contentType:'application/javascript',body:`
 window.supabase={createClient:()=>({
 auth:{getSession:async()=>({data:{session:${state==='guest'?'null':'{}'}}}),onAuthStateChange(){}},
 rpc:async fn=>({data:fn==='cc_paid_track'?'${state==='teacher'?'teacher':'12'}':'${state==='teacher'?'active':state}'}),
 from:()=>({select:()=>({eq:(k,id)=>({maybeSingle:async()=>{
   window.reads=(window.reads||0)+1;
   return {data:{items:Array.from({length:10},()=>[id,'Synthetic answer'])}};
 }})})})
 })};`}));
 const base='http://localhost:8765/';
 await p.goto(base+'membership.html');
 await p.locator('.booster-link').click();
 await p.waitForURL('**/booster.html?track=cb10&paper=1');
 for(const board of ['cb','ic','wb'])for(const grade of ['10','12']){
  await p.selectOption('#board',board);await p.selectOption('#grade',grade);
  assert.equal(await p.locator('#questions li').count(),10);
  assert.equal(await p.locator('#questions p').count(),0);
  assert((await p.locator('#wa').getAttribute('href')).includes(board+grade));
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 }
 await p.locator('#key').click();await p.locator('#login').waitFor();
 assert.equal(await p.locator('#questions li').count(),0);
 for(state of ['guest','pending','expired','revoked','active','admin']){
  await p.goto(base+'booster.html?track=wb12&paper=4');
  if(!['active','admin'].includes(state)){
   await p.locator('#login').waitFor();
   assert.equal(await p.evaluate(()=>window.reads||0),0);
   assert.equal(await p.locator('#questions li').count(),0);
  }else{
   await p.locator('#sheet').waitFor();
   assert.equal(await p.locator('#questions li').first().innerText(),'wb12-4');
   await p.locator('#key').click();await p.locator('#questions p').first().waitFor();
   assert.equal(await p.locator('#questions p').count(),10);
   await p.locator('#paper').click();await p.locator('#sheet').waitFor();
   assert.equal(await p.locator('#questions p').count(),0);
  }
 }
 state='active';
 for(const same of ['cb12','ic12','wb12']){
  await p.goto(base+'booster.html?track='+same+'&paper=2');
  await p.locator('#sheet').waitFor();
  assert.equal(await p.locator('#questions li').first().innerText(),same+'-2');
 }
 for(const other of ['wb10','ic10','cb10']){
  await p.goto(base+'booster.html?track='+other+'&paper=2');
  await p.locator('#login').waitFor();
  assert.equal(await p.evaluate(()=>window.reads||0),0);
 }
 assert.deepEqual(errors,[]);
 state='teacher';
 for(const id of ['cb10','wb12']){
  await p.goto(base+'booster.html?track='+id+'&paper=3');
  await p.locator('#sheet').waitFor();
  assert.equal(await p.locator('#questions li').first().innerText(),id+'-3');
  await p.locator('#key').click();
  await p.locator('#questions p').first().waitFor();
 }
 assert.deepEqual(errors,[]);
 console.log('PASS teacher Booster access across both classes');
 console.log('PASS: Booster six public tracks, member papers and key separation, denied states, mobile links');
 }finally{await b.close()}
}
booster().catch(e=>{console.error(e);process.exitCode=1});

async function weekly(){
 const b=await chromium.launch({headless:true});
 try{
 const p=await b.newPage({serviceWorkers:'block',viewport:{width:360,height:780}});
 p.setDefaultTimeout(10000);
 let draft;
 await p.route('https://wa.me/**',r=>{draft=new URL(r.request().url());return r.fulfill({status:204})});
 await p.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',r=>r.fulfill({contentType:'application/javascript',body:''}));
 await p.addInitScript(()=>{
 let session={user:{id:'test',email:'test@example.invalid'}};
 window.supabase={createClient:()=>({auth:{onAuthStateChange:f=>{window.eventFn=f;f('INITIAL_SESSION',session)},getSession:async()=>({data:{session}})},from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:null})})})}),rpc:async(fn,args)=>{
 const recent=new Date(Date.now()-300000).toISOString();
 if(fn==='cc_my_operations')return {data:{
   events:[{board:'cb',grade:'10',topic:'Atoms',starts:recent,minutes:60,substitute:true}],
   terms:[{board:'cb',track:'10',expires_at:new Date(Date.now()+86400000).toISOString()}],
   receipts:[{id:'123',verified_at:recent,plan:'all',board:'cb',track:'10',amount:999}]}};
 if(fn==='cc_class_checkin'){window.checkin=args;return {data:recent}}
 if(fn==='cc_availability')return {data:{teacher:'t',people:[{id:'t',label:'Teacher X'}],monday:'2030-01-28',
   slots:Array.from({length:20},(_,i)=>({starts:new Date(Date.now()+(i+1)*3600000).toISOString(),blocked:i===0&&window.blocked,busy:i===1?'Private lesson':null}))}};
 if(fn==='cc_set_availability'){window.blocked=args.p_block;return {data:null}}
 if(fn==='cc_register_dates')return {data:[{slot:'slot',board:'cb',grade:'10',topic:'Atoms',starts:recent,minutes:60,total:1,checked:1,marked:0}]};
 if(fn==='cc_register')return {data:[{person:'student',label:'Student <b>X',revision:'v1',checkin:recent}]};
 if(fn==='cc_mark_student'){window.marked=args;return {data:'v2'}}
 if(fn==='cc_subject_catalog')return {data:['6','7','8','9','10','11','12'].flatMap(grade=>['English','Bengali','Mathematics','Physics','Chemistry','Biology','Hindi','History','Geography','Computer'].map(subject=>({grade,subject})))};
 if(fn==='cc_subject_plans')return {data:[]};
 if(fn==='cc_save_managed'){
  window.qaManagedArgs=args;
  const id=args.p_id||'person'+args.p_kind;
  window.qaRoster={...window.qaRoster,[id]:{id,revision:'v1',label:args.p_label,boards:args.p_boards,kind:args.p_kind,grades:args.p_grades,subjects:args.p_subjects,archived:args.p_archived}};
  return {data:id};
 }
 if(fn==='cc_managed_directory'){
  const people=Object.values(window.qaRoster||{}).filter(x=>x.archived===args.p_archived&&(!args.p_board||x.boards.includes(args.p_board))&&(!args.p_kind||args.p_kind===x.kind)
   &&(!args.p_grade||x.grades.includes(args.p_grade))&&(!args.p_subject||x.subjects.includes(args.p_subject)));
  return {data:{people,total:people.length,teachers:people.filter(x=>x.kind==='teacher').length,students:people.filter(x=>x.kind==='student').length}};
 }
 if(fn==='cc_batch_week'){
  if(['neet','jee'].includes(args.p_board))return {data:Array.from({length:30},(_,i)=>({
   board:args.p_board,grade:String(11+Math.floor(i/15)),subject:['Physics','Chemistry',args.p_board.startsWith('neet')?'Biology':'Mathematics'][i%3],
   starts:new Date(Date.parse(args.p_monday+'T11:30:00Z')+(Math.floor(i%15/3)*24+i%3)*3600000).toISOString(),choices:[],minutes:60
  }))};
  const slots=['Mathematics','Biology','English','History','Physics','Geography','Bengali','Computer','Chemistry','Mathematics','Hindi','English','Biology','Physics','History','Bengali','Geography','Chemistry','Computer','Hindi'];
  const subjects=['Mathematics','English','Physics','Bengali','Chemistry','Hindi','Biology','History','Geography','Computer'];
  return {data:Array.from({length:140},(_,i)=>{
   const grade=String(6+Math.floor(i/20)),subject=slots[i%20];
   const starts=new Date(Date.parse(args.p_monday+'T11:30:00Z')+(Math.floor(i%20/4)*24+i%4)*3600000).toISOString();
   const choices=[{id:'teacher'+grade,label:'teacher'+grade+'@example.invalid'}];
   const room='https://meet.google.com/aa'+String.fromCharCode(97+Math.floor(i/20))+'-abcd-aa'+String.fromCharCode(97+subjects.indexOf(subject));
   return {board:args.p_board,grade,subject,starts,choices,managed_count:i===0?1:0,minutes:60,prior_meet:room,...(window.qaBatchPublished?{teacher:choices[0].id,id:'s'+i,meet:room,lead_label:choices[0].label}:{})};
  })};
 }
 if(fn==='cc_staff_week'){
  window.qaStaffRows=args;
  if(args.p_rows.length===1){
   const row=args.p_rows[0];
   window.qaWeeklyBooking={p_class:row.grade,p_subject:row.subject,p_meet:row.meet,p_teacher:row.teacher};
  }else window.qaBatchPublished=true;
  return {data:args.p_rows.length};
 }

 if(fn==='cc_weekly_schedule')return {data:window.qaWeeklyBooking?[{id:'weekly-id',board:window.qaStaffRows.p_board,topic:window.qaWeeklyBooking.p_subject,grade:window.qaWeeklyBooking.p_class,starts:window.qaStaffRows.p_rows[0].starts,meet:window.qaWeeklyBooking.p_meet,minutes:60}]:[]};
 if(fn==='cc_weekly_recipients'){window.recipientSlot=args.p_slot;return {data:window.optout?[]:[{user_id:'test',email:'test@example.invalid',digits:'919000000001'}]}}
 if(fn==='cc_admissions')return {data:{board:args.p_board,grade:args.p_grade,waiting:[],rows:
  ['English','Bengali','Mathematics','Physics','Chemistry','Biology','Hindi','History','Geography','Computer'].map((subject,i)=>({
    subject,mode:'open',capacity:18,held:1,enrolled:5,revision:'v1',reason:'Ready',starts:'2030-02-01T11:30:00Z',state:i===0&&window.qaClosed?'full':'available'}))}};
 if(fn==='cc_set_admissions'){window.qaSettings=args;return {data:null}}
 if(fn==='cc_admission_queue')return {data:{total:1,people:[{id:'q1',email:'waiting@example.invalid',plan:'all',requested_at:'2026-12-01T12:00:00Z'}]}};
 if(fn==='cc_studio_directory'){
  window.lastFilter=args;
  if(window.denied)return {error:{code:'42501'}};
  const person={user_id:'test',email:'test@example.invalid',verified:true,approved:false,state:'pending',kind:'student'};
  if(window.verified)person.exam={cohort:'jee',grade:'12',held_until:'2030-01-01T05:00:00Z',updated_at:'v3'};
  const people=!args.p_people||args.p_search==='missing'?[]:[person];
  return {data:{people,total:people.length,students:23,teachers:4,pending:1,review:2,expiring:3,mix:{Monthly:20,Annual:3}}};
 }
 if(fn==='cc_studio_report'){
  window.lastReport=args;
  if(window.denied)return {error:{code:'42501'}};
  const month_start=args.p_month;
  return {data:{trends:[{month_start,payments:1,renewals:0,gross:999,registrations:3}],
   receipts:[{id:9,amount:999,track:'10',member_email:'example@example.invalid',plan:'all',verified_at:'2026-06-01T15:00:00Z'}]}};
 }
 if(fn==='cc_exam_confirm'){window.examConfirmed=args;return {data:null}}
 if(fn==='cc_studio_confirm'){
  if(args.p_reference==='DUPLICATE')return {error:{code:'23505'}};
  window.verified=args;return {data:null};
 }
 if(fn==='cc_visible_notices')return {data:window.post?[{id:'notice1',audience:window.post.p_audience,title:window.post.p_title,body:window.post.p_body,posted_at:'2026-12-28T04:00:00Z'}]:[]};
 if(fn==='cc_post_notice'){window.post=args;return {data:null}}
 if(fn==='cc_withdraw_notice'){window.post=null;return {data:null}}
 if(fn==='cc_class_history'){
 const admin=location.pathname.endsWith('membership-admin.html');
 return {data:[{id:'past',grade:10,topic:'Metals',minutes:60,starts:admin?new Date(Date.now()-3600000).toISOString():'2026-01-01T12:00:00Z',teacher_email:'t@example.invalid',student_email:'s@example.invalid',outcome:admin?(window.mark||'pending'):'completed',recorded_at:null,can_rate:!admin,rating:window.mark?5:null,comment_text:window.mark?'Clear examples':null}]};
 }
 if(fn==='cc_student_feedback'){window.review=args;return {data:null}}
 if(fn==='cc_record_class'){window.mark=args.p_outcome;return {data:null}}
 if(fn==='cc_lesson_choices')return {data:[{kind:'teacher',person:'t',mail:'t@example.invalid',description:'Mathematics, English'},{kind:'teacher',person:'b',mail:'b@example.invalid',description:'Bengali'},{kind:'student',person:'s',mail:'s@example.invalid'}]};
 if(fn==='cc_assign_lesson'){window.booking=args;return {data:null}}
 if(fn==='cc_cancel_lesson'){window.cancelled=args.p_id;return {data:null}}
 if(fn==='cc_lesson_schedule')return {data:window.cancelled?[]:[{id:'slot',topic:'Atoms',grade:10,starts:recent,minutes:60,eligible:true,teacher_label:'Chemistry',student_label:'Learner',meet:'https://meet.google.com/abc-defg-hij'}]};
 if(fn==='cc_set_whatsapp')window.saved=args;
 if(fn==='cc_account_portal')return {data:window.studioRole||(location.hash==='#teacher'?'teacher':'student')};
 if(fn==='cc_teacher_apply_cv')window.form=args;
 if(fn==='cc_teacher_application')return {data:window.form?{grades:[10],devices:['Laptop'],expertise:window.form.p_expertise,boards:'CBSE',calling:'919000000001',whatsapp:'919000000001',reviewed_at:window.reviewed}:null};
 if(fn==='cc_paid_track'&&location.hash==='#teacher')return {data:null};
 if(fn==='cc_membership_status')return {data:'pending'};
 return {data:({cc_my_whatsapp:null,cc_paid_track:window.expired?null:'10',cc_study_classes:['10'],cc_paid_list:[{user_id:'test',email:'test@example.invalid',verified:true,approved:false}]})[fn]};
 }})};
 });
 await p.goto('http://localhost:8765/account.html#weekly');
 await p.locator('#my-schedule a').waitFor();
 await p.locator('#account-ops').getByText(/Substitute teacher/).waitFor();
 await p.locator('#account-ops').getByText('Review renewal').waitFor();
 await p.locator('#account-ops summary').filter({hasText:'Payment receipts'}).click();
 assert.match(await p.innerText('#account-ops'),/Receipt #123 · ₹999/);
 await p.locator('#my-schedule a').evaluate(a=>{a.addEventListener('click',e=>e.preventDefault());a.click()});
 await p.locator('#my-schedule .ops-checkin').filter({hasText:'Checked in'}).waitFor();
 assert.deepEqual(await p.evaluate(()=>window.checkin),{p_slot:'slot'});
 assert.match(await p.innerText('#my-schedule'),/Attendance requires confirmation/);
 assert.match(await p.innerText('#my-schedule'),/Atoms/);
 assert.equal(await p.getAttribute('#my-schedule a','href'),'https://meet.google.com/abc-defg-hij');
 await p.click('#class-history summary');
 await p.click('#history-list button');assert.equal(await p.evaluate(()=>window.review),undefined);
 await p.selectOption('#history-list select','5');await p.fill('#history-list textarea','Clear examples');
 await p.click('#history-list button');await p.getByText('Feedback saved privately.').waitFor();
 assert.deepEqual(await p.evaluate(()=>window.review),{p_id:'past',p_rating:5,p_comment:'Clear examples'});
 await p.click('#class-history summary');
 await p.fill('#phone','90000 00001');await p.click('#save-contact');assert.equal(await p.evaluate(()=>window.saved),undefined);
 await p.check('#consent');await p.click('#save-contact');assert.deepEqual(await p.evaluate(()=>window.saved),{p_number:'919000000001',p_consent:true});
 await p.click('#remove-contact');assert.equal(await p.inputValue('#phone'),'');
 await p.goto('http://localhost:8765/account.html#share-paid');
 await p.fill('#share-phone','90000 00002');
 await p.evaluate(()=>window.expired=true);
 await p.click('#share-form button');
 await p.getByText(/Could not verify active membership/).waitFor();
 assert(!draft);
 await p.evaluate(()=>window.expired=false);
 p.once('dialog',d=>d.dismiss());
 await p.click('#share-form button');assert(!draft);
 p.once('dialog',d=>d.accept());
 await Promise.all([p.waitForRequest('https://wa.me/**'),p.click('#share-form button')]);
 assert.equal(draft.pathname,'/919635614109');
 const details=draft.searchParams.get('text');
 assert(details.includes('test@example.invalid')&&details.includes('+919000000002')&&details.includes('Class · 10'));
 draft=null;
 console.log('PASS paid sharing, expiry, cancellation and intercepted student message');
 await p.goto('http://localhost:8765/account.html?test=application#teacher');
 await checkSupport(p,'#application-support','my teacher application');
 await p.fill('#expertise','Mathematics, English');await p.fill('#boards','CBSE');
 await p.click('#teacher-next');assert.equal(await p.evaluate(()=>window.form),undefined);
 assert.equal(await p.isVisible('#contact-step'),false);
 await p.check('input[value="10"][name="grades"]');
 await p.click('#teacher-next');
 await p.fill('#calling','9000000001');await p.check('#same-phone');
 await p.click('#teacher-next');assert.equal(await p.isVisible('#cv-step'),false);
 await p.check('input[value="Laptop"]');
 await p.click('#teacher-back');assert.equal(await p.inputValue('#expertise'),'Mathematics, English');
 await p.click('#teacher-next');await p.click('#teacher-next');
 assert.equal(await p.isVisible('#cv-step'),true);
 await p.check('#teacher-ready');
 await p.click('#teacher-next');assert.equal(await p.evaluate(()=>window.form),undefined);
 await p.setInputFiles('#teacher-cv',{name:'cv.pdf',mimeType:'application/pdf',buffer:Buffer.from('fake')});
 await p.click('#teacher-next');await p.getByText('Attach a PDF CV up to 2 MB.').waitFor();
 assert.equal(await p.evaluate(()=>window.form),undefined);
 await p.setInputFiles('#teacher-cv',{name:'cv.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4 test %%EOF')});
 await p.click('#teacher-next');await p.locator('#refresh-teacher').waitFor();
 assert.equal(await p.evaluate(()=>window.form.p_expertise),'Mathematics, English');
 assert.equal(await p.evaluate(()=>window.form.p_whatsapp),'919000000001');
 assert.equal(await p.getAttribute('#upi-link','href'),null);
 await p.evaluate(()=>window.reviewed=true);await p.click('#refresh-teacher');
 await p.locator('#upi-qr').waitFor();
 const teacherUri=new URL(await p.getAttribute('#upi-link','href'));
 assert.equal(teacherUri.searchParams.get('am'),'999.00');
 assert.equal(teacherUri.searchParams.get('tn'),'CompChemie Teacher annual');
 await p.click('#edit-teacher');assert.equal(await p.getAttribute('#upi-link','href'),null);
 console.log('PASS teacher application, equipment, phone copy, review and payment');
 await p.goto('http://localhost:8765/account.html?return=admin');
 await p.getByText(/Administrator access required/).waitFor();
 assert.equal(await p.isVisible('#profile'),false);
 assert.equal(await p.getAttribute('#account-back','href'),'./account.html');
 await p.evaluate(()=>{window.studioRole='admin';window.eventFn('SIGNED_IN',{user:{id:'test'}})});
 await p.waitForURL('**/membership-admin.html');
 console.log('PASS Admin Studio return checks server role and uses a fixed destination');
 await p.locator('#next-events .event').waitFor();
 assert.equal(await p.innerText('#income'),'₹999');
 assert.equal(await p.evaluate(()=>window.lastReport.p_receipts),false);
 assert.equal(await p.evaluate(()=>window.lastFilter.p_people),false);
 assert.equal(await p.innerText('#students-total'),'23');
 assert.equal(await p.innerText('#review-total'),'2');
 for(const width of [320,390,768,1280]){
  await p.setViewportSize({width,height:844});
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'dashboard width '+width);
  if(width===390||width===1280)await p.screenshot({path:'qa-output/admin-studio-'+width+'.png',fullPage:true});
 }
 await p.setViewportSize({width:360,height:780});
 await p.click('nav a[href="#payments"]');
 await p.locator('#receipts article').waitFor();
 assert.equal(await p.evaluate(()=>window.lastReport.p_receipts),true);
 assert.match(await p.innerText('#receipts'),/example@example.invalid/);
 await p.click('nav a[href="#more"]');await p.click('[data-view=more] a[href="#analytics"]');
 await p.locator('#trend meter').waitFor();assert.match(await p.innerText('#trend'),/₹999/);
 await p.locator('#by-teacher article').waitFor();
 assert.match(await p.innerText('#by-teacher'),/t@example.invalid/);
 await p.click('nav a[href="#calendar"]');await p.locator('#dates button[aria-current]').waitFor();
 const month=await p.innerText('#month');
 await p.click('#later');assert.notEqual(await p.innerText('#month'),month);
 await p.click('#today-button');assert.equal(await p.innerText('#month'),month);
 await p.click('#lessons summary');
 await p.selectOption('#lesson-grade','10');
 await p.selectOption('#lesson-teacher','t');await p.selectOption('#lesson-student','s');
 assert.deepEqual(await p.locator('#lesson-subject-options option').allTextContents(),['Mathematics','English']);
 await p.fill('#lesson-subject','English');await p.fill('#lesson-topic','Poetry');
 await p.selectOption('#lesson-teacher','b');
 assert.equal(await p.inputValue('#lesson-subject'),'Bengali');
 assert.equal(await p.inputValue('#lesson-topic'),'');
 await p.selectOption('#lesson-teacher','t');
 assert.equal(await p.inputValue('#lesson-subject'),'');
 await p.fill('#lesson-time','2030-02-01T17:30');
 await p.fill('#lesson-subject','Mathematics');await p.fill('#lesson-topic','x'.repeat(90));
 await p.click('#book');
 assert.match(await p.innerText('#booking-status'),/100 characters/);
 assert.equal(await p.evaluate(()=>window.booking?.p_topic),undefined);
 await p.fill('#lesson-topic','Quadratic equations');
 let prompt;
 p.once('dialog',d=>{prompt=d.message();return d.accept()});await p.click('#book');
 await p.getByText(/Session assigned/).waitFor();
 assert.match(prompt,/Mathematics · Quadratic equations/);
 assert.deepEqual(await p.evaluate(()=>[window.booking.p_teacher,window.booking.p_student,window.booking.p_topic]),['t','s','Mathematics · Quadratic equations']);
 assert.equal(await p.inputValue('#lesson-subject'),'');
 assert.match(await p.innerText('#lesson-list'),/Atoms/);
 console.log('PASS multi-subject registration, assignment, length limit, teacher change and legacy lesson');
 assert.equal(await p.evaluate(()=>window.booking.p_starts),'2030-02-01T12:00:00.000Z');
 p.once('dialog',d=>d.accept());await p.click('#lesson-list button');
 await p.getByText('Session cancelled.').waitFor();
 assert.equal(await p.evaluate(()=>window.cancelled),'slot');
 console.log('PASS private student schedule, IST booking and cancellation');
 await p.click('nav a[href="#more"]');await p.click('[data-view=more] a[href="#records"]');await p.selectOption('#record-list select','completed');
 p.once('dialog',d=>d.accept());await p.click('#record-list button');
 await p.getByText('Attendance saved.').waitFor();
 assert.match(await p.innerText('#record-list'),/Clear examples/);
 await p.selectOption('#record-filter','absent');assert.equal(await p.locator('#record-list article').count(),0);
 await p.selectOption('#record-filter','rated');assert.match(await p.innerText('#record-counts'),/5.0.5/);
 console.log('PASS mobile attendance, completion, feedback and filtering');
 await p.click('nav a[href="#more"]');await p.click('[data-view=more] a[href="#notice-admin"]');
 await p.selectOption('#audience','10');await p.fill('#notice-title','Exam notice');await p.fill('#notice-body','Study today');
 await p.fill('#notice-expiry','2030-02-01T17:30');
 p.once('dialog',d=>d.accept());await p.click('#publish-notice');
 await p.locator('#published button').waitFor();
 assert.equal(await p.evaluate(()=>window.post.p_expiry),'2030-02-01T12:00:00.000Z');
 assert.match(await p.innerText('#published'),/Class 10/);
 p.once('dialog',d=>d.accept());await p.click('#published button');
 await p.getByText(/Notice withdrawn.*0 published/).waitFor();
 console.log('PASS mobile notice board, class audience, IST expiry and withdrawal');
 await p.click('nav a[href="#more"]');await p.click('[data-view=more] a[href="#admissions"]');
 await p.locator('#admission-grid article').first().waitFor();
 assert.equal(await p.locator('#admission-grid article').count(),10);
 await p.getByText('waiting@example.invalid',{exact:true}).waitFor();
 await p.setViewportSize({width:320,height:844});
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'admissions overflow');
 await p.selectOption('#admission-subject','Mathematics');
 assert.equal(await p.locator('#admission-verified').count(),0);
 await p.selectOption('#admission-subject','*');
 assert.equal(await p.inputValue('#admission-limit'),'30');
 assert.equal(await p.inputValue('#admission-mode'),'open');
 await p.selectOption('#admission-subject','Mathematics');
 await p.fill('#admission-limit','31');await p.click('#admission-save');
 assert(!await p.evaluate(()=>window.qaSettings));
 assert(await p.locator('#admission-limit').evaluate(el=>el.validity.rangeOverflow));
 await p.fill('#admission-limit','30');await p.click('#admission-save');
 await p.getByText(/Settings saved/).waitFor();
 assert.equal(await p.evaluate(()=>window.qaSettings.p_changes[0].capacity),30);
 assert(!await p.evaluate(()=>'verified' in window.qaSettings.p_changes[0]));
 await p.setViewportSize({width:390,height:844});
 assert(await p.locator('#admission-mode').evaluate(el=>el.clientWidth>=190),'mobile settings need room for the selected option');
 await p.evaluate(()=>window.scrollTo(0,0));await p.screenshot({path:'qa-output/admissions.png',fullPage:true});
 console.log('PASS automatic admissions, 30-seat maximum and administrator waiting list');
 await p.click('nav a[href="#members"]');
 await p.click('[data-view=members] a[href="#managed"]');
 await p.setViewportSize({width:320,height:820});
 await p.click('#add-student');
 await p.fill('#managed-name','Test <b>student</b>');
 await p.selectOption('#managed-school','wb');
 await p.selectOption('#managed-grade','6');await p.click('#managed-save');
 assert.match(await p.innerText('#managed-error'),/class and subject/);
 await p.check('#managed-all');
 await p.click('#managed-save');
 await p.locator('#managed-list article').waitFor();
 assert.equal(await p.locator('#managed-list b').count(),0);
 assert.equal(await p.evaluate(()=>window.qaManagedArgs.p_subjects.length),10);
 assert.deepEqual(await p.evaluate(()=>window.qaManagedArgs.p_grades),[6]);
 await p.click('#add-teacher');await p.fill('#managed-name','Test teacher');
 await p.check('#managed-boards input[value="wb"]');
 await p.check('#managed-grades input[value="6"]');await p.check('#managed-grades input[value="7"]');
 await p.check('#managed-subjects input[value="Mathematics"]');
 assert.ok(await p.locator('#managed-dialog').evaluate(x=>x.scrollWidth<=x.clientWidth+1),'small roster form overflow');
 await p.click('#managed-save');
 await p.getByText('Test teacher',{exact:true}).waitFor();
 assert.match(await p.innerText('#managed-status'),/1 teacher · 1 student$/);
 assert.deepEqual(await p.evaluate(()=>window.qaManagedArgs.p_grades),[6,7]);
 assert.equal(await p.evaluate(()=>window.qaManagedArgs.p_kind),'teacher');
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'roster overflow');
 await p.setViewportSize({width:390,height:844});
 await p.evaluate(()=>window.scrollTo(0,0));await p.screenshot({path:'qa-output/managed-roster.png'});
 const managedTeacher=p.locator('#managed-list article').filter({hasText:'Test teacher'});
 await managedTeacher.getByText('Edit',{exact:true}).click();
 await p.fill('#managed-name','Test teacher A');await p.click('#managed-save');
 await p.getByText('Test teacher A',{exact:true}).waitFor();
 p.once('dialog',d=>d.accept());await managedTeacher.getByText('Archive',{exact:true}).click();
 await p.getByText('Test teacher A',{exact:true}).waitFor({state:'hidden'});
 await p.selectOption('#managed-state','archived');
 p.once('dialog',d=>d.accept());await managedTeacher.getByText('Restore',{exact:true}).click();
 await p.getByText('Test teacher A',{exact:true}).waitFor({state:'hidden'});
 await p.click('nav a[href="#members"]');
 assert.equal(await p.innerText('#managed-list'),'');
 console.log('PASS admin-only roster, 320px form, free student and teacher entry, edit, archive, restore and cleanup');
 await p.fill('#search','missing');await p.click('#filters button:first-of-type');
 await p.getByText(/No matching accounts/).waitFor();
 await p.fill('#search','example');await p.selectOption('#kind','student');
 await p.click('#rows summary');
 assert.equal(await p.evaluate(()=>window.lastFilter.p_role),'student');
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await p.selectOption('#rows [aria-label="Paid board"]','cb');
 await p.selectOption('#rows [aria-label="Paid class"]','10');
 const all=p.getByRole('button',{name:'All 10 subjects · ₹999 for one month'});
 assert.equal(await all.isEnabled(),true);
 await p.selectOption('#rows [aria-label="Paid weekly subject"]','Mathematics');
 assert.equal(await all.isEnabled(),false);
 assert.equal(await p.getByRole('button',{name:'One subject · ₹999 for one year'}).count(),0);
 await p.getByRole('button',{name:'One subject · ₹299 for one month'}).click();
 await p.locator('#confirm-info').waitFor();
 assert.match(await p.innerText('#confirm-info'),/₹299 for ONE MONTH for Mathematics/);
 await p.click('#dismiss');
 await p.selectOption('#rows [aria-label="Paid weekly subject"]','');
 await p.evaluate(()=>window.qaClosed=true);await all.click();
 await p.getByText(/Full · Check Admissions/).waitFor();
 assert(!await p.isVisible('#verify'));
 await p.evaluate(()=>window.qaClosed=false);
 await all.click();await p.locator('#confirm-info').waitFor();
 assert.match(await p.innerText('#confirm-info'),/ALL 10 subjects/);
 await p.fill('#reference','DUPLICATE');await p.click('#confirm-pay');
 await p.getByText(/Already recorded/).waitFor();
 assert.equal(await p.evaluate(()=>window.verified),undefined);
 await p.fill('#reference','TEST123456');await p.click('#confirm-pay');
 await p.waitForFunction(()=>window.verified);
 await p.getByText('Payment recorded and membership updated.').waitFor();
 assert.deepEqual(await p.evaluate(()=>window.verified),{p_board:'cb',p_user:'test',p_track:'10',p_plan:'all',p_subject:null,p_expected_expiry:null,p_reference:'TEST123456'});
 await p.locator('#rows summary').filter({hasText:'JEE'}).click();
 await p.getByRole('button',{name:/Verify ₹1,499/}).click();await p.fill('#reference','EXAM12345');await p.click('#confirm-pay');
 await p.waitForFunction(()=>window.examConfirmed);
 assert.deepEqual(await p.evaluate(()=>window.examConfirmed),{p_user:'test',p_grade:'12',p_group:'jee',p_expected:'v3',p_reference:'EXAM12345'});
 await p.getByText('Payment recorded and membership updated.').waitFor();
 await p.click('nav a[href="#calendar"]');await p.click('#invites summary');
 const ops=p.locator('#admin-ops');
 await ops.locator('summary').filter({hasText:'Teacher availability'}).click();
 await ops.locator('.ops-busy').waitFor();
 assert.equal(await ops.locator('.ops-busy').isDisabled(),true);
 p.once('dialog',d=>d.accept());await ops.locator('.ops-free').first().click();
 await ops.locator('.ops-blocked').waitFor();
 await ops.locator('summary').filter({hasText:'Student attendance'}).click();
 await ops.locator('.ops-session').click();
 await ops.locator('.ops-entry').waitFor();
 assert.equal(await ops.locator('.ops-entry b').count(),0);
 assert.equal(await ops.getByRole('button',{name:'Absent'}).isDisabled(),true);
 p.once('dialog',d=>d.accept());await ops.getByRole('button',{name:'Present'}).click();
 await ops.getByText('Present · Saved').waitFor();
 assert.deepEqual(await p.evaluate(()=>window.marked),{p_slot:'slot',p_person:'student',p_revision:'v1',p_verdict:'present'});
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 console.log('PASS mobile availability, check-in, in-app alerts, receipts and staff confirmation');
 await p.fill('#batch-date','2030-02-01');
 const pick=async (subject,n=0)=>p.locator('#slot-grid label').filter({hasText:subject}).nth(n).locator('span').click();
 for(const grade of ['6','7','8','9','11','12','10']){
  await p.selectOption('#grade',grade);
  await p.locator('#slot-grid label').first().waitFor();
  assert.equal(await p.locator('#slot-grid input:enabled').count(),20);
  assert.equal(await p.inputValue('#meet'),'');
  assert(await p.isDisabled('#save-weekly'));
  await pick('Computer',1);
  assert.match(await p.innerText('#batch-preview'),new RegExp('Class '+grade+' .*Computer.*Friday.*7–8 PM IST'));
  await p.fill('#meet','https://meet.google.com/xyz-aaaa-aaa');
 }
 assert.deepEqual(await p.locator('#slot-grid input').evaluateAll(all=>all.map(r=>r.value)),
  ['Mathematics','Biology','English','History','Physics','Geography','Bengali','Computer','Chemistry','Mathematics','Hindi','English','Biology','Physics','History','Bengali','Geography','Chemistry','Computer','Hindi']);
 assert.equal(await p.locator('#slot-grid input[value="Computer"]').last().getAttribute('data-starts'),'2030-02-01T13:30:00.000Z');
 await pick('Mathematics');
 await p.selectOption('#batch-teacher','teacher10');
 assert.equal(await p.inputValue('#meet'),'');
 assert.match(await p.innerText('#batch-preview'),/Class 10 .*Mathematics.*Monday.*5–6 PM IST/);
 await p.setViewportSize({width:320,height:844});
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'admin batch overflow');
 assert(await p.locator('#slot-grid input:checked+span').evaluate(label=>
  getComputedStyle(label.querySelector('small')).color===getComputedStyle(label).color &&
  getComputedStyle(label).color==='rgb(255, 255, 255)'),'selected subject and time both use white text');
 await p.locator('#batch-slots').screenshot({path:'qa-output/grade-batches.png'});
 await p.setViewportSize({width:390,height:844});
 await p.fill('#meet','https://meet.google.com.evil.invalid/abc-defg-hij');await p.click('#meeting button');assert.equal(await p.locator('#recipients button').count(),0);
 await p.fill('#meet','https://meet.google.com/abc-defg-hij');p.once('dialog',d=>d.accept());await p.click('#meeting button');
 await p.locator('#weekly-list button').first().waitFor();
 assert.equal(await p.evaluate(()=>window.qaWeeklyBooking.p_class),'10');
 assert.equal(await p.evaluate(()=>window.qaWeeklyBooking.p_teacher),'teacher10');
 assert.equal(await p.evaluate(()=>window.qaStaffRows.p_board),'wb');
 assert.equal(await p.evaluate(()=>window.qaStaffRows.p_monday),'2030-01-28');
 assert.equal(await p.evaluate(()=>window.qaStaffRows.p_rows[0].starts),'2030-01-28T11:30:00.000Z');
 assert.deepEqual(await p.locator('#slot-grid input[value="Mathematics"]').evaluateAll(inputs=>inputs.map(x=>x.disabled)),[true,false]);
 await pick('Mathematics',1);
 assert.match(await p.innerText('#batch-preview'),/Wednesday.*6–7 PM IST/);
 await p.selectOption('#batch-teacher','teacher10');
 await p.selectOption('#grade','6');
 await p.getByText('No upcoming weekly classes.').waitFor();
 assert.equal(await p.locator('#slot-grid input[value="Mathematics"]:enabled').count(),2);
 await p.selectOption('#grade','10');
 await p.click('#weekly-list button:first-of-type');
 console.log('PASS seven separate grade batches, twenty one-hour IST slots, grade filter and link reset');
 assert.equal(await p.evaluate(()=>window.recipientSlot),'weekly-id');
 assert.equal(await p.evaluate(()=>window.qaWeeklyBooking.p_subject),'Mathematics');
 await p.evaluate(()=>window.optout=true);await p.click('#recipients button');assert(!draft);assert.equal(await p.locator('#recipients button').count(),0);
 await p.evaluate(()=>window.optout=false);await p.click('#weekly-list button:first-of-type');await p.click('#recipients button');await p.waitForTimeout(250);assert.equal(draft.pathname,'/919000000001');assert.match(draft.searchParams.get('text'),/Class 10.*Weekly Mathematics class/);
 await p.click('nav a[href="#more"]');await p.click('[data-view=more] a[href="#batches"]');
 for(const id of ['plan-board','batch-board','managed-school','managed-filter-board']){
  const options=await p.locator('#'+id+' option').evaluateAll(opts=>opts.map(x=>x.value).filter(Boolean));
  assert.deepEqual(options,['wb','cb','ic','neet','jee']);
 }
 await p.selectOption('#plan-board','neet');
 await p.waitForFunction(()=>document.querySelectorAll('#plan-list article').length===30);
 await p.selectOption('#plan-class','11');
 assert.equal(await p.locator('#plan-list article').count(),15);
 assert.equal(await p.locator('#plan-list article').filter({hasText:'Biology'}).count(),5);
 await p.selectOption('#plan-board','jee');
 await p.locator('#plan-list article').filter({hasText:'Mathematics'}).first().waitFor();
 assert.equal(await p.locator('#plan-list article').filter({hasText:'Mathematics'}).count(),5);
 await p.selectOption('#plan-class','');
 console.log('PASS NEET and JEE teacher planner, 15 slots per grade and 5 daily subject repeats');
 await p.selectOption('#plan-board','cb');
 await p.locator('#plan-list article').first().getByText(/CBSE/).first().waitFor();
 await p.selectOption('#plan-board','wb');
 await p.fill('#plan-week','2030-02-01');
 await p.waitForFunction(()=>document.querySelector('#plan-week').value==='2030-01-28'&&document.querySelectorAll('#plan-list .vacant').length===140);
 await p.setViewportSize({width:320,height:844});
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'planner overflow');
 await p.selectOption('#plan-class','6');
 assert.equal(await p.locator('#plan-list article').count(),20);
 await p.getByText('Managed students (1)',{exact:true}).click();
 await p.locator('#plan-dialog li').waitFor();assert.match(await p.innerText('#plan-dialog'),/Test <b>student/);
 await p.getByRole('button',{name:'Close',exact:true}).click();
 await p.locator('#plan-list button').filter({hasText:'Assign teacher'}).first().click();
 await p.selectOption('#plan-dialog select','teacher6');
 await p.fill('#plan-dialog input[type=url]','https://meet.google.com.evil.invalid/abc-defg-hij');
 await p.getByText('Save draft',{exact:true}).click();
 assert.match(await p.innerText('#plan-dialog'),/valid Google Meet/);
 await p.getByRole('button',{name:'Close',exact:true}).click();
 await p.selectOption('#plan-class','');
 await p.click('#plan-fill');
 assert.equal(await p.locator('#plan-list .draft').count(),140);
 await p.setViewportSize({width:390,height:844});
 await p.evaluate(()=>window.scrollTo(0,0));await p.screenshot({path:'qa-output/batch-planner.png'});
 assert.equal(await p.getByRole('button',{name:'Refresh',exact:true}).count(),1);
 p.once('dialog',d=>d.dismiss());await p.click('#refresh');
 assert.equal(await p.locator('#plan-list .draft').count(),140);
 await p.click('#plan-review');
 assert.equal(await p.locator('#plan-dialog li').count(),140);
 assert(!await p.evaluate(()=>window.qaBatchPublished));
 await p.getByText('Publish 140 classes',{exact:true}).click();
 await p.waitForFunction(()=>document.querySelector('#plan-summary').textContent.includes('100% staffed'));
 assert.equal(await p.evaluate(()=>window.qaStaffRows.p_rows.length),140);
 assert.equal(await p.evaluate(()=>new Set(window.qaStaffRows.p_rows.map(x=>x.grade+' '+x.starts)).size),140);
 assert.equal(await p.locator('#plan-readiness .ops-ready').count(),70);
 assert.equal(await p.locator('#plan-list .vacant').count(),0);
 console.log('PASS mobile batch planner, draft validation, 140-slot preview and publish');
 await p.evaluate(()=>window.eventFn('SIGNED_OUT',null));
 assert.equal(await p.locator('#studio').isVisible(),false);
 for(const id of ['rows','receipts','agenda','recipients','weekly-list','plan-list','plan-roll','plan-dialog','managed-list','managed-status','admission-grid','admission-queue','next-events','record-list','by-teacher','verified-note'])
  assert.equal(await p.textContent('#'+id),'');
 await p.evaluate(()=>{window.denied=true;window.eventFn('SIGNED_IN',{user:{id:'other'}})});
 await p.getByText('Administrator access required.').waitFor();
 assert.equal(await p.locator('#studio').isVisible(),false);
 console.log('PASS admin dashboard, payment history, filters, duplicate handling and sign-out');
 console.log('PASS weekly opt-in, removal, URL validation, withdrawal and intercepted WhatsApp draft');
 }finally{await b.close()}
}
weekly().catch(e=>{console.error(e);process.exitCode=1});
