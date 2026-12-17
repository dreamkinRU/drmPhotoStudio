// Public fixture only. Verify straight RGBA export against same-run reference and actual semantic masks.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
function png(bytes){
 assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');let w,h,parts=[];
 for(let p=8;p+12<=bytes.length;){const n=bytes.readUInt32BE(p),tag=bytes.toString('ascii',p+4,p+8),data=bytes.subarray(p+8,p+8+n);assert.equal(data.length,n);if(tag==='IHDR'){w=data.readUInt32BE(0);h=data.readUInt32BE(4);assert.deepEqual([...data.subarray(8)],[8,6,0,0,0])}if(tag==='IDAT')parts.push(data);p+=n+12;if(tag==='IEND')break}
 assert.ok(w>0&&h>0);const scan=zlib.inflateSync(Buffer.concat(parts)),stride=4*w+1;assert.equal(scan.length,stride*h);const rgba=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++){assert.equal(scan[y*stride],0);rgba.set(scan.subarray(y*stride+1,(y+1)*stride),y*w*4)}return {w,h,rgba}
}
async function verifyD800Export(archive,exported,nm,evidence){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'d800-check-'));
 try{
 execFileSync('python3',['-c',`import sys,zipfile,pathlib
with zipfile.ZipFile(sys.argv[1]) as z:
 assert z.testzip() is None
 for name in z.namelist():
  if name == 'manifest.json' or name.endswith('.png'):
   p=pathlib.Path(name)
   assert not p.is_absolute() and '..' not in p.parts
   dst=pathlib.Path(sys.argv[2])/p;dst.parent.mkdir(parents=True,exist_ok=True);dst.write_bytes(z.read(name))
`,archive,dir]);
 const read=n=>png(fs.readFileSync(path.join(dir,n))),m=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'))),ref=read('reference-d74.png'),out=read('result-current.png'),src=read('source-processing.png'),saved=png(fs.readFileSync(exported));
 const {w,h}=ref;assert.equal(m.engine,'D8.0');assert.equal(m.semantic.complete,true);assert.equal(m.currentMetrics.additionalModelBytes,0);
 for(const a of [out,src,saved])assert.deepEqual([a.w,a.h],[w,h]);assert.deepEqual(saved.rgba,out.rgba);
 const plane=(n,W,H)=>{const a=read(n);assert.deepEqual([a.w,a.h],[W,H]);return Uint8Array.from({length:W*H},(_,i)=>a.rgba[4*i])};
 const r=m.semantic.roi,labels=['background','hair','body-skin','face-skin','clothes','others'],global=labels.map(l=>plane('masks/global-'+l+'.png',w,h)),local=labels.map(l=>plane('masks/roi-'+l+'.png',r.width,r.height)),hair=read('masks/hair-segmenter.png').rgba,raw=plane('masks/input-alpha.png',w,h);
 const {prepareD800}=await import('../hair-d800.mjs'),{verifyFreeze}=await import('../neural-d723.mjs'),p=prepareD800(src.rgba,ref.rgba,raw,{hair,global,local,roi:r},w,h),ids=p.q.map(j=>p.ids[j]),check=verifyFreeze(ref.rgba,saved.rgba,ids);
 assert.equal(ids.length,nm.writable);assert.equal(check.alphaChanged,nm.alphaChanged);assert.equal(check.rgbChanged,nm.rgbChanged);
 let semanticProtectedChanged=0,hardAlphaChanged=0,outsideRoiChanged=0,partial=0,px=0,py=0,best=-1;
 for(let i=0;i<w*h;i++){const k=i*4,x=i%w,y=Math.floor(i/w),inside=x>=r.x&&x<r.x+r.width&&y>=r.y&&y<r.y+r.height,j=(y-r.y)*r.width+x-r.x,changed=ref.rgba.slice(k,k+4).some((v,c)=>v!==saved.rgba[k+c]);if(saved.rgba[k+3]>0&&saved.rgba[k+3]<255)partial++;if(!changed)continue;outsideRoiChanged+=+!inside;hardAlphaChanged+=+(ref.rgba[k+3]>=250||ref.rgba[k+3]===0||saved.rgba[k+3]===0);semanticProtectedChanged+=+global.slice(2).some(a=>a[i]>38)||0;if(inside&&local.slice(2).some(a=>a[j]>38))semanticProtectedChanged++;let s=Math.abs(saved.rgba[k+3]-ref.rgba[k+3])+Math.max(...[0,1,2].map(c=>Math.abs(saved.rgba[k+c]-ref.rgba[k+c])));if(s>best){best=s;px=x;py=y}}
 assert.equal(semanticProtectedChanged+hardAlphaChanged+outsideRoiChanged,0);assert.ok(partial>0&&best>0);
 const {encodeStraightPng}=await import('../hair-lab.mjs'),cw=Math.min(80,w),ch=Math.min(64,h),sx=Math.max(0,Math.min(w-cw,px-(cw>>1))),sy=Math.max(0,Math.min(h-ch,py-(ch>>1)));
 for(const zoom of [4,8]){const W=cw*zoom*2,H=ch*zoom*2,sheet=new Uint8ClampedArray(W*H*4);for(let y=0;y<H;y++)for(let x=0;x<W;x++){const col=+(x>=W/2),row=+(y>=H/2),a=col?saved.rgba:ref.rgba,i=4*((sy+Math.floor((y%(H/2))/zoom))*w+sx+Math.floor((x%(W/2))/zoom)),o=4*(y*W+x),t=a[i+3]/255,bg=row?32:255;for(let c=0;c<3;c++)sheet[o+c]=Math.round(t*a[i+c]+(1-t)*bg);sheet[o+3]=255}const blob=await encodeStraightPng(sheet,W,H);fs.writeFileSync(path.join(evidence,'d800-compare-'+zoom+'00.png'),Buffer.from(await blob.arrayBuffer()))}
 return {...check,w,h,writable:ids.length,semanticProtectedChanged,hardAlphaChanged,outsideRoiChanged,partialAlpha:partial,exportMatchesDiagnostic:true,crop:{sx,sy,cw,ch},comparison:'D7.4 Balanced left, D8.0 right; white top, dark bottom'};
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
module.exports={verifyD800Export};
