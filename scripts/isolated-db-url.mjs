// Guard against accidental use of a remote database. A loopback URL alone does
// not prove isolation: never point this port at a tunnel or an existing database.
export function isolatedOwnerUrl(raw){
 let url;try{url=new URL(raw);}catch{throw Error('Disposable loopback test database required');}
 if(url.protocol!=='postgresql:'||url.hostname!=='127.0.0.1'||url.port!=='5432'||url.pathname!=='/eternal_test'||url.search||url.hash)throw Error('Disposable loopback test database required');
 return url.href;
}
