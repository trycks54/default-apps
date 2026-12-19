// Put behind an HTTPS reverse proxy that forwards WebSocket upgrades.
import {WebSocketServer} from 'ws';
const rooms=new Map();
const server=new WebSocketServer({host:'127.0.0.1',port:Number(process.env.PORT||8787),maxPayload:262144});
server.on('connection',(ws,req)=>{
 const params=new URL(req.url,'http://localhost').searchParams;
 const room=params.get('room'), role=params.get('role');
 if(!/^[a-f0-9]{64}$/.test(room)||!['host','clip'].includes(role)||rooms.size>=1000)return ws.close(1008);
 const pair=rooms.get(room)||{};
 if(pair[role])return ws.close(1008);
 rooms.set(room,pair);
 pair[role]=ws;
 const peer=()=>pair[role==='clip'?'host':'clip'];
 const timer=setTimeout(()=>ws.close(1000),3600000);
 ws.on('error',()=>ws.terminate());
 ws.on('close',()=>{
 clearTimeout(timer);
 delete pair[role];
 if(peer())peer().send('waiting');else rooms.delete(room);
 });
 ws.on('message',(data,binary)=>{
 if(binary&&peer()&&peer().bufferedAmount<524288)peer().send(data);
 });
 if(peer()){peer().send('ready');ws.send('ready')}else ws.send('waiting');
});
