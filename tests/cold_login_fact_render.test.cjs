'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8');
const start=source.indexOf('function liveRosterStudent('),end=source.indexOf('\nfunction isExcludedLateFee(',start);
assert.ok(start>=0&&end>start,'allStudents helper exists');
const context=vm.createContext({data:null,isInChargeLogin:()=>false,safe:value=>String(value??'')});
vm.runInContext(`${source.slice(start,end)}\nthis.read=allStudents`,context);
assert.deepEqual(Array.from(context.read()),[],'login facts may render before dashboard data exists');
context.data={groupNames:['SSC 1-5','SSC 6-10'],groups:{'SSC 1-5':[{admission:'1'}],'SSC 6-10':[{admission:'2'}]}};
assert.deepEqual(Array.from(context.read()).map(student=>student.admission),['1','2'],'the helper still returns each loaded group roster');
context.data={groupNames:['SSC 1-5'],groups:null};
assert.deepEqual(Array.from(context.read()),[],'an incomplete dashboard response safely renders no roster facts');
context.data={groupNames:['SSC 1-5','SSC 6-10'],groups:{'SSC 1-5':[
  {admission:'ACTIVE',isActive:true},{admission:'INACTIVE',isActive:false},{admission:'STRING-INACTIVE',isActive:'false'},{admission:'STATUS-INACTIVE',studentStatus:'inactive'},
  {admission:'CANCELLED',status:'cancelled'},{admission:'LEGACY-UNKNOWN'}
],'SSC 6-10':[{admission:'WITHDRAWN',enrollmentStatus:'withdrawn'},{admission:'ACTIVE-2',active:true}]}};
assert.deepEqual(Array.from(context.read()).map(student=>student.admission),['ACTIVE','LEGACY-UNKNOWN','ACTIVE-2'],'explicit inactive, cancelled and withdrawn students are excluded while legacy records without status stay compatible');
console.log('Cold login fact rendering regression passed.');
