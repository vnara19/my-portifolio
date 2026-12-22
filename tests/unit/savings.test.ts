import assert from "node:assert/strict";
import test from "node:test";
import { readSavings } from "@/modules/portfolio/domain/legacy-savings";
import { AVAILABLE_ASSET_KINDS, ASSET_KINDS } from "@/modules/portfolio/domain/asset-kinds";
test("retired Savings contracts remain readable for historical country and backup metadata",()=>{
 const stored={kind:"SAVINGS",currency:"EUR",country:"Ireland",product:"INSTANT",startDate:"2026-01-02",openingType:"DEPOSIT",rates:[{date:"2026-01-02",grossRate:"2.5",quoteBasis:"PA",taxPercent:"33"}],events:[{id:"d75f5248-ce6f-4bfc-a0d4-87c05f924148",date:"2026-01-02",kind:"DEPOSIT",amount:"1000"}]};
 const before=JSON.stringify(stored),legacy=readSavings(stored)!;
 assert.equal(legacy.country,"Ireland");assert.equal(legacy.currency,"EUR");assert.equal(legacy.events[0].amount,"1000");assert.equal(JSON.stringify(stored),before);
 assert.equal(readSavings(null),null);
});
test("new position contracts exclude Savings without renaming stored taxonomy",()=>{
 assert.ok(ASSET_KINDS.includes("savings"));assert.ok(!(AVAILABLE_ASSET_KINDS as readonly string[]).includes("savings"));
 for(const kind of ["crypto","us-market","eu-market","br-market","treasury","fixed-income","international-bond"] as const)assert.ok(AVAILABLE_ASSET_KINDS.includes(kind));
});
