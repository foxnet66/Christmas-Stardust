vec3 p = parcelPosition;
float r = parcelKind>3.5 ? length(p.xy*vec2(2.1,3.)) : length(p.xz)*2.35;
float spot=exp(-3.8*r*r);
float ray=pow(abs(sin(atan(p.x,p.z)*10.3 + 3.*opening)),3.);
float peak=sin(3.14159*smoothstep(.22,.67,opening));
outgoingLight=mix(vec3(.28,.038,.004), vec3(2.,.95,.21),
  clamp(spot*(1.36+.45*peak)+ray*.118,0.,1.))*(.48+.49*peak);
outgoingLight+=vec3(.53,.17,.019)*exp(-100.*abs(p.y-seamHeight));
outgoingLight*=smoothstep(.04,.29,opening);
