// Discovery only. Request an original file from its creator before importing.
async function discover(query,key,request=fetch) {
  if(!key) throw Error('Set YOUTUBE_API_KEY in your environment. Do not put it in the source.');
  const params=new URLSearchParams({part:'snippet',type:'video',q:query,videoLicense:'creativeCommon',
    videoDefinition:'high',maxResults:'25',safeSearch:'strict'});
  const res=await request('https://www.googleapis.com/youtube/v3/search?'+params,
    {headers:{'X-Goog-Api-Key':key}});
  if(!res.ok)throw Error('YouTube returned '+res.status+'. Check Data API v3 access, key and quota.');
  return (await res.json()).items.map(v=>({url:'https://www.youtube.com/watch?v='+v.id.videoId,
    title:v.snippet.title,creator:v.snippet.channelTitle}));
}
if(require.main===module)discover(process.argv.slice(2).join(' ')||'amateur darts practice fixed board camera',process.env.YOUTUBE_API_KEY)
  .then(list=>console.log(JSON.stringify(list,null,2))).catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports=discover;
