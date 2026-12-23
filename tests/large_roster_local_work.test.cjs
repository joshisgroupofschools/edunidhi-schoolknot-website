'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {performance} = require('node:perf_hooks');

const source = fs.readFileSync('app.js', 'utf8');
const helper = name => {
  const match = source.match(new RegExp(`function ${name}\\([^\\n]+`));
  assert.ok(match, `${name} production helper exists`);
  return match[0];
};
class CountedWeakMap extends WeakMap {
  gets=0;sets=0;
  get(key){this.gets++;return super.get(key);}
  set(key,value){this.sets++;return super.set(key,value);}
}
const searchCache = new CountedWeakMap();
let networkCalls=0;
const context=vm.createContext({
  studentSearchCache:searchCache,
  safe:value=>String(value??''),
  callApi(){networkCalls++;throw Error('Roster search must stay local');},
});
vm.runInContext(`${helper('displayGroup')}\n${helper('studentSearchText')}\nthis.search=studentSearchText`,context);

const groups=['SSC KG','SSC 1-5','SSC 6-10','EUROKIDS','CBSE 1-10'];
const roster=Array.from({length:1800},(_,index)=>({
  admission:String(10000+index),displayAdmission:String(10000+index),
  name:`Student ${String(index).padStart(4,'0')}`,
  className:`Class ${index%10+1}`,rollNo:String(index%45+1),
  phone:String(9000000000+index),group:groups[index%groups.length],
}));
const buildStart=performance.now();
const indexed=roster.map(student=>context.search(student));
const buildMs=performance.now()-buildStart;
assert.equal(indexed.length,1800);
assert.equal(searchCache.sets,1800,'search text is normalized once per student');

const queryList=['student 0000','student 1799','ssc kg','eurokids','class 10','9000001799','10042','student 0888','cbse 1-10','not-present'];
const searchStart=performance.now();
const results=queryList.map(query=>roster.filter(student=>context.search(student).includes(query)));
const searchMs=performance.now()-searchStart;
assert.equal(results[0].length,1);
assert.equal(results[1].length,1);
assert.equal(results[2].length,360);
assert.equal(results[3].length,360);
assert.equal(results[4].length,180);
assert.equal(results[5].length,1);
assert.equal(results[6].length,1);
assert.equal(results[7].length,1);
assert.equal(results[8].length,360);
assert.equal(results[9].length,0);
assert.equal(searchCache.sets,1800,'repeated local searches reuse the normalized text');
assert.equal(networkCalls,0,'search does not issue per-query requests');

console.log(`1,800-student local search passed: index ${buildMs.toFixed(2)} ms, 10 filters ${searchMs.toFixed(2)} ms, 18,000 cache hits, 0 network calls.`);
