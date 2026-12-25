import {readFileSync as read,writeFileSync as write,mkdirSync} from 'node:fs';
const assets=Object.fromEntries(['index.html','style.css','app.js'].map(n=>['/'+n,read('src/'+n,'utf8')]));
assets['/style.css']=assets['/style.css'].replaceAll('HERO_URL','data:image/webp;base64,'+read('src/hero.webp').toString('base64'));
assets['/style.css']+='\n'+read('src/desk.css','utf8').replace('TRUCK_URL','data:image/webp;base64,'+read('src/truck.webp').toString('base64'));
assets['/park.webp']=read('src/park.webp').toString('base64');
assets['/app.js']=read('src/desk.js','utf8')+'\n'+assets['/app.js'];
mkdirSync('dist/server',{recursive:true});
write('dist/server/index.js','const assets='+JSON.stringify(assets)+',districts='+read('data/index.json')+',directory='+read('data/places.json')+';\n'+read('src/access.js','utf8')+'\n'+read('src/worker.js'));

// Serve the exact same interface as static assets on Vercel.
mkdirSync('public',{recursive:true});
for(const [path,body] of Object.entries(assets))
  write('public'+path,path.endsWith('.webp')?Buffer.from(body,'base64'):body);
