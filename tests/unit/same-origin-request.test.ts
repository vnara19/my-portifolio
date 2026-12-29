import assert from 'node:assert/strict';
import test from 'node:test';
import {matchesRequestOrigin} from '@/lib/same-origin-request';
test('loopback aliases are allowed only in development with matching host, port and protocol',()=>{
 const original=process.env.NODE_ENV;
 const make=(origin:string,host='127.0.0.1:3011',site='same-origin')=>new Request('http://localhost:3011/api/transactions/import',{headers:{origin,host,'sec-fetch-site':site}});
 try{
  Object.assign(process.env,{NODE_ENV:'development'});
  assert.equal(matchesRequestOrigin(make('http://127.0.0.1:3011')),true);
  for(const origin of ['http://evil.example','http://127.0.0.1:9999','https://127.0.0.1:3011'])assert.equal(matchesRequestOrigin(make(origin)),false);
  assert.equal(matchesRequestOrigin(make('http://127.0.0.1:3011','127.0.0.1:3011','cross-site')),false);
  Object.assign(process.env,{NODE_ENV:'production'});
  assert.equal(matchesRequestOrigin(make('http://127.0.0.1:3011')),false);
  assert.equal(matchesRequestOrigin(make('http://localhost:3011','localhost:3011')),true);
 }finally{if(original===undefined)Reflect.deleteProperty(process.env,'NODE_ENV');else Object.assign(process.env,{NODE_ENV:original});}
});
