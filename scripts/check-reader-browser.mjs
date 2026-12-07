import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";

const url = "http://127.0.0.1:17777/cesky-reading-uiux/index.html";
const chromePath = process.env.CHROME_BIN || "/usr/bin/google-chrome";
const proc = spawn(process.execPath, ["server.ts"], {
  env: { ...process.env, PORT: "17777", NODE_ENV: "production" },
  stdio: ["ignore", "pipe", "pipe"],
});
const serverLines = [];
proc.stdout.on("data", (s) => serverLines.push(String(s).slice(0, 500)));
proc.stderr.on("data", (s) => serverLines.push(String(s).slice(0, 500)));

async function waitForServer() {
  for (let n = 0; n < 80; n += 1) {
    if (proc.exitCode !== null) throw new Error("Server exited: " + serverLines.join("\n"));
    try {
      const r = await fetch("http://127.0.0.1:17777/api/health");
      if (r.ok) return;
    } catch (_err) { /* Not ready yet. */ }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("Local Render-like server did not start");
}

// Authenticated reader UI tests use a test-only session response. No production auth changes.
async function mockSession(page) {
  await page.route("**/api/private-lessons/auth/status", route => route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({ok:true})}));
  // This suite has no private course pack; do not invent actual learning records.
  await page.route("**/api/private-lessons/pack",route=>route.fulfill({status:503,contentType:"application/json",body:JSON.stringify({error:"CI_NO_PRIVATE_PACK"})}));
}
async function assertHomeLanding(page) {
  await page.locator(".forest-home-body").waitFor({state:"visible",timeout:10000});
  assert.equal(await page.locator('[data-tab="home"][aria-current="page"]').count(),1,"Home tab not active");
  assert.equal(await page.locator(".nav-grid [data-tab]").count(),6,"Expected six navigation tabs");
  assert.equal(await page.locator(".chapter-slide").count(),0,"Legacy stage UI unexpectedly visible");
  assert.equal(await page.locator("#ahoj-auth-gate").count(),0,"Mock authenticated gate did not close");
  const glass=await page.evaluate(()=>{
    const alpha=selector=>{
      const color=getComputedStyle(document.querySelector(selector)).backgroundColor;
      const match=color.match(/^rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)$/);
      return match?Number(match[1]):1;
    };
    return {level:alpha("#forestLevel"),practice:alpha("#forestListen"),nav:alpha(".bottom-nav"),cta:getComputedStyle(document.querySelector("#sageContinue")).backgroundColor};
  });
  for(const key of ["level","practice","nav"])assert.ok(glass[key]>0&&glass[key]<=.32,"Expected transparent "+key+": "+JSON.stringify(glass));
  assert.equal(glass.cta,"rgba(242, 184, 75, 0.88)","Yellow home action must stay unchanged");
  const release=await page.evaluate(async()=>{
    const mod=await import('./course-dashboard.mjs?v=forest12');
    const remote=await (await fetch('/api/app-version',{cache:'no-store'})).json();
    const eligible={loaded:mod.APP_VERSION,remote:'forest1099999',home:true,visible:true,busy:false,attempted:false,progress:'saved'};
    return {loaded:mod.APP_VERSION,remote:remote.version,allowed:mod.canAutoUpdate(eligible),blockedLesson:!mod.canAutoUpdate({...eligible,home:false}),blockedAttempt:!mod.canAutoUpdate({...eligible,attempted:true}),blockedStorage:!mod.canAutoUpdate({...eligible,progress:'local-error'})};
  });
  assert.equal(release.loaded,release.remote,"Client version and server must match");
  assert.ok(release.allowed&&release.blockedLesson&&release.blockedAttempt&&release.blockedStorage,"Safe update policy failed");
}

let browser;
try {
  await waitForServer();
  browser = await chromium.launch({
    executablePath: chromePath, headless: true,
    args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"],
  });
  await mkdir("test-artifacts", { recursive: true });

  // Verify unauthenticated gate independently, before using any test-only session.
  {
    const locked=await browser.newPage({viewport:{width:390,height:844}});
    await locked.route("**/api/private-lessons/auth/status",route=>route.fulfill({status:401,body:"{}"}));
    await locked.route("**/api/private-lessons/auth/config",route=>route.fulfill({status:404,body:"{}"}));
    await locked.goto(url,{waitUntil:"domcontentloaded"});
    await locked.locator("#ahoj-auth-gate").waitFor({state:"visible"});
    await locked.locator("#ahoj-auth-gate button").waitFor({state:"visible"});
    assert.equal(await locked.locator(".app-shell").isVisible(),false,"Unauthenticated app must remain hidden");
    await locked.close();
  }
  // Installed PWA navigation: Workbox must serve the actual Czech reader HTML,
  // not rewrite /cesky-reading-uiux/index.html to the React app shell.
  {
    const pwa = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    pwa.on("pageerror", (error) => errors.push(error.message));
    await mockSession(pwa);
    await pwa.goto("http://127.0.0.1:17777/", { waitUntil: "domcontentloaded" });
    await pwa.waitForURL("**/cesky-reading-uiux/index.html?tab=stages", { timeout: 10000 });
    assert.equal(await pwa.locator(".premium-home").count(), 0, "Old green React home is still visible");
    await assertHomeLanding(pwa);
    const images=await pwa.evaluate(async()=>{
      const names=["forest-home.webp","autumn-railway.webp","cliff-castle.webp","lesson-autumn-portrait.webp"];
      return Promise.all(names.map(async name=>{const im=new Image();im.src="./"+name+"?v=forest6";await im.decode();return [im.naturalWidth,im.naturalHeight];}));
    });
    assert.deepEqual(images,[[1440,3120],[1440,3120],[1440,3120],[1008,2184]],"Background assets must decode at target dimensions");
    await pwa.evaluate(()=>window.AhojDashboard.open());
    await pwa.getByRole('button',{name:'Шинэчлэлт шалгах',exact:true}).waitFor();
    await pwa.getByRole('button',{name:'Шинэ хувилбар ачаалах',exact:true}).waitFor();
    await pwa.getByRole('button',{name:'Хаах',exact:true}).click();
    // Old installed icons may keep ?tab=read; authenticated landing remains Home.
    await pwa.goto("http://127.0.0.1:17777/cesky-reading-uiux/index.html?tab=read", { waitUntil: "domcontentloaded" });
    await assertHomeLanding(pwa);
    assert.equal(new URL(pwa.url()).searchParams.get("tab"), "stages",
      "Legacy old PWA URL was not normalized");
    await pwa.locator('[data-tab="read"]').click();
    assert.ok(await pwa.locator(".book-card").count() > 0, "New reading library is missing");
    await pwa.locator(".book-card").first().click();
    await pwa.locator("#detailContinueBtn").click();
    await pwa.locator("#readerShell.aho-reader-shell").waitFor();
    assert.ok(await pwa.locator("#ar-player").isVisible(), "Installed PWA did not reach modern reader");
    await pwa.screenshot({ path: "test-artifacts/pwa-reader-from-home.png" });
    assert.deepEqual(errors, [], "Installed PWA JavaScript errors: " + errors.join("; "));
    await pwa.close();
    console.log("PASS root → authenticated Home → Read tab → chapter player; no legacy React");
  }

  for (const size of [
    { width: 320, height: 568 },
    { width: 390, height: 844 },
    { width: 430, height: 932 },
  ]) {
    const page = await browser.newPage({ viewport: size, deviceScaleFactor: 1 });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await mockSession(page);
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await assertHomeLanding(page);
    await page.locator('[data-tab="read"]').click();
    await page.getByRole("heading", {name:"Уншлагын сан"}).waitFor();
    const style = await page.evaluate(async () => {
      const photo = new Image();
      photo.src = "./reading-astronomical-clock.webp?v=forest10";
      await photo.decode();
      const shell = document.querySelector(".app-shell");
      const card = document.querySelector(".book-card");
      return {
        dimensions: [photo.naturalWidth, photo.naturalHeight],
        background: getComputedStyle(shell).backgroundImage,
        panel: getComputedStyle(card).backgroundColor,
        opacity: getComputedStyle(card).opacity,
      };
    });
    assert.deepEqual(style.dimensions,[1200,800],"Clock asset must decode without enlargement");
    assert.match(style.background,/reading-astronomical-clock\.webp/);
    assert.equal(style.panel,"rgba(24, 58, 43, 0.2)");
    assert.equal(style.opacity,"1","Do not fade the entire panel or text");
    const assertReadLayout = async (selector) => {
      const dimensions = await page.locator(selector).evaluate(el => ({
        inner: el.clientWidth, scroll: el.scrollWidth, page: document.documentElement.scrollWidth,
      }));
      assert.ok(dimensions.scroll <= dimensions.inner + 1 && dimensions.page <= size.width + 1,
        "Reading screen overflows horizontally: " + JSON.stringify(dimensions));
    };
    await assertReadLayout("#readingScroll");
    const search = page.locator("#bookSearchInput");
    const bookButton = page.locator("[data-open-detail]").first();
    const bookTitle = await bookButton.innerText();
    const allBooks = await page.locator(".book-card").count();
    assert.ok(allBooks > 1);
    await search.fill("хэзээ ч олдохгүй 987");
    await page.getByText("Тохирох зохиол олдсонгүй").waitFor();
    await page.locator("#emptyResetBtn").click();
    assert.equal(await page.locator(".book-card").count(),allBooks);
    await search.fill(bookTitle);
    assert.equal(await page.locator(".book-card").count(),1);
    await page.locator("#clearSearchBtn").click();
    assert.equal(await search.inputValue(),"");
    const save = page.locator("[data-toggle-save]").first();
    await save.click();
    assert.equal(await save.getAttribute("aria-pressed"),"true");
    await page.locator("#openFilterBtn").click();
    const filter = page.getByRole("dialog",{name:"Шүүх"});
    await filter.waitFor();
    await filter.locator('[data-quick="saved"]').click();
    await page.keyboard.press("Escape");
    assert.equal(await page.locator(".book-card").count(),1,"Saved filter must show only bookmarked book");
    assert.equal(await page.locator("#openFilterBtn").getAttribute("aria-expanded"),"false");
    await page.locator("#openFilterBtn").click();
    await page.locator("#resetFiltersBtn").click();
    await page.locator("#closeFilterBtn").click();
    assert.equal(await page.locator(".book-card").count(),allBooks);
    if(size.width===390) {
      await page.locator("#toast").waitFor({state:"hidden"});
      await page.screenshot({path:"test-artifacts/reading-library-390.png"});
    }
    await bookButton.focus();
    await page.keyboard.press("Enter");
    await assertReadLayout("#detailScroll");
    if(size.width===390) await page.screenshot({path:"test-artifacts/reading-detail-390.png",animations:"disabled"});
    await page.locator("#openWritingBtn").click();
    await page.locator("#draftSummary").fill("Moje shrnutí.");
    await page.locator("#writingSaveBtn").click();
    await page.locator("#openWritingBtn").click();
    assert.equal(await page.locator("#draftSummary").inputValue(),"Moje shrnutí.");
    await page.locator("#writingCloseBtn").click();
    await page.locator("#detailContinueBtn").click();

    await page.locator("#readerShell.aho-reader-shell").waitFor();
    await page.locator("#readerShell").evaluate((el) => Promise.all(el.getAnimations().map((animation) => animation.finished.catch(() => {}))));
    assert.ok(await page.locator("#ar-text .ar-word").count() > 3, "Word-tap tokens missing");
    const textPanel = await page.locator("#ar-text").evaluate(el => ({
      background: getComputedStyle(el).backgroundColor,
      image: getComputedStyle(el.closest("#readerShell")).backgroundImage,
    }));
    assert.equal(textPanel.background,"rgba(24, 58, 43, 0.2)");
    assert.match(textPanel.image,/reading-astronomical-clock\.webp/);
    // At least two sentences in the first paragraph must occupy separate lines.
    const sentenceNodes = page.locator("#ar-text .ar-paragraph").first().locator(".ar-sentence");
    assert.ok(await sentenceNodes.count() >= 2, "Expected multi-sentence Czech paragraph for line-break QA");
    const firstSentence = await sentenceNodes.nth(0).boundingBox();
    const secondSentence = await sentenceNodes.nth(1).boundingBox();
    assert.ok(firstSentence && secondSentence &&
      secondSentence.y >= firstSentence.y + firstSentence.height + 8 &&
      Math.abs(secondSentence.x - firstSentence.x) <= 2,
      "Each Czech sentence must begin on a new line: " + JSON.stringify({ firstSentence, secondSentence }));
    assert.ok(await page.locator("#ar-player").isVisible(), "Player missing");
    assert.equal(await page.locator(".ar-sentence-audio").count(), 0,
      "Reference reader keeps speakers out of the Czech text");
    assert.equal(await page.locator(".ar-chapter-title").count(), 0,
      "Reader must not duplicate the chapter heading under its header");
    assert.equal(await page.locator("#ar-guided-toggle[role='switch']").count(), 1,
      "Czech guided reading microphone switch missing");
    assert.equal(await page.locator("#ar-word-help").count(), 1,
      "Stuck-word speaker helper missing");
    await page.locator("#ar-prak").click();
    const prakDialog=page.getByRole("dialog",{name:"Prak дуудлага туршилт"});
    await prakDialog.waitFor({state:"visible"});
    assert.ok((await prakDialog.innerText()).includes("баталгаажсан оноо биш"));
    await prakDialog.getByRole("button",{name:"Хаах",exact:true}).click();
    await prakDialog.waitFor({state:"detached"});
    assert.equal(await page.locator("#ar-seek").isDisabled(), true,
      "Untimed demo TTS must not fake native seek controls");
    assert.equal(await page.locator("#ar-back").isDisabled(), true,
      "5-second skip must be unavailable without native media");

    if (size.width === 320) await page.screenshot({ path: "test-artifacts/reader-small-before.png", fullPage: false });
    const player = await page.locator("#ar-player").boundingBox();
    const scrolling = await page.locator("#ar-scroll").boundingBox();
    assert.ok(player && scrolling && player.y >= 0 &&
      player.y + player.height <= size.height + 3 && scrolling.height > 95,
      "Reader/player do not fit viewport " + JSON.stringify({ size, player, scrolling }));

    if (size.height >= 800) {
      assert.ok(player.height <= 305,
        "Expanded reader must preserve text: player was " + player.height + "px at " + size.width + "x" + size.height);
      assert.ok(scrolling.height >= 360,
        "Reading text canvas too short: " + scrolling.height + "px");
    }
    assert.ok(await page.locator("#ar-header-font").count() === 0 || await page.locator("#ar-font-head").count() === 1,
      "Header font shortcut missing");
    const initiallyCollapsed = await page.locator("#ar-player").evaluate((el) => el.classList.contains("is-collapsed"));
    if (initiallyCollapsed) await page.locator("#ar-collapse").click();
    if (size.width === 390) await page.screenshot({ path: "test-artifacts/reader-expanded-390.png", fullPage: false });
    const textBefore = await page.locator("#ar-font-size").innerText();
    await page.locator("#ar-font").click();
    assert.notEqual(await page.locator("#ar-font-size").innerText(), textBefore,
      "Font size did not change");
    await page.locator("#ar-repeat").click();
    assert.equal(await page.locator("#ar-repeat").getAttribute("aria-pressed"), "true");
    await page.locator("#ar-speed").selectOption("1.25");
    assert.equal(await page.locator("#ar-speed").inputValue(), "1.25");
    assert.equal(await page.locator("#ar-mn").isVisible(), false, "Translation must start hidden");
    await page.locator("#ar-translation-toggle").click();
    assert.equal(await page.locator("#ar-mn").isVisible(), true);
    assert.equal(await page.locator("#ar-translation-toggle").getAttribute("aria-expanded"),"true");
    await page.locator("#ar-translation-toggle").click();
    assert.equal(await page.locator("#ar-mn").isVisible(), false);

    await page.locator("#ar-text [data-word]").first().click();
    await page.locator("#ar-quick-shade").waitFor();
    assert.equal(await page.locator(".ar-sheet-listen").count(), 1, "Sentence audio action missing from quick dictionary");
    await page.locator("#ar-quick-shade [data-close-sheet]").click();
    assert.equal(await page.locator("#ar-quick-shade").count(), 0);

    const beforeCollapse = await page.locator("#ar-player").evaluate((el) => el.classList.contains("is-collapsed"));
    await page.locator("#ar-collapse").click();
    const afterCollapse = await page.locator("#ar-player").evaluate((el) => el.classList.contains("is-collapsed"));
    assert.notEqual(afterCollapse, beforeCollapse, "Collapse control did not toggle");

    await page.locator("#ar-complete").click();
    assert.ok((await page.locator("#ar-complete").innerText()).includes("Дараагийн бүлэг"));
    await page.locator("#ar-complete").click();
    assert.ok((await page.locator(".ar-subtitle").innerText()).includes("Бүлэг 2"));
    if (size.width === 390) {
      await page.screenshot({ path: "test-artifacts/reader-390.png", fullPage: false });
    }
    await page.locator("#ar-close").click();
    assert.equal(await page.locator("#readerOverlay").isVisible(), false);
    await page.locator("#detailBackBtn").click();
    const resume = page.locator("#floatingPlayBtn");
    assert.match(await resume.innerText(),/Бүлэг 2 · 1\//);
    await resume.click();
    assert.match(await page.locator(".ar-subtitle").innerText(),/Бүлэг 2/);
    await page.locator("#ar-close").click();
    if (size.width===390) {
      await bookButton.click();
      assert.equal(await page.locator("[data-locked-quiz]").count(),1);
      await page.locator('[data-read-chapter="3"]').click();
      await page.locator("#ar-complete").click();
      await page.locator("#ar-close").click();
      assert.equal(await page.locator("[data-locked-quiz]").count(),1,"Finishing chapter 3 alone must not skip chapter 2");
      await page.locator('[data-read-chapter="2"]').click();
      await page.locator("#ar-complete").click();
      await page.locator("#ar-close").click();
      await page.locator("[data-open-quiz]").click();
      assert.equal(await page.locator(".quiz-opt-btn.is-correct").count(),0,"No answers before checking");
      assert.equal(await page.locator("#quizSubmitBtn").isDisabled(),true);
      for (let n=0; n<3; n+=1) await page.locator(`[data-q="${n}"][data-o="0"]`).click();
      await page.locator("#quizSubmitBtn").click();
      await page.locator(".quiz-result-banner").waitFor();
      assert.equal(await page.locator(".quiz-opt-btn.is-correct").count(),3);
      await page.locator("#quizDoneBtn").click();
      await page.locator("#detailBackBtn").click();
    }
    assert.equal(await page.locator("#readerOverlay").isVisible(), false);
    assert.equal(errors.length, 0, "JS errors: " + errors.join("\n"));

    console.log("PASS mobile reader:", size.width + "x" + size.height);
    await page.close();
  }

  // Native progress module: delay account resolution, preserve queued progress and refuse lost local writes.
  {
    const p=await browser.newPage({viewport:{width:390,height:844}});
    await mockSession(p);await p.goto(url,{waitUntil:'domcontentloaded'});await assertHomeLanding(p);
    const result=await p.evaluate(async()=>{
      const mod=await import('/cesky-reading-uiux/course-progress.mjs?v=forest17');
      const original=window.fetch,originalSet=Storage.prototype.setItem;
      let resolveAccount;const hold=new Promise(r=>resolveAccount=r);
      let writes=0;
      window.fetch=async(input,opts={})=>{
       if(String(input)!=='/api/private-lessons/progress')return original(input,opts);
       if(opts.method==='POST'){writes++;return new Response(JSON.stringify({error:'offline'}),{status:503});}
       await hold;return new Response(JSON.stringify({uid:'progress-regression',lessons:{}}),{status:200});
      };
      mod.clearProgressSession();localStorage.removeItem('ahoj-course-progress-v1:progress-regression');
      const event=[{id:'S1',status:'correct'}],init=mod.initProgress();
      const blocked=!mod.progressSessionReady()&&!mod.saveProgress('L1',event,9);
      resolveAccount();await init;
      const ready=mod.progressSessionReady(),saved=mod.saveProgress('L1',event,9);
      await mod.flushProgress();
      const durable=JSON.parse(localStorage.getItem('ahoj-course-progress-v1:progress-regression')).pending.L1.events.length===1;
      Storage.prototype.setItem=function(){throw Error('quota')};
      const rejected=mod.saveProgress('L1',[...event,{id:'S2',status:'correct'}],9)===false;
      const unchanged=mod.progressFor('L1').events.length===1;
      Storage.prototype.setItem=originalSet;window.fetch=original;mod.clearProgressSession();
      return {blocked,ready,saved,durable,rejected,unchanged,writes};
    });
    assert.ok(result.blocked&&result.ready&&result.saved&&result.durable&&result.rejected&&result.unchanged&&result.writes>0,JSON.stringify(result));
    await p.close();console.log('PASS progress account readiness and durable offline queue');
  }

  // Real dictionary tab, synthetic lesson data only, mobile overflow and expansion regression.
  for(const size of [{width:320,height:568},{width:390,height:844},{width:430,height:932}]){
    const p=await browser.newPage({viewport:size});const errors=[];p.on('pageerror',e=>errors.push(e.message));
    await mockSession(p);
    await p.unroute("**/api/private-lessons/pack");
    const words=[['alternativa','өөр хувилбар','Jiná alternativa.','Өөр хувилбар.'],['alternativa','сонголт','Máme alternativu.','Бид сонголттой.'],['Čau','сайн уу','Čau, Evo!','Сайн уу, Эва!'],['adresa','хаяг','Moje adresa.','Миний хаяг.']];
    const modules=Array.from({length:71},(_,i)=>({id:i===0?'A0-M01':'A0-Q'+i,level:'A0',title_cs:'QA',title_mn:'QA'}));
    const lessons=[];
    const letters='A Á M E L P I Í T O K S U Ú Ů B D N V J R C Č Z Š Ž Ř Ď Ť Ň É Ě H Y Ý Ch Ó F G Q W X'.split(' ');
    for(let j=0;j<6;j++){const id='A0-M01-L'+j,alphabet=letters.slice(j*7,j*7+7).map((letter,k)=>({id:id+'-A'+k,letter}));lessons.push({id,alphabet,exercises:alphabet.flatMap(a=>Array.from({length:6},(_,i)=>({id:a.id+'-S'+i,lesson_id:id})))})}
    for(let j=0;j<420;j++){const id='A0-Q'+(1+Math.floor(j/6))+'-L'+(j%6),core=['E06','E06','E06','E06','E10','E14','E15','E19','E23'];const exercises=core.map((exercise_id,i)=>({id:id+'-S'+i,lesson_id:id,step:i+1,exercise_id}));for(let i=1;i<4;i++)exercises[i].expected_cs='QA';exercises[8].subtasks=[1,2,3].map(i=>({expected_cs:'QA',prompt_mn:'QA',display_policy:'MN_ONLY_CS_ON_REQUEST'}));if(j<words.length){const [term_cs,term_mn,cs,mn]=words[j];Object.assign(exercises[1],{term_cs,term_mn,cs,mn})}lessons.push({id,exercises})}
    await p.route("**/api/private-lessons/pack",r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({schema:'AHOJ_PHASE4_COMPATIBLE_WITH_SOURCE_LOOKUP',modules,lessons,audio_queue:[]})}));
    await p.route("**/api/private-lessons/progress",r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({uid:'dict-test',lessons:{}})}));
    await p.goto(url,{waitUntil:'domcontentloaded'});await assertHomeLanding(p);await p.locator('[data-tab="dictionary"]').click();
    const entries=p.locator('.dict-entry');await entries.first().waitFor();assert.equal(await entries.count(),3);
    const alt=entries.filter({has:p.locator('strong',{hasText:'alternativa'})});assert.equal(await alt.count(),1);assert.equal(await alt.locator('.dict-detail').isVisible(),false);
    await alt.locator('.dict-toggle').click();assert.equal(await alt.locator('.dict-meaning').count(),2);assert.equal(await alt.locator('.dict-detail').isVisible(),true);
    const bounds=await p.locator('.dict-entry').evaluateAll(nodes=>nodes.map(n=>({top:n.getBoundingClientRect().top,bottom:n.getBoundingClientRect().bottom,width:n.clientWidth,scroll:n.scrollWidth})));
    for(let i=0;i<bounds.length;i++){assert.ok(bounds[i].scroll<=bounds[i].width+1);if(i)assert.ok(bounds[i].top>=bounds[i-1].bottom-1,'Dictionary entries overlap')}
    assert.ok(await alt.locator('.dict-detail').evaluate(n=>n.getBoundingClientRect().bottom<=n.closest('.dict-entry').getBoundingClientRect().bottom+1),'Translation clips outside entry');
    if(size.width===390)await p.screenshot({path:'test-artifacts/dictionary-expanded-390.png'});
    await alt.getByRole('button',{name:'Карт +',exact:true}).first().click();await alt.getByRole('button',{name:'Хадгаллаа',exact:true}).waitFor();
    const search=p.getByRole('searchbox',{name:'Толь хайх'});await search.fill('cau');assert.equal(await entries.count(),1);assert.equal(await entries.locator('strong').innerText(),'Čau');
    await search.fill('хаяг');assert.equal(await entries.count(),1);assert.equal(await entries.locator('strong').innerText(),'adresa');
    await search.fill('');await p.getByRole('button',{name:'Өгүүлбэр',exact:true}).click();assert.equal(await entries.count(),4);
    assert.deepEqual(errors,[]);await p.close();console.log('PASS actual dictionary tab '+size.width+'x'+size.height);
  }

  // Nine-step core runner: real DOM navigation with synthetic course content, not acoustic QA.
  for(const size of [{width:320,height:568},{width:390,height:844},{width:430,height:932}]){
    const p=await browser.newPage({viewport:size});const errors=[];p.on('pageerror',e=>errors.push(e.message));await mockSession(p);await p.goto(url,{waitUntil:'domcontentloaded'});await assertHomeLanding(p);
    await p.evaluate(async()=>{const id='A0-QA-NINE-L01',bs=(i,exercise_id,v={})=>({id:id+'-S'+i,lesson_id:id,step:i,exercise_id,prompt_mn:'QA дасгал',...v});
const sentences=[{cs:'Ahoj, Evo!',mn:'Сайн уу, Эва!',term_cs:'ahoj',term_mn:'сайн уу'},{cs:'Čau, Petře!',mn:'Сайн уу, Петр!',term_cs:'čau',term_mn:'мэнд'},{cs:'Tak nashle!',mn:'За баяртай!',term_cs:'nashle',term_mn:'баяртай'}],pairs=sentences.map(({cs,mn})=>({cs,mn}));
const steps=[bs(1,'E06',{cs:'Ahoj!',mn:'Сайн уу!',expected_cs:'Ahoj!'}),...sentences.map((v,i)=>bs(i+2,'E06',{...v,expected_cs:v.cs})),bs(5,'E10',{answer_mode:'match',left:pairs.map(v=>v.cs),right:pairs.map(v=>v.mn),answer:pairs}),bs(6,'E14',{answer_mode:'single_choice',masked_cs:'____, Evo!',mn:'Сайн уу, Эва!',options:['Čau','Ahoj','Tak'],answer:'Ahoj'}),bs(7,'E15',{answer_mode:'order',mn:'Сайн уу, Эва!',tokens:['Evo!','Ahoj,'],answer:['Ahoj,','Evo!']}),bs(8,'E19',{scenario_mn:'Найзтай мэндэл',question_cs:'Ahoj!',question_mn:'Сайн уу!',expected_cs:'Ahoj!',answer_cs:'Ahoj!',answer_mn:'Сайн уу!',audio_ids:['q']}),bs(9,'E23',{subtasks:sentences.map((v,i)=>({id:id+'-P'+i,prompt_mn:v.mn,expected_cs:v.cs,display_policy:'MN_ONLY_CS_ON_REQUEST'}))})];
const pack={schema:'AHOJ_PHASE4_COMPATIBLE_WITH_SOURCE_LOOKUP',audio_queue:[{id:'q',text_cs:'Ahoj!'}],lessons:[{id,objective_mn:'QA',exercises:steps}]};
      const {mountPrivateLesson}=await import('/cesky-reading-uiux/private-lesson-ui.mjs?v=forest13');mountPrivateLesson(document.body,{showLaunch:false}).open(pack,id);
    });
    const d=p.locator('dialog.ah-private.ah-nine[open]');await d.waitFor();
    for(let i=1;i<=9;i++){
      assert.equal(await d.locator('.nine-count').innerText(),i+'/9');assert.equal(await d.locator('.nine-progress').getAttribute('aria-valuenow'),String(i));assert.ok(await d.evaluate(n=>n.scrollWidth<=n.clientWidth+1),'Horizontal overflow');
      if(i===5)assert.equal(await d.locator('.grid button').count(),12);
      if(i===7){assert.equal(await d.locator('.nine-slot').count(),2);assert.equal(await d.locator('.round-audio').count(),0)}
      if(i===8){assert.equal(await d.locator('.nine-question-copy p').innerText(),'Ahoj!');assert.equal(await d.locator('.speech-target').isVisible(),false)}
      if(i===9){assert.equal(await d.locator('.nine-recall-progress span').count(),5);assert.equal(await d.locator('.speech-target').isVisible(),false);break}
      await d.getByRole('button',{name:'Алгасах',exact:true}).click();
    }
    await d.getByRole('button',{name:'Хичээлээс гарах',exact:true}).click();assert.deepEqual(errors,[]);await p.close();console.log('PASS nine-step runner '+size.width+'x'+size.height)
  }

  // Groq real session code with simulated microphone frames and API results.
  {
   const p=await browser.newPage({viewport:{width:390,height:844}});
   await mockSession(p);await p.addInitScript(()=>{
    window.confirm=()=>true;window.__referencePlays=[];window.__micStops=0;window.__micStarts=0;
    HTMLMediaElement.prototype.play=function(){window.__referencePlays.push(this);return Promise.resolve()};HTMLMediaElement.prototype.pause=function(){};
    Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>{window.__micStarts++;return {getTracks:()=>[{stop(){window.__micStops++}}]}}}});
    window.AudioContext=class{sampleRate=16000;destination={};audioWorklet={addModule:async()=>{}};resume(){return Promise.resolve()}close(){return Promise.resolve()}createMediaStreamSource(){return {connect(){},disconnect(){}}}createGain(){return {gain:{value:1},connect(){},disconnect(){}}}};
    window.AudioWorkletNode=class{port={};constructor(){window.__groqNode=this}connect(){}disconnect(){}};
    window.__groqSpeak=()=>{const node=window.__groqNode;for(let i=0;i<5;i++)node.port.onmessage({data:new Float32Array(1600).fill(.05)});for(let i=0;i<6;i++)node.port.onmessage({data:new Float32Array(1600)})};
   });
   await p.route("**/lesson-audio-store.mjs?v=3",r=>r.fulfill({contentType:'application/javascript',body:
    "const pack={entries:[]};export const cachedCourseAudio=()=>pack,loadCourseAudio=async()=>pack,ensureCourseAudio=async()=>pack,installCourseAudio=async()=>pack,courseReferenceIds=()=>[],courseAudioCoverage=()=>null,getCourseAudioStatus=()=>({phase:'ready'});export function watchCourseAudio(fn){fn({phase:'ready'});return ()=>{}}export function findCourseAudio(){const b=new ArrayBuffer(32044),v=new DataView(b);for(const [o,t] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']])for(let i=0;i<t.length;i++)v.setUint8(o+i,t.charCodeAt(i));v.setUint32(4,32036,true);v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,16000,true);v.setUint32(28,32000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);v.setUint32(40,32000,true);return {blob:new Blob([b],{type:'audio/wav'}),voice:'synthetic-test'}}"}));
   let calls=0,reply='ahoj',fail=false;
   await p.route("**/api/private-lessons/speech",r=>{calls++;const data=r.request().postDataBuffer();assert.equal(data.toString('ascii',0,4),'RIFF');assert.equal(data.readUInt32LE(24),16000);return r.fulfill({status:fail?503:200,contentType:'application/json',body:JSON.stringify(fail?{error:'STT_UNAVAILABLE'}:{text:reply})})});
   await p.goto(url,{waitUntil:'domcontentloaded'});await assertHomeLanding(p);
   await p.evaluate(async()=>{const id='A0-QA-NINE-L01',core=['E06','E06','E06','E06','E10','E14','E15','E19','E23'];
    const steps=core.map((exercise_id,i)=>({id:id+'-S'+(i+1),lesson_id:id,step:i+1,exercise_id,cs:'Ahoj, Evo!',mn:'Сайн уу',expected_cs:'Ahoj, Evo!'}));steps[8].subtasks=Array.from({length:3},()=>({expected_cs:'Ahoj, Evo!',prompt_mn:'Сайн уу',display_policy:'MN_ONLY_CS_ON_REQUEST'}));
    const pack={schema:'AHOJ_PHASE4_COMPATIBLE_WITH_SOURCE_LOOKUP',audio_queue:[],lessons:[{id,objective_mn:'QA',exercises:steps}]};
    const {mountPrivateLesson}=await import('/cesky-reading-uiux/private-lesson-ui.mjs?v=groq1');mountPrivateLesson(document.body,{showLaunch:false}).open(pack,id);
   });
   const d=p.locator('dialog.ah-private.ah-nine[open]');await d.waitFor();
   await p.waitForFunction(()=>window.__referencePlays.length===1);assert.equal(calls,0);assert.equal(await p.evaluate(()=>window.__micStarts),0);
   await p.evaluate(()=>window.__referencePlays[0].onended?.());await d.locator('.round-mic[data-active=true]').waitFor();
   await p.evaluate(()=>window.__groqSpeak());await d.locator('.recognized').waitFor();assert.equal(await d.locator('.recognized').count(),1);
   reply='váha je po';await p.evaluate(()=>window.__groqSpeak());await d.getByText('váha je po',{exact:true}).waitFor();assert.equal(await d.locator('.recognized').count(),1);
   reply='evo';await p.evaluate(()=>window.__groqSpeak());await d.locator('.nine-count').filter({hasText:'2/9'}).waitFor();assert.equal(calls,3);assert.equal(await p.evaluate(()=>window.__micStarts),1);
   await p.waitForFunction(()=>window.__referencePlays.length===2&&typeof window.__referencePlays[1].onended==='function');assert.equal(await d.locator('.recognized').count(),0);
   fail=true;await p.evaluate(()=>window.__referencePlays[1].onended?.());await d.locator('.round-mic[data-active=true]').waitFor();await p.evaluate(()=>window.__groqSpeak());
   await d.getByText('Groq Speech холболт бэлэн биш.',{exact:true}).waitFor();assert.equal(await d.locator('.nine-count').innerText(),'2/9');
   fail=false;await d.locator('.round-mic').click();await d.locator('.round-mic[data-active=true]').waitFor();
   await d.getByRole('button',{name:'Хичээлээс гарах',exact:true}).click();assert.equal(await p.evaluate(()=>window.__micStops),3);
   await p.close();console.log('PASS Groq simulated microphone: automatic start, serial chunks, accumulated words, API failure and cancel');
  }

  // Test the actual course runner with a tiny synthetic pack and simulated PCM.
  // This verifies real Prak execution, layout and navigation, NOT human pronunciation accuracy.
  for (const size of [{width:320,height:568},{width:390,height:844}]) {
    const p=await browser.newPage({viewport:size});
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    await mockSession(p);
    await p.goto(url,{waitUntil:'domcontentloaded'});
    await assertHomeLanding(p);
    await p.evaluate(async()=>{
      const samples=16000,buf=new ArrayBuffer(44+2*samples),v=new DataView(buf);
      const str=(o,s)=>[...s].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0)));
      str(0,'RIFF');v.setUint32(4,36+2*samples,true);str(8,'WAVE');str(12,'fmt ');
      v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
      v.setUint32(24,16000,true);v.setUint32(28,32000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);
      str(36,'data');v.setUint32(40,2*samples,true);
      for(let i=0;i<samples;i++)v.setInt16(44+i*2,i<2000||i>12000?0:Math.round(6500*(Math.sin(i*.07)+.3*Math.sin(i*.21))),true);
      Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>({getTracks:()=>[{stop(){}}]})}});
      window.MediaRecorder=class {
        state='inactive';mimeType='audio/wav';
        start(){this.state='recording'}
        stop(){if(this.state!=='recording')return;this.state='inactive';this.ondataavailable?.({data:new Blob([buf],{type:this.mimeType})});this.onstop?.()}
      };
      const {mountPrivateLesson}=await import('/cesky-reading-uiux/private-lesson-ui.mjs?v=speech3');
      const id='A0-QA-L1',letters=[{id:'QA-A',letter:'A',ipa:'/a/',note_mn:'Богино эгшиг.'},{id:'QA-AA',letter:'Á',ipa:'/aː/',note_mn:'Урт эгшиг.'}];
      const data={schema:'AHOJ_PHASE4_COMPATIBLE_WITH_SOURCE_LOOKUP',audio_queue:[],lessons:[{id,objective_mn:'QA',alphabet:letters,exercises:letters.map(a=>({id:a.id+'-S04',lesson_id:id,role:'SAY_LETTER',prompt_mn:'Авиа хэлээрэй'}))}]};
      mountPrivateLesson(document.body,{showLaunch:false}).open(data,id);
    });
    const d=p.locator('dialog.ah-private[open]');
    await d.waitFor();
    assert.equal(await d.locator('.meter').isVisible(),false);
    assert.equal(await d.locator('.meter-test').isVisible(),false);
    await d.locator('.round-mic').click();
    await d.locator('.round-mic[data-active=true]').waitFor();
    await d.locator('.round-mic').click();
    await d.locator('.prak-feedback').waitFor({timeout:15000});
    assert.equal(await d.locator('.prak-feedback').count(),1);
    assert.equal(await d.locator('.message').isVisible(),false);
    const boxes=await d.evaluate(n=>{
      const a=n.querySelector('.panel').getBoundingClientRect(),b=n.querySelector('.prak-feedback').getBoundingClientRect(),c=n.querySelector('.dock').getBoundingClientRect();return {panelBottom:a.bottom,feedbackTop:b.top,feedbackBottom:b.bottom,dockTop:c.top};
    });
    assert.ok(boxes.panelBottom<=boxes.feedbackTop+1,'Practice feedback overlaps letter card');
    assert.ok(boxes.feedbackBottom<=boxes.dockTop+1,'Practice feedback overlaps controls');
    await d.locator('.practice-next').click();
    assert.equal(await d.locator('.letter-big').innerText(),'Á');
    assert.equal(await d.locator('.prak-feedback').count(),0);
    assert.deepEqual(errors,[]);
    await p.close();
    console.log('PASS actual Prak course capture, result and next step '+size.width+'x'+size.height);
  }
  
  // Browser-only deterministic smoke: this tests UI state and word matching,
  // NOT actual microphone audio quality or iOS recognition reliability.
  {
    const micPage = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await micPage.addInitScript(() => {
      window.__spokenTts = [];
      window.SpeechSynthesisUtterance = class {
        constructor(text) { this.text = text; this.rate = 1; }
      };
      Object.defineProperty(window, "speechSynthesis", {
        configurable: true,
        value: {
          speaking: false, paused: false,
          getVoices() { return [{ name: "Mock Czech voice", lang: "cs-CZ" }]; },
          addEventListener() {}, removeEventListener() {},
          speak(utterance) { this.speaking = true; window.__spokenTts.push(utterance); },
          cancel() { this.speaking = false; },
          pause() { this.paused = true; }, resume() { this.paused = false; },
        },
      });
      window.SpeechRecognition = class {
        constructor() { window.__lastRecognizer = this; this.results = []; }
        start() { this.onstart?.(); }
        abort() { window.__readerRecognizerAborted = true; this.onend?.(); }
        emit(transcript, final = true) {
          const result = [{ transcript }];
          result.isFinal = final;
          const index = this.results.findIndex(r => !r.isFinal);
          const resultIndex = index < 0 ? this.results.length : index;
          this.results.splice(resultIndex, 1, result);
          this.onresult?.({ resultIndex, results: this.results });
        }
        replay() { this.onresult?.({ resultIndex: 0, results: this.results }); }
        withdrawInterim() {
          const resultIndex = this.results.findIndex(r => !r.isFinal);
          if (resultIndex < 0) return;
          this.results.length = resultIndex;
          this.onresult?.({ resultIndex, results: this.results });
        }
      };
    });
    await micPage.route("**/course-vosk.mjs?v=speech3", route => route.fulfill({
      contentType:"application/javascript", body:`
        let ready=false;
        export function isCourseVoskReady(){return ready}
        export async function loadCourseVosk(){ready=true}
        export async function recognizeCoursePCM(){return {text:window.__mockLocalReaderText||""}}
      `,
    }));
    await micPage.route("**/prak-capture.mjs", route => route.fulfill({
      contentType:"application/javascript", body:`
        export {assessBlob,loadPrak} from "./prak-capture.mjs?testOriginal";
        export function capturePrak({onState}){
          let resolve;
          const result=new Promise(r=>{resolve=r});
          onState("recording"); window.__mockLocalReaderCaptures=(window.__mockLocalReaderCaptures||0)+1;
          return {result,stop(){resolve(new Blob(["synthetic"]))},cancel(){resolve(null)}};
        }
        export async function decodeRecordedPCM(){return new Float32Array(1600)}
      `,
    }));
    await mockSession(micPage);
    await micPage.goto(url, { waitUntil: "domcontentloaded" });
    await assertHomeLanding(micPage);
    await micPage.locator('[data-tab="read"]').click();
    await micPage.locator(".book-card").first().click();
    await micPage.locator("#detailContinueBtn").click();
    await micPage.locator("#readerShell.aho-reader-shell").waitFor();
    await micPage.locator("#ar-play").click();
    const firstTts = await micPage.evaluate(() => ({
      count: window.__spokenTts.length,
      text: window.__spokenTts[0]?.text || "",
    }));
    assert.equal(firstTts.count, 1, "Chapter should start with one TTS chunk");
    assert.ok(firstTts.text.includes("Slunce svítí"), "Opening Czech sentence missing");
    for (let chunk = 0; chunk < 12; chunk += 1) {
      const current = await micPage.evaluate(() =>
        window.__spokenTts.map((x) => x.text).join(" "));
      if (current.includes("Na stole") && current.includes("Dnes začíná")) break;
      await micPage.evaluate(() => window.__spokenTts.at(-1).onend?.());
      await micPage.waitForTimeout(360);
    }
    const utterances = await micPage.evaluate(() => window.__spokenTts.map((x) => x.text));
    assert.ok(utterances.length > 1, "Long chapter must be split into short Czech chunks");
    assert.ok(utterances.join(" ").includes("Na stole") &&
      utterances.join(" ").includes("Dnes začíná"), "TTS chunks skipped a sentence");
    await micPage.locator("#ar-guided-toggle").click();
    assert.equal(await micPage.locator("#ar-guided-toggle").getAttribute("aria-checked"), "true");
    assert.equal(await micPage.locator(".ar-word.is-current").innerText(), "Slunce");
    const currentWord = micPage.locator(".ar-word.is-current");
    const heardWords = micPage.locator(".ar-word.is-heard");
    const transcript = micPage.locator("#ar-guided-transcript");
    await micPage.evaluate(() => window.__lastRecognizer.emit("Slunce svítí nad",false));
    assert.equal(await currentWord.innerText(),"Slunce","Interim must not commit any words");
    assert.deepEqual(await heardWords.allTextContents(),["svítí","nad"]);
    assert.equal(await transcript.innerText(),"Таньж буй: Slunce svítí nad");
    await micPage.evaluate(() => window.__lastRecognizer.emit("nesmysl",false));
    assert.equal(await heardWords.count(),0,"A revised interim must remove stale highlights");
    await micPage.evaluate(() => window.__lastRecognizer.withdrawInterim());
    assert.equal(await transcript.isVisible(),false,"A withdrawn interim must disappear");
    await micPage.evaluate(() => window.__lastRecognizer.emit("Slunce nad Prahou"));
    assert.equal(await currentWord.innerText(),"svítí","Do not skip the missing word");
    await micPage.evaluate(() => window.__lastRecognizer.emit("sviti nad Prahou"));
    assert.equal(await currentWord.innerText(),"svítí","Do not discard Czech diacritics");
    await micPage.evaluate(() => window.__lastRecognizer.emit("Slunce svítí ehm svítí nad Prahou."));
    assert.equal(await currentWord.innerText(),"Ema","Reread, Czech NFC, hesitation and repetition");
    await micPage.evaluate(() => window.__lastRecognizer.replay());
    assert.equal(await currentWord.innerText(),"Ema","Duplicated final results must not advance");
    await micPage.evaluate(() => window.__lastRecognizer.onend?.());
    assert.match(await transcript.innerText(),/^Танигдсан:/,"Final transcript stays visible when native capture ends");
    assert.match(await micPage.locator("#ar-guided-message").innerText(),/Одоо: Ema/);
    await micPage.locator("#ar-word-help").click();
    assert.equal(await micPage.locator(".ar-word.is-current").innerText(), "Ema");
    assert.equal(await micPage.evaluate(() => window.__spokenTts.at(-1)?.text), "Ema",
      "Word-help speaker must play only the stuck CURRENT word");
    await micPage.evaluate(() => window.__spokenTts.at(-1).onend?.());
    assert.equal(await micPage.locator("#ar-guided-retry").isVisible(), true,
      "Microphone restart must be explicit after example TTS on Safari");
    await micPage.locator("#ar-guided-retry").click();
    await micPage.evaluate(() => window.__lastRecognizer.emit("wrong word"));
    assert.equal(await micPage.locator(".ar-word.is-current").innerText(), "Ema",
      "Wrong/misrecognized word must not advance");
    await micPage.locator("#ar-guided-toggle").click();
    assert.equal(await micPage.locator("#ar-guided-toggle").getAttribute("aria-checked"), "false");

    // Browser advertises an open mic but sends no final text: explicitly recover.
    await micPage.clock.install();
    await micPage.locator("#ar-guided-toggle").click();
    assert.match(await micPage.locator("#ar-guided-message").innerText(), /дуу хүлээж байна/);
    await micPage.evaluate(() => {
      window.__lastRecognizer.onaudiostart?.();
      window.__lastRecognizer.onspeechstart?.();
      window.__lastRecognizer.emit("Slunce", false);
    });
    assert.equal(await micPage.locator(".ar-word.is-current").innerText(), "Slunce");
    await micPage.clock.fastForward(12500);
    assert.match(await micPage.locator("#ar-guided-message").innerText(), /текст буцаасангүй/);
    const fallback = micPage.locator("#ar-guided-local");
    await fallback.click();
    await micPage.waitForFunction(() => document.querySelector("#ar-guided-message").textContent.startsWith("Бэлэн."));
    assert.equal(await micPage.evaluate(() => window.__mockLocalReaderCaptures || 0),0,"Model load must not start capture");
    await micPage.evaluate(() => { window.__mockLocalReaderText=""; });
    await micPage.locator("#ar-guided-retry").click();
    await micPage.getByRole("button",{name:"Таниулах",exact:true}).click();
    await micPage.waitForFunction(() => document.querySelector("#ar-guided-message").textContent.includes("Үг танигдсангүй"));
    assert.equal(await micPage.locator(".ar-word.is-current").innerText(), "Slunce");
    await micPage.evaluate(() => { window.__mockLocalReaderText="Slunce svítí"; });
    await micPage.locator("#ar-guided-retry").click();
    await micPage.getByRole("button",{name:"Таниулах",exact:true}).click();
    await micPage.waitForFunction(() => document.querySelector(".ar-word.is-current").textContent === "nad");
    await micPage.locator("#ar-guided-retry").click();
    await micPage.getByRole("button",{name:"Таниулах",exact:true}).waitFor();
    await micPage.evaluate(() => {
      Object.defineProperty(document,"hidden",{configurable:true,value:true});
      document.dispatchEvent(new Event("visibilitychange"));
    });
    assert.match(await micPage.locator("#ar-guided-message").innerText(),/Апп далд орсон/);
    assert.equal(await currentWord.innerText(),"nad","Do not accept a recording canceled on hide");
    await micPage.locator("#ar-guided-toggle").click();
    await micPage.close();
    console.log("PASS mocked Czech browser TTS chapter continuity + STT guided word sequence + word-help");
  }

  // Report unsupported SpeechRecognition separately from microphone denial.
  {
    const diagPage = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await diagPage.addInitScript(() => {
      Object.defineProperty(window, "SpeechRecognition", { configurable: true, value: undefined });
      Object.defineProperty(window, "webkitSpeechRecognition", { configurable: true, value: undefined });
      Object.defineProperty(window, "MediaRecorder", { configurable: true, value: undefined });
      Object.defineProperty(navigator, "mediaDevices", {
        configurable: true,
        value: { getUserMedia: async () => ({
          getTracks: () => [{ stop() { window.__micTrackStopped = true; } }],
        }) },
      });
    });
    await mockSession(diagPage);
    await diagPage.goto(url, { waitUntil: "domcontentloaded" });
    await assertHomeLanding(diagPage);
    await diagPage.locator('[data-tab="read"]').click();
    await diagPage.locator(".book-card").first().click();
    await diagPage.locator("#detailContinueBtn").click();
    await diagPage.locator("#readerShell.aho-reader-shell").waitFor();
    assert.equal(await diagPage.locator("#ar-guided-toggle").isDisabled(), false,
      "Unsupported STT switch must remain clickable for diagnostics");
    assert.match(await diagPage.locator("#ar-guided-message").innerText(), /SpeechRecognition API байхгүй/);
    await diagPage.locator("#ar-guided-toggle").click();
    assert.match(await diagPage.locator("#ar-guided-message").innerText(), /SpeechRecognition API байхгүй/);
    await diagPage.locator("#ar-guided-retry").click();
    assert.match(await diagPage.locator("#ar-guided-message").innerText(), /Микрофон ажиллаж байна/);
    assert.equal(await diagPage.evaluate(() => window.__micTrackStopped), true);
    await diagPage.close();
    console.log("PASS separate unsupported STT vs browser microphone diagnostic");
  }

  // Real HTMLAudioElement test with short locally generated WAV (not the story dataset).
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await mockSession(page);
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await assertHomeLanding(page);
  await page.evaluate(() => {
    const samples = 8 * 8000;
    const buffer = new ArrayBuffer(44 + samples);
    const view = new DataView(buffer);
    const str = (offset, v) => [...v].forEach((letter, i) => view.setUint8(offset + i, letter.charCodeAt(0)));
    str(0, "RIFF"); view.setUint32(4, 36 + samples, true); str(8, "WAVE");
    str(12, "fmt "); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
    view.setUint16(22, 1, true); view.setUint32(24, 8000, true);
    view.setUint32(28, 8000, true); view.setUint16(32, 1, true);
    view.setUint16(34, 8, true); str(36, "data"); view.setUint32(40, samples, true);
    new Uint8Array(buffer, 44).fill(128);
    const blobUrl = URL.createObjectURL(new Blob([buffer], { type: "audio/wav" }));
    document.querySelector("#readerOverlay").hidden = false;
    const host = document.querySelector("#readerShell");
    window.AhojReaderExperience.mount({
      host, book: { id: "ci", title: "Test", level: "A0", chapters: [{}], completedChapters: [] },
      chapter: {
        title: "Audio CI", num: 1, cz: ["Ahoj! To je zvukový test."],
        mn: ["Зөвхөн тоглуулагчийн тест."], vocab: [], audioUrl: blobUrl,
        wordTimings: [{ wordIndex: 0, startMs: 0, endMs: 6000 }],
      },
      readingState: { showTranslation: false },
      onClose: () => window.AhojReaderExperience.destroy(),
      onPrevious: () => {}, onComplete: () => {},
    });
  });
  await page.locator("#ar-seek:not([disabled])").waitFor({ timeout: 8000 });
  await page.locator("#ar-play").click();
  await page.locator("#ar-forward").click();
  assert.ok(Number(await page.locator("#ar-seek").inputValue()) > 50, "Native +5 sec failed");
  await page.locator("#ar-back").click();
  assert.ok(Number(await page.locator("#ar-seek").inputValue()) < 50, "Native -5 sec failed");
  await page.locator("#ar-seek").evaluate((el) => {
    el.value = "75";
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  assert.ok(Number(await page.locator("#ar-seek").inputValue()) >= 74, "Native seek failed");
  await page.locator("#ar-play").click();
  console.log("PASS HTMLAudioElement: play, pause, ±5 sec, seek");
  await page.close();
  console.log("PASS responsive reader browser interaction suite");
} finally {
  if (browser) await browser.close();
  proc.kill("SIGTERM");
}
