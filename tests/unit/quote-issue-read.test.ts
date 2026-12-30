import assert from "node:assert/strict";
import { test } from "node:test";
import { hasUnreadQuoteIssue } from "@/components/product/quote-issue-read";

test("inspecting a quote failure clears only that run's unread indicator", () => {
  assert.equal(hasUnreadQuoteIssue(true, "old", null, false), true);
  assert.equal(hasUnreadQuoteIssue(true, "old", null, true), false);
  assert.equal(hasUnreadQuoteIssue(true, "old", "old", false), false);
  assert.equal(hasUnreadQuoteIssue(true, "new", "old", false), true);
  assert.equal(hasUnreadQuoteIssue(false, "new", "old", false), false);
  assert.equal(hasUnreadQuoteIssue(true, null, "old", false), false);
});

test('inspecting the same shared run in one portfolio does not acknowledge another',async()=>{
 const {inspectQuoteRun,readInspectedQuoteRun}=await import('@/components/product/quote-issue-read');
 const previous=Object.getOwnPropertyDescriptor(globalThis,'window'),values=new Map<string,string>();
 Object.defineProperty(globalThis,'window',{configurable:true,value:{localStorage:{getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>values.set(key,value)},dispatchEvent:()=>true}});
 try{
  inspectQuoteRun('shared-run','portfolio-a');assert.equal(readInspectedQuoteRun('portfolio-a'),'shared-run');assert.equal(readInspectedQuoteRun('portfolio-b'),null);
  inspectQuoteRun('other-run','portfolio-b');assert.equal(readInspectedQuoteRun('portfolio-a'),'shared-run');assert.equal(readInspectedQuoteRun('portfolio-b'),'other-run');
 }finally{if(previous)Object.defineProperty(globalThis,'window',previous);else Reflect.deleteProperty(globalThis,'window');}
});
