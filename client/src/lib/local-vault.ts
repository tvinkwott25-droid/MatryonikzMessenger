/** Local encrypted vault. Password-derived AES-GCM key; never uploads data. */
const PREFIX='matrenikz.vault.v1.';
const enc=new TextEncoder(), dec=new TextDecoder();
const b64=(b:Uint8Array)=>btoa(String.fromCharCode(...b));
const unb64=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function keyFor(password:string,salt:Uint8Array){const material=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:310000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);}
export async function vaultPut(key:string,value:unknown,password:string){const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),k=await keyFor(password,salt);const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},k,enc.encode(JSON.stringify(value)));localStorage.setItem(PREFIX+key,JSON.stringify({salt:b64(salt),iv:b64(iv),cipher:b64(new Uint8Array(cipher))}));}
export async function vaultGet<T>(key:string,password:string):Promise<T|null>{const raw=localStorage.getItem(PREFIX+key);if(!raw)return null;const box=JSON.parse(raw);const k=await keyFor(password,unb64(box.salt));const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(box.iv)},k,unb64(box.cipher));return JSON.parse(dec.decode(plain)) as T;}
export function vaultHas(key:string){return localStorage.getItem(PREFIX+key)!==null;}
