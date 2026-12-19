import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import WebSocket from 'ws';
const port=18797;
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port)}});
const timeout=setTimeout(()=>{server.kill();process.exit(1)},5000);
const connect=(role,room='a'.repeat(64))=>new WebSocket('ws://127.0.0.1:'+port+'/?role='+role+'&room='+room);
try{
 await new Promise(resolve=>setTimeout(resolve,400));
 const host=connect('host');
 assert.equal(String((await once(host,'message'))[0]),'waiting');
 const other=connect('clip','b'.repeat(64));
 assert.equal(String((await once(other,'message'))[0]),'waiting');
 const duplicate=connect('host');
 assert.equal((await once(duplicate,'close'))[0],1008);
 const clip=connect('clip');
 for(const [message] of await Promise.all([once(host,'message'),once(clip,'message')]))assert.equal(String(message),'ready');
 for(const [a,b] of [[host,clip],[clip,host]]){
 const value=Buffer.from([1,9,3,7]);
 a.send(value);
 assert.deepEqual((await once(b,'message'))[0],value);
 }
 clip.close();
 assert.equal(String((await once(host,'message'))[0]),'waiting');
 other.close();host.close();
 console.log('Relay pairing, room isolation, duplicate refusal, duplex packets and disconnect passed');
}finally{server.kill();clearTimeout(timeout)}
