'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('app.js', 'utf8');
const extract = (name, next) => {
  const start = source.indexOf(`function ${name}(`);
  const end = source.indexOf(`\nfunction ${next}(`, start);
  assert.ok(start >= 0 && end > start, `${name} production block exists`);
  return source.slice(start, end);
};
const render = extract('renderFeeInsightPanel', 'startInchargeFactRotation');
const start = extract('startInchargeFactRotation', 'stopInchargeFactRotation');
const stop = extract('stopInchargeFactRotation', 'loadInchargeGroupProgress');
let timer;
let networkCalls = 0;
let facts = [];
const title = {hidden:false};
const grid = {children:[],replaceChildren(){this.children=[];},append(node){this.children.push(node);}};
const context = vm.createContext({loginFactsSavedAt:0,paintFact:(node,text)=>{node.textContent=text;},
  loginFactItemsCache:null,loginFactRotationIndex:0,loginFactRotationTimer:null,
  loginFactRotationActive:false,loginStatsPreviewActive:true,
  inchargeStatsFromCache:false,inchargeStatsSavedAt:0,
  feeInsightItems:()=>facts,
  renderUpdateMotivationStats(){},renderLoginPreviewStat(){},
  callApi(){networkCalls++;throw Error('Fact rotation must not call the network');},
  setInterval(callback,ms){assert.equal(ms,5000);timer=callback;return 12;},
  clearInterval(){},
  document:{createElement:()=>({className:'',textContent:'',children:[],append(node){this.children.push(node);}})},
});
vm.runInContext(`${render}\n${start}\n${stop}\nthis.api={renderFeeInsightPanel,startInchargeFactRotation,stopInchargeFactRotation}`,context);
context.renderUpdateMotivationStats=()=>{};

context.api.renderFeeInsightPanel(grid,title);
assert.equal(title.hidden,true,'no facts hides the fact heading instead of inventing a loading fact');
assert.equal(grid.children.length,0,'empty data produces an empty fact area rather than misleading filler');

facts=['Cards are waiting to be issued.','Most payments fall on Tuesday.','Some permissions expire tomorrow.'];
context.loginFactItemsCache=null;
context.api.renderFeeInsightPanel(grid,title);
assert.equal(title.hidden,false);
assert.match(grid.children[0].children[0].textContent,/Cards are waiting/);
context.api.startInchargeFactRotation();
timer();timer();
assert.equal(context.loginFactRotationIndex,2,'rotation uses already-built fact data every five seconds');
assert.equal(networkCalls,0,'fact construction/render/rotation makes no network calls');
context.api.stopInchargeFactRotation();
console.log('Fact display and rotation use only available local data; no empty-state filler or network calls.');
