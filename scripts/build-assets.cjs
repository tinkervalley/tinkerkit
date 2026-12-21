// Release-only build. The plugin can still run directly from a source checkout.
const {readFileSync, writeFileSync, mkdirSync} = require('node:fs');
const {transformSync} = require('esbuild');
const root = __dirname + '/../tinkerkit/';
const out = root + 'assets/dist/';
mkdirSync(out, {recursive:true});
const read = path => readFileSync(root + path, 'utf8');
const vendor = ['gsap','ScrollTrigger','SplitText','Flip'];
writeFileSync(out+'tinkerkit-gsap.min.js',vendor.map(name=>read('vendor/gsap/'+name+'.min.js')).join('\n;\n'));
const scripts = ['prefetch','forms','effects','runtime','header','sliders','hotspots'];
const js = scripts.map(name=>'if(window.tkModules.'+name+'){\n'+read('assets/'+name+'.js')+'\n}').join('\n');
const css = ['forms','effects','sliders','hotspots'].map(name=>read('assets/'+name+'.css')).join('\n');
for(const [loader,input] of [['js',js],['css',css]]){
  const result=transformSync(input,{loader,minify:true,legalComments:'inline',target:'esnext'});
  writeFileSync(out+'tinkerkit.min.'+loader,result.code);
}
