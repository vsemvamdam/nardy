// Browser adapter for unchanged CommonJS from dev/src and iOS fullscreen.
declare const Engine: typeof import('../dev/src/engine.js')
interface HTMLVideoElement { webkitEnterFullscreen?(): void }
declare module 'punycode' { export function toASCII(domain:string):string }
