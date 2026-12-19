uniform vec2 uBackdrop;
varying vec2 vUv;
uniform sampler2D picture;
uniform float renderHeight;
float noise2(vec2 v){
  vec2 f=fract(v);v=floor(v);f=f*f*(3.-2.*f);
  return mix(mix(hash(v),hash(v+vec2(1,0)),f.x),mix(hash(v+vec2(0,1)),hash(v+1.),f.x),f.y);
}
void main(){
  vec2 uv=vUv;
  vec2 p=(uv-.5)*vec2(uAspect,1.);
  vec3 color=max(vec3(0.),texture2D(picture,uv).rgb);
  if(uBackdrop.x>.001) {
    // A shallow disk of confusion, sampled only while a keepsake is in focus.
    vec3 disk=color*.42;
    vec2 spoke=vec2(1.,0.);
    for(int i=0;i<22;i++){
      spoke=mat2(-.73737,.67549,-.67549,-.73737)*spoke;
      vec2 q=spoke*sqrt((float(i)+.5)/22.)*vec2(1./uAspect,1.)*.015*uBackdrop.x;
      disk+=min(texture2D(picture,uv+q).rgb,vec3(2.5));
    }
    color=mix(color,disk/22.42,uBackdrop.x);
  }
  float time=uTime*.014;
  vec2 sky=rot(-.46)*p;
  float fog=noise2(sky*vec2(4.,10.)-time);
  fog+=.48*noise2(sky*vec2(8.,23.)+time)+.21*noise2(sky*vec2(17.,47.)-.7*time);
  float cloud=exp(-sq((sky.y-.025+.042*fog)*5.8));
  float center=exp(-length(p*vec2(1.,.62))*3.65);
  float light=noise2(vec2((p.x+.48)/(1.08-p.y)*21.+time,1.4));
  float mist=(.38+light*.62)*exp(-sq((p.x+.48*p.y)*3.2))*smoothstep(-.4,.47,p.y);
  vec3 background=vec3(.009,.018,.052)+vec3(.049,.101,.192)*center
     +vec3(.025,.044,.089)*cloud*fog*fog
     +vec3(.047,.065,.093)*mist;
  vec2 d=(uv-uBase)*vec2(uAspect,1.)*renderHeight;
  float level=smoothstep(.0,.36,uJoin);
  float floorFade=1.-smoothstep(-.17,.85,d.y);
  float r=length(d*vec2(1.,3.28));
  float start=uTime-uFlash;
  float t=mod(uTime*.66,4.6);
  float wave=exp(-sq((r-t)*11.))*sin(t*.683);
  float splash=exp(-abs(r-start*3.84)*7.)*(1.-smoothstep(.66,1.9,start));
  float streaks=hash(vec2(floor(uv.y*uScreen.y),floor(uv.x*76.)));
  float sand=noise2(d*vec2(2.,71.)+uTime*.12);
  float drift=.05*(sand-.5)+.02*(streaks-.5);
  if(d.y<0.&&level>.001){
    vec2 mirror=vec2(uv.x+drift*.16,2.*uBase.y-uv.y+drift*.36);
    vec3 ref=vec3(0.);
    for(int i=-2;i<=2;i++){
      vec2 at=mirror+vec2(float(i)*.004/uAspect,drift*.068*float(i));
      ref+=texture2D(picture,at).rgb;
    }
    color+=min(vec3(.35),ref*.072)*exp(1.38*d.y)*(.33+.65*sand)*level;
  }
  background*=1.-floorFade*(.66-.18*sand)*level;
  color+=level*vec3(1.,.484,.164)*(exp(-r*1.36)*.18+.027*wave+splash*.41)*(.84+.46*sand);
  color+=vec3(1.,.56,.22)*exp(-sq((d.y-.02)*15.))*exp(-abs(d.x)*1.65)*level*.051;
  float age=uTime-uClick.z;
  vec2 touch=(vUv*2.-1.-uClick.xy)*vec2(uAspect,1.);
  float edge=abs(length(touch)-age*.84);
  float pulse=exp(-edge*87.)*.15+exp(-edge*19.)*.053;
  color+=vec3(1.,.62,.24)*max(0.,1.-age*1.21)*pulse;
  float lens=exp(-sq((uOpen-4.85)*4.9))*(1.-uMix);
  vec2 spot=p-vec2(0.,3.0/renderHeight);
  color+=vec3(1.,.63,.29)*lens*(exp(-length(spot)*12.)*.33+.13*exp(-abs(spot.y)*368.-abs(spot.x)*5.));
  color+=vec3(.032,.017,.005)*lens*exp(-sq((length(p+vec2(.12,.13))-.067)*96.));
  // Preserve the floor of the blue sky through the filmic curve.
  gl_FragColor=vec4(color,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb=1.-(1.-gl_FragColor.rgb)*(1.-background);
  float vignette=smoothstep(.25,.83,length((uv-.5)*vec2(1.18,1.)));
  gl_FragColor.rgb*=1.-.43*vignette;
  gl_FragColor.rgb*=1.-uBackdrop.y;
  gl_FragColor.rgb+=(hash(gl_FragCoord.xy+fract(uTime)*121.)-.5)*.008;
}
