
let ws = WaveSurfer.create({
  container:'#waveform',
  waveColor:'#90a4ae',
  progressColor:'#2962ff',
  height:150
});

const speedSlider = document.getElementById("speedSlider");
const speedVal    = document.getElementById("speedVal");
const pitchSlider = document.getElementById("pitchSlider");
const pitchVal    = document.getElementById("pitchVal");
const playlistDiv = document.getElementById("playlist");

let playlist = [];
let currentBuffer = null;
let audioCtx = new (window.AudioContext||window.webkitAudioContext)();
let sourceNode = null;

function addTrack(title,url){
  playlist.push({title,url});
  let d=document.createElement("div");
  d.textContent=title;
  d.style.cursor="pointer";
  d.onclick=()=>processTrack(url);
  playlistDiv.appendChild(d);
}

async function processTrack(url){
  if(sourceNode) sourceNode.stop();
  let resp = await fetch(url);
  let arr = await resp.arrayBuffer();
  let decoded = await audioCtx.decodeAudioData(arr);
  ws.load(url);

  const Module = await rubberband(); // from CDN
  const sr = audioCtx.sampleRate;
  const stretch = new Module.RubberBandStretcher(sr, 1, {
    "timeRatio": parseFloat(speedSlider.value),
    "pitchScale": Math.pow(2, parseInt(pitchSlider.value)/12)
  });

  let channel = decoded.getChannelData(0);
  let block = 1024;
  let output = [];

  let ptr = Module._malloc(block*4);
  for(let i=0;i<channel.length;i+=block){
    let slice = channel.subarray(i,i+block);
    Module.HEAPF32.set(slice, ptr/4);
    stretch.process(ptr, slice.length);
    let avail = stretch.available();
    if(avail>0){
      let outPtr = Module._malloc(avail*4);
      stretch.retrieve(outPtr, avail);
      let chunk = new Float32Array(Module.HEAPF32.buffer, outPtr, avail).slice();
      output.push(chunk);
      Module._free(outPtr);
    }
  }
  Module._free(ptr);

  let outLen = output.reduce((a,c)=>a+c.length,0);
  let outBuff = audioCtx.createBuffer(1,outLen,sr);
  let outData = outBuff.getChannelData(0);
  let pos=0;
  for(let chunk of output){
    outData.set(chunk,pos);
    pos+=chunk.length;
  }

  sourceNode = audioCtx.createBufferSource();
  sourceNode.buffer = outBuff;
  sourceNode.connect(audioCtx.destination);
  sourceNode.start();
}

speedSlider.oninput = ()=>{
  speedVal.textContent = parseFloat(speedSlider.value).toFixed(2);
};
pitchSlider.oninput = ()=>{
  pitchVal.textContent = parseInt(pitchSlider.value);
};

// Example empty playlist
addTrack("Démo","assets/demo.mp3");
