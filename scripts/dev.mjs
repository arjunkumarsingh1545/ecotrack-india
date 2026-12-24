import './build.mjs';
const { launch } = await import('./server.mjs');
const i=process.argv.indexOf('--port');
const server=await launch('.ecotrack',Number(i>=0?process.argv[i+1]:process.env.PORT||3000));
console.log('EcoTrack India is running at '+server.url+'\nPress Ctrl+C to stop.');
process.on('SIGINT',async()=>{await server.stop();process.exit(0)});
