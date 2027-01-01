import type * as THREE from 'three'

/** The renderer and camera, for code that lives outside the scene. Set once the canvas exists. */
export const stage: { gl: THREE.WebGLRenderer | null; camera: THREE.Camera | null } = { gl: null, camera: null }
