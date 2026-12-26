import * as T from "three";
import { skySampling } from "./materials";

// Trace rays in their own orbital plane. u = Schwarzschild radius / r,
// so the horizon is u=1 and the circular photon orbit is u=2/3.
// This is a thin, luminous disk around a non-spinning black hole.
export function blackHole(env, galacticCenter) {
  const material = new T.ShaderMaterial({
    uniforms: {
      skyEnabled: env.uniforms.skyEnabled,
      hot: { value: galacticCenter ? 0 : 1 },
      time: env.uniforms.time,
      sky: { value: env.load("sky") },
      noiseMap: { value: env.load("clouds") },
    },
    vertexShader: `
      varying vec2 offset;
      varying vec3 toEye;
      void main() {
        offset = position.xy;
        vec4 center = viewMatrix*modelMatrix[3];
        toEye = cameraPosition-modelMatrix[3].xyz;
        gl_Position = projectionMatrix * (center+vec4(position.xy*length(modelMatrix[0].xyz),0.,0.));
      }`,
    fragmentShader: `
      ${skySampling}
      varying vec2 offset;
      varying vec3 toEye;
      uniform sampler2D noiseMap;
      uniform float time, skyEnabled, hot;
      // Sample a noisy flow in orbital coordinates, with the inner gas
      // advecting faster. Wrap the two time phases to bound radial shear.
      float turbulence(vec2 st, float phase, float radius) {
        st.x += phase * 5. / pow(radius,1.5);
        st.y += .003 * sin(12.56637*st.x+radius*3.);
        float eddy = texture2D(noiseMap,st*vec2(2.,1.),-1.).r;
        st.y += .009 * eddy;
        // Mirror across the poles of the seed texture to avoid clamped
        // samples and artificial concentric bands in the outer disk.
        float lanes = texture2D(noiseMap,vec2(st.x,abs(fract(st.y*2.)*2.-1.)),-1.).r;
        float fine = texture2D(noiseMap,vec2(st.x*4.,abs(fract(st.y*6.)*2.-1.))).r;
        return .4*eddy+.42*lanes+.18*fine;
      }
      // A fixed celestial sphere sampled along the escaping ray. Filter
      // small lights by the local ray footprint near the critical curve.
      vec3 lensedStars(vec3 dir) {
        vec2 p=vec2(atan(dir.x,-dir.z),asin(clamp(dir.y,-1.,1.)))*74.4845;
        vec2 cell=floor(p);
        vec3 seed=fract(vec3(cell.xyx)*vec3(.1031,.11369,.13787));
        seed+=dot(seed,seed.yzx+19.19);
        vec3 random=fract((seed.xxy+seed.yzz)*seed.zyx);
        vec2 delta=fract(p)-mix(vec2(.15),vec2(.85),random.xy);
        float width=clamp(length(fwidth(dir))*32.,.04,.48);
        float light=exp(-dot(delta,delta)/(width*width))*pow(random.z,14.)*.045/width;
        return vec3(.76,.85,1.)*light;
      }
      vec4 emission(vec3 p, float r, float angularMomentum, float crossing) {
        float angle = atan(p.z,p.x)/6.2831853;
        vec2 st = vec2(angle+.07*log(r),r*.049);
        float phase = fract(time * mix(.115,.068,hot));
        float gas = mix(turbulence(st,phase,r), turbulence(st,phase-1.,r),smoothstep(.15,.85,phase));
        float ridge = sin(31.*r+gas*7.+sin(6.283185*angle*3.+r));
        float density = (.31+3.45*gas*gas+.48*gas)*(1.+.18*ridge);
        // Redshift factor for circular orbits, in Schwarzschild radii.
        // The image-plane angular momentum also applies to secondary images.
        float shift = sqrt(1.-1.5/r)/(1.-angularMomentum/sqrt(2.*r*r*r));
        float heat = pow(3.35/r,2.15);
        float flux = density*heat*pow(shift,2.5);
        float edge = smoothstep(2.99,3.24,r)*(1.-smoothstep(7.3,13.,r));
        float opacity = edge*(1.-exp(-(.72+density*.7)/max(.24,crossing)));
        vec3 amber = mix(vec3(4.5,.69,.115),vec3(5.5,1.46,.30),hot);
        vec3 tint = mix(amber,vec3(5.8,3.65,2.15),smoothstep(.22,1.24,heat*shift));
        vec3 c = 1.-exp(-flux*tint);
        return vec4(c,opacity);
      }
      void main(){
        vec3 eye = normalize(toEye);
        // Keep a narrow apparent thickness at grazing angles.
        if (abs(eye.y)<.016) eye.y=eye.y<0.?-.016:.016;
        vec3 side = vec3(offset,0.)*mat3(viewMatrix);
        vec3 radial = normalize(side-eye*dot(eye,side));
        float b = max(.001,length(offset)*6.85);
        float pixel = max(.001, fwidth(b));
        if (b>=14.) discard;
        float angularMomentum=b*cross(radial,eye).y;
        float crossing=length(vec2(eye.y,radial.y));
        float u = 0., du = 1./b;
        const float h = .072;
        vec4 disk = vec4(0.);
        vec3 ray = eye;
        // Rotate a fixed angle per step instead of evaluating sin/cos inside the loop.
        mat2 advance = mat2(cos(h),sin(h),-sin(h),cos(h));
        vec2 orbit = vec2(1.,0.);
        float above = eye.y;
        bool escaped = false;
        for(int i=1;i<=140;i++) {
          float last = u;
          // Leapfrog integration of u'' + u = 3 u² / 2.
          du += h*.5*u*(1.5*u-1.);
          u += du*h;
          du += h*.5*u*(1.5*u-1.);
          orbit = advance*orbit;
          vec3 prev = ray;
          ray = orbit.x*eye+orbit.y*radial;
          if(ray.y*above<=0. && ray.y!=above) {
            float k = above/(above-ray.y);
            float d = mix(last,u,k);
            if(d>.0769 && d<.34) {
              vec4 c = emission(mix(prev,ray,k),1./d,angularMomentum,crossing);
              disk += (1.-disk.a)*vec4(c.rgb*c.a,c.a);
              if(disk.a>.996) break;
            }
          }
          above = ray.y;
          if(u>=1.) break;
          if(u<=0.) { ray = normalize(mix(prev,ray,last/(last-u))); escaped=true; break; }
        }
        vec3 stars = lensedStars(ray);
        vec3 skyLight = escaped ? (skyColor(ray)+stars)*skyEnabled : vec3(0.);
        vec3 color = disk.rgb + (1.-disk.a)*skyLight;
        // Resolve the critical curve at 3 sqrt(3) / 2, even when subpixel.
        float edge = abs(b-2.598076);
        float width = max(.014,.62*pixel);
        float ring = exp(-edge*edge/(width*width))*.017/width;
        float boost = clamp(1.+angularMomentum*.205,.32,1.65);
        vec3 glow = mix(vec3(1.,.34,.096),vec3(1.,.64,.36),hot);
        color += glow*boost*(ring+.29*exp(-edge*6.)+.097*exp(-edge*1.6))*(1.-.82*disk.a);
        // Diffuse bloom follows the projected disk and fades toward the poles.
        float height = abs(dot(side,vec3(0.,1.,0.)))*6.85;
        float halo = exp(-height*1.45-b*.155)*smoothstep(2.45,3.15,b)*(1.-abs(eye.y));
        color += glow*(.21*halo*boost+.055*disk.a);
        gl_FragColor = vec4(color,1.-smoothstep(10.7,14.,b));
      }`,
    transparent: true,
    depthWrite: false,
  });
  return new T.Mesh(new T.PlaneGeometry(4.6, 4.6), material);
}

export function points(positions, colors, size) {
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  return new T.Points(
    geometry,
    new T.ShaderMaterial({
      uniforms: { size: { value: size } },
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
      varying vec3 tint;
      uniform float size;
      void main(){
        tint=color;
        vec4 v=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp(size*length(modelMatrix[0].xyz)*(.65+color.b)/-v.z,1.,180.);
      }`,
      fragmentShader: `
      varying vec3 tint;
      void main(){
        float d=length(gl_PointCoord-.5)*2.;
        gl_FragColor=vec4(tint,exp(-d*d*6.)+.13*exp(-d*d*1.9));
      }`,
    }),
  );
}

export function starfield() {
  const positions = [],
    colors = [];
  for (let i = 0; i < 16000; i++) {
    const point = new T.Vector3().randomDirection().multiplyScalar(85);
    const intensity = 0.24 + Math.pow(Math.random(), 5) * 1.6;
    positions.push(...point.toArray());
    colors.push(intensity * 0.88, intensity * 0.94, intensity);
  }
  const field = points(positions, colors, 150);
  field.renderOrder = -1;
  return field;
}

export function pulsar() {
  const group = new T.Group();
  const core = new T.Mesh(
    new T.SphereGeometry(0.17, 64, 32),
    new T.MeshBasicMaterial(),
  );
  group.add(core);
  const positions = [],
    colors = [];
  for (let i = 0; i < 22000; i++) {
    const y = (Math.random() - 0.5) * 2;
    const a = Math.random() * Math.PI * 2;
    const r = (0.03 + 0.16 * Math.abs(y)) * Math.random();
    positions.push(r * Math.cos(a), y, r * Math.sin(a));
    colors.push(...[0.22, 0.56, 1].map((c) => c * (1 - Math.abs(y)) * 0.65));
  }
  const beams = points(positions, colors, 22);
  beams.rotation.z = 0.46;
  group.add(beams);
  for (let i = 0; i < 36; i++) {
    const path = [];
    for (let j = 0; j < 120; j++) {
      const a = (j * Math.PI) / 120;
      const r = (0.43 + (0.29 * (i % 3)) / 2) * Math.sin(a) ** 2;
      path.push(new T.Vector3(Math.sin(a) * r, Math.cos(a) * r, 0));
    }
    const field = new T.Line(
      new T.BufferGeometry().setFromPoints(path),
      new T.LineBasicMaterial({
        color: 0x62caff,
        opacity: 0.32,
        transparent: true,
        blending: T.AdditiveBlending,
      }),
    );
    field.rotation.y = (i * Math.PI) / 18;
    beams.add(field);
  }
  return group;
}
