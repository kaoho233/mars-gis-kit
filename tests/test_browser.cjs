// Build with scripts/standalone.py and run with Playwright + Chromium.
const {chromium}=require("playwright");
const path=require("node:path");
const fs=require("node:fs");
const assert=require("node:assert/strict");
const {pathToFileURL}=require("node:url");
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
  try {
    const page=await browser.newPage({offline:true,acceptDownloads:true,viewport:{width:1440,height:900}});
    const errors=[],requests=[];
    page.on("pageerror",e=>errors.push(e.message));
    page.on("request",r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});
    const url=pathToFileURL(path.resolve(process.argv[2]||"Chiji.html")).href;
    const shot=async name=>{
      if(process.env.SCREEN_DIR) await page.screenshot({path:path.join(process.env.SCREEN_DIR,name+".png")});
    };
    await page.goto(url);
    await page.waitForSelector(".choice",{timeout:7000});
    assert.match(await page.innerText("#insight"),/274.*1274/);
    await page.click("#optimise");
    await page.waitForSelector("#plans button:nth-child(3)");
    assert.match(await page.innerText("#labMsg"),/296\.9.*1367\.4/);
    await page.fill("#station","385");
    await page.waitForFunction(()=>document.getElementById("flightStats").textContent.includes("3.64 km"));
    const [esri]=await Promise.all([page.waitForEvent("download"),page.click("#labGis")]);
    const json=JSON.parse(fs.readFileSync(await esri.path(),"utf8"));
    assert.equal(json.features.length,3);
    assert.equal(json.features[2].attributes.budget_m,300);
    assert.equal(json.features[2].attributes.steep_m,80);
    await page.click("#close");
    await page.click("#peak");
    assert.match(await page.innerText("#probe"),/7\.1°/);
    await page.focus("#profile");await page.keyboard.press("Home");
    assert.match(await page.innerText("#probe"),/^0 m/);
    await page.click("#reset");
    await page.click("#geo");
    for(const [radius,percent] of [[100,"15.7%"],[250,"32.6%"],[50,"6.6%"],[500,"55.0%"]]){
      await page.selectOption("#radius",String(radius));
      const status=await page.innerText("#status");
      assert(status.includes("离线估算")&&status.includes(percent),status);
      if(radius===100) await shot("offline");
    }
    await page.click("#close");
    await page.click("#sweep");
    await page.waitForSelector("#sweepCsv:enabled");
    assert.match(await page.innerText("#threshold"),/2\.077/);
    assert.match(await page.innerText("#matches"),/5 \/ 8/);
    await page.fill("#budget","-1");assert(await page.isDisabled("#sweepCsv"));
    await page.fill("#budget","200");
    assert.match(await page.innerText("#matches"),/0 \/ 8/);
    await page.click("#close");
    await page.selectOption("#scenario",{index:2});await page.locator("#limit").fill("7");
    await page.waitForSelector("#recover");
    assert.match(await page.innerText("#insight"),/8\.258/);
    assert(await page.isDisabled("#export"));
    await shot("unreachable");
    await page.click("#recover");assert.equal(await page.inputValue("#limit"),"9");
    assert.equal(await page.locator(".choice").count(),2);
    await page.click("[data-mode=elev]");await page.click("#layers");await page.check("#lines");
    await page.locator(".choice").first().click();
    await page.click("#share");const link=await page.inputValue("#url");
    await shot("share");
    await page.fill("#restore","#j1=invalid");await page.click("#replay");
    assert.match(await page.innerText("#feedback"),/无效/);
    await page.click("#close");await page.click("#reset");
    await page.click("#share");await page.fill("#restore",link);await page.click("#replay");
    await page.click("#share");assert.equal(await page.inputValue("#url"),link);
    await page.click("#close");
    await page.goto("about:blank");
    await page.goto(url+new URL(link).hash);
    await page.waitForSelector("[data-mode=elev].on");
    assert(await page.isChecked("#lines"));
    assert.equal(await page.inputValue("#limit"),"9");
    assert.equal(await page.locator(".choice").first().getAttribute("aria-pressed"),"true");
    await page.click("#sweep");await page.waitForSelector("#sweepCsv:enabled");
    assert.equal(await page.inputValue("#budget"),"200");
    await page.click("#close");await page.click("#reset");
    await page.click("#export");
    const [download]=await Promise.all([page.waitForEvent("download"),page.click("#png")]);
    const bytes=fs.readFileSync(await download.path());
    assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[2240,1600]);
    await page.click("#close");
    for(const width of [1024,851,390,320]){
      await page.setViewportSize({width,height:740});
      await page.waitForTimeout(150);
      assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
      await shot("screen"+width);
    }
    await page.click("#sweep");await page.waitForSelector("#sweepCsv:enabled");await shot("small-table");
    assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
    console.log("Offline browser checks passed. No HTTP requests.");
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
