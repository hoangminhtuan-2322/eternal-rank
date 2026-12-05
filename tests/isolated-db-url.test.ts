import test from 'node:test';
import assert from 'node:assert/strict';
import {isolatedOwnerUrl} from '../scripts/isolated-db-url.mjs';

test('only the disposable loopback test database URL is accepted',()=>{
 const local='postgresql://fixture:fixture@127.0.0.1:5432/eternal_test';
 assert.equal(isolatedOwnerUrl(local),local);
 for(const url of [undefined,'','not-a-url','postgresql://fixture:fixture@example.invalid:5432/eternal_test','postgresql://127.0.0.1@example.invalid:5432/eternal_test','postgresql://fixture:fixture@127.0.0.1:5432/production','postgresql://fixture:fixture@127.0.0.1:5433/eternal_test','postgresql://fixture:fixture@localhost:5432/eternal_test','postgresql://fixture:fixture@127.0.0.1:5432/eternal_test?host=example.invalid','postgresql://fixture:fixture@127.0.0.1:5432/eternal_test#fragment','http://127.0.0.1:5432/eternal_test'])assert.throws(()=>isolatedOwnerUrl(url),/Disposable loopback/);
});
