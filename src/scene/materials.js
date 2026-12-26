import * as T from "three";

const maps = import.meta.glob(["../maps/*", "../thumbs/*"], {
  eager: true,
  import: "default",
});
const names = {
  earth: "daymap",
  venus: "venus_atmosphere",
  sky: "sky",
  rings: "rings",
};
export function mapURL(id, thumb = false) {
  const ext = id === "sky" ? "jpg" : id === "rings" ? "png" : "webp";
  return maps[`../${thumb ? "thumbs" : "maps"}/${names[id] || id}.${ext}`];
}

export function textureCache(onLoad) {
  const textures = new Map();
  const loader = new T.TextureLoader();
  function load(id) {
    if (!textures.has(id)) {
      const texture = loader.load(mapURL(id), onLoad);
      texture.wrapS = T.RepeatWrapping;
      texture.anisotropy = id === "sky" ? 1 : 4;
      textures.set(id, texture);
    }
    return textures.get(id);
  }
  function release(id) {
    textures.get(id)?.dispose();
    textures.delete(id);
  }
  return {
    load,
    release,
    dispose: () => textures.forEach((tex) => tex.dispose()),
  };
}

// These display-referred maps are sampled without Three's sRGB decode.
// The custom shaders work in display space, including their final output.
const vertexShader = `
varying vec3 N, P;
#ifdef TERRAIN
  uniform sampler2D elevation;
  uniform float terrainMode;
#endif
varying vec2 coords;
void main() {
  coords = uv;
  N = normalize(mat3(modelMatrix) * normal);
  vec3 point = position;
  #ifdef TERRAIN
    // Modest vertical exaggeration keeps relief visible at continental scale.
    point += normal * texture2D(elevation,uv).r * .005 * terrainMode;
  #endif
  vec4 world = modelMatrix * vec4(point, 1.);
  P = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

export const skySampling = `
uniform sampler2D sky;
vec3 skyColor(vec3 dir) {
  dir.xy = mat2(.866, -.5, .5, .866) * dir.xy;
  vec2 uv = vec2(atan(dir.x, -dir.z)/6.2831853 + .49, asin(clamp(dir.y,-1.,1.))/3.1415926 + .48);
  vec3 dust = texture2D(sky, uv, -.65).rgb;
  return vec3(.008,.017,.037) + dust * vec3(.66,.83,1.16);
}`;

export function background(load) {
  return new T.ShaderMaterial({
    uniforms: { sky: { value: load("sky") } },
    side: T.BackSide,
    depthWrite: false,
    vertexShader,
    fragmentShader: `
      varying vec3 P;
      ${skySampling}
      void main() { gl_FragColor = vec4(skyColor(normalize(P-cameraPosition)), 1.); }`,
  });
}

const common = `
  varying vec2 coords;
  varying vec3 N, P;
  uniform sampler2D surface;
  uniform vec3 lightDir;
  uniform float time;
`;

const earth = `
  uniform sampler2D night, clouds, water, relief, elevation;
  uniform float terrainMode;
  uniform float cloudCover, atmosphere, daylight, lights;
  void main() {
    vec3 n = normalize(N), v = normalize(cameraPosition-P);
    vec3 l = normalize(mix(lightDir, v, daylight));
    float sun = dot(l,n);
    float day = mix(smoothstep(-.11,.19,sun), 1., daylight);
    float limb = 1.-max(0.,dot(n,v));
    vec3 albedo = texture2D(surface, coords).rgb;
    float sea = texture2D(water, coords).r;
    vec3 tangent = normalize(dFdx(P)*dFdy(coords.y) - dFdy(P)*dFdx(coords.y));
    vec3 bitangent = cross(n,tangent);
    vec2 slope = texture2D(relief,coords).xy*2.-1.;
    if (terrainMode > .5) {
      vec2 dx = vec2(1./4096.,0.), dy = vec2(0.,1./2048.);
      slope = vec2(texture2D(elevation,coords-dx).r-texture2D(elevation,coords+dx).r,
                   texture2D(elevation,coords-dy).r-texture2D(elevation,coords+dy).r);
      l = normalize(v - .69*tangent + .45*bitangent);
      sea = 0.;
    }
    vec3 ground = normalize(n + (tangent*slope.x + bitangent*slope.y)*2.4*(1.-sea));
    float diffuse = pow(max(.001, dot(ground,l)),.52);
    diffuse = mix(diffuse, .44 + .56*diffuse, daylight);
    vec2 wind = vec2(time*.00022, 0.);
    float cloud = texture2D(clouds,coords-wind).r * cloudCover;
    float shadow = texture2D(clouds, coords-wind+vec2(dot(l,tangent),dot(l,bitangent))*.0015).r;
    vec3 ocean = albedo * vec3(.39,.75,1.03);
    vec3 land = pow(albedo,vec3(1.13))*vec3(1.09,1.14,1.09);
    vec3 color = mix(land, ocean, sea);
    color *= (.21+(1.01-.15*terrainMode)*diffuse)*(1.-shadow*.58*cloudCover);
    float gloss = max(0.,dot(reflect(-l,n),v));
    color += sea*(1.-daylight)*(pow(gloss,120.)*.53 + pow(gloss,18.)*.13)*vec3(.91,.94,1.);
    float density = smoothstep(.012,.80,cloud);
    color = mix(color,vec3(.98,.99,1.)*(.23+.92*sqrt(max(0.,sun))),density);
    vec3 dark = texture2D(night,coords).rgb;
    dark = dark*vec3(.46,.58,.84) + lights*max(vec3(0.),dark-.075)*vec3(2.,1.52,.78);
    dark *= 1.-density*.65;
    color = mix(dark, color, day);
    float haze = atmosphere*smoothstep(-.44,.48,sun);
    color = mix(color,vec3(.23,.54,1.),haze*(.10+.7*pow(limb,2.8)));
    color += vec3(.59,.85,1.) * pow(limb,6.) * (.08+.94*haze)*atmosphere;
    gl_FragColor = vec4(color,1.);
  }`;

const rocky = `
  uniform float gas, air, daylight;
  uniform vec3 tint;
  void main() {
    vec3 n = normalize(N), v = normalize(cameraPosition-P);
    vec3 color = texture2D(surface, coords).rgb;
    float h = dot(color, vec3(.333));
    vec3 relief = dFdx(h)*normalize(dFdx(P)) + dFdy(h)*normalize(dFdy(P));
    vec3 normal = normalize(n - relief*(1.-gas)*.64);
    float sun = mix(dot(lightDir,normal), .3 + .58*max(0.,dot(v,normal)), daylight);
    color *= .047 + 1.17*pow(max(.0,sun),.51);
    color += air*tint*pow(1.-max(.0,dot(n,v)),3.)*smoothstep(-.3,.75,sun)*.51;
    gl_FragColor = vec4(color,1.);
  }`;

const stellar = `
  uniform vec3 tint;
  void main(){
    float mu = max(0.,dot(normalize(N),normalize(cameraPosition-P)));
    vec3 map = texture2D(surface, coords).rgb;
    float grain = texture2D(surface, coords*3.+vec2(time*.001,0.)).r;
    vec3 hot = mix(tint*tint*.76,vec3(1.),smoothstep(.58,1.25,map.r*.50+map.g*.5+grain*.20));
    gl_FragColor = vec4(hot*(.74+.4*sqrt(mu)),1.);
  }`;

const atmospheres = {
  earth: "#419bff",
  venus: "#ffe3aa",
  titan: "#ffc376",
  mars: "#ffa07b",
  jupiter: "#ffe1be",
  saturn: "#ffedc7",
  uranus: "#86eeff",
  neptune: "#668eff",
};
export function makeBody(item, env, simple = false) {
  const { id, color } = item;
  const { load, uniforms } = env;
  const star = id === "sun" || color;
  const detailed = !simple && id === "earth";
  const tint = new T.Color(
    color || (star ? "#ffae46" : atmospheres[id]),
  ).convertLinearToSRGB();
  const params = {
    ...uniforms,
    surface: { value: load(star ? "sun" : id) },
    tint: { value: tint },
    air: { value: atmospheres[id] ? 1 : 0 },
    gas: { value: item.type.includes("giant") ? 1 : 0 },
  };
  if (detailed) {
    Object.assign(params, {
      terrainMode: { value: 0 },
      elevation: { value: load("elevation") },
      night: { value: load("nightmap") },
      clouds: { value: load("clouds") },
      water: { value: load("specular") },
      relief: { value: load("normal") },
    });
  }
  const globe = new T.Mesh(
    simple ? env.smallSphere : env.sphere,
    new T.ShaderMaterial({
      vertexShader,
      uniforms: params,
      defines: detailed ? { TERRAIN: 1 } : {},
      fragmentShader: common + (detailed ? earth : star ? stellar : rocky),
    }),
  );
  if (star || atmospheres[id]) {
    const halo = new T.Mesh(
      env.smallSphere,
      new T.ShaderMaterial({
        uniforms: {
          ...params,
          star: { value: star ? 1 : 0 },
          extent: { value: star ? 1.85 : 1.14 },
        },
        vertexShader,
        side: T.BackSide,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        fragmentShader: `
        varying vec3 N, P;
        uniform vec3 lightDir, tint;
        uniform float star, atmosphere, extent, daylight;
        void main(){
          vec3 v = normalize(cameraPosition-P);
          vec3 radial = normalize(N)-v*dot(normalize(N),v);
          float d = max(0.,length(radial)*extent-1.);
          float lit = mix(smoothstep(-.48,.75,dot(radial,lightDir)),1.,daylight);
          float air = (.83*exp(-105.*d)+.26*exp(-28.*d))*(.08+.92*lit)*atmosphere;
          float glow = exp(-5.9*d)*.52+.51*exp(-48.*d);
          gl_FragColor=vec4(tint,mix(air,glow,star));
        }`,
      }),
    );
    halo.scale.setScalar(star ? 1.85 : 1.14);
    globe.add(halo);
  }
  if (id === "saturn") {
    const ring = new T.RingGeometry(1.12, 2.32, 256);
    const positions = ring.attributes.position;
    const point = new T.Vector3();
    for (let i = 0; i < positions.count; i++) {
      ring.attributes.uv.setXY(
        i,
        (point.fromBufferAttribute(positions, i).length() - 1.12) / 1.2,
        0.5,
      );
    }
    const rings = new T.Mesh(
      ring,
      new T.ShaderMaterial({
        vertexShader,
        uniforms: { ...uniforms, bands: { value: load("rings") } },
        transparent: true,
        side: T.DoubleSide,
        fragmentShader: `
        varying vec2 coords;
        varying vec3 P;
        uniform mat4 modelMatrix;
        uniform vec3 lightDir;
        uniform sampler2D bands;
        void main() {
          vec4 band=texture2D(bands,coords);
          vec3 p=P-modelMatrix[3].xyz;
          float shadow=step(dot(p,lightDir),0.)*(1.-smoothstep(.94,1.03,length(cross(p,lightDir))/length(modelMatrix[0].xyz)));
          gl_FragColor=vec4(band.rgb*(1.-shadow*.86),band.a);
        }`,
      }),
    );
    rings.rotation.x = Math.PI / 2;
    globe.add(rings);
  }
  return globe;
}
