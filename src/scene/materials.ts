import { Color, MeshStandardMaterial, Vector2, type MeshStandardMaterialParameters } from 'three'

/** Le ciel, partagé par le fond et par les pierres qui s'y dissolvent. */
export const SKY = {
  uTop: { value: new Color() },
  uBottom: { value: new Color() },
  uCenter: { value: new Vector2(0.5, 0.5) },
  uResolution: { value: new Vector2(1, 1) },
}

export const SKY_GLSL = /* glsl */ `
  uniform vec3 uTop; uniform vec3 uBottom; uniform vec2 uCenter; uniform vec2 uResolution;
  vec3 skyColor() {
    vec2 uv = gl_FragCoord.xy / uResolution;
    float aspect = uResolution.x / uResolution.y;
    float d = distance(vec2(uv.x * aspect, uv.y), vec2(uCenter.x * aspect, uCenter.y));
    return mix(uBottom, uTop, smoothstep(-0.05, 1.0, uv.y)) + uTop * 0.28 * smoothstep(0.75, 0.0, d);
  }`

export interface Abyss {
  /** Altitude monde du sol de la salle. */
  uBase: { value: number }
}

/**
 * Pierre : grain procédural en espace monde, et fondations qui se dissolvent dans le ciel, pixel pour pixel.
 * Le fondu remplace le brouillard, qui aurait terni la salle elle-même.
 */
export function stone(params: MeshStandardMaterialParameters, abyss: Abyss, grain = 1): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ roughness: 0.88, metalness: 0, ...params })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, abyss, SKY, { uGrain: { value: grain } })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vStone;')
      .replace('#include <project_vertex>', /* glsl */ `#include <project_vertex>
        vec4 stonePos = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          stonePos = instanceMatrix * stonePos;
        #endif
        vStone = (modelMatrix * stonePos).xyz;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        varying vec3 vStone;
        uniform float uBase;
        uniform float uGrain;
        ${SKY_GLSL}
        float hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
        float noise3(vec3 p) {
          vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
        }`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        float broad = noise3(vStone * 2.3) - 0.5;
        float fine = noise3(vStone * 13.0) - 0.5;
        diffuseColor.rgb *= 1.0 + uGrain * (broad * 0.2 + fine * 0.13);`)
      .replace('#include <opaque_fragment>', /* glsl */ `
        float sink = smoothstep(0.4, 3.3, uBase - vStone.y);
        // Dissoute, la pierre ne doit plus recevoir d'occlusion ambiante : elle disparaît pour de bon.
        if (sink > 0.96) discard;
        outgoingLight = mix(outgoingLight, skyColor(), sink);
        #include <opaque_fragment>`)
  }
  material.customProgramCacheKey = () => 'stone'
  return material
}
