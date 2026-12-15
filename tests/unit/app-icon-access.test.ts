import test from 'node:test';
import assert from 'node:assert/strict';
import {unstable_doesMiddlewareMatch} from 'next/experimental/testing/server';
import {config} from '../../src/proxy';
test('home-screen icon and manifest are public while investment and quote routes stay protected',()=>{
 for(const url of ['/apple-icon.png','/apple-icon.png?v=2','/manifest.webmanifest','/icons/portfolio-192.png','/icons/portfolio-512.png'])assert.equal(unstable_doesMiddlewareMatch({config,nextConfig:{},url}),false,url);
 for(const url of ['/','/posicoes','/analysis','/api/quotes/exposures','/api/quotes/countries'])assert.equal(unstable_doesMiddlewareMatch({config,nextConfig:{},url}),true,url);
});
